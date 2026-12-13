import './style.css'
import {
  createIcons,
  ChevronLeft,
  ChevronRight,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  CircleHelp,
  Expand,
  Puzzle,
  Timer,
  Grid2x2,
  ChevronDown,
  Scan,
  Eye,
  Shuffle,
  LayoutGrid,
  Sparkles,
  Mouse,
  X,
  RotateCw,
  Check,
  Pause,
  Move,
  Magnet,
  Images,
  ArrowRight,
  RefreshCw,
  Play,
} from 'lucide'
import { memories, levels, artwork, twoDigits, clock } from './memories'
import { Jigsaw, type SavedGame } from './game'
import { Kopitiam } from './audio'
import { songket } from './gold'

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id)! as T
const icons = () =>
  createIcons({
    nameAttr: 'data-icon',
    icons: {
      ChevronLeft,
      ChevronRight,
      Volume2,
      VolumeX,
      Maximize,
      Minimize,
      CircleHelp,
      Expand,
      Puzzle,
      Timer,
      Grid2x2,
      ChevronDown,
      Scan,
      Eye,
      Shuffle,
      LayoutGrid,
      Sparkles,
      Mouse,
      X,
      RotateCw,
      Check,
      Pause,
      Move,
      Magnet,
      Images,
      ArrowRight,
      RefreshCw,
      Play,
    },
    attrs: { 'stroke-width': 1.9, 'aria-hidden': 'true' },
  })
const label = (id: string, text: string) => {
  el(id).title = text
  el(id).setAttribute('aria-label', text)
}
const pressed = (id: string, on: boolean) => el(id).setAttribute('aria-pressed', String(on))
const modal = el<HTMLDialogElement>('modal')
const audio = new Kopitiam()
const burst = songket(el('sparks'))
const table = el('table')
const rotateButton = el('rotate')
let toastTimeout = 0,
  winTimeout = 0,
  request = 0
let memory = 0,
  level = 1,
  elapsed = 0
let ticking = false,
  ready = false,
  ghost = true
const cache = new Map<string, SavedGame>()
const session = () => memory + '-' + level
const toast = (msg: string) => {
  window.clearTimeout(toastTimeout)
  el('toast').textContent = msg
  el('toast').classList.add('visible')
  toastTimeout = window.setTimeout(() => el('toast').classList.remove('visible'), 1800)
}
const game = new Jigsaw(el('game'), {
  score(placed, total) {
    el('placed').textContent = String(placed)
    el('total').textContent = String(total)
    const bar = el<HTMLProgressElement>('progress')
    bar.max = total
    bar.value = placed
  },
  pickup: () => audio.click(true),
  place: () => audio.click(),
  snap(p, complete) {
    audio.clack(complete)
    burst(p, complete)
  },
  activate() {
    ticking = true
  },
  edges: (active) => pressed('edges', active),
  demo(active) {
    el('solve').innerHTML = active
      ? '<i data-icon="pause"></i><span>Pause</span>'
      : '<i data-icon="sparkles"></i><span>Auto-solve</span>'
    label('solve', active ? 'Pause demo' : 'Auto-solve demo')
    icons()
  },
  complete() {
    ticking = false
    window.clearTimeout(winTimeout)
    winTimeout = window.setTimeout(() => {
      if (!modal.open) finished()
    }, 920)
  },
  select(p) {
    rotateButton.hidden = !p || !matchMedia('(pointer:coarse)').matches
    if (p) {
      rotateButton.style.left = Math.max(25, Math.min(innerWidth - 25, p.x + 25)) + 'px'
      rotateButton.style.top = Math.max(25, p.y - 48) + 'px'
    }
  },
  message: toast,
})
function show(content: string, style = '') {
  game.stopDemo()
  modal.className = style
  el('content').innerHTML = content
  icons()
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
}
const headline = (tag: string, title: string) =>
  `<div class="eyebrow"><b></b>${tag}<b></b></div><h2 id="dialogTitle">${title}</h2>`
