type Clip = 'score' | 'intro' | 'payoff'

// Share the engine's gesture-unlocked clock. Suspending it also freezes the
// exact position of a voice line and the loop without re-triggering either.
export class Clips {
  private ctx: AudioContext
  private output: AudioNode
  private scoreGain: GainNode
  private buffers: Partial<Record<Clip, AudioBuffer | null>> = {}
  private loop?: AudioBufferSourceNode
  private speaking?: AudioBufferSourceNode
  private voices: Clip[] = ['intro']
  private encouraged = false

  constructor(ctx: AudioContext, output: AudioNode) {
    this.ctx = ctx
    this.output = output
    this.scoreGain = ctx.createGain()
    this.scoreGain.gain.value = .39
    this.scoreGain.connect(output)
    for (const name of ['intro', 'score', 'payoff'] as const) void this.load(name)
  }

  private async load(name: Clip) {
    try {
      const response = await fetch('/' + name + '.mp3', { signal: AbortSignal.timeout(12000) })
      if (!response.ok) throw new Error(response.statusText)
      this.buffers[name] = await this.ctx.decodeAudioData(await response.arrayBuffer())
    } catch {
      this.buffers[name] = null
    }
  }

  get fallback() {
    return this.buffers.score === null
  }

  restart() {
    this.loop?.stop()
    this.speaking?.stop()
    this.loop = this.speaking = undefined
    this.voices = ['intro']
    this.encouraged = false
    this.scoreGain.gain.cancelScheduledValues(this.ctx.currentTime)
    this.scoreGain.gain.value = .39
  }

  update(success: boolean) {
    if (success && !this.encouraged) {
      this.encouraged = true
      this.voices.push('payoff')
    }
    if (this.buffers.score && !this.loop) {
      this.loop = this.ctx.createBufferSource()
      this.loop.buffer = this.buffers.score
      this.loop.loop = true
      this.loop.connect(this.scoreGain)
      this.loop.start()
    }
    if (this.speaking || !this.voices.length) return
    const buffer = this.buffers[this.voices[0]]
    if (buffer === undefined) return
    this.voices.shift()
    if (!buffer) return
    const line = this.speaking = this.ctx.createBufferSource()
    const voice = this.ctx.createGain()
    voice.gain.value = 1.45
    line.buffer = buffer
    line.connect(voice).connect(this.output)
    this.scoreGain.gain.setTargetAtTime(.16, this.ctx.currentTime, .045)
    line.onended = () => {
      if (this.speaking !== line) return
      this.speaking = undefined
      this.scoreGain.gain.setTargetAtTime(.39, this.ctx.currentTime, .22)
    }
    line.start()
  }
}
