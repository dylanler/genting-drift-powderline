import '@fontsource/barlow/latin-900-italic.css'
import '@fontsource/barlow/latin-800-italic.css'
import '@fontsource-variable/space-grotesk'
import './style.css'
import { Drive, locations, road } from './route'
import { Soundtrack } from './sound'
import { bankEdge, halfZone, raiseEdge, type Gate } from './lines'

const lines: Record<string, string> = {
  mist: '<path d="M4 15a5 5 0 0 1 2-9 6 6 0 0 1 11.3 2.1A4 4 0 0 1 20 15M7 14h10M3 18h18M7 22h9"/>',
  rain: '<path d="M5 15A5 5 0 0 1 6 6a6 6 0 0 1 11 2 4 4 0 0 1 2 7M8 14l-2 5m7-4-2 6m7-6-2 4"/>',
  dawn: '<path d="M2 17h20M5 21h14M7 14a5 5 0 0 1 10 0M12 3v3m8 1-2 2M4 7l2 2M2 13h1m18 0h1"/>',
  dusk: '<path d="M12 2v3m0 14v3M7 7h10l1 5-1 5H7l-1-5zM9 12h6"/>',
  sliders: '<line x1="4" y1="6" x2="20" y2="6"/><circle cx="9" cy="6" r="2"/><line x1="4" y1="12" x2="20" y2="12"/><circle cx="15" cy="12" r="2"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="10" cy="18" r="2"/>',
  camera: '<rect x="2" y="6" width="14" height="13" rx="3"/><path d="m16 11 5-3h1v10h-1l-5-3"/>',
  arrow: '<path d="m6 9 6 6 6-6"/>',
  mute: '<path d="M11 4 6 9H3v6h3l5 5zM16 10l5 5m0-5-5 5"/>',
  sound: '<path d="M11 4 6 9H3v6h3l5 5zM15 9q3 3 0 6m3-9q6 6 0 12"/>',
  pause: '<path d="M6 4h4v16H6zm8 0h4v16h-4z" fill="currentColor" stroke="none"/>',
  play: '<path d="m6 4 13 8-13 8z" fill="currentColor"/>',
  wheel:
    '<circle cx="12" cy="12" r="9.6"/><path d="M3 10q9-4 18 0M3 11q8 0 8 10m10-10q-8 0-8 10"/><circle cx="12" cy="12.5" r="1"/>',
  key: '<rect x="1.5" y="5" width="21" height="14" rx="2.5"/><path d="M5 9h.1M9.5 9h.1M14 9h.1M18.5 9h.1M5 12h.1M9.5 12h.1M14 12h.1M18.5 12h.1M8 15.5h8"/>',
  mountain: '<path d="M1.5 19 10 4l4.4 8 2.7-5L23 19zM7 10l3 1.8L12.8 10"/>',
  moon: '<path d="M20.5 14.8a9 9 0 0 1-11.4-11A8.7 8.7 0 1 0 20.5 14.8ZM17 3v5m-2.5-2.5h5"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  close: '<path d="m5 5 14 14M19 5 5 19"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  bank: '<path d="m12 2 10 10-10 10L2 12Z" stroke-width="4"/>',
  raise: '<path d="m3 11 9-6 9 6M3 20l9-6 9 6" stroke-width="4"/>',
  turn: '<path d="M5 21v-6a8 8 0 0 1 8-8h7m-5-5 5 5-5 5" stroke-width="3"/>',
  hairpin: '<path d="M4 21V10a7 7 0 0 1 14 0v7m-5-5 5 5 5-5" stroke-width="3"/>',
  drift:
    '<path d="M3 21c14-5-4-9 7-14M11 22c12-4-4-8 8-12" stroke-dasharray="4 3"/><path d="m10 3 10 3-1 4-10-3z"/>',
}
const icon = (name: string) =>
  `<svg class="ico ${name}" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${lines[name]}</svg>`
