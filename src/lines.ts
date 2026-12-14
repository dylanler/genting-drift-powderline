import type { Drive } from './route.ts'

export type Gate = { at: number; inside: number; turnIn: number; targetSpeed: number }
export const halfZone = 10
export const bankEdge = 0.45
export const raiseEdge = 2.55

type Call = 'bank' | 'raise' | 'close' | 'miss' | 'hit'

// Distances are measured along the road. Moving slowly through a zone or
// switching to cruise and back cannot collect the same line twice.
export class Lines {
  readonly gates: readonly Gate[]
  index = 0
  pot = 0
  chain = 0
  bestChain = 0
  cleared = 0
  saves = 0
  call?: { kind: Call; time: number; amount: number; side: number }
  private slidAt = -Infinity
  private handAt = -Infinity
  private nearAt = -Infinity
  private nearSide = 0
  private closest = Infinity
  private nextSave = 0

  constructor(gates: Gate[]) {
    this.gates = gates
  }

  get next(): Gate | undefined {
    return this.gates[this.index]
  }

  get raiseMultiplier() {
    return Math.min(this.chain + 2, 6)
  }

  // Account for reaction time and deceleration before the turn tightens.
  brakingCue(d: Drive) {
    const gate = this.next
    if (!gate || d.speed < gate.targetSpeed + 1.5) return
    const brakingDistance = (d.speed ** 2 - gate.targetSpeed ** 2) / (2 * 18)
    if (gate.turnIn - d.distance <= brakingDistance + d.speed * .75) {
      return Math.floor(gate.targetSpeed * 3.6 / 5) * 5
    }
  }

  resetRisk() {
    this.chain = this.pot = 0
    this.nearSide = 0
    this.slidAt = this.handAt = -Infinity
    this.call = undefined
  }

  impact(d: Drive) {
    const lost = this.pot
    this.resetRisk()
    this.call = { kind: 'hit', time: d.elapsed, amount: lost, side: Math.sign(d.offset) }
  }

  private rail(d: Drive, sliding: boolean) {
    const gap = d.clearance
    if (!this.nearSide && sliding && gap < 0.55 && d.distance >= this.nextSave) {
      this.nearAt = d.elapsed
      this.nearSide = Math.sign(d.offset)
      this.closest = gap
    }
    if (!this.nearSide) return
    this.closest = Math.min(gap, this.closest)
    if (d.elapsed - this.nearAt > 1 || d.speed < 10) {
      this.nearSide = 0
    } else if (gap > 1.18) {
      const amount = 300 + Math.round(450 * (1 - this.closest / 0.55))
      d.score += amount
      this.saves++
      this.call = { kind: 'close', time: d.elapsed, amount, side: this.nearSide }
      this.nextSave = d.distance + 45
      this.nearSide = 0
    }
  }

  tick(d: Drive, hand: boolean) {
    const gate = this.next
    if (gate && d.distance > gate.at + halfZone) {
      this.index++
      if (!d.auto && !d.hit) {
        this.call = { kind: 'miss', time: d.elapsed, amount: this.pot, side: 0 }
        this.pot = this.chain = 0
      }
    }
    if (d.auto || d.hit) return

    // Allow a flick before entry, and a brief straightening interval as the
    // player countersteers. Ordinary steering or inherited cruise yaw won't do.
    if (hand) this.handAt = d.elapsed
    if (d.drift > 0.21 && d.elapsed - this.handAt < 0.32) this.slidAt = d.elapsed
    const sliding = d.speed >= 10 && d.elapsed - this.slidAt <= 0.14
    this.rail(d, sliding)
    if (!gate || !sliding || Math.abs(d.distance - gate.at) > halfZone) return

    const across = d.offset * gate.inside
    if (across < bankEdge && across > -raiseEdge) return
    this.index++
    this.cleared++
    const base = 250 + Math.round(d.combo * 100)
    const side = Math.sign(d.offset)
    if (across <= -raiseEdge) {
      this.pot += base * this.raiseMultiplier
      this.chain++
      this.bestChain = Math.max(this.bestChain, this.chain)
      this.call = { kind: 'raise', time: d.elapsed, amount: this.pot, side }
    } else {
      const amount = base + this.pot
      d.score += amount
      this.call = { kind: 'bank', time: d.elapsed, amount, side }
      this.chain = this.pot = 0
    }
  }
}
