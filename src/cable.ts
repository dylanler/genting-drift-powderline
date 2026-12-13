import * as T from 'three'
import { road } from './route'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { basic, box, mergeParts, mesh, rod, vec } from './mesh'

function cabin(color: number) {
  const group = new T.Group()
  const metal = new T.MeshStandardMaterial({ color: 0x8297a6, metalness: .65, roughness: .35 })
  const trim = new T.MeshStandardMaterial({ color: 0x1a2736, metalness: .42, roughness: .38 })
  const paint = new T.MeshStandardMaterial({
    color, metalness: .4, roughness: .23, emissive: color, emissiveIntensity: .23,
  })
  const neon = basic(color, 2.7)
  const warm = basic(0xffcd99, .84)
  const pane = new T.MeshStandardMaterial({
    color: 0x23557b, metalness: .48, roughness: .125,
    emissive: color, emissiveIntensity: .046, transparent: true, opacity: .7, depthWrite: false,
  })
  // Haul-rope grip, guide rollers and the offset steel hanger.
  box(group, trim, 0, .017, 0, .83, .155, .29)
  for (const s of [-1, 1]) {
    rod(group, metal, vec(s * .27, .102, -.15), vec(s * .27, .102, .15), .135)
    rod(group, trim, vec(0, .02, s * .12), vec(.29, -.86, s * .12), .081)
    rod(group, trim, vec(.29, -.86, s * .12), vec(0, -1.19, s * .12), .081)
  }
  const hull = (m: T.Material, y: number, w: number, h: number, d: number, r: number) =>
    mesh(group, new RoundedBoxGeometry(w, h, d, 1, r), m, 0, y, 0)
  hull(metal, -1.2, 1.86, .22, 1.38, .1)
  hull(paint, -1.41, 2.69, .4, 2.12, .19)
  hull(trim, -1.596, 2.71, .094, 2.14, .045)
  hull(warm, -1.66, 1.93, .042, .87, .025)
  hull(pane, -2.26, 2.61, 1.61, 2.03, .24)
  hull(metal, -2.95, 2.68, .09, 2.09, .042)
  hull(paint, -3.21, 2.76, .55, 2.17, .2)
  hull(trim, -3.49, 2.53, .17, 1.97, .08)
  hull(metal, -3.58, 1.94, .098, 1.56, .04)
  for (let j = -3; j <= 3; j++) box(group, trim, j*.219, -3.63, 0, .105, .04, 1.27)

  for (const s of [-1, 1]) {
    // Bench backs and handrails sit behind curved, tinted panes.
    hull(trim, -2.8, 1.98, .21, .49, .08).position.z = s*.62
    hull(trim, -2.66, 1.95, .38, .12, .05).position.z = s*.81
    box(group, neon, 0, -1.77, s*.89, 2.3, .082, .056)
    box(group, metal, 0, -2.52, s*.884, 2.21, .051, .05)
    box(group, neon, s*1.194, -1.77, 0, .056, .082, 1.85)
    box(group, metal, s*1.32, -2.26, 0, .065, 1.33, .092)
    box(group, trim, s*1.376, -3.204, 0, .026, .23, 1.45)
    box(group, neon, s*1.396, -3.199, 0, .024, .06, 1.31)
    box(group, trim, 0, -3.204, s*1.085, 2.19, .23, .03)
    for (const i of [-1, 1]) {
      box(group, trim, i*.443, -2.26, s*1.02, .083, 1.37, .084)
      box(group, metal, i*1.209, -2.26, s*.908, .143, 1.43, .143).rotateY(.785)
      box(group, neon, i*.622, -3.199, s*1.107, .815, .066, .016)
      box(group, neon, i*1.056, -3.574, s*.727, .286, .049, .152)
    }
  }
  mergeParts(group)
  return group
}