function finished() {
  const m = memories[memory]
  show(
    `${headline('Memory complete', m.title)}
    <img class="complete-image" alt="${m.title}" src="${artwork(memory)}">
    <p class="caption">${m.caption}</p>
    <div class="stats">${el('total').textContent} pieces &nbsp; · &nbsp; ${clock(elapsed)}</div>
    <div class="actions"><button id="again"><i data-icon="refresh-cw"></i> Play again</button>
    <button class="primary" id="onward">Next memory <i data-icon="arrow-right"></i></button></div>`,
    'winner',
  )
  el('again').onclick = () => start(memory, level, true)
  el('onward').onclick = () => start(memory + 1, level)
}
function chooseLevel() {
  show(`${headline('New puzzle', 'Choose a difficulty')}
    <p>Start <em>${memories[memory].title}</em> with all the pieces loose. Master also rotates some pieces.</p>
    <div class="levels">${levels
      .map(
        (l, i) => `
      <button class="level ${level === i ? 'current' : ''}" id="mode${i}">
        <span class="grid" style="--rows:${l.rows};--cols:${l.cols}"></span>
        <strong>${l.name}</strong><span>${l.rows * l.cols} pcs</span>
      </button>`,
      )
      .join('')}</div>
    <button id="cancel" class="text-link">Back to the table</button>`)
  levels.forEach((_, i) => (el('mode' + i).onclick = () => start(memory, i, true)))
  el('cancel').onclick = () => modal.close()
}
function album() {
  show(
    `${headline('Pieceful Malaysia', 'Choose a memory')}
    <div class="memories">${memories
      .map(
        (m, i) => `
      <button class="memory ${memory === i ? 'current' : ''}" id="memory${i}">
        <img src="${artwork(i)}" alt="">
        <span><strong>${m.title}</strong><small>${m.place}</small></span>
        <i data-icon="${i === memory ? 'check' : 'chevron-right'}"></i>
      </button>`,
      )
      .join('')}</div>`,
    'collection',
  )
  memories.forEach(
    (_, i) => (el('memory' + i).onclick = () => (i === memory ? modal.close() : start(i, level))),
  )
}
function help() {
  show(`${headline('Kenangan MY', 'How to play')}
    <div class="help-list">
      <section><i data-icon="move"></i><div><strong>Drag a piece</strong><p>Move it onto the board. The first memory is partly assembled. Tap the piece count to start from scratch.</p></div></section>
      <section><i data-icon="rotate-cw"></i><div><strong>Rotate clockwise</strong><p>Right-click a piece or press R while hovering or dragging. On a touchscreen, tap a piece and use the rotate button.</p></div></section>
      <section><i data-icon="magnet"></i><div><strong>Snap together</strong><p>Drop matching pieces beside each other to move them as a group. Pieces lock when they fit the board.</p></div></section>
      <section><i data-icon="images"></i><div><strong>Take a peek</strong><p>Tap the photo for a reference, Ghost for a faint guide, or Edges to show only border pieces. Tap the title to browse memories.</p></div></section>
      <section><i data-icon="play"></i><div><strong>Unwind</strong><p>Scatter mixes loose pieces. Tidy lines them up. Auto-solve plays a demo you can pause at any time.</p></div></section>
    </div><button class="primary" id="gotIt">Back to the table</button>`)
  el('gotIt').onclick = () => modal.close()
}
async function start(index: number, mode: number, fresh = false) {
  const token = ++request
  window.clearTimeout(winTimeout)
  game.stopDemo()
  modal.close()
  const next = (index + memories.length) % memories.length
  const img = new Image()
  img.src = artwork(next)
  try {
    await img.decode()
  } catch {
    if (token !== request) return
    toast('Image unavailable. Tap the title to try again.')
    return
  }
  if (token !== request) return
  if (ready) cache.set(session(), game.save(elapsed))
  const first = !ready
  memory = next
  level = mode
  const saved = fresh ? undefined : cache.get(session())
  const item = memories[memory]
  elapsed = saved?.elapsed || 0
  ticking = false
  el('time').textContent = clock(elapsed)
  el('number').textContent = twoDigits(memory + 1) + ' / ' + twoDigits(memories.length)
  el('title').textContent = item.title
  el('title').classList.toggle('long', item.title.length > 20)
  el('place').textContent = item.place
  el('difficulty').textContent = levels[level].rows * levels[level].cols + ' pcs'
  el<HTMLImageElement>('ghostImage').src = img.src
  el<HTMLImageElement>('print').src = img.src
  game.load(level, img, first && memory === 0 && level === 1 && !fresh, saved)
  table.classList.add('ready')
  ready = true
}
function toolbar() {
  el('album').onclick = album
  el('prev').onclick = () => start(memory - 1, level)
  el('next').onclick = () => start(memory + 1, level)
  el('help').onclick = help
  el('photo').onclick = () => {
    const m = memories[memory]
    show(
      `<img class="reference" alt="${m.title}" src="${artwork(memory)}"><h2 id="dialogTitle">${m.title}</h2><span class="location">${m.place}</span>`,
      'view',
    )
  }
  el('close').onclick = () => modal.close()
  modal.onclick = (e) => {
    const rect = modal.getBoundingClientRect()
    if (e.target === modal && (e.x < rect.left || e.x > rect.right || e.y < rect.top || e.y > rect.bottom))
      modal.close()
  }
  el('level').onclick = chooseLevel
  el('edges').onclick = () => game.setEdges(!game.edges)
  el('ghost').onclick = () => {
    ghost = !ghost
    pressed('ghost', ghost)
    el('ghostImage').classList.toggle('hide', !ghost)
  }
  el('scatter').onclick = () => game.arrange(false)
  el('tidy').onclick = () => game.arrange(true)
  el('solve').onclick = () => (game.solved ? finished() : game.toggleDemo())
  rotateButton.onclick = () => game.rotate()
  el('sound').onclick = () => {
    audio.toggle()
    pressed('sound', audio.enabled)
    label('sound', audio.enabled ? 'Mute sound' : 'Enable sound')
    el('sound').innerHTML = '<i data-icon="' + (audio.enabled ? 'volume-2' : 'volume-x') + '"></i>'
    icons()
    if (audio.enabled) audio.click(true)
    toast(audio.enabled ? 'Kopitiam sounds on' : 'Sound off')
  }
  const syncFull = () => {
    const full = !!document.fullscreenElement || table.classList.contains('focus')
    el('full').innerHTML = '<i data-icon="' + (full ? 'minimize' : 'maximize') + '"></i>'
    label('full', full ? 'Exit full screen' : 'Full screen')
    icons()
  }
  document.addEventListener('fullscreenchange', syncFull)
  el('full').onclick = async () => {
    if (document.fullscreenElement) await document.exitFullscreen()
    else {
      try {
        await document.documentElement.requestFullscreen()
      } catch {
        table.classList.toggle('focus')
        syncFull()
      }
    }
  }
  window.addEventListener('pointerdown', () => audio.unlock(), true)
  window.addEventListener('keydown', () => audio.unlock(), true)
  document.addEventListener('click', (e) => {
    if ((e.target as Element).closest('button:not(#sound)')) audio.click(true)
  })
  document.addEventListener('visibilitychange', () => audio.visibility(document.hidden))
  window.setInterval(() => {
    if (ready && ticking && !document.hidden && !modal.open && !game.solved) {
      el('time').textContent = clock(++elapsed)
    }
  }, 1000)
}
icons()
toolbar()
void start(0, 1)
