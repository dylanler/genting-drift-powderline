import { vec, clamp, ease } from './math.ts'
import { Lines, type Gate } from './lines.ts'

const climb = 0.064
const slideForce = 0.17
export const length = 1160 / climb
// Heading integration in metres keeps the tyre contact frame and the road in sync.
const points = [{ x: 0, z: 0, angle: 0 }]
const turns = [
  [412, 0.0065],
  [121, -0.013],
  [63, 0.001],
  [124, 0.0195],
  [110, -0.012],
  [88, -0.004],
  [92, -0.029],
  [164, 0.005],
  [132, 0.016],
  [98, -0.011],
  [127, -0.012],
  [139, 0.018],
  [125, -0.003],
  [105, -0.024],
  [135, 0.016],
  [84, 0.003],
  [148, 0.012],
  [120, -0.018],
  [109, 0.023],
  [166, -0.011],
]
const gates: Gate[] = []
let i = 0
for (let segment = 0; i < length + 1100; segment++) {
  const [span, k] = turns[segment % turns.length]
  // Place the lines past the curvature transition. The long sweeper has
  // multiple clipping points so the opening teaches both lines in seconds.
  if (Math.abs(k) >= 0.005) {
    const clips = span > 300 ? [106, 202, 298, 385] : [Math.round(span * 0.61)]
    for (const clip of clips) {
      const at = i + clip - 220
      if (at <= 40 || at >= length - 24) continue
      // Leave about a third of the handbrake's steering authority in reserve.
      const targetSpeed = Math.sqrt(5.4 / (slideForce * Math.abs(k)))
      gates.push({ at, inside: Math.sign(k), turnIn: i - 220 + 25, targetSpeed })
    }
  }
  const last = turns[(segment + turns.length - 1) % turns.length][1]
  for (let j = 0; j < span; j++, i++) {
    const cur = points[i]
    const angle = cur.angle + k + (segment ? last - k : 0) * clamp(1 - j / 34)
    points.push({ angle, x: cur.x + Math.sin(angle), z: cur.z - Math.cos(angle) })
  }
}
export function road(d: number) {
  const s = d + 220
  const n = Math.floor(s),
    a = points[n],
    b = points[n + 1],
    t = s - n
  const angle = a.angle + (b.angle - a.angle) * t
  const x = a.x + (b.x - a.x) * t,
    z = a.z + (b.z - a.z) * t
  const y = d * climb
  const right = vec(Math.cos(angle), 0, Math.sin(angle))
  return {
    angle,
    x,
    y,
    z,
    right,
    at: (lateral = 0, height = 0) => vec(x + right.x * lateral, y + height, z + right.z * lateral),
  }
}
export const curve = (d: number) => (road(d + 14).angle - road(d - 6).angle) / 20
export const locations = ['Genting Sempah', 'Gohtong Jaya', 'Awana', 'Chin Swee', 'SkyAvenue']
export class Drive {
  distance = 0
  speed = 22
  offset = -1.61
  lateral = 0
  steer = 0
  slip = 0.15
  drift = 0
  combo = 1
  best = 1
  score = 0
  elapsed = 0
  braking = false
  gas = false
  auto = true
  paused = false
  summit = false
  hit = 0
  keys = new Set<string>()
  lines = new Lines(gates)
  private flickUntil = 0
  get clearance() {
    return 5.02 - Math.abs(this.slip) * 0.8 - Math.abs(this.offset)
  }
  get altitude() {
    return Math.min(1760, 600 + Math.round(this.distance * climb))
  }
  get area() {
    return [6900, 10320, 14500, 17400].filter((d) => this.distance >= d).length
  }
  get gear() {
    return this.speed < 0.1 ? 'N' : String(1 + [11, 19, 27, 36, 46].filter((s) => this.speed > s).length)
  }
  get revs() {
    return this.speed < 0.1
      ? 0.08
      : 0.16 + (this.speed - [0, 0, 8, 15, 23, 32, 43][Number(this.gear)]) * 0.066
  }
  takeOver() {
    if (this.auto) {
      this.auto = false
      this.lateral = 0
      this.steer = 0
      // Prevent the cinematic yaw left over from cruise earning a free slide.
      this.slip = clamp(this.slip, -.165, .165)
      this.drift = 0
    }
  }
  press(code: string) {
    if (this.paused || this.summit) return
    this.takeOver()
    this.keys.add(code)
    if (code === 'Space') this.flickUntil = this.elapsed + 0.16
  }
  releaseControls() {
    this.keys.clear()
    this.flickUntil = 0
  }
  cruise() {
    this.auto = true
    this.combo = 1
    this.releaseControls()
    this.lines.resetRisk()
  }
  tick(dt: number, wet: number) {
    if (this.paused || this.summit || dt <= 0) return
    const k = this.keys
    const hand = k.has('Space') || this.elapsed < this.flickUntil
    this.hit = Math.max(0, this.hit - dt)
    const bend = curve(this.distance),
      next = curve(this.distance + 42)
    if (this.auto) {
      const target = 28.2 - 535 * Math.min(0.029, Math.abs(next) * 0.55 + Math.abs(bend) * 0.45)
      this.gas = this.speed < target
      this.braking = this.speed > target + 1
      this.speed = ease(this.speed, target, 0.96, dt)
      const lane = -1.92 + Math.sin(this.distance * 0.028) * 0.65 + clamp(bend * 70, -1.25, 1.25)
      this.offset = ease(this.offset, lane, 1.32, dt)
      this.steer = clamp(bend * 49, -1, 1)
      this.slip = ease(this.slip, clamp(bend * 21.4, -0.4, 0.4), 2.38, dt)
    } else {
      this.gas = k.has('KeyW') || k.has('ArrowUp')
      this.braking = hand || k.has('KeyS') || k.has('ArrowDown')
      const direction =
        Number(k.has('KeyD') || k.has('ArrowRight')) - Number(k.has('KeyA') || k.has('ArrowLeft'))
      this.steer = ease(this.steer, direction, 6.5, dt)
      const drag = 0.72 + 0.00217 * this.speed * this.speed
      this.speed = clamp(
        this.speed + ((this.gas ? 10.4 : 0) - (hand ? 7.2 : this.braking ? 20 : 0) - drag) * dt,
        0,
        57,
      )
      const lateralGoal =
        (this.steer * (hand ? 8 : 6) - bend * this.speed * this.speed * (hand ? slideForce : 0.093)) *
        clamp(this.speed / 6)
      this.lateral = ease(this.lateral, lateralGoal, hand ? 2.6 : 6.3 - wet * 1.9, dt)
      this.offset += this.lateral * dt
      const yaw =
        (this.steer * (hand ? 0.72 : 0.185) + bend * this.speed * (hand ? 0.98 : 0.25)) *
        clamp(this.speed / 7)
      this.slip = ease(this.slip, clamp(yaw, -0.83, 0.83), hand ? 5.8 : 4.6, dt)
      if (this.clearance < 0) {
        this.offset += Math.sign(this.offset) * this.clearance
        if (this.hit === 0) {
          this.speed *= 0.72
          this.hit = 0.65
          this.combo = 1
          this.lines.impact(this)
          this.lateral *= -0.6
        } else this.lateral = 0
      }
    }
    this.drift =
      clamp((Math.abs(this.slip) - 0.165) * 2.8) * clamp((this.speed - 5) / 8) * (this.hit ? 0 : 1)
    if (!this.auto && this.drift > 0.09) {
      this.combo = clamp(this.combo + dt * this.drift * 1.9, 1, 9.9)
      this.score += dt * 90 * this.combo * this.drift
      this.best = Math.max(this.combo, this.best)
    } else this.combo = Math.max(1, this.combo - 0.36 * dt)
    this.distance = Math.min(length, this.distance + dt * this.speed)
    this.elapsed += dt
    this.lines.tick(this, hand)
    if (this.distance === length) {
      this.score += this.lines.pot
      this.lines.pot = 0
      this.summit = true
      this.keys.clear()
    }
  }
}