// Expand only subpixel ropes and reduce their contrast with distance. This
// keeps the grip attached to a continuous line at low render resolutions.
function rope(radius: number) {
  const mat = new T.MeshBasicMaterial({ color: 0x152433 })
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
      float depth=-(modelViewMatrix*vec4(position,1.)).z;
      vec3 transformed=position+normal*max(0.,depth*.00135-${radius});
    `)
  }
  mat.customProgramCacheKey = () => 'rope' + radius
  return mat
}
function fadeSpan(span: T.Group) {
  const opacity = new Map<T.Material, number>()
  const copies = new Map<T.Material, T.Material>()
  span.traverse((o) => {
    if (!(o instanceof T.Mesh || o instanceof T.Sprite)) return
    const source = o.material
    if (!source.depthWrite) o.renderOrder = 1
    if (!copies.has(source)) {
      const m = source.clone()
      m.transparent = true
      m.onBeforeCompile = source.onBeforeCompile
      m.customProgramCacheKey = source.customProgramCacheKey
      opacity.set(m, m.opacity)
      copies.set(source, m)
    }
    o.material = copies.get(source)!
  })
  return (fade: number) => {
    span.visible = fade > 0
    if (span.visible) opacity.forEach((strength, m) => (m.opacity = fade * strength))
  }
}
export function skyway(scene: T.Scene) {
  const group = new T.Group()
  scene.add(group)
  const cyan = cabin(0x00ffed),
    pink = cabin(0xff0876)
  const at = (x: number, i: number) =>
    vec(x, 13.48 - 0.096 * x + 0.00056 * x * x + i * 1.36, -33 - x * 0.435 - i * 11)
  const cabins: { car: T.Group; offset: number; i: number }[] = []
  for (let i = 0; i < 2; i++) {
    const points = Array.from({ length: 31 }, (_, j) => at(-110 + j * 8, i))
    const line = new T.CatmullRomCurve3(points)
    for (const y of [0, 0.39]) {
      const r = y ? .032 : .053
      mesh(group, new T.TubeGeometry(line, 72, r, 6), rope(r), 0, y)
    }
    for (let j = -2; j < 3; j++) {
      const car = ((j + i) % 2 === 0 ? pink : cyan).clone()
      group.add(car)
      cabins.push({ car, offset: j * 38 + (i ? 3 : -18), i })
    }
  }
  // A second, lower span crosses the road itself. Cabins on this span
  // keep their world-space anchors as the player drives under them.
  const crossing = group.clone()
  scene.add(crossing)
  for (const wire of crossing.children) if (wire instanceof T.Mesh) wire.position.z += 37
  const cars = crossing.children.filter((o) => o instanceof T.Group)
  const valleyFade = fadeSpan(group),
    nearFade = fadeSpan(crossing)
  let lastAnchor = -1
  return (p: T.Vector3, heading: number, time: number, distance: number) => {
    const anchor = 420 * Math.floor((distance + 60) / 420) + 163
    const gap = anchor - distance
    const transition = T.MathUtils.smoothstep(gap, -60, -30) * (1 - T.MathUtils.smoothstep(gap, 39, 95))
    nearFade(transition)
    valleyFade(1 - transition)
    if (crossing.visible) {
      if (anchor !== lastAnchor) {
        lastAnchor = anchor
        const f = road(anchor)
        crossing.position.copy(f.at())
        crossing.rotation.y = -f.angle - 0.28
      }
      crossing.position.y = road(anchor).y - 1.25
      cars.forEach((car, i) => {
        const { offset, i: line } = cabins[i]
        const x = T.MathUtils.euclideanModulo(offset + (line ? 1 : -1) * time * 4.47 + 95, 190) - 95
        car.position.copy(at(x, line))
        car.position.z += 37
        car.rotation.y = 0.44
      })
    }
    group.position.copy(p)
    group.rotation.y = -heading + 0.19 * Math.sin(distance * 0.009)
    group.position.y += 1.04 * Math.sin(distance * 0.016)
    for (const { car, offset, i } of cabins) {
      const x = T.MathUtils.euclideanModulo(offset + (i ? -1 : 1) * time * 1.53 + 95, 190) - 95
      car.position.copy(at(x, i))
      car.rotation.y = 0.44
      car.rotation.z = Math.sin(time * 0.89 + offset) * 0.019
    }
  }
}
