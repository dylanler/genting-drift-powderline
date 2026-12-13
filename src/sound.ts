import { Drive } from './route'

export class Soundtrack {
  private ctx?: AudioContext
  private volume?: GainNode
  private mix?: (drive: Drive, rain: number) => void
  enabled = false
  toggle() {
    if (!this.ctx) this.create()
    void this.ctx?.resume()
    this.enabled = !this.enabled
  }
  update(drive: Drive, rain: number) {
    if (!this.ctx || !this.volume) return
    this.volume.gain.setTargetAtTime(
      this.enabled && !drive.paused && !drive.summit ? 0.51 : 0,
      this.ctx.currentTime,
      0.053,
    )
    if (this.enabled) this.mix?.(drive, rain)
  }
  private create() {
    const ctx = (this.ctx = new AudioContext())
    const master = (this.volume = ctx.createGain())
    master.gain.value = 0
    const limit = ctx.createDynamicsCompressor()
    master.connect(limit).connect(ctx.destination)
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
    const delay = ctx.createDelay()
    delay.delayTime.value = 0.442
    delay.connect(level(0.29, delay))
    delay.connect(level(0.39))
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
      if (!this.enabled || ctx.state !== 'running') return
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
