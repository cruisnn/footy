import { PerspectiveCamera } from 'three'

const rad = Math.PI / 180
const fixedAzimuth = 0.68
const fixedElevation = 0.34

export class FlightCamera extends PerspectiveCamera {
  azimuth = fixedAzimuth
  elevation = fixedElevation

  constructor() {
    super(70, 1, 1, 24000)
  }

  frame(w, h, horizontalFov) {
    // Three.js takes a vertical FOV. Limit the vertical span on narrow screens.
    const aspect = Math.max(1.48, w / h)
    const halfWidth = Math.tan((horizontalFov * rad) / 2)
    this.fov = (2 * Math.atan(halfWidth / aspect)) / rad
    this.setViewOffset(w, h, 0, w < 620 && h > 515 ? h * 0.036 : 0, w, h)
    const zoom = Math.tan(55 * rad) / halfWidth
    this.distance = 181 * Math.max(1, aspect / 1.84, 0.68 / this.aspect) * (0.58 + 0.42 * zoom)
    if (h < 520) this.distance *= 1.23
  }

  aim(mode, attitude) {
    this.up.set(0, 1, 0)
    if (mode === 1) {
      this.position.set(0, 0.29, 0.957).applyQuaternion(attitude)
      this.up.applyQuaternion(attitude)
    } else {
      const a = mode === 2 ? this.azimuth : fixedAzimuth
      const e = mode === 2 ? this.elevation : fixedElevation
      this.position.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e))
    }
    this.position.multiplyScalar(this.distance)
    this.lookAt(0, 0, 0)
  }
}
