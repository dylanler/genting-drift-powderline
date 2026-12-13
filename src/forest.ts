import * as T from 'three'
import { mesh, vec } from './mesh'

const random = (n: number) => T.MathUtils.euclideanModulo(Math.sin(n * 91.254) * 19138.7, 1)

// A tapered branching skeleton with lobed crowns. Each crown has a shaded
// volume and bent sprays of leaves pointing in three different directions.
// In particular none of the geometry turns with the camera in replay.
function tree(variant: number) {
  const vertices: number[] = [], normals: number[] = [], uv: number[] = [], indices: number[] = []
  const add = (p: T.Vector3, normal: T.Vector3, u: number, v: number) => {
    vertices.push(p.x, p.y, p.z)
    normals.push(normal.x, normal.y, normal.z)
    uv.push(u, v)
  }
  const branch = (start: T.Vector3, end: T.Vector3, radius: number) => {
    const base = vertices.length / 3
    const tilt = new T.Quaternion().setFromUnitVectors(vec(0, 1, 0), end.clone().sub(start).normalize())
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * .4
      const n = vec(Math.sin(a), 0, Math.cos(a)).applyQuaternion(tilt)
      add(start.clone().addScaledVector(n, radius), n, 0, -1)
      add(end.clone().addScaledVector(n, radius * .24), n, 0, -1)
      const j = base + 2*i, k = base + 2*((i+1) % 5)
      indices.push(j, k, j+1, j+1, k, k+1)
    }
  }
  const trunk = vec(.035, .85, .026)
  branch(vec(), trunk, .023)
  const clump = new T.IcosahedronGeometry()
  const points = clump.getAttribute('position')
  for (let i = 0; i < 8; i++) {
    const seed = 54 * variant + 11 * i
    const angle = i * 2.4 + variant * .55
    const y = .34 + .074 * i
    const t = i / 7
    const reach = (.21 + .09 * random(seed)) * (1-t*t)
    const p = vec(Math.sin(angle) * reach, y, Math.cos(angle) * reach)
    const width = (.196 + .08 * random(seed+3)) * (1-.28*t)
    const height = .18 + .063 * random(seed+8)
    branch(trunk.clone().multiplyScalar(y - .18), p, .011)
    for (let k = 0; k < points.count; k++) {
      const n = vec().fromBufferAttribute(points,k)
      const offset = vec(n.x*width, n.y*height, n.z*width).multiplyScalar(.79)
      indices.push(vertices.length / 3)
      // Independent triangular patches avoid stretching around the poles.
      add(p.clone().add(offset), n, [1.23,1.77,1.48][k % 3], k % 3 === 2 ? .91 : .43)
    }
    for (let k = 0; k < 3; k++) {
      const a = angle + k * Math.PI / 3
      const right = vec(Math.cos(a), 0, -Math.sin(a))
      const front = vec(Math.sin(a), 0, Math.cos(a))
      const base = vertices.length / 3
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3; col++) {
          const x = col - 1, h = row - 1
          const offset = vec(0, h*height, 0).addScaledVector(right, x*width*1.23)
            .addScaledVector(front, width*(.42 - .59*x*x + .23*h))
          add(p.clone().add(offset), offset.normalize(), col*.5, row*.5)
          if (!row || !col) continue
          const j = base + row*3 + col
          indices.push(j-4, j-3, j, j, j-1, j-4)
        }
      }
    }
  }
  clump.dispose()
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  return geo
}

export function forest(loader: T.TextureLoader, sun: T.IUniform<number>, lamps: T.Vector3[]) {
  const species = [0, 1, 2].map((i) => {
    const leaves = loader.load('/canopy' + i + '.webp')
    leaves.colorSpace = T.SRGBColorSpace
    const material = new T.ShaderMaterial({
      uniforms: { leaves: { value: leaves }, sun, lamp: { value: lamps } },
      side: T.DoubleSide,
      vertexShader: `
        varying vec3 light;
        varying vec2 st;
        uniform vec3 lamp[9];
        uniform float sun;
        void main(){
          mat4 world=modelMatrix;
          #ifdef USE_INSTANCING
            world=world*instanceMatrix;
          #endif
          vec3 p=(world*vec4(position,1.)).xyz;
          vec3 n=normalize(mat3(world)*normal);
          float rim=max(0.,dot(n,vec3(.46,.66,-.59)));
          float top=clamp(position.y*.94+.26*n.y,0.,1.);
          float variation=fract(sin(world[3].x*.82+world[3].z)*17.);
          vec3 sky=mix(vec3(.24,.63,.85),vec3(.63,1.31,1.24),variation);
          light=mix(sky,vec3(1.72,1.21,.76),sun)*(.29+top*.93+rim*rim*1.5);
          // Warm light just reaches the roadside branches. Occlusion
          // increases towards the ground and the interior of each crown.
          for(int j=0;j<9;j++){
            vec3 L=lamp[j]-p;
            float d2=dot(L,L);
            if(d2<360.) light+=vec3(3.8,1.4,.39)*(.36+max(0.,dot(n,normalize(L))))
              *pow(1.-d2/360.,2.)/(1.+d2*.026);
          }
          if(uv.x>1.1) light*=.65;
          st=uv;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
      fragmentShader: `
        uniform sampler2D leaves;
        varying vec2 st;
        varying vec3 light;
        void main(){
          vec4 leaf=texture2D(leaves,vec2(st.x>1.1?st.x-1.:st.x,st.y));
          if(st.y<-.5) leaf.rgb=vec3(.023,.016,.014);
          else if(st.x<1.1 && leaf.a<.39) discard;
          gl_FragColor=vec4(leaf.rgb*light,1.);
        }`,
    })
    return { geo: tree(i), material }
  })
  return (group: T.Group, seed: number, root: T.Vector3, h: number) => {
    const { geo, material } = species[Math.floor(random(seed + 3) * 3)]
    const o = mesh(group, geo, material)
    o.scale.set(h * (.61 + random(seed + 5) * .33), h, h * .75)
    o.position.copy(root)
    o.rotation.y = random(seed + 1) * 6.28
  }
}
