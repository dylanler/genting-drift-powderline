import assert from 'node:assert/strict'
import test from 'node:test'
import { Drive, road, length, locations } from '../src/route.ts'

test('the automatic drive climbs every section and stops at SkyAvenue', () => {
  const car = new Drive()
  const passed = new Set()
  let height = car.altitude
  assert.equal(height, 600)
  // Exercise the lookahead and the trailing road segment at both route boundaries.
  for (let frame = 0; frame < 120000 && !car.summit; frame++) {
    car.tick(1 / 90, frame % 18000 < 9000 ? 1 : 0)
    assert.ok(car.altitude >= height && car.altitude <= 1760)
    assert.ok(Number.isFinite(car.speed) && Math.abs(car.offset) < 5.02)
    height = car.altitude
    passed.add(locations[car.area])
    if (frame % 90 === 0) {
      for (const ds of [-168, 448]) assert.ok(Number.isFinite(road(car.distance + ds).angle))
    }
  }
  assert.deepEqual([...passed], locations)
  assert.equal(car.summit, true)
  assert.equal(car.distance, length)
  assert.equal(height, 1760)
  assert.equal(car.best, 1)
  assert.equal(car.combo, 1)
  assert.equal(car.score, 0)
  assert.equal(car.lines.cleared, 0)
  assert.equal(car.lines.saves, 0)
  const end = car.elapsed
  car.tick(0.1, 0)
  assert.equal(car.elapsed, end)
})

test('taking over permits a handbrake slide and hitting a barrier resets the combo', () => {
  const car = new Drive()
  car.takeOver()
  car.keys = new Set(['KeyW', 'KeyD', 'Space'])
  for (let i = 0; i < 36; i++) car.tick(1 / 90, 1)
  assert.equal(car.auto, false)
  assert.ok(car.drift > 0.5 && car.score > 0 && car.combo > 1)
  const top = car.speed
  for (let i = 0; i < 300 && car.hit === 0; i++) car.tick(1 / 90, 1)
  assert.ok(car.hit > 0 && car.speed < top)
  assert.equal(car.combo, 1)
})

test('pause freezes motion and braking to a stop selects neutral', () => {
  const car = new Drive()
  car.paused = true
  car.tick(0.2, 0)
  assert.equal(car.distance, 0)
  car.paused = false
  car.takeOver()
  car.keys.add('ArrowDown')
  for (let i = 0; i < 200; i++) car.tick(1 / 90, 0)
  assert.equal(car.speed, 0)
  assert.equal(car.gear, 'N')
  assert.ok(Number.isFinite(car.revs))
})

test('cruise clears a live combo, preserves banked points and cannot transfer yaw into points', () => {
  const car = new Drive()
  car.press('KeyW')
  car.press('KeyD')
  car.press('Space')
  for (let i = 0; i < 45; i++) car.tick(1 / 90, 0)
  const earned = car.score
  const best = car.best
  assert.ok(earned > 0 && best > 1)
  car.cruise()
  assert.equal(car.combo, 1)
  while (car.distance < 266) car.tick(1 / 90, 1)
  assert.ok(car.drift > .09, 'the car still animates through bends on cruise')
  assert.equal(car.combo, 1)
  assert.equal(car.best, best)
  assert.equal(car.score, earned)
  car.takeOver()
  for (let i = 0; i < 9; i++) car.tick(1 / 90, 1)
  assert.equal(car.score, earned)
})
