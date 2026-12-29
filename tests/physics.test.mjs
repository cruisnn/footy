import test from 'node:test'
import assert from 'node:assert/strict'
import { Quaternion, Vector3 } from 'three'
import {
  FixedClock,
  Rotation,
  DT,
  HZ,
  MAX_SPEED,
  DRAG,
  TORQUE,
  angularError,
  holdTicks,
  HOLD_TICKS,
  TOLERANCE,
  SETTLED,
  commands,
  shapeStick,
} from '../src/physics.js'
import { Trainer } from '../src/trainer.js'
import { bind, defaultSettings } from '../src/controls.js'

function near(actual, expected, tolerance = 1e-12) {
  assert.ok(Math.abs(actual - expected) < tolerance, actual + ' vs ' + expected)
}
const neutral = commands(0, 0, {})
const right = commands(0, 0, { right: true })
const left = commands(0, 0, { left: true })
const radians = (d) => (d * Math.PI) / 180
function run(rate) {
  const b = new Rotation(),
    clock = new FixedClock()
  let ticks = 0
  for (let n = 0; n < 3 * rate; n++) {
    clock.advance(1 / rate, () => {
      b.step(commands(Math.sin(ticks / 45), Math.cos(ticks / 20), { right: ticks < 54, left: ticks > 300 }))
      ticks++
    })
  }
  assert.equal(ticks, 360)
  near(clock.remainder, 0, 1e-9)
  return b
}
test('120 Hz trajectory is invariant across render rates', () => {
  assert.equal(HZ, 120)
  const ref = run(120)
  for (const fps of [30, 60, 90, 144, 165, 240]) {
    const b = run(fps)
    assert.deepEqual(b.q, ref.q)
    assert.deepEqual(b.velocity, ref.velocity)
  }
})
test('full pitch integrates constant acceleration by its analytic arc', () => {
  const b = new Rotation()
  for (let i = 0; i < 30; i++) b.step({ pitch: 1 })
  near(b.velocity.x, 12.1459978190807 * 0.25)
  near(angularError(b.q, new Quaternion()), 0.5 * 12.1459978190807 * 0.25 ** 2)
})
for (const [key, axis, sign, crossing] of [
  ['roll', 'z', -1, 81],
  ['pitch', 'x', 1, 96],
  ['yaw', 'y', -1, 106],
]) {
  test(`full ${key} from rest first crosses 180° on tick ${crossing} in either direction`, () => {
    for (const direction of [-1, 1]) {
      const b = new Rotation()
      for (let tick = 1; tick <= crossing; tick++) {
        b.step({ [key]: direction })
        // A shortest-arc error would fold back below π after the crossing.
        const angle = 2 * Math.atan2(sign * direction * b.q[axis], b.q.w)
        assert.equal(angle >= Math.PI, tick === crossing, `${key} ${direction} at tick ${tick}: ${angle} rad`)
      }
    }
  })
}
test('combined rotations respect a vector cap of 5.5 rad/s and preserve unit attitude', () => {
  const b = new Rotation()
  let peak = 0
  for (let i = 0; i < 12000; i++) {
    b.step({ pitch: 1, yaw: -0.75, roll: 1 })
    peak = Math.max(peak, b.velocity.length())
    near(b.q.length(), 1)
  }
  near(peak, 5.5)
  near(MAX_SPEED, 5.5)
})
test('down raises the nose and right yaws right in the rendered coordinates', () => {
  for (const [x, y, axis, sign] of [
    [0, 1, 'y', 1],
    [0, -1, 'y', -1],
    [1, 0, 'x', 1],
    [-1, 0, 'x', -1],
  ]) {
    const b = new Rotation()
    b.step(commands(x, y, {}))
    assert.ok(new Vector3(0, 0, -1).applyQuaternion(b.q)[axis] * sign > 0)
    near(b.velocity.length(), (x ? 8.91962804287785 : 12.1459978190807) / 120)
  }
  assert.equal(commands(0, 1, {}, { invert: true }).pitch, -1)
})
test('directional roll lowers the requested wing with full initial torque', () => {
  for (const [input, s] of [
    [right, 1],
    [left, -1],
  ]) {
    const b = new Rotation()
    b.step(input)
    assert.ok(new Vector3(s, 0, 0).applyQuaternion(b.q).y < 0)
    near(b.velocity.z, (-s * 36.07956616966136) / 120)
  }
})
test('zero input decays exponentially at the specified per-axis rates', () => {
  for (const [k, d] of [
    ['z', -4.47166302201591],
    ['x', -2.798194258050845],
    ['y', -1.886491900437232],
  ]) {
    const b = new Rotation()
    b.velocity[k] = 4
    for (let i = 0; i < 120; i++) b.step(neutral)
    near(b.velocity[k], 4 * (1 + d * DT) ** 120)
  }
})
test('partial pitch and yaw scale drag with input magnitude in both directions, roll keeps full drag', () => {
  for (const [i, axis, key, sign] of [
    [0, 'z', 'roll', -1],
    [1, 'x', 'pitch', 1],
    [2, 'y', 'yaw', -1],
  ]) {
    for (const power of [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1]) {
      const b = new Rotation()
      b.velocity[axis] = sign * 2
      b.step({ [key]: power })
      const drag = DRAG[i] * 2 * (i === 0 ? 1 : 1 - Math.abs(power))
      near(b.velocity[axis], sign * (2 + DT * (Math.abs(TORQUE[i]) * power + drag)))
    }
  }
})
test('full pitch and yaw reversals cancel the initial rate in exactly as many ticks', () => {
  for (const [key, axis] of [
    ['pitch', 'x'],
    ['yaw', 'y'],
  ]) {
    const b = new Rotation()
    for (let i = 0; i < 30; i++) b.step({ [key]: 1 })
    const peak = b.velocity[axis]
    for (let i = 0; i < 30; i++) b.step({ [key]: -1 })
    near(b.velocity[axis], 0)
    for (let i = 0; i < 30; i++) b.step({ [key]: -1 })
    near(b.velocity[axis], -peak)
  }
})
test('angular error uses the shortest full 3D arc, symmetric and antipode-invariant', () => {
  const a = new Quaternion().setFromAxisAngle(new Vector3(1, 2, 3).normalize(), 1.25)
  const b = a.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), radians(251)))
  const neg = new Quaternion(...b.toArray().map((n) => -n))
  near(angularError(a, b), radians(109))
  near(angularError(b, a), angularError(a, neg))
  near(angularError(b, neg), 0, 1e-7)
})
test('lock requires 30 uninterrupted steps with strict error and speed bounds', () => {
  assert.equal(HOLD_TICKS, 30)
  assert.equal(holdTicks(29, TOLERANCE, 0.1), 0)
  assert.equal(holdTicks(29, radians(2), SETTLED), 0)
  assert.equal(holdTicks(29, radians(9.99), 0.449), 30)
  const g = new Trainer()
  for (let i = 0; i < 113; i++) assert.equal(g.step(i < 23 ? right : neutral), false)
  assert.equal(g.held, 29)
  assert.ok(g.step(neutral))
  assert.equal(g.hits, 1)
  assert.equal(g.average, 950)
  assert.equal(g.name, 'Inverted')
  assert.equal(g.held, 0)
})
test('cross and radial deadzones, default sensitivity, and per-axis clamp', () => {
  assert.deepEqual(shapeStick(-0.08, 0.08), [0, 0])
  near(shapeStick(0.54, -0.54)[0], 0.7)
  assert.deepEqual(shapeStick(-1, 1), [-1, 1])
  assert.deepEqual(shapeStick(0.05, 0.05, { shape: 'circle' }), [0, 0])
  assert.equal(shapeStick(0.07, 0.07)[0], 0)
  assert.ok(shapeStick(0.07, 0.07, { shape: 'circle' })[0] > 0)
  near(shapeStick(0.5, 0, { deadzone: 0.25, sensitivity: 1.5 })[0], 0.5)
})
test('free roll redirects yaw, while DAR allows simultaneous yaw and pitch', () => {
  assert.deepEqual(commands(1, -1, { free: true }), { roll: 1, pitch: -1, yaw: 0, dar: 0, boost: false })
  assert.deepEqual(commands(1, -1, { left: true }), { roll: -1, pitch: -1, yaw: 1, dar: -1, boost: false })
  assert.equal(commands(0, 0, { left: true, right: true }).roll, 0)
})
test('keyboard and standard pad bindings swap conflicts without losing controls', () => {
  const { keys, pad } = defaultSettings()
  bind(keys, 'left', 'KeyE')
  assert.equal(keys.right, 'KeyQ')
  bind(pad, 'left', 2)
  assert.equal(pad.free, 4)
  assert.equal(pad.left, 2)
})
test('recovery begins with a real tumble, and retry restores orientation and velocity', () => {
  const g = new Trainer(1)
  assert.ok(g.initial >= Math.PI / 3)
  const start = g.body.q.clone(),
    spin = g.body.velocity.clone()
  assert.ok(spin.length() >= 1.5)
  g.step(right)
  assert.ok(angularError(start, g.body.q) > 0)
  g.retry()
  assert.deepEqual(g.body.q, start)
  assert.deepEqual(g.body.velocity, spin)
})
test('DAR gates require continuous directional roll, not the free roll modifier', () => {
  const g = new Trainer(2),
    f = new Trainer(2)
  const events = []
  for (let tick = 1; tick <= 90; tick++) {
    if (g.step(right)) events.push(tick)
    f.step(commands(1, 0, { free: true }))
  }
  assert.equal(f.hits, 0)
  assert.deepEqual(events, [43, 77])
  assert.ok(g.target.x !== 0)
})
test('60s attack starts on input, counts hits, breaks streak on skip and ends at 7200 steps', () => {
  const g = new Trainer(3)
  for (let i = 0; i < 1000; i++) g.step(neutral)
  assert.equal(g.remaining, 60)
  for (let i = 0; i < 120; i++) g.step(i < 23 ? right : neutral)
  assert.equal(g.hits, 1)
  assert.equal(g.streak, 1)
  assert.ok(g.efficiency >= 99)
  g.skip()
  assert.equal(g.streak, 0)
  for (let i = 120; i < 7199; i++) g.step(neutral)
  assert.equal(g.done, false)
  g.step(neutral)
  assert.equal(g.done, true)
  g.step(left)
  assert.equal(g.ticks, 7200)
})
