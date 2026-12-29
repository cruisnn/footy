import { Quaternion, Vector3 } from 'three'

export const HZ = 120
export const DT = 1 / HZ
export const MAX_SPEED = 5.5
export const TORQUE = [-36.07956616966136, -12.1459978190807, 8.91962804287785]
export const DRAG = [-4.47166302201591, -2.798194258050845, -1.886491900437232]
export const TOLERANCE = Math.PI / 18
export const HOLD_TICKS = HZ / 4
export const SETTLED = 0.45
export const clamp = (v) => Math.max(-1, Math.min(1, v))

// The inputs are semantic: roll and yaw positive to the right, pitch positive up.
// Body basis in Three.js: (right, roof, tail). The coefficient basis is
// (nose, left, roof), so its signed commands are (-roll, pitch, -yaw).
export class Rotation {
  q = new Quaternion()
  velocity = new Vector3() // rad/s, expressed in the current body frame
  #before = new Vector3()
  #delta = new Quaternion()

  step({ roll = 0, pitch = 0, yaw = 0 }) {
    const v = this.velocity,
      avg = this.#before.copy(v)
    const p = clamp(pitch),
      y = clamp(yaw)
    // Pitch and yaw lose drag with stick deflection, even during reversals.
    v.x += (-TORQUE[1] * p + DRAG[1] * (1 - Math.abs(p)) * v.x) * DT
    v.y += (-TORQUE[2] * y + DRAG[2] * (1 - Math.abs(y)) * v.y) * DT
    v.z += (TORQUE[0] * clamp(roll) + DRAG[0] * v.z) * DT
    v.clampLength(0, MAX_SPEED)

    // Integrate the midpoint angular velocity using the quaternion exponential.
    avg.add(v).multiplyScalar(0.5)
    const arc = avg.length() * DT
    if (arc) {
      this.#delta.setFromAxisAngle(avg.normalize(), arc)
      this.q.multiply(this.#delta).normalize()
      // Keep angular momentum in world space as the local axes move.
      v.applyQuaternion(this.#delta.invert())
    }
    return arc
  }
}

export function angularError(a, b) {
  return 2 * Math.acos(Math.min(1, Math.abs(a.dot(b))))
}

export function holdTicks(previous, error, speed) {
  return error < TOLERANCE && speed < SETTLED ? previous + 1 : 0
}

export class FixedClock {
  remainder = 0
  advance(seconds, step) {
    this.remainder += seconds * HZ
    const ticks = Math.floor(this.remainder + 1e-9)
    this.remainder -= ticks
    for (let i = 0; i < ticks; i++) step()
    return ticks
  }
}

export function shapeStick(x, y, { deadzone = 0.08, sensitivity = 1.4, shape = 'cross' } = {}) {
  const scale = sensitivity / (1 - deadzone)
  if (shape === 'circle') {
    const radius = Math.hypot(x, y)
    if (radius <= deadzone) return [0, 0]
    const gain = ((Math.min(1, radius) - deadzone) * scale) / radius
    return [clamp(x * gain), clamp(y * gain)]
  }
  const axis = (a) => (Math.abs(a) <= deadzone ? 0 : clamp(Math.sign(a) * (Math.abs(a) - deadzone) * scale))
  return [axis(x), axis(y)]
}

export function commands(x, y, buttons, settings = {}) {
  const [horizontal, vertical] = shapeStick(x, y, settings)
  const dar = Number(!!buttons.right) - Number(!!buttons.left)
  return {
    pitch: settings.invert ? -vertical : vertical,
    yaw: buttons.free ? 0 : horizontal,
    roll: dar || (buttons.free ? horizontal : 0),
    dar,
    boost: !!buttons.boost,
  }
}
