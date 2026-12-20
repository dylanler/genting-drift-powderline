import type { Drive } from './route.ts'
import { Clips } from './clips.ts'

export class Soundtrack {
  private ctx?: AudioContext
  private masterGain?: GainNode
  private clips?: Clips
  private resetEffects?: () => void
  private playing = false
  private masterVolume = 0.54
  private lastCall?: Drive['lines']['call']
  private accent?: (event: NonNullable<Drive['lines']['call']>) => void
  private mix?: (drive: Drive, rain: number) => void
  private triggerFx?: (kind: 'horn' | 'flash' | 'egg' | 'mood') => void
  enabled = false
  setMasterVolume(vol: number) {
    this.masterVolume = Math.max(0, Math.min(1, vol)) * 0.72
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.04)
    }
  }
  getMasterVolume() {
    return Math.round((this.masterVolume / 0.72) * 100)
  }
  playFx(kind: 'horn' | 'flash' | 'egg' | 'mood') {
    if (!this.playing) return
    this.triggerFx?.(kind)
  }
  toggle(drive: Drive) {
    if (!this.ctx) this.create()
    this.enabled = !this.enabled
    this.sync(drive)
  }
  sync(drive: Drive) {
    if (!this.ctx) return
    this.playing = this.enabled && !drive.paused && !drive.summit && !document.hidden
    if (this.playing) void this.ctx.resume()
    else void this.ctx.suspend()
  }
  restart() {
    this.clips?.restart()
    this.resetEffects?.()
    this.lastCall = undefined
  }
  update(drive: Drive, rain: number) {
    const event = drive.lines.call
    const fresh = event && event !== this.lastCall
    this.lastCall = event
    if (!this.playing) return
    if (fresh) this.accent?.(event)
    this.clips?.update(!!fresh && event.kind !== 'miss' && event.kind !== 'hit')
    this.mix?.(drive, rain)
  }
  private create() {
    const ctx = (this.ctx = new AudioContext())
    const master = (this.masterGain = ctx.createGain())
    master.gain.value = this.masterVolume
    this.clips = new Clips(ctx, master)
    // Warm highland EQ + DynamicsCompressorNode anti-clipping limiter.
    const lowShelf = ctx.createBiquadFilter()
    lowShelf.type = 'lowshelf'
    lowShelf.frequency.value = 145
    lowShelf.gain.value = 2.2
    const limit = ctx.createDynamicsCompressor()
    limit.threshold.value = -13
    limit.knee.value = 16
    limit.ratio.value = 4
    master.connect(lowShelf).connect(limit).connect(ctx.destination)
    function level(n: number, dest: AudioNode = master) {
      const node = ctx.createGain()
      node.gain.value = n
      node.connect(dest)
      return node
    }
    function filter(type: BiquadFilterType, freq: number, q: number, dest: AudioNode) {
      const node = ctx.createBiquadFilter()
      node.type = type
      node.frequency.value = freq
      node.Q.value = q
      node.connect(dest)
      return node
    }
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    function noise(dest: AudioNode) {
      const s = ctx.createBufferSource()
      s.buffer = buffer
      s.loop = true
      s.connect(dest)
      s.start()
    }
    function osc(type: OscillatorType, f: number, node: AudioNode, t = ctx.currentTime) {
      const o = ctx.createOscillator()
      o.type = type
      o.frequency.value = f
      o.connect(node)
      o.start(t)
      return o
    }
    const motor = level(0.2),
      engine = filter('lowpass', 362, 2, motor)
    const cylinders = [osc('sawtooth', 61, engine), osc('triangle', 121, engine), osc('sine', 60, engine)]
    const squeal = level(0),
      rub = filter('bandpass', 1140, 4, squeal)
    noise(rub)
    const whistle = osc('sine', 840, level(0.078, squeal))
    const rain = level(0),
      wind = level(0)
    noise(filter('lowpass', 1390, 0.14, rain))
    noise(filter('bandpass', 244, 1, wind))
    const blow = level(0),
      valve = filter('bandpass', 3600, 1.8, blow)
    noise(valve)
    // Air pressure at the nearest rail gives an audible cue to countersteer.
    const railPan = ctx.createStereoPanner()
    railPan.connect(master)
    const rush = level(0, railPan)
    noise(filter('bandpass', 530, .65, rush))
    let accents = level(1)
    this.resetEffects = () => {
      // A restart can happen in the middle of a suspended crash or chime.
      accents.disconnect()
      accents = level(1)
      rush.gain.cancelScheduledValues(ctx.currentTime)
      rush.gain.value = 0
      squeal.gain.cancelScheduledValues(ctx.currentTime)
      squeal.gain.value = 0
    }
    this.accent = ({ kind, side }) => {
      const t = ctx.currentTime
      const pan = ctx.createStereoPanner()
      pan.pan.value = side * .58
      pan.pan.linearRampToValueAtTime(0, t + .34)
      pan.connect(accents)
      function ping(hz: number, delay: number, power: number, end = hz) {
        const start = t + delay
        const envelope = level(0, pan)
        const ring = osc('sine', hz, envelope, start)
        ring.frequency.exponentialRampToValueAtTime(end, start + .18)
        envelope.gain.setValueAtTime(0, start)
        envelope.gain.linearRampToValueAtTime(power, start + .007)
        envelope.gain.exponentialRampToValueAtTime(.0001, start + .58)
        ring.stop(start + .6)
      }
      if (kind === 'hit') {
        ping(174, 0, .82, 38)
        ping(812, .02, .17, 154)
        const impact = level(.83, pan)
        const scrape = ctx.createBufferSource()
        scrape.buffer = buffer
        scrape.connect(filter('lowpass', 2100, .8, impact))
        impact.gain.exponentialRampToValueAtTime(.0001, t + .4)
        scrape.start(t, 0, .41)
      } else if (kind === 'miss') {
        ping(330, 0, .18, 165)
      } else if (kind === 'close') {
        ping(415, 0, .21, 1245)
        ping(830, .09, .15, 1660)
      } else {
        const notes = kind === 'bank' ? [587, 880, 1175] : [440, 659]
        notes.forEach((hz, i) => {
          ping(hz, i * .075, .29)
          ping(hz * 2.03, i * .075, .055)
        })
      }
    }
    const delay = ctx.createDelay()
    delay.delayTime.value = 0.442
    delay.connect(level(0.29, delay))
    delay.connect(level(0.39))
    // Subtle nocturnal Genting highland cicada chorus shimmering through the mist.
    const cicadaGain = level(0.011)
    const cicadaBand = filter('bandpass', 4750, 5.2, cicadaGain)
    noise(cicadaBand)

    this.triggerFx = (kind) => {
      const t = ctx.currentTime
      if (kind === 'horn') {
        for (const hz of [410, 518]) {
          const env = level(0, delay)
          const o = osc('sawtooth', hz, filter('lowpass', 1800, 1.2, env), t)
          env.gain.setValueAtTime(0.0001, t)
          env.gain.linearRampToValueAtTime(0.11, t + 0.014)
          env.gain.setValueAtTime(0.1, t + 0.24)
          env.gain.exponentialRampToValueAtTime(0.0001, t + 0.36)
          o.stop(t + 0.38)
        }
      } else if (kind === 'flash') {
        const env = level(0, master)
        const o = osc('triangle', 1420, env, t)
        o.frequency.exponentialRampToValueAtTime(620, t + 0.03)
        env.gain.setValueAtTime(0.075, t)
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.035)
        o.stop(t + 0.04)
      } else if (kind === 'egg') {
        ;[587, 740, 880, 1175, 1480].forEach((hz, i) => {
          const st = t + i * 0.08
          const env = level(0, delay)
          const o = osc('triangle', hz, env, st)
          env.gain.setValueAtTime(0.0001, st)
          env.gain.linearRampToValueAtTime(0.18, st + 0.015)
          env.gain.exponentialRampToValueAtTime(0.0001, st + 0.72)
          o.stop(st + 0.75)
        })
      } else if (kind === 'mood') {
        const env = level(0, delay)
        const o = osc('sine', 330, env, t)
        o.frequency.exponentialRampToValueAtTime(495, t + 0.48)
        env.gain.setValueAtTime(0.0001, t)
        env.gain.linearRampToValueAtTime(0.13, t + 0.04)
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.65)
        o.stop(t + 0.68)
      }
    }
    const music = filter('lowpass', 1190, 1.1, level(0.56))
    music.connect(delay)
    const changes = [
      [38, 53, 57, 60, 64, 69],
      [34, 53, 57, 60, 62, 65],
      [41, 53, 57, 60, 64, 67],
      [36, 52, 55, 60, 62, 67],
      [38, 53, 57, 60, 64, 69],
      [34, 53, 57, 60, 62, 65],
      [31, 50, 53, 57, 58, 62],
      [33, 52, 55, 58, 61, 64],
    ]
    let bar = 0,
      start = ctx.currentTime
    const beat = 60 / 82
    function note(
      n: number,
      t: number,
      dur: number,
      intensity: number,
      attack: number,
      wave: OscillatorType,
    ) {
      const env = level(0, music)
      const tone = osc(wave, 440 * 2 ** ((n - 69) / 12), env, t)
      env.gain.setValueAtTime(0, t)
      env.gain.linearRampToValueAtTime(intensity, t + attack)
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur)
      tone.stop(t + dur + 0.02)
    }
    // Schedule each bar on the audio clock so the pad stays in time during a slow frame.
    setInterval(() => {
      if (!this.playing || !this.clips?.fallback || ctx.state !== 'running') return
      if (start < ctx.currentTime) start = ctx.currentTime + 0.04
      while (start < ctx.currentTime + 1.8) {
        const chord = changes[bar % changes.length]
        chord.forEach((n, i) => {
          note(n, start + i * 0.015, beat * 7, i ? 0.088 : 0.28, 0.39, 'triangle')
          if (i) note(n + 0.083, start + i * 0.031, beat * 6, 0.044, 0.61, 'sine')
        })
        for (const k of [0, 2.5]) {
          const t = start + beat * k,
            env = level(0)
          const kick = osc('sine', 123, env, t)
          kick.frequency.exponentialRampToValueAtTime(48, t + 0.084)
          env.gain.setValueAtTime(0.24, t)
          env.gain.exponentialRampToValueAtTime(0.0001, t + 0.41)
          kick.stop(t + 0.43)
        }
        ;[0.5, 1.5, 2, 3.5].forEach((k, i) =>
          note(chord[[4, 3, 5, 2][(i + bar) % 4]] + 12, start + beat * k, 1.43, 0.044, 0.017, 'sine'),
        )
        start += 4 * beat
        bar++
      }
    }, 240)
    let gas = false,
      gear = 'N'
    this.mix = (d, r) => {
      const t = ctx.currentTime
      function set(target: AudioParam, value: number) {
        target.setTargetAtTime(value, t, 0.083)
      }
      const rpm = 36 + Math.min(d.revs, 1) * 99
      cylinders.forEach((o, i) => set(o.frequency, rpm * [1, 2.01, 0.51][i]))
      set(engine.frequency, rpm * 3.66)
      set(motor.gain, d.gas ? 0.138 : 0.079)
      set(wind.gain, 0.14 + d.speed * 0.014)
      set(railPan.pan, Math.sign(d.offset) * .84)
      set(rush.gain, d.auto || d.hit ? 0 : Math.max(0, 1.45 - d.clearance) * d.speed * .014)
      set(rain.gain, 0.044 + r * 0.61)
      set(squeal.gain, d.drift * 0.57)
      set(rub.frequency, 890 + d.drift * 449 + Math.sin(t * 18) * 128)
      set(whistle.frequency, 763 + d.drift * 312 + Math.cos(t * 34) * 32)
      if (((gas && !d.gas) || gear !== d.gear) && d.speed > 13) {
        blow.gain.cancelScheduledValues(t)
        blow.gain.setValueAtTime(0.27, t)
        blow.gain.exponentialRampToValueAtTime(0.0001, t + 0.73)
        valve.frequency.setValueAtTime(3970, t)
        valve.frequency.exponentialRampToValueAtTime(670, t + 0.43)
      }
      gas = d.gas
      gear = d.gear
    }
  }
}
