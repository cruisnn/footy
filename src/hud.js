import {
  Crosshair,
  Flame,
  Timer,
  Volume2,
  VolumeX,
  Settings,
  Pause,
  Keyboard,
  Gamepad2,
  ChevronDown,
  ChevronRight,
  RotateCcw,
  RotateCw,
  Camera,
  SkipForward,
  RefreshCw,
  X,
  Check,
  Play,
  Move3d,
  Compass,
  Target,
  Scan,
  ArrowRight,
  Award,
  SlidersHorizontal,
  Maximize,
  Minimize,
} from 'lucide'
import { modes } from './trainer.js'
import { cameras } from './view.js'
import { bindings, keyLabel, padLabel } from './controls.js'
import { HOLD_TICKS } from './physics.js'

const icons = {
  cross: Crosshair,
  streak: Flame,
  timer: Timer,
  sound: Volume2,
  mute: VolumeX,
  settings: Settings,
  pause: Pause,
  keyboard: Keyboard,
  pad: Gamepad2,
  down: ChevronDown,
  next: ChevronRight,
  retry: RotateCcw,
  right: RotateCw,
  camera: Camera,
  skip: SkipForward,
  rotate: RefreshCw,
  close: X,
  check: Check,
  play: Play,
  recovery: Move3d,
  compass: Compass,
  target: Target,
  scan: Scan,
  arrow: ArrowRight,
  award: Award,
  tune: SlidersHorizontal,
  full: Maximize,
  small: Minimize,
}
export function icon(name, size = 20) {
  const shape = icons[name]
    .map(([tag, props]) => {
      const args = Object.entries(props)
        .map(([k, v]) => k + '="' + v + '"')
        .join(' ')
      return '<' + tag + ' ' + args + '/>'
    })
    .join('')
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shape}</svg>`
}
export const $ = (id) => document.getElementById(id)
const key = (k) => `<kbd data-key="${k}"></kbd>`
function tool(id, ic, label) {
  return `<button id="${id}" title="${label}" aria-label="${label}" class="tool">${icon(ic)}</button>`
}
function stat(id, label, ic) {
  return `<div class="stat">${icon(ic, 19)}<div><span class="label">${label}</span><b id="${id}">0</b></div></div>`
}
export function buildHud() {
  $('hud').innerHTML = `
    <header>
      <div class="brand"><img src="${import.meta.env.BASE_URL}mark.svg" alt="">FOOTY</div>
      <button id="mode" aria-label="Training mode" class="glass"><span id="modeIcon"></span><span id="modeName"></span>${icon('down', 16)}</button>
      <div class="stats">${stat('hits', 'Locks', 'cross')}${stat('streak', 'Streak', 'streak')}${stat('average', 'Avg time', 'timer')}</div>
      <div class="tools">
        <button id="device" title="Input bindings"></button><i></i>
        ${tool('sound', 'sound', 'Mute sound')}${tool('full', 'full', 'Fullscreen')}${tool('settings', 'settings', 'Settings')}${tool('pause', 'pause', 'Pause')}
      </div>
    </header>
    <div class="objective">
      <div class="eyebrow"><i></i>${icon('scan', 16)} Target <i></i></div>
      <h1 id="target"></h1>
      <div id="objectiveHint"></div>
    </div>
    <div id="lock" role="status">${icon('check')} Locked</div>
    <div id="timing" hidden><span class="label">Time left</span><strong id="remaining"></strong><small id="best"></small></div>
    <div class="bottom">
      <section id="inputs" aria-label="Live controller">
        <div id="stick" aria-label="Virtual stick"><div id="knob"></div></div>
        <div class="rolls">
          <button data-press="left">${key('left')}${icon('retry', 15)} DAR L</button>
          <button data-press="right">${key('right')}${icon('right', 15)} DAR R</button>
        </div>
      </section>
      <section id="alignment">
        <div class="readout"><span class="label">Alignment</span><b id="percent"></b><span id="angle"></span></div>
        <div class="track"><div id="progress"></div></div>
        <div id="hint"></div>
      </section>
      <section id="cameraArea">
        <span class="label">Camera</span>
        <button id="camera">${icon('camera', 18)}<span id="cameraName"></span>${key('camera')}</button>
      </section>
    </div>
    <footer>
      <div id="guide"></div>
      <div class="actions">
        <button id="retry">${key('retry')}Retry</button>
        <button id="skip">${key('skip')}Skip ${icon('skip', 15)}</button>
      </div>
    </footer>
    <dialog id="panel" aria-labelledby="dialogTitle"></dialog>
  `
}

function put(id, value) {
  const el = $(id)
  if (el.textContent !== String(value)) el.textContent = value
}
export function indicators(settings, pad) {
  const gamepad = pad.device !== 'Keyboard'
  $('modeIcon').innerHTML = icon(modes[pad.mode][2], 19)
  put('modeName', modes[pad.mode][0])
  $('sound').innerHTML = icon(settings.sound ? 'sound' : 'mute')
  $('sound').title = settings.sound ? 'Mute sound' : 'Enable sound'
  $('sound').setAttribute('aria-label', $('sound').title)
  $('device').innerHTML = icon(gamepad ? 'pad' : 'keyboard', 20) + '<span>' + pad.device + '</span><em></em>'
  $('timing').hidden = pad.mode !== 3
  put('cameraName', cameras[settings.camera])
  $('arena').classList.toggle('orbit', settings.camera === 2)
  put(
    'objectiveHint',
    settings.camera === 2 ? 'Drag to orbit' : pad.mode === 2 ? 'Keep directional air roll held' : '',
  )
  $('guide').innerHTML =
    (gamepad
      ? '<span><kbd>' + (settings.axes ? 'RS' : 'LS') + '</kbd>Pitch / Yaw</span>'
      : '<span>' +
        key('up') +
        key('down') +
        'Pitch</span><span>' +
        key('west') +
        key('east') +
        'Yaw</span>') +
    '<span>' +
    key('left') +
    key('right') +
    'Air roll</span><button data-press="free">' +
    key('free') +
    'Free roll</button><button data-press="boost">' +
    key('boost') +
    'Boost</button>'
  for (const el of document.querySelectorAll('[data-key]')) {
    const k = el.dataset.key
    el.textContent = gamepad ? padLabel(settings.pad[k], pad.isPS) : keyLabel(settings.keys[k])
    el.title = bindings[k][0]
  }
}

export function telemetry(game, pad) {
  const degrees = (game.error * 180) / Math.PI
  const aligned = Math.round((1 - game.error / Math.PI) * 100)
  put('target', game.name)
  put('hits', game.hits)
  put('average', game.hits ? game.average + ' ms' : '—')
  put('streak', game.streak)
  put('percent', aligned + '%')
  put('angle', Math.round(degrees) + '° off')
  $('progress').style.width = aligned + '%'
  const flow = game.mode === 2
  put(
    'hint',
    flow
      ? 'Roll through the ghost within 10°'
      : game.held
        ? 'Locking… ' + Math.round((100 * game.held) / HOLD_TICKS) + '%'
        : degrees < 10
          ? 'Slow your rotation to lock'
          : game.mode === 3 && !game.running
            ? 'Move to start the clock'
            : game.mode === 1 && !game.running
              ? 'Move to start the tumble'
              : 'Hold within 10° for 0.25s to lock',
  )
  $('alignment').classList.toggle('holding', !!game.held)
  $('knob').style.transform = 'translate(' + pad.x * 133 + '%,' + pad.y * 133 + '%)'
  for (const el of document.querySelectorAll('[data-key]'))
    el.classList.toggle('pressed', pad.active[el.dataset.key])
  if (game.mode === 3) put('remaining', game.remaining.toFixed(1) + 's')
}
