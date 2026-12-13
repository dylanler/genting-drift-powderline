import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { vec } from './math'
export { vec, clamp, ease } from './math'
export const basic = (color: T.ColorRepresentation, power = 1) =>
  new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power), side: T.DoubleSide })
export const mesh = <G extends T.BufferGeometry, M extends T.Material>(
  g: T.Object3D,
  geo: G,
  m: M,
  x = 0,
  y = 0,
  z = 0,
) => {
  const o = new T.Mesh(geo, m)
  o.position.set(x, y, z)
  g.add(o)
  return o
}
const unit = new T.BoxGeometry()
export const box = (
  g: T.Object3D,
  m: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) => {
  const o = mesh(g, unit, m, x, y, z)
  o.scale.set(w, h, d)
  return o
}
export const rod = (g: T.Object3D, m: T.Material, a: T.Vector3, b: T.Vector3, r: number, n = 8) => {
  const o = mesh(g, new T.CylinderGeometry(r, r, a.distanceTo(b), n), m)
  o.position.lerpVectors(a, b, 0.5)
  o.quaternion.setFromUnitVectors(vec(0, 1), b.clone().sub(a).normalize())
  return o
}
export const tex = (w: number, h: number, paint: (p: CanvasRenderingContext2D) => void) => {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  paint(canvas.getContext('2d')!)
  const t = new T.CanvasTexture(canvas)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
export const glowTexture = tex(128, 128, (p) => {
  const grad = p.createRadialGradient(64, 64, 0, 64, 64, 64)
  ;[1, 0.72, 0.42, 0.24, 0.14, 0.09, 0.054, 0.03, 0.014, 0.006, 0].forEach((v, i) =>
    grad.addColorStop(i / 10, 'rgba(255,255,255,' + v + ')'),
  )
  p.fillStyle = grad
  p.fillRect(0, 0, 128, 128)
})
export const glow = (
  g: T.Object3D,
  c: T.ColorRepresentation,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  power: number,
) => {
  const o = new T.Sprite(
    new T.SpriteMaterial({
      map: glowTexture,
      color: c,
      opacity: power,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  o.position.set(x, y, z)
  o.scale.set(w, h, 1)
  g.add(o)
  return o
}

// Batch repeated props per section. Local bounds still allow the renderer to
// cull whole sections once they are behind the chase camera.
export function batchProps(group: T.Group) {
  const batches = new Map<string, T.Mesh[]>()
  for (const node of group.children) {
    if (!(node instanceof T.Mesh) || node.scale.x < 0) continue
    const key = node.material.uuid + node.geometry.uuid
    if (!batches.has(key)) batches.set(key, [])
    batches.get(key)!.push(node)
  }
  for (const groupMeshes of batches.values()) {
    if (groupMeshes.length < 3) continue
    const { geometry, material } = groupMeshes[0]
    const instances = new T.InstancedMesh(geometry, material, groupMeshes.length)
    groupMeshes.forEach((o, i) => {
      o.updateMatrix()
      instances.setMatrixAt(i, o.matrix)
      group.remove(o)
    })
    group.add(instances)
  }
}

// Bake the stationary parts of a model in its local coordinates. Keep decals
// and sprites separate since they need their UVs or billboard transforms.
export function mergeParts(group: T.Group) {
  const batches = new Map<T.Material, T.Mesh[]>()
  for (const part of group.children) {
    if (!(part instanceof T.Mesh) || part.material.map) continue
    if (!batches.has(part.material)) batches.set(part.material, [])
    batches.get(part.material)!.push(part)
  }
  for (const [material, parts] of batches) {
    if (parts.length < 2) continue
    const geometries = parts.map((o) => {
      o.updateMatrix()
      group.remove(o)
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()
      g.deleteAttribute('uv')
      return g.applyMatrix4(o.matrix)
    })
    mesh(group, mergeGeometries(geometries), material)
  }
}
