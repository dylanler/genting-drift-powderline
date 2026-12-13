import * as T from 'three'
import { climate } from './highway'
import { Drive } from './route'
import { mesh, vec, clamp } from './mesh'

// Rear LEDs leave a short, shutter-length trace along their actual path.
function lightTrail(scene: T.Scene) {
  const points: { p: T.Vector3; at: number; power: number }[] = []
  const geometry = new T.BufferGeometry()
  const pos = new T.BufferAttribute(new Float32Array(32 * 6), 3).setUsage(T.DynamicDrawUsage)
  const uvw = new T.BufferAttribute(new Float32Array(32 * 6), 3).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position', pos)
  geometry.setAttribute('info', uvw)
  const idx: number[] = []
  for (let j = 2; j < 64; j += 2) idx.push(j - 2, j - 1, j, j, j - 1, j + 1)
  geometry.setIndex(idx)
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
      attribute vec3 info;
      varying vec3 st;
      void main(){
        st=info;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 st;
      void main(){
        float alpha=st.z*(1.-st.y)*(1.-st.y);
        float r=abs(st.x-.5)*2.;
        gl_FragColor=vec4(1.,.002,.023,alpha*(exp(-r*r*50.)+.32*(1.-r)));
      }`,
  })
  const m = mesh(scene, geometry, mat)
  m.frustumCulled = false
  m.renderOrder = 3
  return (p: T.Vector3, time: number, power: number) => {
    if (points.length && (points[0].at > time || time-points[0].at > .1)) points.length = 0
    if (!points.length || time !== points[0].at) points.unshift({ p, at: time, power })
    if (points.length > 32) points.pop()
    let active = 0
    for (const e of points) {
      const t = clamp((time - e.at) / .095)
      const i = active * 2
      pos.setXYZ(i, e.p.x, e.p.y - .059, e.p.z)
      pos.setXYZ(i + 1, e.p.x, e.p.y + .129, e.p.z)
      uvw.setXYZ(i, 0, t, e.power)
      uvw.setXYZ(i + 1, 1, t, e.power)
      active++
      if (t >= 1) break
    }
    geometry.setDrawRange(0, Math.max(0, (active - 1) * 6))
    uvw.needsUpdate = pos.needsUpdate = true
  }
}

// Emit by distance rather than frame count. The world-space particles
// continue to expand and drift after the car has straightened up.
function spray(scene: T.Scene) {
  const capacity = 128
  const geometry = new T.InstancedBufferGeometry()
  const plane = new T.PlaneGeometry(1, 1)
  geometry.index = plane.index
  geometry.setAttribute('position', plane.getAttribute('position'))
  const attribute = (name: string) => {
    const a = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
    geometry.setAttribute(name, a.setUsage(T.DynamicDrawUsage))
    return a
  }
  const origin = attribute('origin')
  const velocity = attribute('velocity')
  geometry.instanceCount = 0
  const material = new T.ShaderMaterial({
    uniforms: climate,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec4 origin,velocity;
      uniform float time;
      varying vec2 local;
      varying vec3 puff;
      void main(){
        float age=time-origin.w;
        float seed=fract(origin.w*17.81);
        float life=age/(.63+.39*seed);
        vec3 center=origin.xyz+velocity.xyz*age;
        vec4 eye=viewMatrix*vec4(center,1.);
        float fade=smoothstep(.9,3.2,-eye.z)*(1.-smoothstep(.04,1.,life));
        float size=(.44+2.96*life)*(.8+.48*seed);
        eye.xy+=position.xy*size*vec2(1.28,.85);
        local=position.xy;
        puff=vec3(life,seed,fade*velocity.w);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: `
      uniform sampler2D noiseTex;
      varying vec2 local;
      varying vec3 puff;
      void main(){
        vec2 uv=local*.27+vec2(puff.y,puff.x*.063);
        float n=texture2D(noiseTex,uv).g*.7+texture2D(noiseTex,uv*2.9).b*.3;
        float mask=1.-smoothstep(.08,.48,length(local)+(n-.5)*.24);
        vec3 color=mix(vec3(.62,.21,.32),vec3(.33,.55,.66),smoothstep(0.,.32,puff.x));
        gl_FragColor=vec4(color,mask*puff.z*(.28+n));
      }`,
  })
  const m = mesh(scene, geometry, material)
  m.frustumCulled = false
  m.renderOrder = 2
  let cursor = 0, lastEmission = -1
  return {
    update(time: number) {
      if (time < lastEmission || time - lastEmission > 1.1) {
        geometry.instanceCount = cursor = 0
      }
      m.visible = geometry.instanceCount > 0
    },
    emit(from: T.Vector3, to: T.Vector3, time: number, back: number, side: T.Vector3, power: number) {
      if (power <= .001) return
      const random = () => Math.random() - .5
      const drift = side.clone().multiplyScalar(.87 + random() * 2.9)
      const p = from.clone().lerp(to, 1 - back)
      origin.setXYZW(cursor, p.x, p.y, p.z, time)
      velocity.setXYZW(cursor, drift.x + random(), .9 + random(), drift.z + random(), power)
      lastEmission = time
      cursor = (cursor + 1) % capacity
      geometry.instanceCount = Math.min(geometry.instanceCount + 1, capacity)
      origin.needsUpdate = velocity.needsUpdate = true
    }
  }
}

export function tyreWake(scene: T.Scene, car: T.Group) {
  const streams = [-1, 1].map((sign) => ({ sign, last: vec(), light: lightTrail(scene) }))
  const mist = spray(scene)
  let distance = 0, time = -1, carry = 0
  return (d: Drive) => {
    car.updateMatrixWorld()
    const dt = d.elapsed - time
    const reset = dt < 0 || dt > .1
    const travelled = reset ? 0 : d.distance - distance
    const step = .46
    const power = (.123 * d.drift + .038 * climate.rain.value + .006) * clamp(d.speed / 18)
    mist.update(d.elapsed)
    if (reset) carry = 0
    for (const { last, light, sign } of streams) {
      const contact = car.localToWorld(vec(sign * .89, .109, 1.46))
      const side = vec(sign, 0, 0).applyQuaternion(car.quaternion)
      for (let i = step - carry; i <= travelled; i += step) {
        const back = 1 - i / travelled
        mist.emit(last, contact, d.elapsed - dt * back, back, side, power)
      }
      last.copy(contact)
      light(
        car.localToWorld(vec(sign * .692, .784, 2.164)), d.elapsed,
        clamp(d.speed * .06) * (.035 + d.drift * .38 + (d.braking ? .36 : 0)),
      )
    }
    carry = (carry + travelled) % step
    time = d.elapsed
    distance = d.distance
  }
}
