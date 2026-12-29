import test from 'node:test'
import assert from 'node:assert/strict'
import { Euler, Quaternion, Vector3 } from 'three'
import { FlightCamera } from '../src/camera.js'
import { defaultSettings } from '../src/controls.js'

const settings = defaultSettings()
test('default desktop projection spans 110° horizontally', () => {
  const camera = new FlightCamera()
  for (const [w, h] of [[1440, 900], [1920, 1080], [2560, 1080]]) {
    camera.frame(w, h, settings.fov)
    const ray = (x) => new Vector3(x, 0, 0).applyMatrix4(camera.projectionMatrixInverse)
    const degrees = (ray(-1).angleTo(ray(1)) * 180) / Math.PI
    assert.ok(Math.abs(degrees - 110) < 1e-10)
  }
})

test('Fixed Hover keeps a level world horizon through a tumble and after leaving Car-Follow', () => {
  const camera = new FlightCamera()
  camera.frame(1440, 900, settings.fov)
  camera.aim(settings.camera, new Quaternion())
  const initial = camera.quaternion.clone()
  const tumble = new Quaternion().setFromEuler(new Euler(0.7, -0.5, 1.8))
  camera.aim(1, tumble)
  camera.aim(settings.camera, tumble)
  assert.ok(camera.quaternion.equals(initial))
  const right = new Vector3(1, 0, 0).applyQuaternion(camera.quaternion)
  assert.ok(Math.abs(right.y) < 1e-12)
  assert.ok(new Vector3(0, 1, 0).applyQuaternion(camera.quaternion).y > 0)
})
