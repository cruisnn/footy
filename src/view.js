import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { buildCar, buildGhost } from './car.js'
import { arena, flare } from './arena.js'

export const cameras = ['Fixed Hover', 'Car-Follow Rear', 'Free Orbit']
const rad = Math.PI / 180
const origin = new T.Vector3()
const up = new T.Vector3(0, 1, 0)

export function createView(canvas, settings) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false })
  const camera = new T.PerspectiveCamera(70, 1, 1, 24000)
  const scene = new T.Scene()
  const env = new RoomEnvironment()
  const pmrem = new T.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(env, 0.03).texture
  scene.environmentIntensity = 0.48
  env.dispose()
  pmrem.dispose()
  const dust = arena(scene)
  scene.add(new T.HemisphereLight(0xfffaff, 0x93afff, 0.78))
  function sun(x, y, z, color, intensity) {
    const light = new T.DirectionalLight(color, intensity)
    light.position.set(x, y, z)
    scene.add(light)
  }
  sun(6, 10, 6, 0xffedd7, 1.56)
  sun(-5, 5, -4, 0xa9d3ff, 2.6)
  const car = buildCar()
  const ghost = buildGhost()
  scene.add(car, ghost.group)

  // A camera-facing tip keeps the arrow legible even when foreshortened.
  const tip = document.getElementById('nose')
  const ndc = new T.Vector3()
  function noseMarker() {
    ndc.set(0, 0, -87)
    ghost.group.localToWorld(ndc)
    ndc.project(camera)
    const offset = camera.view.offsetY
    const x = (ndc.x * w) / 2,
      y = (-ndc.y * h) / 2
    const scale = Math.min(1, h / 780, w / 740)
    tip.style.color = '#' + ghost.color.getHexString()
    tip.style.opacity = Math.min(1, Math.hypot(x, y) / 24)
    tip.style.transform =
      'translate(' + x + 'px,' + y + 'px) rotate(' + Math.atan2(y + offset, x) + 'rad) scale(' + scale + ')'
  }
  const puffs = Array.from({ length: 44 }, () => {
    const sprite = new T.Sprite(
      new T.SpriteMaterial({
        map: flare,
        depthWrite: false,
        transparent: true,
        blending: T.AdditiveBlending,
      }),
    )
    sprite.visible = false
    scene.add(sprite)
    return { sprite, v: new T.Vector3(), age: 1 }
  })
  let puffIndex = 0,
    emit = 0
  function boost(q, power, dt) {
    emit += power * dt * 56
    while (emit >= 1) {
      emit--
      const p = puffs[puffIndex++ % puffs.length]
      p.age = 0
      p.sprite.position.set(puffIndex % 2 ? -10 : 10, -5, 60).applyQuaternion(q)
      p.sprite.visible = true
      const rnd = () => (Math.random() - 0.5) * 53
      p.v.set(rnd(), rnd(), 96 + Math.random() * 116).applyQuaternion(q)
    }
    for (const p of puffs) {
      if (!p.sprite.visible) continue
      p.age += dt * 3.1
      p.sprite.visible = p.age < 1
      p.sprite.position.addScaledVector(p.v, dt)
      p.sprite.scale.setScalar(27 - 16 * p.age)
      p.sprite.material.color.set(p.age < 0.23 ? 0xffdb77 : 0xff6114)
      p.sprite.material.opacity = Math.max(0, 1 - p.age)
    }
  }

  const burst = new T.Mesh(
    new T.RingGeometry(1, 1.035, 96),
    new T.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      color: 0x42ff9c,
      blending: T.AdditiveBlending,
    }),
  )
  burst.visible = false
  scene.add(burst)
  let flash = 0
  const lock = () => {
    flash = 1
  }
  let azimuth = 0.68,
    elevation = 0.34,
    pointer = null
  canvas.addEventListener('pointerdown', (e) => {
    if (settings.camera !== 2) return
    canvas.setPointerCapture(e.pointerId)
    pointer = [e.clientX, e.clientY]
  })
  canvas.addEventListener('pointermove', (e) => {
    if (!pointer) return
    azimuth -= (e.clientX - pointer[0]) * 0.009
    elevation = T.MathUtils.clamp(elevation + (e.clientY - pointer[1]) * 0.009, -1.49, 1.49)
    pointer = [e.clientX, e.clientY]
  })
  canvas.addEventListener('lostpointercapture', () => {
    pointer = null
  })
  let w, h, fov, dist
  function render(game, input, dt) {
    if (w !== canvas.clientWidth || h !== canvas.clientHeight || fov !== settings.fov) {
      w = canvas.clientWidth
      h = canvas.clientHeight
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
      renderer.setSize(w, h, false)
      fov = settings.fov
      camera.aspect = w / h
      const aspect = Math.max(1.48, camera.aspect)
      camera.fov = (2 * Math.atan(Math.tan((fov * rad) / 2) / aspect)) / rad
      camera.updateProjectionMatrix()
      const zoom = Math.tan(55 * rad) / Math.tan((fov * rad) / 2)
      dist = 181 * Math.max(1, aspect / 1.84, 0.68 / camera.aspect) * (0.58 + 0.42 * zoom)
      if (h < 520) dist *= 1.23
      camera.setViewOffset(w, h, 0, w < 620 && h > 515 ? h * 0.036 : 0, w, h)
    }
    const q = game.body.q
    camera.up.copy(up)
    if (settings.camera === 1) {
      camera.position.set(0, 0.29, 0.957).applyQuaternion(q)
      camera.up.applyQuaternion(q)
    } else {
      const a = settings.camera === 2 ? azimuth : 0.68
      const e = settings.camera === 2 ? elevation : 0.34
      camera.position.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e))
    }
    camera.position.multiplyScalar(dist)
    camera.lookAt(origin)
    dust.rotation.y += dt * 0.012
    car.quaternion.copy(q)
    ghost.group.quaternion.copy(game.target)
    ghost.tint(game.error)
    boost(q, input.boost ? 1 : Math.abs(input.roll) * 0.56, dt)
    burst.visible = flash > 0
    if (flash > 0) {
      burst.quaternion.copy(camera.quaternion)
      burst.scale.setScalar(67 + 70 * (1 - flash))
      burst.material.opacity = flash * 0.9
      flash -= dt * 2.7
    }
    renderer.render(scene, camera)
    noseMarker()
  }
  return { render, lock }
}
