import './style.css'
import { createView, cameras } from './view.js'
import { Trainer, modes } from './trainer.js'
import { $, icon, buildHud, indicators, telemetry } from './hud.js'
import {
  defaultSettings,
  readSettings,
  save,
  controls,
  bindings,
  bind,
  padLabel,
  keyLabel,
} from './controls.js'
import { FixedClock } from './physics.js'
import { sounds } from './audio.js'

buildHud()
const settings = readSettings()
const game = new Trainer()
const clock = new FixedClock()
const audio = sounds(settings)
const dialog = $('panel')
const device = controls(settings, action, capture, audio.unlock)
let pad = { device: 'Keyboard', isPS: false }
let screen = '',
  listening = '',
  currentTab = 'general',
  lastTime = 0
let view
try {
  view = createView($('arena'), settings)
} catch (error) {
  dialog.innerHTML =
    '<h2>WebGL 2 unavailable</h2><p>Enable hardware acceleration or open Footy in a browser with WebGL 2 support.</p>'
  dialog.showModal()
  throw error
}
function daily(score = 0) {
  const d = new Date()
  const key = 'footy.best.' + [d.getFullYear(), d.getMonth() + 1, d.getDate()].join('-')
  try {
    const best = Number(localStorage.getItem(key)) || 0
    if (score > best) localStorage.setItem(key, String(score))
    return Math.max(best, score)
  } catch {
    return score
  }
}
function refresh() {
  indicators(settings, { ...pad, mode: game.mode })
  $('best').textContent = 'Daily best · ' + daily()
}
function saveAndRefresh() {
  save(settings)
  refresh()
}
function close() {
  if (game.done) {
    if (screen !== 'result') show('result')
    return
  }
  screen = listening = ''
  device.clear()
  lastTime = performance.now()
  dialog.close()
  document.activeElement?.blur()
}
function begin(mode) {
  game.begin(mode)
  clock.remainder = 0
  close()
  refresh()
}
function action(name) {
  if (name === 'pause') {
    if (screen) close()
    else show('pause')
    return
  }
  if (screen) return
  if (name === 'retry') game.retry()
  if (name === 'skip') game.skip()
  if (name === 'camera') {
    settings.camera = (settings.camera + 1) % cameras.length
    saveAndRefresh()
  }
}
function capture(source, code) {
  if (!listening) return false
  if (source === 'keys' && code === 'Escape') {
    listening = ''
    show('settings')
    return true
  }
  if (source === currentTab) {
    bind(settings[source], listening, code)
    listening = ''
    saveAndRefresh()
    show('settings')
  }
  return true
}