function turnIcon(gate: Gate) {
  const side = gate.inside > 0 ? 'right' : 'left'
  const shape = gate.targetSpeed < 38 ? 'hairpin' : 'turn'
  return `<span class="${side}" aria-label="${side} ${shape}">${icon(shape)}</span>`
}
const $ = <E extends HTMLElement = HTMLElement>(s: string) => document.querySelector<E>(s)!
const cameras = ['Chase', 'Bumper', 'Cinematic Drone', 'Replay Orbit']
const weathers = ['Dry Mist', 'Monsoon', 'Golden Subuh Dawn', 'Chin Swee Crimson Dusk']
const climateIcons = ['mist', 'rain', 'dawn', 'dusk']
const help = [
  ['Accelerate / brake', 'W S', '↑ ↓'],
  ['Steer', 'A D', '← →'],
  ['Handbrake drift', 'Space'],
  ['R3 Turbo Overdrive', 'Shift'],
  ['High beams / Horn', 'F', 'G'],
  ['Auto-Cruise', 'X'],
  ['Change camera / weather', 'C', 'V'],
  ['Studio Director', 'F2'],
  ['Sound / Hide HUD', 'M', 'H'],
  ['Pause / resume', 'Esc'],
]
function list(id: string, text: string) {
  return `<div class="pop"><button class="glass" id="${id}" aria-label="${text}" aria-haspopup="true" aria-expanded="false"></button><section class="menu glass" hidden></section></div>`
}

export interface HudCallbacks {
  onStudioToggle?: () => void
  onFlash?: () => void
  onHorn?: () => void
  onWeatherChange?: (index: number) => void
}

