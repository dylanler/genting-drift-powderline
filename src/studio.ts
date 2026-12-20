import * as T from 'three'
import { clamp } from './mesh'
import { GENTING_EGGS, getEggCount, isEggFound, onEggChange } from './easterEggs'
import type { Soundtrack } from './sound'

export interface StudioPerf {
  fps: number
  frameMs: number
  drawCalls: number
  triangles: number
  geometries: number
  textures: number
  dpr: number
  qualityTier: 'ultra' | 'high' | 'balanced' | 'performance'
  easterEggsFound: number
  mood: string
}

declare global {
  interface Window {
    __STUDIO_PERF__?: StudioPerf
  }
}

const MOOD_NAMES = ['Awana Midnight Mist', 'Monsoon Mountain Storm', 'Golden Subuh Dawn', 'Chin Swee Crimson Dusk']

export interface GentingStudioDeps {
  renderer: T.WebGLRenderer
  sound: Soundtrack
  getWeather: () => number
  setWeather: (index: number) => void
  getStats: () => { calls: number; triangles: number }
  setMistScale: (v: number) => void
  setBloomBoost: (v: number) => void
  setRainOverride: (v: number | null) => void
  setFovOffset: (deg: number) => void
  onTogglePhoto: () => void
  onCapture: () => void
  onFlash: () => void
  onHorn: () => void
}

