import { commands } from './physics.js'

const buttons = {
  left: ['Air roll left', 'KeyQ', 4],
  right: ['Air roll right', 'KeyE', 5],
  free: ['Free air roll', 'ShiftLeft', 2],
  boost: ['Boost', 'Space', 1],
  camera: ['Camera', 'KeyC', 3],
  retry: ['Retry target', 'KeyR', 0],
  skip: ['Skip target', 'KeyN', 8],
  pause: ['Pause', 'Escape', 9],
}
export const bindings = {
  up: ['Stick up', 'KeyW'],
  down: ['Stick down', 'KeyS'],
  west: ['Stick left', 'KeyA'],
  east: ['Stick right', 'KeyD'],
  ...buttons,
}
const defaults = (index) =>
  Object.fromEntries(
    Object.entries(bindings)
      .filter(([, v]) => v[index] != null)
      .map(([k, v]) => [k, v[index]]),
  )
export function defaultSettings() {
  return {
    deadzone: 0.08,
    sensitivity: 1.4,
    shape: 'cross',
    invert: false,
    camera: 0,
    fov: 110,
    sound: true,
    axes: 0,
    keys: defaults(1),
    pad: defaults(2),
  }
}
export function readSettings() {
  const values = defaultSettings()
  try {
    const saved = JSON.parse(localStorage.getItem('footy.settings.1'))
    if (saved) return { ...values, ...saved }
  } catch {
    /* Training still works when storage is disabled. */
  }
  return values
}
export function save(settings) {
  try {
    localStorage.setItem('footy.settings.1', JSON.stringify(settings))
  } catch {}
}

export function keyLabel(code) {
  return (
    {
      Space: 'Space',
      Escape: 'Esc',
      ShiftLeft: 'Shift',
      ShiftRight: 'R Shift',
      ControlLeft: 'Ctrl',
      ControlRight: 'R Ctrl',
      AltLeft: 'Alt',
      ArrowRight: '→',
      ArrowLeft: '←',
      ArrowUp: '↑',
      ArrowDown: '↓',
    }[code] || code.replace(/^(Key|Digit)/, '')
  )
}
const xbox = [
  'A',
  'B',
  'X',
  'Y',
  'LB',
  'RB',
  'LT',
  'RT',
  'View',
  'Menu',
  'LS',
  'RS',
  '↑',
  '↓',
  '←',
  '→',
  'Guide',
]
const ps = [
  '✕',
  '○',
  '□',
  '△',
  'L1',
  'R1',
  'L2',
  'R2',
  'Create',
  'Options',
  'L3',
  'R3',
  '↑',
  '↓',
  '←',
  '→',
  'PS',
  'Touch',
]
export function padLabel(number, playStation) {
  return (playStation ? ps : xbox)[number] || 'B' + number
}
export function bind(map, action, code) {
  const other = Object.keys(map).find((a) => map[a] === code)
  if (other) map[other] = map[action]
  map[action] = code
}

export function controls(settings, action, capture, unlock) {
  const held = new Set(),
    touch = new Set()
  let previous = new Set(),
    lastPad = null
  const stick = { x: 0, y: 0 }
  const clear = () => {
    held.clear()
    touch.clear()
    stick.x = stick.y = 0
  }
  window.addEventListener('blur', clear)
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || (e.ctrlKey && e.code !== 'ControlLeft' && e.code !== 'ControlRight')) return
    unlock()
    if (!e.repeat && capture('keys', e.code)) {
      e.preventDefault()
      return
    }
    const name = Object.keys(settings.keys).find((k) => settings.keys[k] === e.code)
    if (!name || document.querySelector('dialog[open]')) return
    if (e.code === 'Space' && e.target.matches('button:focus-visible')) return
    e.preventDefault()
    if (!e.repeat) {
      held.add(name)
      action(name)
    }
  })
  window.addEventListener('keyup', (e) => {
    for (const [name, code] of Object.entries(settings.keys)) if (code === e.code) held.delete(name)
  })
  // Footer controls are rebuilt when switching input devices.
  document.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('[data-press]')
    if (!el) return
    const name = el.dataset.press
    el.setPointerCapture(e.pointerId)
    touch.add(name)
    el.addEventListener('lostpointercapture', () => touch.delete(name), { once: true })
  })
  const padEl = document.getElementById('stick')
  function move(e) {
    if (!padEl.hasPointerCapture(e.pointerId)) return
    const box = padEl.getBoundingClientRect()
    const x = ((e.clientX - box.left) / box.width) * 2 - 1,
      y = ((e.clientY - box.top) / box.height) * 2 - 1
    const r = Math.max(1, Math.hypot(x, y))
    stick.x = x / r
    stick.y = y / r
  }
  padEl.addEventListener('pointerdown', (e) => {
    padEl.setPointerCapture(e.pointerId)
    move(e)
  })
  padEl.addEventListener('pointermove', move)
  padEl.addEventListener('lostpointercapture', () => {
    stick.x = stick.y = 0
  })

  function poll() {
    let pad
    try {
      pad = Array.from(navigator.getGamepads?.() || []).find((p) => p?.connected)
    } catch {}
    const pressed = new Set()
    if (pad) {
      pad.buttons.forEach((v, i) => {
        if (v.pressed || v.value > 0.5) pressed.add(i)
      })
      if (lastPad !== pad.id) previous = new Set()
      for (const b of pressed)
        if (!previous.has(b)) {
          unlock()
          if (!capture('pad', b)) action(Object.keys(settings.pad).find((k) => settings.pad[k] === b))
        }
    }
    lastPad = pad?.id
    previous = pressed
    const down = (k) => held.has(k) || touch.has(k) || pressed.has(settings.pad[k])
    const x = Number(down('east')) - Number(down('west')) || stick.x || pad?.axes[settings.axes] || 0
    const y = Number(down('down')) - Number(down('up')) || stick.y || pad?.axes[settings.axes + 1] || 0
    const active = Object.fromEntries(Object.keys(bindings).map((k) => [k, down(k)]))
    const input = commands(x, y, active, settings)
    const isPS = /playstation|dualshock|dualsense|054c|wireless controller/i.test(pad?.id || '')
    return { input, x, y, active, device: pad ? (isPS ? 'PlayStation' : 'Gamepad') : 'Keyboard', isPS }
  }
  return { poll, clear }
}
