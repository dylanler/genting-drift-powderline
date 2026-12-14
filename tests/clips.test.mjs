import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { Clips } from '../src/clips.ts'

function mixer(t, missing = []) {
  const started = []
  t.mock.method(globalThis, 'fetch', async url => ({
    ok: !missing.includes(url),
    arrayBuffer: async () => url,
  }))
  const ctx = {
    currentTime: 0,
    decodeAudioData: async data => data,
    createGain: () => ({
      gain: { setTargetAtTime() {}, cancelScheduledValues() {} },
      connect() {},
    }),
    createBufferSource: () => ({
      connect: dest => dest,
      start() { started.push(this) },
      stop() { this.stopped = true },
    }),
  }
  return { clips: new Clips(ctx, {}), started }
}

test('early success queues behind the intro, with one loop and one payoff per drive', async t => {
  const { clips, started } = mixer(t)
  clips.update(true)
  await setImmediate()
  assert.equal(started.length, 0)
  clips.update(true)
  assert.deepEqual(started.map(s => s.buffer), ['/score.mp3', '/intro.mp3'])
  assert.equal(started[0].loop, true)
  assert.equal(clips.fallback, false)
  started[1].onended()
  clips.update(false)
  assert.equal(started[2].buffer, '/payoff.mp3')
  clips.update(true)
  assert.equal(started.length, 3)
  clips.restart()
  assert.ok(started[0].stopped && started[2].stopped)
  clips.update(true)
  started[2].onended() // Delayed callback from the previous drive.
  clips.update(true)
  assert.equal(started.length, 5)
  started[4].onended()
  clips.update(false)
  assert.deepEqual(started.slice(3).map(s => s.buffer), ['/score.mp3', '/intro.mp3', '/payoff.mp3'])
})

test('fallback waits for score failure and a missing intro never blocks the payoff', async t => {
  const { clips, started } = mixer(t, ['/score.mp3', '/intro.mp3'])
  assert.equal(clips.fallback, false)
  await setImmediate()
  assert.equal(clips.fallback, true)
  clips.update(true)
  clips.update(true)
  assert.deepEqual(started.map(s => s.buffer), ['/payoff.mp3'])
})