function optionList(items, value) {
  return items
    .map((item, i) => `<option value="${i}" ${i === value ? 'selected' : ''}>${item}</option>`)
    .join('')
}
function slider(id, label, min, max, step) {
  return `<label class="row"><span>${label}</span>
    <input type="range" min="${min}" max="${max}" step="${step}" data-value="${id}" value="${settings[id]}">
    <output id="${id}">${id === 'fov' ? settings[id] + '°' : settings[id].toFixed(2)}</output></label>`
}
function renderSettings() {
  const tabs = ['general', 'keys', 'pad']
    .map(
      (tab, i) =>
        `<button data-tab="${tab}" class="${currentTab === tab ? 'active' : ''}">${['Training', 'Keyboard', 'Controller'][i]}</button>`,
    )
    .join('')
  let content
  if (currentTab === 'general') {
    content = `
      ${slider('deadzone', 'Controller deadzone', 0, 0.5, 0.01)}
      <label class="row">Deadzone shape<select data-value="shape"><option value="cross">Cross</option><option value="circle" ${settings.shape === 'circle' ? 'selected' : ''}>Circular</option></select></label>
      ${slider('sensitivity', 'Aerial sensitivity', 1, 5, 0.05)}
      <label class="row">Invert pitch<input type="checkbox" data-value="invert" ${settings.invert ? 'checked' : ''}></label>
      <label class="row">Camera<select data-value="camera">${optionList(['Ball-Cam Fixed Hover', 'Car-Follow Rear', 'Free Orbit Preview'], settings.camera)}</select></label>
      ${slider('fov', 'Field of view', 90, 110, 1)}
      <p>Point your nose along the arrow and line up your roof with the fin. Roll left with the left wing down.</p>`
  } else {
    const controller = currentTab === 'pad'
    const items = Object.entries(settings[currentTab])
      .map(([a, code]) => {
        const label = controller ? padLabel(code, false) + ' / ' + padLabel(code, true) : keyLabel(code)
        return `<div class="row">${bindings[a][0]}<button data-bind="${a}" class="bind ${a === listening ? 'capture' : ''}">${a === listening ? 'Press…' : label}</button></div>`
      })
      .join('')
    content = `<p>${controller ? 'Press a button on an Xbox or PlayStation controller to connect. ' : ''}Select a binding and press its replacement. Duplicates swap. Esc cancels.</p>
      ${controller ? `<label class="row">Pitch / yaw<select data-value="axes">${optionList(['Left stick', 'Right stick'], settings.axes / 2)}</select></label>` : ''}
      <div class="bindingList">${items}</div>`
  }
  return `<div class="tabs">${tabs}</div>${content}
    <div class="dialogActions"><button data-do="defaults">Reset this tab</button><button class="primary" data-do="close">Done ${icon('check', 16)}</button></div>`
}
function show(next) {
  screen = next
  device.clear()
  audio.throttle(0)
  const title = { mode: 'Training mode', settings: 'Settings', pause: 'Paused', result: 'Time’s up' }[next]
  let html
  if (next === 'mode') {
    html = modes
      .map(
        ([name, desc, ic], i) => `
      <button class="modeChoice ${i === game.mode ? 'selected' : ''}" data-mode="${i}">
        ${icon(ic, 23)}<div><b>${name}</b><p>${desc}</p></div>${icon(i === game.mode ? 'check' : 'next', 18)}
      </button>`,
      )
      .join('')
  } else if (next === 'settings') {
    html = renderSettings()
  } else {
    const result = next === 'result'
    const line = (a, b) => '<div class="row">' + a + '<strong>' + b + '</strong></div>'
    html = `<p>${modes[game.mode][0]}</p>
      ${line('Locks', game.hits)}${line('Best streak', game.bestStreak)}
      ${line('Average time', game.hits ? game.average + ' ms' : '—')}${line('Angular efficiency', game.hits ? game.efficiency + '%' : '—')}
      ${game.mode === 3 ? line('Daily best', daily()) : ''}
      <div class="dialogActions"><button data-do="mode">Change mode</button>
      ${result ? '' : '<button data-do="restart">Restart</button>'}
      <button class="primary" data-do="${result ? 'restart' : 'close'}">${icon('play', 17)}${result ? 'Try again' : 'Resume'}</button></div>`
  }
  const scroll = dialog.scrollTop
  dialog.innerHTML = `<div class="panelTitle"><h2 id="dialogTitle">${title}</h2>${next === 'result' ? '' : '<button aria-label="Close" data-do="close">' + icon('close') + '</button>'}</div>${html}`
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = listening ? scroll : 0
}
dialog.addEventListener('cancel', (e) => {
  e.preventDefault()
  close()
})
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) {
    const r = dialog.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close()
    return
  }
  const el = e.target.closest('button')
  if (!el) return
  const d = el.dataset
  listening = ''
  if (d.mode != null) return begin(Number(d.mode))
  if (d.tab) {
    currentTab = d.tab
    show('settings')
  }
  if (d.bind) {
    listening = d.bind
    show('settings')
  }
  if (d.do === 'close') close()
  if (d.do === 'restart') begin(game.mode)
  if (d.do === 'mode') show('mode')
  if (d.do === 'defaults') {
    const init = defaultSettings()
    if (currentTab === 'general') {
      for (const k of ['deadzone', 'shape', 'sensitivity', 'camera', 'invert', 'fov']) settings[k] = init[k]
    } else {
      settings[currentTab] = init[currentTab]
      if (currentTab === 'pad') settings.axes = init.axes
    }
    saveAndRefresh()
    show('settings')
  }
})
dialog.addEventListener('input', (e) => {
  const el = e.target,
    id = el.dataset.value
  if (!id) return
  if (id === 'invert') settings[id] = el.checked
  else if (id === 'shape') settings[id] = el.value
  else settings[id] = Number(el.value) * (id === 'axes' ? 2 : 1)
  if (el.type === 'range') $(id).value = id === 'fov' ? el.value + '°' : settings[id].toFixed(2)
  saveAndRefresh()
})
for (const id of ['pause', 'retry', 'skip', 'camera']) $(id).onclick = () => action(id)
$('mode').onclick = () => show('mode')
$('settings').onclick = () => {
  currentTab = 'general'
  show('settings')
}
$('device').onclick = () => {
  currentTab = pad.device === 'Keyboard' ? 'keys' : 'pad'
  show('settings')
}
$('sound').onclick = () => {
  settings.sound = !settings.sound
  if (settings.sound) audio.unlock()
  audio.throttle(0)
  saveAndRefresh()
}
$('full').hidden = !document.fullscreenEnabled
$('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    $('full').hidden = true
  }
}
document.addEventListener('fullscreenchange', () => {
  const active = !!document.fullscreenElement
  $('full').innerHTML = icon(active ? 'small' : 'full')
  $('full').title = active ? 'Exit fullscreen' : 'Fullscreen'
  $('full').setAttribute('aria-label', $('full').title)
})
window.addEventListener('pointerdown', audio.unlock)
window.addEventListener('blur', () => {
  audio.throttle(0)
  if (game.running && !screen) show('pause')
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden && !screen) show('pause')
})
const idle = { roll: 0, boost: false }
function frame(now) {
  const elapsed = lastTime ? Math.max(0, (now - lastTime) / 1000) : 0
  lastTime = now
  const old = pad.device
  pad = device.poll()
  if (old !== pad.device) refresh()
  if (!screen) {
    const input = pad.input
    clock.advance(elapsed, () => {
      if (game.step(input)) {
        view.lock()
        audio.lock(game.streak)
        $('lock').classList.remove('flash')
        void $('lock').offsetWidth
        $('lock').classList.add('flash')
      }
    })
    if (game.done) {
      daily(game.hits)
      show('result')
    }
    telemetry(game, pad)
    audio.throttle(screen ? 0 : input.boost ? 1 : Math.abs(input.roll) * 0.7)
  }
  view.render(game, screen ? idle : pad.input, Math.min(0.1, elapsed))
  requestAnimationFrame(frame)
}
refresh()
requestAnimationFrame(frame)
