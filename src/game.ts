import { blank, type Piece } from './pieces'
import { layout, type Point } from './layout'
import { PuzzleScene } from './scene'

const distance = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y)
export interface GameEvents {
  score: (placed: number, total: number) => void
  pickup: () => void
  place: () => void
  snap: (p: Point, complete: boolean) => void
  select: (p?: Piece) => void
  activate: () => void
  edges: (active: boolean) => void
  demo: (active: boolean) => void
  complete: () => void
  message: (msg: string) => void
}
type Hand = { anchor: Piece; dx: number; dy: number; start: Point; moved: boolean; pointer: number }
export type SavedGame = { pieces: Piece[]; width: number; height: number; elapsed: number }

export class Jigsaw {
  private scene: PuzzleScene
  private pieces: Piece[] = []
  private hand?: Hand
  private selected?: Piece
  private hover?: Piece
  private level = 1
  private layout = layout(1)
  private flight = 0
  private landing = 0
  private demoPiece?: Piece
  private beforeFlight?: Piece
  private active = false
  private edgeOnly = false
  private sequence = 0
  constructor(
    private canvas: HTMLCanvasElement,
    private events: GameEvents,
  ) {
    this.scene = new PuzzleScene(canvas)
    window.addEventListener('resize', () => this.resize())
    canvas.addEventListener('contextmenu', (e) => e.preventDefault())
    canvas.addEventListener('pointerdown', this.down)
    canvas.addEventListener('pointermove', this.move)
    canvas.addEventListener('pointerup', this.up)
    canvas.addEventListener('pointercancel', this.up)
    canvas.addEventListener('lostpointercapture', this.up)
    canvas.addEventListener('pointerleave', () => {
      this.hover = undefined
      this.scene.hover()
    })
    window.addEventListener('keydown', (e) => {
      if (
        e.key.toLowerCase() === 'r' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !document.querySelector('dialog[open]')
      ) {
        e.preventDefault()
        this.rotate(this.hand?.anchor || this.hover || this.selected)
      }
    })
  }
  get solved() {
    return !!this.pieces.length && this.pieces.every((p) => p.locked)
  }
  get playing() {
    return this.active
  }
  get edges() {
    return this.edgeOnly
  }
  load(level: number, art: HTMLImageElement, opening: boolean, saved?: SavedGame) {
    this.stopDemo()
    this.clearHand()
    this.level = level
    this.layout = layout(level)
    const { cols, rows } = this.layout
    this.sequence = cols * rows
    this.edgeOnly = false
    this.events.edges(false)
    this.scene.filter(false)
    if (saved?.pieces.length === cols * rows) {
      this.pieces = saved.pieces
      this.sequence = Math.max(...this.pieces.map((p) => p.layer)) + 1
      this.reposition(saved.width, saved.height)
    } else {
      this.pieces = Array.from({ length: cols * rows }, (_, id) => blank(id, cols, rows))
      if (opening) {
        // Leave the focal points of the opening illustration assembled.
        const loose = [11, 0, 21, 7, 18, 3, 23, 16]
        const spots = this.layout.tray(loose.length, false)
        for (const p of this.pieces) {
          const index = loose.indexOf(p.id)
          if (index < 0) this.lock(p)
          else Object.assign(p, spots[index])
        }
      } else this.arrange(false)
    }
    this.scene.load(this.pieces, this.layout, art)
    this.update()
  }
  save(elapsed: number): SavedGame {
    return { pieces: this.pieces, width: this.layout.w, height: this.layout.h, elapsed }
  }
  private lock(p: Piece) {
    Object.assign(p, this.layout.target(p.id), { locked: true, angle: 0, turn: 0, scale: 1, layer: -1 })
  }
  private members(p: Piece) {
    return this.pieces.filter((q) => q.group === p.group && !q.locked)
  }
  private update() {
    this.events.score(this.pieces.filter((p) => p.locked).length, this.pieces.length)
    this.scene.draw()
  }
  private resize() {
    this.stopDemo()
    this.clearHand()
    const old = this.layout
    this.layout = layout(this.level)
    this.reposition(old.w, old.h)
    this.scene.resize(this.layout)
  }
  private reposition(width: number, height: number) {
    const { w, h } = this.layout
    const original = this.pieces.map((p) => ({ x: (p.x / width) * w, y: (p.y / height) * h }))
    const loose = this.pieces.filter((p) => !p.locked)
    const spaces = this.layout.tray(loose.length, false)
    const reflow = Math.abs(w / h / (width / height) - 1) > 0.15
    for (const p of this.pieces) {
      if (p.locked) this.lock(p)
      else if (reflow && this.members(p).length === 1) {
        const slot = spaces[loose.indexOf(p)]
        Object.assign(p, slot, { angle: slot.angle + (p.turn * Math.PI) / 2 })
      } else {
        const offset = this.layout.offset(p.group, p.id, p.turn)
        p.x = original[p.group].x + offset.x
        p.y = original[p.group].y + offset.y
      }
    }
  }
  private clearHand() {
    this.hand = undefined
    this.hover = undefined
    this.scene.hover()
    this.selected = undefined
    this.events.select()
    this.scene.lift(-1)
    this.canvas.style.cursor = ''
  }
  setEdges(enable: boolean) {
    this.stopDemo()
    this.clearHand()
    this.edgeOnly = enable
    this.scene.filter(enable)
    this.events.edges(enable)
    if (enable && !this.pieces.some((p) => p.edge && !p.locked))
      this.events.message('All edge pieces are in place')
  }
  arrange(tidy: boolean) {
    this.stopDemo()
    this.clearHand()
    const loose = this.pieces.filter((p) => !p.locked && this.scene.visible(p))
    if (!loose.length) {
      this.events.message(this.solved ? 'Choose a difficulty to play again' : 'All edge pieces are in place')
      return
    }
    // Move joined groups as units. Singles return to the two trays.
    const singles = loose.filter((p) => this.members(p).length === 1)
    const anchors = loose.filter((p) => p.id === p.group && this.members(p).length > 1)
    const slots = this.layout.tray(singles.length, tidy)
    if (!tidy)
      for (let i = slots.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[slots[i], slots[j]] = [slots[j], slots[i]]
      }
    singles.forEach((p, i) => {
      Object.assign(p, slots[i], { layer: i })
      p.turn = this.level === 2 && !tidy && Math.random() < 0.5 ? 1 + Math.floor(Math.random() * 3) : 0
      p.angle += (p.turn * Math.PI) / 2
    })
    anchors.forEach((p, i) => {
      const { x, y, width, height } = this.layout
      this.position(p, { x: x + (width * (i + 1)) / (anchors.length + 1), y: y + height * 0.5 }, 0)
    })
    this.scene.draw()
  }
  private front(p: Piece) {
    if (this.sequence > 75) {
      this.pieces
        .filter((q) => !q.locked)
        .sort((a, b) => a.layer - b.layer)
        .forEach((q, i) => (q.layer = i))
      this.sequence = this.pieces.length
    }
    this.sequence++
    for (const q of this.members(p)) q.layer = this.sequence
  }
  private position(p: Piece, point: Point, turn: number) {
    const { w, h, ch, cw, offset } = this.layout
    const set = this.members(p)
    const points = set.map((q) => offset(p.id, q.id, turn))
    const x = Math.min(
      w - cw * 0.41 - Math.max(...points.map((a) => a.x)),
      Math.max(cw * 0.41 - Math.min(...points.map((a) => a.x)), point.x),
    )
    const y = Math.min(
      h - ch * 0.45 - Math.max(...points.map((a) => a.y)),
      Math.max(ch * 0.45 - Math.min(...points.map((a) => a.y)), point.y),
    )
    set.forEach((q, i) =>
      Object.assign(q, {
        x: x + points[i].x,
        y: y + points[i].y,
        angle: (turn * Math.PI) / 2,
        turn,
        scale: 1,
      }),
    )
  }
  private down = (e: PointerEvent) => {
    if (!this.pieces.length || !e.isPrimary || this.hand || (e.button !== 0 && e.button !== 2)) return
    this.stopDemo()
    const point = this.scene.pointer(e)
    const p = this.scene.pick(point)
    if (!p) {
      this.clearHand()
      return
    }
    e.preventDefault()
    this.events.activate()
    if (e.button === 2) {
      this.rotate(p)
      return
    }
    this.canvas.setPointerCapture(e.pointerId)
    this.events.select()
    this.selected = p
    this.events.pickup()
    this.hand = {
      anchor: p,
      dx: p.x - point.x,
      dy: p.y - point.y,
      start: { x: e.x, y: e.y },
      moved: false,
      pointer: e.pointerId,
    }
    this.canvas.style.cursor = 'grabbing'
    this.front(p)
    this.scene.lift(p.group)
  }
  private move = (e: PointerEvent) => {
    if (!e.isPrimary) return
    const hand = this.hand
    if (!hand) {
      this.hover = this.scene.pick(this.scene.pointer(e))
      this.scene.hover(this.hover)
      this.canvas.style.cursor = this.hover ? 'grab' : ''
      return
    }
    if (!hand.moved && distance(e, hand.start) < 3) return
    hand.moved = true
    const { anchor: p, dx, dy } = hand
    const point = this.scene.pointer(e)
    this.position(p, { x: point.x + dx, y: point.y + dy }, p.turn)
    this.scene.lift(p.group, e.movementX, e.movementY)
  }
  private up = (e: PointerEvent) => {
    if (!this.hand || e.pointerId !== this.hand.pointer) return
    const { anchor: p, moved, dx, dy } = this.hand
    this.hand = undefined
    this.hover = undefined
    this.scene.hover()
    this.canvas.style.cursor = ''
    this.scene.lift(-1)
    if (moved) {
      const point = this.scene.pointer(e)
    this.position(p, { x: point.x + dx, y: point.y + dy }, p.turn)
      this.drop(p)
    } else {
      this.events.place()
      this.events.select(p)
    }
    this.scene.draw()
  }
  rotate(p = this.selected) {
    if (!p || p.locked || !this.scene.visible(p) || this.active) return
    this.events.activate()
    this.selected = p
    this.front(p)
    const turn = (p.turn + 1) % 4
    if (this.members(p).length === 1 && p.scale < 1 && !this.hand) {
      p.turn = turn
      p.angle = (turn * Math.PI) / 2
    } else this.position(p, p, turn)
    this.events.place()
    if (!this.hand) {
      this.events.select(p)
      if (p.scale === 1) this.drop(p, false)
    }
    this.scene.draw()
  }
  private drop(p: Piece, sound = true) {
    const { cols, unit, offset, target } = this.layout
    const tolerance = unit * 0.32
    let joined = false
    // An upright group can register with the board even away from any fixed piece.
    const atHome = p.turn === 0 && distance(p, target(p.id)) < tolerance
    if (!atHome) {
      let closest = tolerance
      let match: Piece | undefined,
        shift = { x: 0, y: 0 }
      for (const a of this.members(p)) {
        for (const b of this.pieces) {
          if (a.group === b.group || b.locked || b.turn !== a.turn || !this.scene.visible(b)) continue
          if (
            Math.abs(a.id - b.id) !== cols &&
            !(Math.abs(a.id - b.id) === 1 && Math.floor(a.id / cols) === Math.floor(b.id / cols))
          )
            continue
          const delta = offset(b.id, a.id, a.turn)
          const move = { x: b.x + delta.x - a.x, y: b.y + delta.y - a.y }
          const dist = Math.hypot(move.x, move.y)
          if (dist < closest) {
            match = b
            shift = move
            closest = dist
          }
        }
      }
      if (match) {
        const rest = this.members(match)
        const anchor = { x: p.x + shift.x, y: p.y + shift.y }
        for (const q of rest) q.group = p.group
        this.position(p, anchor, p.turn)
        this.front(p)
        joined = true
      }
    }
    if (atHome || (joined && p.turn === 0 && distance(p, target(p.id)) < tolerance)) {
      for (const q of this.members(p)) this.lock(q)
      this.events.select()
      this.hover = this.selected = undefined
      if (this.edgeOnly && !this.pieces.some((q) => q.edge && !q.locked)) {
        this.setEdges(false)
        if (!this.solved) this.events.message('Border complete · All pieces shown')
      }
      this.update()
      this.events.snap(p, this.solved)
      if (this.solved) {
        this.stopDemo()
        this.events.complete()
      }
    } else {
      if (joined) this.events.snap(p, false)
      else if (sound) this.events.place()
      this.events.select(p)
      this.update()
    }
  }
  toggleDemo() {
    if (this.active) {
      this.stopDemo()
      return
    }
    if (this.solved) {
      this.events.complete()
      return
    }
    this.setEdges(false)
    this.events.activate()
    this.active = true
    this.events.demo(true)
    this.fly()
  }
  private fly = () => {
    const p = this.pieces.find((q) => !q.locked)
    if (!this.active || !p) return
    this.demoPiece = p
    this.beforeFlight = { ...p }
    this.front(p)
    this.events.pickup()
    this.scene.lift(p.group)
    this.position(p, this.layout.target(p.id), 0)
    this.landing = window.setTimeout(
      () => {
        this.demoPiece = undefined
        this.scene.lift(-1)
        this.drop(p)
        if (this.active) this.flight = window.setTimeout(this.fly, this.level === 2 ? 95 : 210)
      },
      this.level === 2 ? 245 : 360,
    )
  }
  stopDemo() {
    if (!this.active) return
    window.clearTimeout(this.flight)
    window.clearTimeout(this.landing)
    if (this.demoPiece && this.beforeFlight) {
      this.position(this.demoPiece, this.beforeFlight, this.beforeFlight.turn)
      Object.assign(this.demoPiece, this.beforeFlight)
    }
    this.active = false
    this.demoPiece = undefined
    this.scene.lift(-1)
    this.events.demo(false)
  }
}
