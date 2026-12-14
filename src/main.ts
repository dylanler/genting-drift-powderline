import { tyreWake } from './wake'
import { hud } from './hud'
import { Soundtrack } from './sound'
import * as T from 'three'
import { Drive, road, curve } from './route'
import { vec, clamp, ease } from './mesh'
import { buildCar } from './car'
import { highway, climate, scenery as assets } from './highway'
import { mountains, film } from './atmosphere'
import { skyway } from './cable'
import { fieldOfView, frameSky, lineView } from './framing'

const canvas = document.querySelector<HTMLCanvasElement>('#game')!
const pass = document.querySelector<HTMLElement>('#pass')!
const retry = pass.querySelector('a')!
const message = pass.querySelector('span')!
function showRetry() {
  retry.hidden = false
}
let retryTimer = window.setTimeout(showRetry, 9000)
function createRenderer() {
  try {
    return new T.WebGLRenderer({ canvas, powerPreference: 'high-performance' })
  } catch (error) {
    message.textContent = 'WebGL 2 unavailable.'
    showRetry()
    throw error
  }
}
const renderer = createRenderer()
const scene = new T.Scene()
const cam = new T.PerspectiveCamera(52, 1, 0.08, 560)
const sky = mountains(scene, cam, renderer)
const roadView = highway(scene)
const gondolas = skyway(scene)
const car = buildCar()
scene.add(car.group)
const wake = tyreWake(scene, car.group)
const fill = new T.HemisphereLight(0xaddfff, 0x43516d, 1.65)
scene.add(fill)
const moon = new T.DirectionalLight(0x9bdcff, 1.24)
moon.position.set(0, 5, -5)
scene.add(moon)
const post = film(renderer, cam, scene)
const drive = new Drive()
const sound = new Soundtrack()
const ui = hud(drive, sound)
// Keep the HUD at native resolution and adjust only the HDR buffers after
// sustained frame drops. Limit the upper end to one 4K frame per pass.
let quality = 1,
  slowFrames = 0,
  fastFrames = 0