export function hud(d: Drive, sound: Soundtrack, callbacks: HudCallbacks = {}) {
  const app = $('#hud')
  const touch = matchMedia('(pointer: coarse)')
  app.innerHTML = `
    <div class="brand"><div class="name"><b></b><h1>GENTING DRIFT</h1></div><div class="edition">AWANA MIDNIGHT</div></div>
    <nav>
      ${list('camera', 'Camera')}${list('weather', 'Weather')}
      <button id="studioToggle" class="glass square" title="Studio Director & Photo Mode (F2)" aria-label="Studio Director">${icon('sliders')}</button>
      <button id="sound" class="glass square" title="Toggle sound (M)" aria-label="Toggle sound"></button>
      <button id="pause" class="glass square" title="Pause (Esc)" aria-label="Pause">${icon('pause')}</button>
    </nav>
    <div id="eggToast" role="status" aria-live="polite" hidden><strong id="eggTitle"></strong><span id="eggSub"></span></div>
    <div id="invite">${touch.matches ? 'Switch off cruise to score' : 'Press W to drive for points'}</div>
    <section id="pace" hidden>
      <div id="choice">
        <span id="bank">${icon('bank')} Bank</span><strong id="range"></strong>
        <span id="raise">${icon('raise')} <b id="raiseValue"></b></span>
      </div>
      <div id="cue"></div>
      <div id="call" hidden></div>
    </section>
    <section id="location">
      <div id="bends" hidden></div>
      <div class="map">
        <svg viewBox="0 0 222 143">
          <defs><radialGradient id="fade"><stop offset="0" stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/></radialGradient><mask id="mask"><rect width="222" height="143" fill="url(#fade)"/></mask></defs>
          <g stroke="white" fill="none" mask="url(#mask)" opacity=".41">
            ${Array.from({ length: 32 }, (_, i) => `<path transform="translate(${i * 8 - 125} ${i * -3 + 40})" d="M-17 -48C-24 -15 8 -3 48 7S46 66 68 70Q140 96 45 126T4 232"/>`).join('')}
          </g>
          <g stroke-linecap="round" stroke-linejoin="round" fill="none">
            <path id="trackBase" stroke="#041727" stroke-width="8"/>
            <path id="track" stroke="#4affea" stroke-width="4"/>
            <path id="past" stroke="#91a4af" stroke-width="3.5"/>
          </g>
          <circle cx="86" cy="94" r="13" fill="#0a1e29" stroke="#58fbe7" stroke-opacity=".5"/>
          <path d="M86 84 93 102 86 99 79 102z" fill="#fdfefe"/>
        </svg>
      </div>
      <div class="place"><b>B66</b><span id="area"></span></div>
      <div class="stats">${icon('mountain')}<span id="alt"></span><i></i><span id="timeIcon">${icon('moon')}</span><span id="time"></span></div>
    </section>
    <div id="bottom" class="glass">
      <button id="auto" role="switch" aria-label="Auto-Cruise" title="Auto-Cruise (X)">${icon('wheel')}Auto-Cruise<span class="switch"></span></button>
      <div class="divider"></div>
      <button id="help">${icon('key')}Controls</button>
    </div>
    <section id="telemetry">
      <div id="points"></div>
      <div id="combo">${icon('drift')}DRIFT <b id="multiplier"></b></div>
      <div class="speed"><span id="kmh"></span><div class="unit"><b id="gear"></b>KM/H</div></div>
      <div id="tach">${'<i></i>'.repeat(28)}</div>
    </section>
    <div id="touch">
      <div><button data-key="KeyA" aria-label="Left">${icon('left')}</button><button data-key="KeyD" aria-label="Right">${icon('right')}</button></div>
      <div><button data-key="Space">Drift</button><button data-key="KeyS">Brake</button><button data-key="KeyW">Gas</button></div>
    </div>
    <div id="overlay" hidden><div id="dialog" class="glass" role="dialog" aria-modal="true" aria-labelledby="heading"></div></div>
    <button id="show" class="glass" aria-label="Show HUD">${icon('wheel')}</button>
  `
  let cam = 0,
    weather = 0,
    open = '',
    hidden = false,
    lastMap = -100
  function menus() {
    for (const kind of ['camera', 'weather']) {
      const selected = kind === 'camera' ? cam : weather
      const options = kind === 'camera' ? cameras : weathers
      const b = $('#' + kind),
        section = b.nextElementSibling as HTMLElement
      const active = open === kind
      b.innerHTML =
        icon(kind === 'camera' ? 'camera' : climateIcons[selected]) +
        `<span>${options[selected]}</span>` +
        icon('arrow')
      b.setAttribute('aria-expanded', String(active))
      b.title = options[selected] + (kind === 'camera' ? ' (C)' : ' (V)')
      section.hidden = !active
      section.style.removeProperty('--menu-shift')
      section.innerHTML = options
        .map(
          (name, i) =>
            `<button aria-pressed="${i === selected}">${name}${i === selected ? icon('check') : ''}</button>`,
        )
        .join('')
      section.querySelectorAll('button').forEach(
        (el, i) =>
          (el.onclick = () => {
            if (kind === 'camera') cam = i
            else {
              weather = i
              callbacks.onWeatherChange?.(i)
            }
            open = ''
            menus()
          }),
      )
      b.onclick = () => {
        open = active ? '' : kind
        menus()
      }
    }
    $('#sound').setAttribute('aria-pressed', String(sound.enabled))
    $('#sound').innerHTML = icon(sound.enabled ? 'sound' : 'mute')
    $('#timeIcon').innerHTML = icon(weather === 2 ? 'dawn' : 'moon')
    $('#pause').innerHTML = icon(d.paused ? 'play' : 'pause')
  }
  menus()
  document.addEventListener('pointerdown', (e) => {
    if (open && !(e.target as Element).closest('.pop')) {
      open = ''
      menus()
    }
  })
  function reveal() {
    hidden = !hidden
    app.classList.toggle('clean', hidden)
  }
  function dialog(view = '') {
    if (hidden) reveal()
    open = ''
    d.paused = !!view
    d.releaseControls()
    sound.sync(d)
    $('#overlay').hidden = !view
    menus()
    if (!view) {
      $('#dialog').innerHTML = ''
      return
    }
    const controls = view === 'controls',
      end = view === 'summit'
    const instructions = help
      .map(
        (r) =>
          `<div class="keyrow">${r[0]}<div>${r
            .slice(1)
            .map((set) =>
              set
                .split(' ')
                .map((k) => `<kbd>${k}</kbd>`)
                .join(''),
            )
            .join('<em>/</em>')}</div></div>`,
      )
      .join('')
    $('#dialog').innerHTML = `
      <div class="small">AWANA MIDNIGHT</div>
      <h2 id="heading">${controls ? 'Controls' : end ? 'SkyAvenue' : 'Paused'}</h2>
      ${end ? '' : `<button aria-label="Close" id="close">${icon('close')}</button>`}
      ${
        controls
          ? `<p>${touch.matches ? 'Switch off Auto-Cruise. Hold Drift and steer' : 'Press W to drive. Hold Space and steer'} through a lit strip at 36 km/h or more. Skim the rail and steer clear for a close call.</p>
            <p><b class="mint">Bank</b> inside to cash in. <b class="gold">Raise</b> outside to add 2× the line value, up to 6× on a streak. A miss, crash or Auto-Cruise loses the pot. The summit banks it.</p>${instructions}`
          : `<p>${end ? 'Summit reached' : locations[d.area]} · ${d.altitude.toLocaleString('en-US')} m</p>
        <div class="keyrow">Drift score<strong>${Math.round(d.score).toLocaleString('en-US')}</strong></div><div class="keyrow">Best combo<strong>×${d.best.toFixed(1)}</strong></div>
        <div class="keyrow">Lines cleared<strong>${d.lines.cleared}</strong></div>
        <div class="keyrow">Longest raise streak<strong>${d.lines.bestChain}</strong></div>
        <div class="keyrow">Close calls<strong>${d.lines.saves}</strong></div>`
      }
      <div class="actions">${end ? '' : '<button id="resume">Resume</button>'}${controls ? '' : '<button id="restart">Restart drive</button>'}</div>`
    if (!end) $('#close').onclick = $('#resume').onclick = () => dialog()
    if (!controls)
      $('#restart').onclick = () => {
        Object.assign(d, new Drive())
        sound.restart()
        cam = 0
        lastMap = -100
        dialog()
      }
    $('#dialog button').focus({ preventScroll: true })
  }
  const driveKeys = [
    'KeyW',
    'KeyA',
    'KeyS',
    'KeyD',
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'Space',
  ]
  function auto() {
    if (d.auto) d.takeOver()
    else d.cruise()
  }
  $('#help').onclick = () => dialog('controls')
  $('#pause').onclick = () => dialog(d.paused ? '' : 'pause')
  $('#studioToggle').onclick = () => callbacks.onStudioToggle?.()
  $('#sound').onclick = () => {
    sound.toggle(d)
    menus()
  }
  $('#auto').onclick = auto
  $('#show').onclick = reveal
  $('#overlay').onclick = (e) => {
    if (e.target === $('#overlay') && !d.summit) dialog()
  }
  window.addEventListener('keydown', (e) => {
    if (app.inert || d.summit || e.ctrlKey || e.altKey || e.metaKey) return
    if (e.target instanceof HTMLInputElement) return
    const k = e.code
    if (k === 'Tab' && d.paused) {
      const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('#dialog button'))
      const current = buttons.findIndex((b) => b === document.activeElement)
      buttons[(current + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus()
      e.preventDefault()
    }
    if (driveKeys.includes(k) && !d.paused) e.preventDefault()
    if (e.repeat) return
    if (k === 'Escape' && open) {
      open = ''
      menus()
      return
    }
    if (k === 'KeyP' || k === 'Escape') return dialog(d.paused ? '' : 'pause')
    if (d.paused) return
    if (k === 'KeyC') cam = (cam + 1) % 4
    else if (k === 'KeyV') {
      weather = (weather + 1) % weathers.length
      callbacks.onWeatherChange?.(weather)
    } else if (k === 'KeyF') {
      callbacks.onFlash?.()
      return
    } else if (k === 'KeyG') {
      callbacks.onHorn?.()
      return
    } else if (k === 'KeyX') auto()
    else if (k === 'KeyH') reveal()
    else if (k === 'KeyM') sound.toggle(d)
    else if (driveKeys.includes(k)) {
      d.press(k)
      return
    } else return
    open = ''
    menus()
  })
  window.addEventListener('keyup', (e) => d.keys.delete(e.code))
  window.addEventListener('blur', () => d.releaseControls())
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !d.paused && !d.summit) dialog('pause')
    sound.sync(d)
  })
  document.querySelectorAll<HTMLButtonElement>('[data-key]').forEach((b) => {
    b.onpointerdown = (e) => {
      e.preventDefault()
      b.setPointerCapture(e.pointerId)
      d.press(b.dataset.key!)
    }
    b.onlostpointercapture = () => d.keys.delete(b.dataset.key!)
    b.oncontextmenu = (e) => e.preventDefault()
  })
  function plotMap() {
    if (Math.abs(d.distance - lastMap) < 1.3) return
    lastMap = d.distance
    const origin = road(d.distance)
    function plot(from: number, to: number) {
      let path = ''
      for (let a = from; a <= to; a += 4) {
        const point = road(d.distance + a)
        const x = point.x - origin.x,
          z = point.z - origin.z
        const u = 86 + (x * origin.right.x + z * origin.right.z) * 0.297
        const v = 94 + (z * origin.right.x - x * origin.right.z) * 0.297
        path += (a === from ? 'M' : 'L') + u.toFixed(1) + ' ' + v.toFixed(1)
      }
      return path
    }
    const past = plot(-168, 0),
      track = plot(0, 448)
    $('#track').setAttribute('d', track)
    $('#trackBase').setAttribute('d', past + track)
    $('#past').setAttribute('d', past)
  }
  const tach = document.querySelectorAll('#tach i')
  const elCache = new Map<string, HTMLElement>()
  const cached = (s: string) => {
    let el = elCache.get(s)
    if (!el) {
      el = $(s)
      elCache.set(s, el)
    }
    return el
  }
  const setText = (s: string, value: string) => {
    const el = cached(s)
    if (el.textContent !== value) el.textContent = value
  }
  const eggToastEl = $('#eggToast'), eggTitleEl = $('#eggTitle'), eggSubEl = $('#eggSub')
  let eggToastTimer = 0
  function showEggToast(title: string, sub: string) {
    eggTitleEl.textContent = title
    eggSubEl.textContent = sub
    eggToastEl.hidden = false
    eggToastEl.classList.add('show')
    clearTimeout(eggToastTimer)
    eggToastTimer = window.setTimeout(() => {
      eggToastEl.classList.remove('show')
      eggToastEl.hidden = true
    }, 3400)
  }
  const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
  const pace = $('#pace'), choice = $('#choice'), result = $('#call')
  const bends = $('#bends')
  let shownBend: Gate | undefined
  function paceNotes() {
    $('#invite').hidden = !d.auto || d.elapsed > 12
    pace.hidden = d.auto || !!open
    if (pace.hidden) return
    const { next, pot, call } = d.lines
    if (next !== shownBend) {
      shownBend = next
      bends.hidden = !next
      if (next) {
        const following = d.lines.gates[d.lines.index + 1]
        bends.innerHTML = turnIcon(next) + (following ? ' THEN ' + turnIcon(following) : '')
      }
    }
    setText('#points', number.format(d.score) + ' PTS')
    choice.hidden = !next
    if (next) {
      const distance = Math.ceil(next.at - halfZone - d.distance)
      const across = d.offset * next.inside
      choice.classList.toggle('right', next.inside > 0)
      $('#bank').classList.toggle('aligned', across >= bankEdge)
      $('#raise').classList.toggle('aligned', across <= -raiseEdge)
      setText('#raiseValue', 'Raise ×' + d.lines.raiseMultiplier)
      choice.classList.toggle('live', distance <= 0)
      setText('#range', distance > 0 ? 'Next ' + distance + ' m' : 'DRIFT')
    }
    const action = touch.matches ? 'Drift + steer' : 'Space + steer'
    const warning = d.speed > 10 && !d.hit && d.clearance < 1.15 && d.offset * d.lateral > 0
    const target = d.lines.brakingCue(d)
    let cue = next ? action : 'Summit ahead'
    if (d.speed < 10) cue = 'Reach 36 km/h'
    if (target) cue = 'Brake to ' + target + ' km/h'
    if (warning) cue = d.offset < 0 ? 'Steer right ›' : '‹ Steer left'
    $('#cue').classList.toggle('gold', warning || !!target)
    setText('#cue', pot ? cue + '  ·  ' + number.format(pot) + ' at risk' : cue)
    const age = call ? d.elapsed - call.time : Infinity
    result.hidden = age >= 1.35
    if (!call || result.hidden) return
    const value = number.format(call.amount)
    const lost = call.amount ? '  −' + value : ''
    const messages = {
      bank: 'Banked  +' + value,
      raise: 'Raised to ' + value,
      close: 'Close call  +' + value,
      hit: 'Rail hit' + lost,
      miss: 'Line missed' + lost,
    }
    setText('#call', messages[call.kind])
    result.className = call.kind
    result.style.opacity = String(Math.min(1, (1.35 - age) * 4))
    result.style.setProperty('--entry', String(Math.max(0, 1 - age * 5) ** 2))
  }
  return {
    setRecovering(active: boolean) {
      app.inert = active
      if (active && !d.paused && !d.summit) dialog('pause')
      if (!active && d.paused) $('#dialog button').focus({ preventScroll: true })
    },
    get camera() {
      return cam
    },
    get weather() {
      return weather
    },
    setWeather(index: number) {
      weather = ((index % weathers.length) + weathers.length) % weathers.length
      menus()
    },
    toggleClean() {
      reveal()
    },
    showEggToast,
    avoidSpire(x: number) {
      if (!open) return
      const menu = $('#' + open + ' + section')
      const bounds = menu.getBoundingClientRect()
      const left = bounds.left - (parseFloat(menu.style.getPropertyValue('--menu-shift')) || 0)
      const gap = Math.max(24, innerHeight * .06)
      const before = innerWidth * x - gap - bounds.width
      const after = innerWidth * x + gap
      const target = before >= 10 ? Math.min(left, before) : Math.max(left, after)
      menu.style.setProperty('--menu-shift', Math.round(Math.min(innerWidth - bounds.width - 10, target) - left) + 'px')
    },
    update() {
      if (d.summit && !d.paused) dialog('summit')
      app.classList.toggle('manual', !d.auto)
      paceNotes()
      $('#auto').setAttribute('aria-checked', String(d.auto))
      setText('#kmh', String(Math.round(d.speed * 3.6)))
      setText('#gear', d.gear)
      setText('#multiplier', '×' + d.combo.toFixed(1))
      $('#combo').hidden = d.auto
      $('#combo').classList.toggle('active', !d.auto && d.drift > 0.09)
      setText('#area', locations[d.area])
      setText('#alt', d.altitude.toLocaleString('en-US') + ' m')
      const mins = (weather === 2 ? 6 * 60 + 37 : 90) + Math.floor(d.elapsed / 60)
      setText(
        '#time',
        String(Math.floor(mins / 60)).padStart(2, '0') + ':' + String(mins % 60).padStart(2, '0') + ' AM',
      )
      tach.forEach((el, i) => el.classList.toggle('on', i < Math.round(d.revs * tach.length)))
      plotMap()
    },
  }
}
