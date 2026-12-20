import { tyreWake } from './wake'
import { hud } from './hud'
import { Soundtrack } from './sound'
import * as T from 'three'
import { Drive, road, curve } from './route'
import { vec, clamp, ease } from './mesh'
import { buildCar } from './car'
import { highway, climate, roadParams, scenery as assets } from './highway'
import { mountains, film } from './atmosphere'
import { skyway } from './cable'
import { fieldOfView, frameSky, lineView } from './framing'
import { bindGentingCode, unlockGentingEgg } from './easterEggs'
import { initGentingStudio } from './studio'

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

let flashAmt = 0
let turboAmt = 0
let rainOverride: number | null = null
let fovOffset = 0
let studioRef: ReturnType<typeof initGentingStudio> | null = null

function grantEgg(id: string) {
  unlockGentingEgg(id, (title, sub, bonus) => {
    drive.score += bonus
    sound.playFx('egg')
    ui.showEggToast(title, sub)
  })
}

function triggerFlash() {
  flashAmt = 1
  sound.playFx('flash')
  const anchor = 420 * Math.floor((drive.distance + 60) / 420) + 163
  if (Math.abs(anchor - drive.distance) < 95) {
    grantEgg('lampu-tinggi')
  }
}

function triggerHorn() {
  sound.playFx('horn')
  if (ui.weather === 3 || drive.area >= 3) {
    grantEgg('chin-swee-mist')
  }
}

const ui = hud(drive, sound, {
  onStudioToggle: () => studioRef?.toggle(),
  onFlash: triggerFlash,
  onHorn: triggerHorn,
  onWeatherChange: () => {
    sound.playFx('mood')
    studioRef?.syncMoodUI()
  },
})

bindGentingCode(grantEgg)

let shiftDown = false
window.addEventListener('keydown', (e) => {
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') shiftDown = true
})
window.addEventListener('keyup', (e) => {
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') shiftDown = false
})
window.addEventListener('blur', () => {
  shiftDown = false
})

// Keep the HUD at native resolution and adjust only the HDR buffers after
// sustained frame drops. Limit the upper end to one 4K frame per pass.
let quality = 1,
  currentDpr = 1,
  slowFrames = 0,
  fastFrames = 0
let needDraw = true, lensSpeed = drive.speed, chaseLead = 1, lift = 0
let loaded = false, pendingFrame = 0
const _camOff = vec()

function size() {
  needDraw = true
  const w = Math.max(1, innerWidth),
    h = Math.max(1, innerHeight)
  cam.aspect = w / h
  const ratio = Math.min(devicePixelRatio || 1, 2, Math.sqrt(8294400 / (w * h)))
  currentDpr = ratio * quality
  post.size(w, h, currentDpr)
}

studioRef = initGentingStudio({
  renderer,
  sound,
  getWeather: () => ui.weather,
  setWeather: (i) => ui.setWeather(i),
  getStats: () => post.getStats(),
  setMistScale: (v) => { post.mistScale.value = v },
  setBloomBoost: (v) => { post.bloomBoost.value = v },
  setRainOverride: (v) => { rainOverride = v },
  setFovOffset: (deg) => { fovOffset = clamp(deg, -10, 16) },
  onTogglePhoto: () => ui.toggleClean(),
  onCapture: () => {
    canvas.toBlob((blob) => {
      if (!blob) return
      const link = document.createElement('a')
      link.download = 'GentingDrift-' + Date.now() + '.png'
      link.href = URL.createObjectURL(blob)
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 3000)
      ui.showEggToast('SNAPSHOT SAVED', 'Awana Midnight frame exported as PNG')
    }, 'image/png')
  },
  onFlash: triggerFlash,
  onHorn: triggerHorn,
})

