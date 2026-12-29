import { Euler, Quaternion, Vector3 } from 'three'
import { Rotation, angularError, holdTicks, HZ, TOLERANCE, HOLD_TICKS } from './physics.js'

export const modes = [
  ['Cardinal Mastery', 'Learn four core attitudes, one quarter turn at a time.', 'compass'],
  ['Recovery Snap', 'Stabilize a random tumble and return to the target.', 'recovery'],
  ['DAR Flow', 'Hold directional air roll and steer through each target.', 'rotate'],
  ['60s Time Attack', 'Lock as many targets as you can in one minute.', 'timer'],
]
const names = ['Hood', 'Right side', 'Inverted', 'Left side']
const toRad = Math.PI / 180
const attitude = (pitch, yaw, roll) =>
  new Quaternion().setFromEuler(new Euler(pitch * toRad, yaw * toRad, -roll * toRad, 'YXZ'))
const cardinals = names.map((name, i) => [name, attitude(0, 0, i * 90)])
const recoveries = [...cardinals, ['Nose up', attitude(90, 0, 0)], ['Reverse', attitude(0, 180, 0)]]
const tumble = new Vector3()

export class Trainer {
  constructor(mode = 0) {
    this.begin(mode)
  }
  begin(mode) {
    this.mode = mode
    this.body = new Rotation()
    this.hits = this.streak = this.bestStreak = this.ticks = this.round = 0
    this.completedTicks = this.efficiencySum = 0
    this.running = this.done = false
    this.next()
  }
  next() {
    const index = this.round++
    if (this.mode === 1) {
      const [name, q] = recoveries[[4, 0, 5, 2, 1, 3][index % 6]]
      this.target = q
      this.name = name
      do this.body.q.random()
      while (angularError(q, this.body.q) < Math.PI / 3)
      this.body.velocity.copy(tumble.randomDirection()).multiplyScalar(1.5 + Math.random() * 2)
    } else if (this.mode === 2) {
      // The first two gates teach roll timing. Then the nose drifts off-axis.
      const k = Math.floor(index / 2)
      const yaw = 22 * Math.sin(k * 1.6),
        pitch = 22 * Math.sin(k * 2.1)
      this.target = attitude(pitch, yaw, ((index + 1) % 4) * 90)
      this.name = k ? 'Gate ' + (index + 1) : names[(index + 1) % 4]
    } else {
      const seq = this.mode === 0 ? [1, 2, 3, 0, 3, 2, 1, 0] : [1, 3, 4, 2, 0, 5, 3, 0, 2, 4, 1, 5]
      const [name, q] = recoveries[seq[index % seq.length]]
      this.target = q
      this.name = name
    }
    this.startQ = this.body.q.clone()
    this.startV = this.body.velocity.clone()
    this.startAttempt()
  }
  startAttempt() {
    this.held = this.path = this.spin = this.spinDirection = 0
    this.error = this.initial = angularError(this.body.q, this.target)
    this.started = this.ticks
  }
  retry() {
    this.streak = 0
    this.body.q.copy(this.startQ)
    this.body.velocity.copy(this.startV)
    this.startAttempt()
  }
  skip() {
    this.streak = 0
    this.next()
    // Never hand out a free point for skipping to the current attitude.
    if (this.error < TOLERANCE) this.next()
  }
  get remaining() {
    return Math.max(0, 60 - this.ticks / HZ)
  }
  get average() {
    return this.hits ? Math.round((1000 * this.completedTicks) / (HZ * this.hits)) : 0
  }
  get efficiency() {
    return this.hits ? Math.round((100 * this.efficiencySum) / this.hits) : 0
  }
  step(input) {
    if (this.done) return
    if (!this.running && !(input.pitch || input.roll || input.yaw || input.boost)) return
    this.running = true
    this.ticks++
    this.path += this.body.step(input)
    this.error = angularError(this.body.q, this.target)
    const v = this.body.velocity
    this.held = holdTicks(this.held, this.error, v.length())
    let locked = this.held >= HOLD_TICKS
    if (this.mode === 2) {
      if (!input.dar || input.dar !== this.spinDirection) this.spin = 0
      this.spinDirection = input.dar
      if (input.dar) this.spin += Math.max(0, -input.dar * v.z) / HZ
      locked = this.spin >= Math.PI / 3 && this.error < TOLERANCE && Math.hypot(v.x, v.y) < 0.85
    }
    if (locked) {
      this.hits++
      this.bestStreak = Math.max(this.bestStreak, ++this.streak)
      this.completedTicks += this.ticks - this.started
      this.efficiencySum += Math.min(1, this.initial / Math.max(this.path + this.error, 1e-8))
      this.next()
    }
    if (this.mode === 3 && this.remaining <= 0) this.done = true
    return locked
  }
}
