import assert from 'node:assert/strict'
import test from 'node:test'
import { Drive, curve, length } from '../src/route.ts'
import { halfZone } from '../src/lines.ts'
import { lineView } from '../src/framing.ts'

test('clipping zones sit on distinct bends and cruise passes without earning a line', () => {
  const car = new Drive()
  let last = 0
  for (const gate of car.lines.gates) {
    assert.ok(gate.at - last > 2 * halfZone)
    assert.equal(gate.inside, Math.sign(curve(gate.at)))
    last = gate.at
  }
  assert.ok(last < length && last > length - 200)
  while (car.distance < 300) car.tick(1 / 90, 0)
  assert.equal(car.lines.index, 3)
  assert.equal(car.lines.cleared, 0)
  assert.equal(car.lines.call, undefined)
})

test('braking advice anticipates a hairpin and clears at the suggested speed', () => {
  const car = new Drive()
  car.takeOver()
  car.lines.index = car.lines.gates.findIndex(gate => gate.targetSpeed < 35)
  car.speed = 52
  car.distance = car.lines.next.turnIn - 120
  assert.equal(car.lines.brakingCue(car), undefined)
  car.distance += 60
  const target = car.lines.brakingCue(car)
  assert.ok(target > 100 && target < 130)
  car.speed = target / 3.6
  assert.equal(car.lines.brakingCue(car), undefined)
})

test('manual opening links a raise, rail recovery and banks on opposite sides', () => {
  const car = new Drive()
  const events = []
  const inputs = [
    [0, 'KeyW'],
    [96, 'KeyW', 'KeyA', 'Space'],
    [117, 'KeyW', 'KeyD', 'Space'],
    [171, 'KeyW'],
    [213, 'KeyW', 'KeyD', 'Space'],
    [276, 'KeyW', 'Space'],
    [300, 'KeyA', 'KeyS'],
    [321],
    [396, 'KeyW', 'KeyA', 'Space'],
    [453, 'KeyW'],
  ]
  for (let frame = 0; frame < 600; frame++) {
    if (inputs[0]?.[0] === frame) {
      const [, ...keys] = inputs.shift()
      for (const key of car.keys) if (!keys.includes(key)) car.keys.delete(key)
      for (const key of keys) if (!car.keys.has(key)) car.press(key)
    }
    for (let step = 0; step < 2; step++) {
      car.tick(1 / 120, 0)
      const call = car.lines.call
      if (call && call !== events.at(-1)) events.push(call)
    }
    assert.equal(car.hit, 0)
  }
  assert.deepEqual(events.map(e => e.kind), ['raise', 'close', 'bank', 'bank'])
  assert.deepEqual(events.map(e => e.side), [-1, -1, 1, -1])
  assert.ok(events[2].amount > events[0].amount)
  assert.equal(car.lines.saves, 1)
  assert.equal(car.lines.pot, 0)
  assert.equal(car.lines.cleared, 3)
})

function raised() {
  const car = new Drive()
  car.takeOver()
  car.distance = car.lines.next.at
  car.offset = -3
  car.slip = .55
  car.press('Space')
  car.tick(1 / 90, 0)
  assert.ok(car.lines.pot > 0)
  return car
}

test('a raise stays at risk across pause, can grow once per gate and clears on a miss', () => {
  const car = raised()
  const first = car.lines.pot
  car.paused = true
  car.tick(1, 0)
  assert.equal(car.lines.pot, first)
  car.paused = false
  car.tick(1 / 90, 0)
  assert.equal(car.lines.pot, first)
  car.distance = car.lines.next.at
  car.tick(1 / 90, 0)
  assert.ok(car.lines.pot > 2 * first)
  assert.equal(car.lines.bestChain, 2)
  const lost = car.lines.pot
  car.distance = car.lines.next.at + halfZone
  car.tick(1 / 90, 0)
  assert.equal(car.lines.pot, 0)
  assert.equal(car.lines.call.kind, 'miss')
  assert.equal(car.lines.call.amount, lost)
})

test('contact cancels a pending close call and loses the pot, cruise also forfeits it', () => {
  const car = raised()
  car.offset = -4.3
  car.tick(1 / 90, 0)
  car.offset = -5
  car.tick(1 / 90, 0)
  assert.equal(car.lines.call.kind, 'hit')
  assert.equal(car.lines.pot, 0)
  car.offset = 0
  for (let i = 0; i < 90; i++) car.tick(1 / 90, 0)
  assert.equal(car.lines.saves, 0)
  const auto = raised()
  auto.cruise()
  assert.equal(auto.lines.pot, 0)
  assert.equal(auto.keys.size, 0)
})

test('a short touch flick survives between frames, with grace to straighten before entry', () => {
  const car = new Drive()
  car.takeOver()
  car.distance = car.lines.next.at - halfZone - 3
  car.offset = 2
  car.slip = .55
  car.press('Space')
  car.keys.delete('Space')
  car.tick(1 / 90, 1)
  assert.equal(car.braking, true)
  car.releaseControls()
  car.slip = 0
  for (let i = 0; i < 12; i++) car.tick(1 / 90, 1)
  assert.equal(car.lines.call.kind, 'bank')
  assert.equal(car.lines.cleared, 1)
})

test('the chase lift continues through a collected gate and settles away from it', () => {
  const car = new Drive()
  const gate = car.lines.next
  assert.equal(lineView(car.lines, 0), 0)
  assert.equal(lineView(car.lines, gate.at - halfZone), 1)
  car.lines.index++
  assert.equal(lineView(car.lines, gate.at - halfZone), 1)
  assert.equal(lineView(car.lines, gate.at), 1)
  car.lines.index = car.lines.gates.length
  assert.equal(lineView(car.lines, length + 42), 0)
})

test('the summit cashes out the final pot once and restart resets progress', () => {
  const car = raised()
  const expected = car.score + car.lines.pot
  car.lines.index = car.lines.gates.length
  car.distance = length - .05
  car.slip = 0
  car.releaseControls()
  car.tick(1 / 90, 0)
  car.tick(1 / 90, 0)
  assert.equal(car.score, expected)
  assert.equal(car.lines.pot, 0)
  Object.assign(car, new Drive())
  assert.equal(car.lines.index, 0)
  assert.equal(car.lines.cleared, 0)
  assert.equal(car.lines.call, undefined)
})