// Resize the backing store in the same frame as the draw, including on rotation.
window.addEventListener('resize', () => { needDraw = true })
window.addEventListener('beforeunload', () => {
  post.dispose()
  renderer.dispose()
})
let last = performance.now()
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
document.addEventListener('visibilitychange', () => { last = performance.now() })
function frame(ms: number) {
  if (renderer.getContext().isContextLost()) return
  const rawMs = Math.max(1, ms - last)
  const dt = clamp(rawMs * 0.001, 0, 0.05)
  last = ms
  if (needDraw) size()
  if (drive.paused && !needDraw) {
    sound.update(drive, climate.rain.value)
    pendingFrame = requestAnimationFrame(frame)
    return
  }
  if (!drive.paused) {
    slowFrames = rawMs > 24 ? slowFrames + 1 : Math.max(0, slowFrames - 1)
    fastFrames = rawMs < 16 ? fastFrames + 1 : 0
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
  climate.dusk.value = ease(climate.dusk.value, Number(weather === 3), 3, dt)
  const targetRain = rainOverride !== null ? rainOverride : Number(weather === 1)
  climate.rain.value = ease(climate.rain.value, targetRain, 3, dt)

  // R3 MIVEC Turbo Surge (manual mode + Shift + throttle) & High-beam flash decay.
  flashAmt = Math.max(0, flashAmt - dt * 2.1)
  roadParams.flash.value = flashAmt
  const boostActive = !drive.auto && !drive.paused && !drive.summit && shiftDown && drive.gas && !drive.braking
  turboAmt = ease(turboAmt, boostActive ? 1 : 0, 6.5, dt)

  const steps = Math.max(1, Math.ceil(dt * 90))
  for (let i = 0; i < steps; i++) {
    const stepDt = dt / steps
    drive.tick(stepDt, climate.rain.value)
    if (boostActive) {
      drive.speed = clamp(drive.speed + 5.8 * stepDt, 0, 58)
    }
  }

  // Authentic exploration & skill-based Malaysian Easter egg unlocks.
  if (drive.area >= 3) grantEgg('chin-swee-mist')
  if (drive.lines.bestChain >= 3 || drive.lines.cleared >= 5) grantEgg('raja-selekoh')
  if (drive.lines.saves >= 1) grantEgg('guardrail-kiss')
  if (drive.speed >= 50 || drive.summit) grantEgg('r3-lagenda')

  ui.update()
  sound.update(drive, climate.rain.value)
  const d = drive.distance,
    t = drive.elapsed
  climate.time.value = t
  const f = road(d)
  const p = f.at(drive.offset)
  car.group.position.copy(p)
  car.update(drive, f.angle, flashAmt, turboAmt)
  const sun = climate.sun.value
  const dusk = climate.dusk.value
  fill.color.setRGB(
    .4 + .75 * sun + .42 * dusk,
    .74 + .12 * sun - .28 * dusk,
    1 - .32 * sun - .25 * dusk,
  )
  moon.color.setRGB(
    .33 + .85 * sun + .55 * dusk,
    .73 + .06 * sun - .36 * dusk,
    1 - .5 * sun - .35 * dusk,
  )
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
  cam.fov = clamp(
    fieldOfView(lensSpeed, cam.aspect) + fovOffset + punch * 3.6 + turboAmt * 4.5 + (camera === 0 ? lift * 3 : 0),
    38,
    92,
  )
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
  _camOff.set(-Math.sin(angle) * radius, height - 0.064 * radius, Math.cos(angle) * radius)
  cam.position.copy(p).add(_camOff)
  cam.position.y += drive.hit * 0.057 * Math.sin(t * 49)
  cam.rotation.set(pitch, -angle, drive.steer * -0.008, 'YXZ')
  if (camera < 2) {
    scenery = angle + framing.yaw
    ui.avoidSpire(framing.spireX)
  }
  gondolas(f.at(), scenery, t, d)
  sky(scenery, camera < 2 ? framing.verticalScale : 1)
  post.draw(scenery, drive.hit, call?.kind === 'raise' ? -punch : punch + turboAmt * 0.35)
  studioRef?.tick(rawMs, dt, currentDpr, quality)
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