export function initGentingStudio(deps: GentingStudioDeps) {
  const {
    renderer,
    sound,
    getWeather,
    setWeather,
    getStats,
    setMistScale,
    setBloomBoost,
    setRainOverride,
    setFovOffset,
    onTogglePhoto,
    onCapture,
    onFlash,
    onHorn,
  } = deps

  let perfAccumMs = 0
  let perfFrames = 0
  let perfTimer = 0.25

  const perf: StudioPerf = {
    fps: 60,
    frameMs: 16.67,
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    dpr: 1,
    qualityTier: 'ultra',
    easterEggsFound: getEggCount(),
    mood: MOOD_NAMES[getWeather()] ?? MOOD_NAMES[0],
  }
  window.__STUDIO_PERF__ = perf

  // Hidden-by-default F2 Studio Director & Photo Mode HUD mounted outside #hud so Photo Mode never blocks it!
  const drawer = document.createElement('aside')
  drawer.id = 'studioDrawer'
  drawer.className = 'glass'
  drawer.hidden = true
  drawer.setAttribute('aria-label', 'Studio Director & Photo Mode')
  drawer.innerHTML = `
    <div class="gd-head">
      <div><div class="small">STUDIO DIRECTOR · F2</div><h3>GENTING TOUGE LAB</h3></div>
      <button id="gdClose" aria-label="Close Studio Director">✕</button>
    </div>
    <div class="gd-sec">
      <div class="gd-label">HIGHLAND MOOD PRESET</div>
      <div id="gdMoods" class="gd-moods">
        ${MOOD_NAMES.map((m, i) => `<button data-m="${i}">${m}</button>`).join('')}
      </div>
    </div>
    <div class="gd-sec gd-sliders">
      <label><span>Exposure</span><output id="gdExpV">1.03</output><input id="gdExp" type="range" min="0.75" max="1.50" step="0.01" value="1.03"></label>
      <label><span>Volumetric Mist</span><output id="gdMistV">1.00×</output><input id="gdMist" type="range" min="0.30" max="2.20" step="0.05" value="1.00"></label>
      <label><span>Bloom &amp; Lamp Scatter</span><output id="gdBloomV">1.05</output><input id="gdBloom" type="range" min="0.30" max="2.00" step="0.02" value="1.05"></label>
      <label><span>Monsoon Rain</span><output id="gdRainV">Auto</output><input id="gdRain" type="range" min="-1" max="100" step="1" value="-1"></label>
      <label><span>Camera FOV Feel</span><output id="gdFovV">+0°</output><input id="gdFov" type="range" min="-8" max="12" step="1" value="0"></label>
      <label><span>Master Audio</span><output id="gdVolV">75%</output><input id="gdVol" type="range" min="0" max="100" step="1" value="75"></label>
    </div>
    <div class="gd-actions">
      <button id="gdFlash">High Beams (F)</button>
      <button id="gdHorn">Proton Horn (G)</button>
      <button id="gdPhoto">Photo Frame (H)</button>
      <button id="gdShot">Save PNG</button>
    </div>
    <div class="gd-sec">
      <div class="gd-label"><span>GENTING EASTER EGGS</span><b id="gdEggCount">0 / ${GENTING_EGGS.length}</b></div>
      <ul id="gdEggs" class="gd-eggs"></ul>
    </div>
    <div id="gdPerf" class="gd-perf">60 FPS · 16.6 ms · DPR 1.00</div>
  `
  document.body.append(drawer)

  const q = <E extends HTMLElement>(id: string) => drawer.querySelector<E>('#' + id)!
  const moodBtns = Array.from(drawer.querySelectorAll<HTMLButtonElement>('#gdMoods button'))
  const expIn = q<HTMLInputElement>('gdExp'), expOut = q('gdExpV')
  const mistIn = q<HTMLInputElement>('gdMist'), mistOut = q('gdMistV')
  const bloomIn = q<HTMLInputElement>('gdBloom'), bloomOut = q('gdBloomV')
  const rainIn = q<HTMLInputElement>('gdRain'), rainOut = q('gdRainV')
  const fovIn = q<HTMLInputElement>('gdFov'), fovOut = q('gdFovV')
  const volIn = q<HTMLInputElement>('gdVol'), volOut = q('gdVolV')
  const eggCountEl = q('gdEggCount'), eggListEl = q('gdEggs'), perfEl = q('gdPerf')

  function syncMoodUI() {
    const w = getWeather()
    moodBtns.forEach((b, i) => b.classList.toggle('active', i === w))
    perf.mood = MOOD_NAMES[w] ?? MOOD_NAMES[0]
  }

  function syncEggs() {
    const n = getEggCount()
    perf.easterEggsFound = n
    eggCountEl.textContent = `${n} / ${GENTING_EGGS.length}`
    eggListEl.innerHTML = GENTING_EGGS.map((e) => {
      const ok = isEggFound(e.id)
      return `<li class="${ok ? 'found' : ''}"><span>${ok ? '✦' : '○'}</span><div><b>${e.title}</b><small>${ok ? 'Discovered' : e.hint}</small></div></li>`
    }).join('')
  }

  syncMoodUI()
  syncEggs()
  onEggChange(syncEggs)

  moodBtns.forEach((btn, i) => {
    btn.onclick = () => {
      setWeather(i)
      syncMoodUI()
      sound.playFx('mood')
    }
  })

  expIn.oninput = () => {
    const v = +expIn.value
    expOut.textContent = v.toFixed(2)
    renderer.toneMappingExposure = v
  }
  mistIn.oninput = () => {
    const v = +mistIn.value
    mistOut.textContent = v.toFixed(2) + '×'
    setMistScale(v)
  }
  bloomIn.oninput = () => {
    const v = +bloomIn.value
    bloomOut.textContent = v.toFixed(2)
    setBloomBoost(v)
  }
  rainIn.oninput = () => {
    const v = +rainIn.value
    if (v < 0) {
      rainOut.textContent = 'Auto'
      setRainOverride(null)
    } else {
      rainOut.textContent = v + '%'
      setRainOverride(v / 100)
    }
  }
  fovIn.oninput = () => {
    const v = +fovIn.value
    fovOut.textContent = (v >= 0 ? '+' : '') + v + '°'
    setFovOffset(v)
  }
  volIn.oninput = () => {
    const v = +volIn.value
    volOut.textContent = v + '%'
    sound.setMasterVolume(v / 100)
  }

  q('gdFlash').onclick = onFlash
  q('gdHorn').onclick = onHorn
  q('gdPhoto').onclick = onTogglePhoto
  q('gdShot').onclick = onCapture

  let open = false
  function toggle(force?: boolean) {
    open = force === undefined ? !open : force
    drawer.hidden = !open
    if (open) {
      syncMoodUI()
      syncEggs()
      const vol = sound.getMasterVolume()
      volIn.value = String(vol)
      volOut.textContent = vol + '%'
    }
  }
  q('gdClose').onclick = () => toggle(false)

  window.addEventListener('keydown', (e) => {
    if (e.code === 'F2') {
      e.preventDefault()
      toggle()
    }
  })

  function tick(rawMs: number, dt: number, dpr: number, quality: number) {
    const clampedMs = clamp(rawMs, 2, 100)
    perfAccumMs += clampedMs
    perfFrames++
    perfTimer += dt
    if (perfTimer >= 0.25) {
      const ms = perfAccumMs / Math.max(1, perfFrames)
      const stats = getStats()
      const info = renderer.info
      perf.fps = Math.min(144, Math.round(1000 / Math.max(1, ms)))
      perf.frameMs = Math.round(ms * 10) / 10
      perf.drawCalls = stats.calls
      perf.triangles = stats.triangles
      perf.geometries = info.memory.geometries
      perf.textures = info.memory.textures
      perf.dpr = Math.round(dpr * 100) / 100
      perf.qualityTier = quality >= 0.98 ? 'ultra' : quality >= 0.84 ? 'high' : quality >= 0.72 ? 'balanced' : 'performance'
      perf.easterEggsFound = getEggCount()
      perf.mood = MOOD_NAMES[getWeather()] ?? MOOD_NAMES[0]
      if (open) {
        perfEl.textContent = `${perf.fps} FPS · ${perf.frameMs.toFixed(1)} ms · DPR ${perf.dpr.toFixed(2)} (${perf.qualityTier}) · ${perf.drawCalls} draws · ${(perf.triangles / 1000).toFixed(0)}k tris`
      }
      perfAccumMs = 0
      perfFrames = 0
      perfTimer = 0
    }
  }

  return { toggle, syncMoodUI, tick }
}
