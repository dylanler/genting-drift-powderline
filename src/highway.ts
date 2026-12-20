import * as T from 'three'
import { forest } from './forest'
import { batchProps, basic, box, clamp, glow, mesh, rod, tex, vec } from './mesh'
import { Drive, road, curve } from './route'
import { bankEdge, halfZone, raiseEdge, type Gate } from './lines'

export const scenery = new T.LoadingManager()
export const textureLoader = new T.TextureLoader(scenery)
export const surface = textureLoader.load('/surface.png')
surface.wrapS = surface.wrapT = T.RepeatWrapping
surface.anisotropy = 4
export const climate = {
  sun: { value: 0 },
  rain: { value: 0 },
  dusk: { value: 0 },
  time: { value: 0 },
  noiseTex: { value: surface },
}
export const lamps = Array.from({ length: 9 }, () => vec())
export const roadParams = {
  ...climate,
  car: { value: new T.Vector4() },
  lamp: { value: lamps },
  brake: { value: 0 },
  flash: { value: 0 },
  zones: { value: [vec(), vec()] },
}
const highwayMaterial = new T.ShaderMaterial({
  uniforms: roadParams,
  side: T.DoubleSide,
  vertexShader: `
    varying vec3 P;
    varying vec2 st;
    void main(){
      st=uv;P=position;
      gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
    }`,
  fragmentShader: `
    varying vec2 st;
    varying vec3 P;
    uniform sampler2D noiseTex;
    uniform vec4 car;
    uniform vec3 lamp[9];
    uniform vec3 zones[2];
    uniform float brake,flash,sun,dusk,time,rain;
    float sq(float a){return a*a;}
    float band(float a,float w){float f=max(.001,fwidth(a)*.6);return 1.-smoothstep(w-f,w+f,abs(a));}
    float glare(vec3 L,vec2 R,float gloss){
      vec2 D=L.xz-P.xz;
      float a=dot(D,R)/max(length(D),.001);
      return exp(-max(0.,1.-a)*gloss);
    }
    void main(){
      float d=distance(cameraPosition,P);
      vec2 uv=st;
      float side=abs(st.x);
      vec3 bits=texture2D(noiseTex,uv*.38).rgb;
      vec3 t=texture2D(noiseTex,uv*.062).rgb-.5;
      vec3 cut=texture2D(noiseTex,uv*vec2(.37,.027)).rgb-.5;
      float puddle=smoothstep(.03,.19,t.g+cut.b*.33+rain*.27);
      float rough=(bits.r-.5)*1.1+(bits.b-.5)*.27;
      float noise=rough*(.98-.64*puddle)+t.r*.19+cut.b*.13;
      float dash=band(mod(st.y,8.)-4.,1.75)*band(st.x,.089);
      float shoulder=band(side-5.45,.079);
      float marks=clamp((dash+shoulder)*(.88+bits.r*.34-t.b*.3),0.,1.);
      float yellow=band(side-5.88,.048)+band(side-6.05,.048);
      vec3 base=mix(vec3(.012,.025,.042),vec3(.28,.38,.46),marks);
      base=mix(base,vec3(.56,.28,.046),yellow);
      base*=.7+rough*.65+cut.b*.27+t.g*.46;
      vec3 viewVec=cameraPosition-P;
      vec3 V=viewVec/max(.0001,length(viewVec));
      vec2 rxz=-V.xz;
      vec2 R=rxz/max(.0001,length(rxz));
      R=normalize(R+vec2(-R.y,R.x)*noise*.46);
      float gloss=mix(120.,610.,puddle);
      float skyshine=.014+pow(1.-max(.0,V.y),3.)*(.063+puddle*.064+noise*.14);
      skyshine*=.55+cut.g*.54+noise*.83;
      vec3 skyTint=mix(mix(vec3(.08,.36,.63),vec3(1.,.69,.34),sun),vec3(.88,.24,.46),dusk);
      vec3 col=base*(.72+sun*1.4+dusk*.28)+skyshine*skyTint;
      // Street lights mirrored in the high frequency normal field of the road.
      for(int i=0;i<9;i++){
        vec3 L=lamp[i];
        vec2 delta=(L-P).xz;
        float len=length(delta);
        float pool=1./(1.+dot(delta,delta)*.063);
        float fall=1./(1.+sq(len*.049));
        float spec=glare(L,R,gloss);
        float streak=glare(L,R,33.);
        vec3 sodium=vec3(1.,.275,.044);
        col+=base*sodium*pool*5.9;
        col+=sodium*(spec*(.22+.73*puddle+noise*.39)+streak*.078)*fall;
      }
      // Project headlight beams, body contact shadow and underbody LED reflections.
      vec2 dir=vec2(sin(car.z),-cos(car.z));
      vec2 delta=P.xz-car.xy;
      vec2 q=vec2(dot(delta,vec2(-dir.y,dir.x)),dot(delta,dir));
      float ax=abs(q.x);
      vec2 b=max(abs(q)-vec2(.849,1.64),0.);
      col*=1.-.91*exp(-dot(b,b)*3.2);
      float beamMul=1.+flash*1.85;
      float cone=(1.-smoothstep(.24,.96+flash*.35,abs(ax-.68)/max(.01,q.y-1.3)))*smoothstep(1.48,2.6,q.y);
      col+=vec3(.75,.302,.051)*cone*beamMul*(.19+base*3.+.16*noise)/(1.+.025*sq(q.y-4.7));
      col+=vec3(.25,.41,.49)*cone*beamMul*base*6.*exp(-sq((q.y-(10.+flash*7.))*.088));
      float bounce=exp(-length((abs(q)-vec2(.74,.47))*vec2(3.,.95)));
      col+=vec3(.001,.58,.65)*bounce*.87;
      col+=vec3(1.,.001,.27)*exp(-length(vec2(q.x*1.2,(q.y+2.16)*4.)))*.79;
      vec2 smear=q+vec2(noise*.39,0.);
      for(int i=0;i<2;i++){
        float s=i==0?-1.:1.;
        float k=sq((smear.x-.71*s)/(1.+.194*abs(q.y)));
        float tail=exp(-k*24.)*smoothstep(1.6,2.31,-q.y)*exp(-abs(q.y+2.2)*.33);
        col+=vec3(1.,.003,.023)*tail*(.64+brake+noise*.77);
        float led=exp(-sq(smear.x-s*1.1)*15.)*exp(-sq((q.y+1.)*.41));
        col+=vec3(0.,.36,.42)*led*(.76+noise);
      }
      // Dark contact patches anchor the wheels against the bounced light.
      vec2 chassis=max(abs(q)-vec2(.82,1.86),0.);
      col*=1.-.985*exp(-dot(chassis,chassis)*10.5);
      vec2 tyre=abs(vec2(ax-.846,abs(q.y)-1.315));
      vec2 footprint=max(vec2(0.),tyre-vec2(.115,.135));
      col*=1.-.995*exp(-sq(footprint.x*7.7)-sq(footprint.y*4.7));
      col*=1.-.81*exp(-sq(tyre.x*2.85)-sq(tyre.y*1.92));
      float strip=band(side-6.37,.3);
      col=mix(col,base*1.64,strip);
      float grit=texture2D(noiseTex,uv*.89).r-.5;
      col*=max(.23,.92+noise*.91+grit*.52);
      col*=1.-.38*smoothstep(5.6,6.5,side);
      // Reflective timing strips follow the road UVs, including on hairpins.
      // A solid mint perimeter and a hatched amber one match the scoring bounds.
      for(int i=0;i<2;i++){
        vec3 zone=zones[i];
        float along=st.y-zone.x;
        if(zone.z<=0. || abs(along)>18.) continue;
        bool inside=st.x*zone.y>0.;
        float edge=inside?${bankEdge}:${raiseEdge};
        float width=5.28-edge;
        float x=side-edge;
        vec3 tint=inside?vec3(.018,1.,.77):vec3(1.,.36,.028);
        float boxMask=band(x-width*.5,width*.5)*band(along,${halfZone}.);
        float line=band(abs(x-width*.5)-width*.5,.066)*band(along,${halfZone}.);
        float threshold=band(abs(along)-${halfZone}.,.18)*band(x-width*.5,width*.5);
        float hatching=band(mod(along+x*.83,1.5)-.75,.26);
        float wave=pow(.5+.5*cos(along*1.15-time*5.),4.);
        float chevron=band(mod(along+abs(x-width*.5)*.93+2.,5.)-2.5,.27);
        float ink=line+threshold+boxMask*(.045+.34*chevron+wave*.12);
        if(!inside) ink+=boxMask*hatching*.19;
        float spill=exp(-abs(side-5.68+noise*.32)*2.3-abs(along)*.21);
        col+=tint*zone.z*(ink*(1.04+grit*.63)+spill*(.48+puddle+noise)*1.6);
      }
      gl_FragColor=vec4(col,1.);
    }`,
})
function ribbon(parent: T.Group, start: number, count: number, profile: number[][], mat: T.Material) {
  const pos = [],
    uv = [],
    index = []
  for (let j = 0; j <= count; j++) {
    const d = start + j * 1.5
    const frame = road(d)
    for (let i = 0; i < profile.length; i++) {
      const [x, y] = profile[i]
      const p = frame.at(x, y)
      pos.push(p.x, p.y, p.z)
      uv.push(x, d)
      const k = j * profile.length + i
      const prev = k - profile.length
      if (j && i) index.push(prev - 1, prev, k, prev - 1, k, k - 1)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(index)
  geo.computeVertexNormals()
  mesh(parent, geo, mat).userData.section = true
}

const embankment = basic(0x091922)
const rail = new T.MeshStandardMaterial({
  color: 0x92a6b1,
  side: T.DoubleSide,
  roughness: 0.37,
  metalness: 0.38,
})
const dark = basic(0x162536)
const concrete = basic(0x283344)
const orange = basic(0xff7308, 2.1)
const white = basic(0xffe4b9, 3)
const hot = basic(0xffcf83, 22)
const post = new T.MeshStandardMaterial({ color: 0x45505a, roughness: 0.36, metalness: 0.45 })
const chevron = new T.MeshBasicMaterial({
  map: tex(128, 128, (p) => {
    p.fillStyle = '#181410'
    p.fillRect(0, 0, 128, 128)
    p.fillStyle = '#ffb600'
    p.fillRect(3, 3, 122, 122)
    p.fillStyle = '#171414'
    p.beginPath()
    ;[
      [14, 3],
      [58, 3],
      [116, 64],
      [58, 125],
      [14, 125],
      [72, 64],
    ].forEach(([x, y]) => p.lineTo(x, y))
    p.fill()
  }),
})
const plant = forest(textureLoader, climate.sun, lamps)
const guide = new T.MeshBasicMaterial({
  map: tex(768, 352, (p) => {
    p.fillStyle = '#09604f'
    p.fillRect(0, 0, 768, 352)
    p.strokeStyle = '#e9f5f4'
    p.lineWidth = 8
    p.beginPath()
    p.roundRect(9, 9, 750, 334, 16)
    p.stroke()
    p.fillStyle = '#fff'
    p.lineWidth = 14
    p.beginPath()
    p.moveTo(90, 235)
    p.lineTo(90, 107)
    p.moveTo(48, 151)
    p.lineTo(90, 107)
    p.lineTo(132, 151)
    p.stroke()
    p.font = 'bold 66px Arial'
    p.fillText('Genting Highlands', 165, 126, 563)
    p.font = 'bold 54px Arial'
    p.fillText('Awana', 165, 202)
    p.fillText('Chin Swee', 165, 275)
    p.fillStyle = '#ffba00'
    p.beginPath()
    p.roundRect(550, 215, 172, 72, 10)
    p.fill()
    p.fillStyle = '#221b1b'
    p.font = 'bold 46px Arial'
    p.fillText('B66', 590, 268)
  }),
})
const lampModel = new T.Group()
rod(lampModel, post, vec(0, 0, 0), vec(0, 7, 0), 0.075)
rod(lampModel, post, vec(0, 6.98, 0), vec(0.46, 7.54, 0), 0.07)
rod(lampModel, post, vec(0.42, 7.5, 0), vec(1.69, 7.78, 0), 0.063)
box(lampModel, post, 1.93, 7.74, 0, 0.98, 0.155, 0.396)
box(lampModel, hot, 1.93, 7.642, 0, 0.87, 0.07, 0.364)
box(lampModel, post, 0, 0.55, 0, 0.24, 1.1, 0.24)
for (let k = 0; k < 4; k++)
  box(lampModel, k % 2 ? orange : dark, 0, 0.93 + 0.13 * k, 0, 0.251, 0.127, 0.251)
const spacing = 26
const station = (i: number) => i * spacing + 30
const lampSide = (i: number) => (i % 2 === 0 ? 1 : -1)
const lampNear = (d: number) => {
  const i = Math.round((d - 30) / spacing)
  return road(station(i)).at(lampSide(i) * 4.8, 7.62)
}
const plane = new T.PlaneGeometry()
const steelPost = new T.BoxGeometry(0.132, 0.86, 0.145)
const eye = new T.BoxGeometry(0.123, 0.119, 0.052)
const refl = new T.BoxGeometry(0.094, 0.012, 0.153)
const rand = (i: number) => T.MathUtils.euclideanModulo(Math.sin(i * 91.254) * 19138.7, 1)
// Segmented road meshes are recycled outside the fog distance.
function chunk(n: number) {
  const g = new T.Group()
  const start = n * 48
  ribbon(
    g,
    start,
    32,
    [
      [-6.69, 0],
      [6.69, 0],
    ],
    highwayMaterial,
  )
  for (const s of [-1, 1]) {
    ribbon(
      g,
      start,
      32,
      [
        [6.14 * s, 0.008],
        [6.17 * s, 0.124],
        [6.84 * s, 0.124],
        [6.84 * s, -0.63],
      ],
      concrete,
    )
    ribbon(
      g,
      start,
      32,
      [
        [6.29 * s, 0.44],
        [6.209 * s, 0.52],
        [6.29 * s, 0.61],
        [6.209 * s, 0.714],
        [6.29 * s, 0.803],
        [6.34 * s, 0.8],
      ],
      rail,
    )
    ribbon(
      g,
      start,
      32,
      [
        [6.237 * s, 0.515],
        [6.237 * s, 0.557],
      ],
      dark,
    )
    ribbon(
      g,
      start,
      32,
      [
        [6.66 * s, -0.12],
        [11 * s, -1.62],
        [22 * s, -6.7],
        [36 * s, -19],
      ],
      embankment,
    )
    const seed = n * 15 + s * 723
    for (let j = 0; j < 12; j++) {
      const d = start + j * 4
      const f = road(d)
      mesh(g, steelPost, post).position.copy(f.at(s * 6.38, 0.515))
      const e = mesh(g, eye, j % 2 ? white : orange)
      e.position.copy(f.at(s * 6.235, 0.837))
      e.rotation.y = -f.angle
      if (j % 2 === 0) mesh(g, refl, white).position.copy(f.at(5.65 * s, 0.015))
      if (j % 4 === 1 && curve(d) * s < -0.006) {
        const o = mesh(g, plane, chevron)
        o.position.copy(f.at(6.56 * s, 1.362))
        o.rotation.y = -f.angle - 0.23 * s
        o.scale.set(-s * 0.79, 0.79, 1)
        box(g, post, 0, 0, 0, 0.089, 1.07, 0.089).position.copy(f.at(6.74 * s, 0.46))
      }
      const k = seed + j * 53
      const density = Math.sin(d * .012 + .4) * s
      const tall = density > .62 || (d > 250 && density > -.1)
      const h = (tall ? 7.8 : 3.4) + rand(k) * (tall ? 7.4 : 2.8)
      // Ferns, roadside trees and a second ridge downslope leave intermittent
      // gaps for the valley and a lower tree line under the temple.
      plant(g, k, f.at((9.1 + rand(k + 8) * 2) * s, -1.73), 2.4 + 2.1 * rand(k + 21))
      if (rand(k + 19) > .13)
        plant(g, k + 117, f.at((10.2 + h * .34 + rand(k + 27) * 3) * s, -3.7), h)
      if (!(j % 2))
        plant(g, k + 231, f.at((20 + rand(k + 42) * 9) * s, -8.7), h * (1 + rand(k + 51) * .35))
    }
  }
  for (let i = Math.ceil((start - 30) / spacing); station(i) < start + 48; i++) {
    const s = lampSide(i),
      f = road(station(i))
    const light = lampModel.clone()
    light.scale.x = -s
    light.position.copy(f.at(6.74 * s))
    light.rotation.y = -f.angle
    g.add(light)
  }
  if (n % 6 === 1) {
    const f = road(start + 8)
    const sign = new T.Group()
    for (const x of [-1.48, 1.48]) box(sign, post, x, 1.644, 0, 0.097, 3.28, 0.097)
    mesh(sign, plane, guide, 0, 2.71, 0.084).scale.set(4.49, 2.057, 1)
    sign.position.copy(f.at(8.72))
    sign.rotation.y = -f.angle - 0.23
    g.add(sign)
  }
  batchProps(g)
  g.traverse((o) => {
    o.updateMatrix()
    o.matrixAutoUpdate = false
  })
  return g
}
// A hollow diamond and twin chevrons stay legible before the words resolve.
function beacon(inside: boolean) {
  const diamond = (r: number) => [
    new T.Vector2(0, r), new T.Vector2(r, 0), new T.Vector2(0, -r), new T.Vector2(-r, 0),
  ]
  if (inside) {
    const shape = new T.Shape(diamond(.67))
    shape.holes.push(new T.Path(diamond(.32)))
    return new T.ShapeGeometry(shape)
  }
  const arrows = [-.24, .24].map(y => new T.Shape([
    new T.Vector2(-.59, y - .32), new T.Vector2(0, y + .02), new T.Vector2(.59, y - .32),
    new T.Vector2(.59, y), new T.Vector2(0, y + .34), new T.Vector2(-.59, y),
  ]))
  return new T.ShapeGeometry(arrows)
}

// Two reusable pairs of marshal boards. Keep the exiting pair in the orbit
// camera while the next one comes out of the fog.
function board(inside: boolean) {
  const g = new T.Group()
  const color = inside ? '#38ffdb' : '#ffac31'
  const neon = basic(color, 5)
  box(g, dark, 0, 1.85, 0, .21, 3.7, .2)
  box(g, neon, 0, 1.73, .11, .108, 3.4, .06)
  const face = tex(512, 256, (ctx) => {
    ctx.fillStyle = '#061521'
    ctx.fillRect(0, 0, 512, 256)
    ctx.strokeStyle = color
    ctx.lineWidth = 11
    ctx.strokeRect(6, 6, 500, 244)
    ctx.fillStyle = color
    ctx.textAlign = 'center'
    ctx.font = 'italic 900 129px sans-serif'
    ctx.fillText(inside ? 'BANK' : 'RAISE', 248, 148, 445)
    ctx.font = 'bold 47px sans-serif'
    ctx.fillText(inside ? 'DALAM' : 'LUAR', 256, 217)
    for (const x of [25, 345]) {
      ctx.save()
      ctx.translate(x, 180)
      ctx.transform(1, 0, -.38, 1, 16, 0)
      if (inside) ctx.fillRect(0, 0, 127, 31)
      else for (let i = 0; i < 4; i++) ctx.fillRect(i * 34, 0, 22, 31)
      ctx.restore()
    }
  })
  const sign = new T.MeshBasicMaterial({ map: face, side: T.DoubleSide })
  mesh(g, plane, sign, 0, 3.46, .165).scale.set(2.88, 1.44, 1)
  mesh(g, beacon(inside), basic(color, 2.7), 0, 5.05, .165)
  glow(g, color, 0, 1.52, .23, 2.3, 4.8, .74)
  return g
}

function marshalPosts(scene: T.Scene) {
  const bank = board(true), raise = board(false)
  return roadParams.zones.value.map((zone, index) => {
    const pair = new T.Group()
    const inner = bank.clone(), outer = raise.clone()
    pair.add(inner, outer)
    const fading: { material: T.Material; opacity: number }[] = []
    if (index === 0) pair.traverse(node => {
      if (!(node instanceof T.Mesh || node instanceof T.Sprite)) return
      const material = node.material = node.material.clone()
      material.transparent = true
      material.depthWrite = false
      fading.push({ material, opacity: material.opacity })
    })
    scene.add(pair)
    let placed: Gate | undefined
    return (gate: Gate | undefined, d: number) => {
      pair.visible = !!gate && gate.at - d < 143 && gate.at - d > -32
      zone.z = 0
      if (!pair.visible || !gate) return
      if (gate !== placed) {
        const f = road(gate.at)
        for (const [post, side] of [[inner, gate.inside], [outer, -gate.inside]] as const) {
          post.position.copy(f.at(side * 6.04))
          post.rotation.y = -f.angle - .26 * side
        }
        placed = gate
      }
      if (index === 0) {
        const fade = .32 * clamp((gate.at - d + 9) / 13)
        pair.visible = fade > 0
        for (const f of fading) f.material.opacity = f.opacity * fade
        zone.set(gate.at, gate.inside, fade * .4)
      } else {
        zone.set(gate.at, gate.inside, clamp((138 - gate.at + d) / 42))
      }
    }
  })
}

export function highway(scene: T.Scene) {
  const [exit, entry] = marshalPosts(scene)
  const localLights = [-1, 0, 1].map(() => {
    const source = new T.PointLight(0xffaa66, 116, 32, 2)
    scene.add(source)
    return source
  })
  const chunks = new Map<number, T.Group>()
  let last = -99
  return (state: Drive, position: T.Vector3, angle: number) => {
    exit(state.auto ? undefined : state.lines.gates[state.lines.index - 1], state.distance)
    entry(state.auto ? undefined : state.lines.next, state.distance)
    const current = Math.floor(state.distance / 48)
    if (current !== last) {
      last = current
      for (const [k, g] of chunks) {
        if (k < current - 3 || k > current + 5) {
          for (const o of g.children) {
            if (o instanceof T.InstancedMesh) o.dispose()
            else if (o instanceof T.Mesh && o.userData.section) o.geometry.dispose()
          }
          scene.remove(g)
          chunks.delete(k)
        }
      }
      for (let k = current - 3; k <= current + 5; k++)
        if (!chunks.has(k)) {
          const g = chunk(k)
          scene.add(g)
          chunks.set(k, g)
        }
    }
    const i = Math.round((state.distance - 30) / spacing)
    lamps.forEach((p, j) => p.copy(lampNear(station(i + j - 3))))
    localLights.forEach((light, j) => light.position.copy(lamps[j + 2]))
    roadParams.car.value.set(position.x, position.z, angle + state.slip, state.speed)
    roadParams.brake.value = state.braking ? 1 : 0
  }
}