let needDraw = true, lensSpeed = drive.speed, chaseLead = 1, lift = 0
let loaded = false, pendingFrame = 0
function size() {
  needDraw = true
  const w = innerWidth,
    h = innerHeight
  cam.aspect = w / h
  const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(8294400 / (w * h)))
  post.size(w, h, ratio * quality)
}
// Resize the backing store in the same frame as the draw, including on rotation.
window.addEventListener('resize', () => { needDraw = true })
let last = performance.now()
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
document.addEventListener('visibilitychange', () => { last = performance.now() })
function frame(ms: number) {
  if (renderer.getContext().isContextLost()) return
  const dt = clamp((ms - last) * 0.001, 0, 0.08)
  last = ms
  if (needDraw) size()
  if (drive.paused && !needDraw) {
    sound.update(drive, climate.rain.value)
    pendingFrame = requestAnimationFrame(frame)
    return
  }
  if (!drive.paused) {
    slowFrames = dt > 0.036 ? slowFrames + 1 : Math.max(0, slowFrames - 1)
    fastFrames = dt < 0.019 ? fastFrames + 1 : 0
    if (slowFrames >= 36 && quality > 0.68) {
      quality = Math.max(0.68, quality - 0.16)
      slowFrames = 0
      size()
    } else if (fastFrames >= 240 && quality < 1) {
      quality = Math.min(1, quality + 0.16)
      fastFrames = 0
      size()
    }
  }
  const { camera, weather } = ui
  climate.sun.value = ease(climate.sun.value, Number(weather === 2), 3, dt)
  climate.rain.value = ease(climate.rain.value, Number(weather === 1), 3, dt)
  const steps = Math.max(1, Math.ceil(dt * 90))
  for (let i = 0; i < steps; i++) drive.tick(dt / steps, climate.rain.value)
  ui.update()
  sound.update(drive, climate.rain.value)
  const d = drive.distance,
    t = drive.elapsed
  climate.time.value = t
  const f = road(d)
  const p = f.at(drive.offset)
  car.group.position.copy(p)
  car.update(drive, f.angle)
  const sun = climate.sun.value
  fill.color.setRGB(.4 + .75 * sun, .74 + .12 * sun, 1 - .32 * sun)
  moon.color.setRGB(.33 + .85 * sun, .73 + .06 * sun, 1 - .5 * sun)
  roadView(drive, p, f.angle)
  wake(drive)
  let scenery = road(d - 21).angle - 0.049 + Math.sin(d * 0.008) * 0.124
  lensSpeed = ease(lensSpeed, drive.speed, 4, dt)
  const call = drive.lines.call
  const clean = call && call.kind !== 'hit' && call.kind !== 'miss'
  const phase = clean ? clamp((t - call.time) / .61) : 0
  const punch = reducedMotion.matches ? 0 : Math.sin(Math.PI * phase) * (1 - phase) * 1.6
  const line = reducedMotion.matches ? .75 : lineView(drive.lines, d)
  lift = ease(lift, drive.auto ? 0 : line, 8, dt)
  cam.fov = fieldOfView(lensSpeed, cam.aspect) + punch * 3.6 + (camera === 0 ? lift * 3 : 0)
  cam.updateProjectionMatrix()
  const bend = clamp(curve(d) * 21, -0.17, 0.17)
  chaseLead = ease(chaseLead, drive.auto ? 1 : .35, 5, dt)
  let angle = f.angle - bend * chaseLead
  let radius = cam.aspect < 1 ? 8.24 : 7.31,
    height = 1.72,
    pitch = 0.057
  if (camera === 0 && cam.aspect < .62 && !drive.auto) {
    radius += Math.abs(drive.slip) * 1.35
    pitch -= .069 * clamp((760 - innerHeight) / 180)
  }
  if (camera === 1) {
    angle = f.angle + drive.slip
    height = 0.86
    radius = -2.18
    pitch = 0.028
  }
  if (camera === 2) {
    angle = f.angle + 0.55 * Math.sin(t * 0.41) - 0.31
    radius = 12
    height = 6 + Math.sin(t * 0.84)
    pitch = -0.31
  }
  if (camera === 3) {
    angle = f.angle + 0.57 * t - 0.49
    radius = 5.81
    height = 1.5 + Math.sin(t * 0.53) * 0.68
    pitch = 0.064 + (1.56 - height) * 0.142
  }
  // Frame the mountain before the chase lift so the skyline doesn't
  // stretch and shrink as the camera looks down into each clipping zone.
  const framing = frameSky(cam.aspect, cam.fov, innerHeight, scenery - angle, pitch)
  if (camera === 0) {
    radius += lift * 1.15
    height += lift * 1.4
    pitch -= lift * .153
  }
  cam.position
    .copy(p)
    .add(vec(-Math.sin(angle) * radius, height - 0.064 * radius, Math.cos(angle) * radius))
  cam.position.y += drive.hit * 0.057 * Math.sin(t * 49)
  cam.rotation.set(pitch, -angle, drive.steer * -0.008, 'YXZ')
  if (camera < 2) {
    scenery = angle + framing.yaw
    ui.avoidSpire(framing.spireX)
  }
  gondolas(f.at(), scenery, t, d)
  sky(scenery, camera < 2 ? framing.verticalScale : 1)
  post.draw(scenery, drive.hit, call?.kind === 'raise' ? -punch : punch)
  if (!pass.hidden && !renderer.getContext().isContextLost()) {
    clearTimeout(retryTimer)
    pass.hidden = true
    ui.setRecovering(false)
  }
  needDraw = false
  pendingFrame = requestAnimationFrame(frame)
}

function begin() {
  if (!loaded || renderer.getContext().isContextLost()) return
  needDraw = true
  last = performance.now()
  pendingFrame = requestAnimationFrame(frame)
}
assets.onLoad = () => {
  loaded = true
  begin()
}
canvas.addEventListener('webglcontextlost', (event) => {
  event.preventDefault()
  cancelAnimationFrame(pendingFrame)
  if (pass.hidden) ui.setRecovering(true)
  pass.hidden = false
  message.textContent = 'Restoring the mountain pass…'
  retry.hidden = true
  clearTimeout(retryTimer)
  retryTimer = window.setTimeout(showRetry, 6000)
})
canvas.addEventListener('webglcontextrestored', begin)
