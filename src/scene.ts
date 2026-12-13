import { kopitiamLight, finishMaps } from './finish'
import { StillLife } from './table'
import { Weather } from './weather'
import { TableCamera } from './camera'
import { RestingAtlas } from './atlas'
import {
  DirectionalLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  LinearFilter,
  PlaneGeometry,
  Scene,
  SRGBColorSpace,
  Texture,
  WebGLRenderer,
} from 'three'
import type { Layout, Point, Pose } from './layout'
import { die, extrude, contactShadow } from './pieces'
import type { Piece, Die } from './pieces'

type Motion = Pose & { lift: number; tiltX: number; tiltY: number }
type Model = ReturnType<typeof makeModel>
type Actor = { cut: Die; piece: Piece; show: Motion; model?: Model }

function makeModel(cut: Die, face: MeshStandardMaterial, edge: MeshStandardMaterial) {
  const piece = new Mesh(extrude(cut), [face, edge])
  const shadow = new Mesh(
    new PlaneGeometry(2.4, 2.4),
    new MeshBasicMaterial({
      map: contactShadow(cut),
      transparent: true,
      depthWrite: false,
      color: 0x140709,
      toneMapped: false,
    }),
  )
  return { piece, shadow }
}

export class PuzzleScene {
  private renderer?: WebGLRenderer
  private atlas?: RestingAtlas
  private live = false
  private stillKey?: string
  private ctx?: CanvasRenderingContext2D
  private hit = document.createElement('canvas').getContext('2d')!
  private scene = new Scene()
  private weather = new Weather()
  private camera = new TableCamera()
  private texture = new Texture()
  private grain = finishMaps()
  private face = new MeshStandardMaterial({
    map: this.texture,
    emissive: 0xfff2ee, emissiveMap: this.texture, emissiveIntensity: .13,
    bumpMap: this.grain, bumpScale: .15,
    roughnessMap: this.grain, roughness: .76,
    vertexColors: true,
  })
  private edge = new MeshStandardMaterial({
    color: 0xffcd86, metalness: .04,
    bumpMap: this.grain, bumpScale: .36,
    roughnessMap: this.grain, roughness: .54,
    emissive: 0x6b3a14, emissiveIntensity: .48,
    vertexColors: true,
  })
  private actors: Actor[] = []
  private table?: StillLife
  private art?: HTMLImageElement
  private layout!: Layout
  private dirty = false
  private last = 0
  private frameId = 0
  private lowMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
  private hovered = -1
  private raised = -1
  private edges = false
  private velocity = { x: 0, y: 0 }
  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true })
    if (gl) {
      const debug = gl.getExtension('WEBGL_debug_renderer_info')
      if (
        debug &&
        /SwiftShader|llvmpipe|softpipe|software rasterizer/i.test(
          gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
        )
      ) {
        this.atlas = new RestingAtlas()
      }
      this.renderer = new WebGLRenderer({ canvas, context: gl, antialias: true, alpha: true })
      this.renderer.setClearColor(0x000000, 0)
      this.texture.colorSpace = SRGBColorSpace
      this.texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
      this.texture.minFilter = LinearFilter
      const windowLight = new DirectionalLight(0xfff4e7, 3.65)
      windowLight.position.set(-4, 6, 8)
      const rim = new DirectionalLight(0xafd9ff, .78)
      rim.position.set(4, -2, 3)
      this.scene.add(windowLight, rim)
      this.lightTable()
      canvas.addEventListener('webglcontextrestored', () => {
        this.lightTable()
        if (this.art) this.load(this.actors.map(a => a.piece), this.layout, this.art)
      })
    } else {
      this.ctx = canvas.getContext('2d')!
    }
  }
  private lightTable() {
    const renderer = this.renderer!
    this.scene.environment?.dispose()
    this.scene.environment = kopitiamLight(renderer).texture
    this.scene.environmentIntensity = .27
    this.table = new StillLife(renderer, this.scene.environment, () => this.draw())
  }
  load(pieces: Piece[], layout: Layout, art: HTMLImageElement) {
    this.art = art
    this.texture.image = art
    this.texture.needsUpdate = true
    for (const { model } of this.actors) {
      if (!model) continue
      this.scene.remove(model.piece, model.shadow)
      model.piece.geometry.dispose()
      model.shadow.geometry.dispose()
      model.shadow.material.map?.dispose()
      model.shadow.material.dispose()
    }
    this.actors = pieces.map((piece) => {
      const cut = die(piece.id, layout.cols, layout.rows)
      const show = { ...piece, lift: 0, tiltX: 0, tiltY: 0 }
      if (!this.renderer) return { piece, cut, show }
      const model = makeModel(cut, this.face, this.edge)
      this.scene.add(model.piece, model.shadow)
      return { piece, cut, show, model }
    })
    if (this.atlas && this.renderer) {
      this.atlas.bake(this.renderer, this.scene, this.actors, layout.cols, layout.rows)
    }
    this.camera.settle()
    this.resize(layout)
  }
  resize(layout: Layout) {
    this.layout = layout
    if (this.art) this.weather.resize(layout, this.actors, this.art)
    this.stillKey = undefined
    const { w, h } = layout
    const resolution = Math.min(devicePixelRatio || 1, 2, Math.sqrt(5300000 / (w * h)))
    if (this.renderer) {
      this.atlas?.resize(w, h, resolution)
      this.renderer.setPixelRatio(resolution)
      this.renderer.setSize(w, h, false)
      this.table?.resize(layout)
    } else {
      this.canvas.width = w * resolution
      this.canvas.height = h * resolution
      this.ctx?.setTransform(resolution, 0, 0, resolution, 0, 0)
    }
    for (const actor of this.actors) Object.assign(actor.show, actor.piece)
    this.draw()
  }
  filter(active: boolean) {
    this.edges = active
    this.draw()
  }
  lift(group: number, vx = 0, vy = 0) {
    this.raised = group
    this.velocity = { x: vx, y: vy }
    this.draw()
  }
  visible(p: Piece) {
    return (
      !this.edges || p.locked || p.edge || this.actors.some((a) => a.piece.group === p.group && a.piece.edge)
    )
  }
  pointer(p: Point) {
    return this.camera.tablePoint(p)
  }
  hover(piece?: Piece) {
    const group = piece?.group ?? -1
    if (group === this.hovered) return
    this.hovered = group
    this.draw()
  }
  pick(pt: Point): Piece | undefined {
    if (!this.layout) return
    const { ch } = this.layout
    const actors = this.actors.filter((a) => !a.piece.locked && this.visible(a.piece))
    actors.sort((a, b) => b.piece.layer - a.piece.layer)
    let nearest: Piece | undefined,
      distance = 18
    for (const { cut, show, piece } of actors) {
      const dx = pt.x - show.x,
        dy = pt.y - show.y,
        s = ch * show.scale
      const c = Math.cos(show.angle),
        t = Math.sin(show.angle)
      if (this.hit.isPointInPath(cut.path, (dx * c + dy * t) / s, (dy * c - dx * t) / s)) return piece
      const d = Math.hypot(dx, dy)
      if (d < distance) {
        nearest = piece
        distance = d
      }
    }
    return nearest
  }
  draw() {
    this.dirty = true
    if (!this.frameId) this.frameId = requestAnimationFrame(this.animate)
  }
  private animate = (time: number) => {
    this.frameId = 0
    if (!this.dirty || !this.layout) return
    this.dirty = false
    const dt = Math.max(5, Math.min(140, time - this.last))
    this.last = time
    const { w, h, ch } = this.layout
    this.weather.update()
    const focus = this.actors.find(a => a.piece.group === this.raised)?.piece
    this.dirty = this.camera.step(this.layout, focus, dt)
    if (this.ctx) {
      this.ctx.clearRect(0, 0, w, h)
      this.ctx.save()
      this.camera.flat(this.ctx)
    }
    const still: Actor[] = []
    let hasLivePieces = false
    this.velocity.x *= Math.exp(-dt / 100)
    this.velocity.y *= Math.exp(-dt / 100)
    const ordered = [...this.actors].sort((a, b) => a.piece.layer - b.piece.layer)
    for (const actor of ordered) {
      const { show, piece: p, model } = actor
      const visible = this.visible(p)
      if (model) model.piece.visible = model.shadow.visible = visible
      if (!visible) continue
      const held = this.raised === p.group
      const ease = (field: keyof Motion, target: number, speed: number, tolerance = 0.001) => {
        let d = target - show[field]
        if (field === 'angle') d = Math.atan2(Math.sin(d), Math.cos(d))
        if (Math.abs(d) < tolerance || this.lowMotion) show[field] = target
        else {
          show[field] += d * (1 - Math.exp(-dt / speed))
          this.dirty = true
        }
      }
      ease('x', p.x, held ? 10 : 68, 0.15)
      ease('y', p.y, held ? 10 : 68, 0.15)
      ease('angle', p.angle, 53)
      const hovering = this.hovered === p.group && this.raised < 0 && !p.locked && p.scale < 1
      ease('scale', p.scale * (hovering ? 1.055 : 1), 52)
      const limit = (v: number) => Math.min(0.18, Math.max(-0.18, v))
      ease('tiltX', held ? 0.095 + limit(this.velocity.y * 0.006) : 0, 57)
      ease('tiltY', held ? -0.08 - limit(this.velocity.x * 0.006) : 0, 57)
      ease('lift', held ? 1 : 0, 48)
      if (!model) {
        this.drawFlat(actor)
        continue
      }
      const { piece, shadow } = model
      const { x, y, angle, tiltX, tiltY, lift } = show
      const s = ch * show.scale * (1 + lift * 0.055)
      if (this.atlas && lift === 0 && !held) {
        shadow.visible = piece.visible = false
        still.push(actor)
        continue
      }
      hasLivePieces = true
      const z = (p.locked ? 0 : 24 + Math.min(90, p.layer) * 18) + lift * 450
      piece.scale.setScalar(s)
      piece.position.set(x, -y, z)
      piece.rotation.set(tiltX, tiltY, -angle)
      shadow.position.set(
        x + s * ((p.locked ? .014 : .025) + lift * .05),
        -y - s * ((p.locked ? .024 : .05) + lift * .092),
        z - s * (0.02 + 0.23 * lift),
      )
      shadow.rotation.z = -angle
      shadow.scale.setScalar(s * (1 + 0.035 * lift))
      shadow.material.opacity = (p.locked ? .71 : .94) - lift * .49
    }
    this.ctx?.restore()
    if (this.dirty) this.draw()
    if (this.atlas) {
      // A drag only needs the lifted group's new frame. Reuse the tabletop while
      // its piece positions, stacking order and visibility remain unchanged.
      const key = still
        .map(({ piece: p, show: v }) => [p.id, p.locked, v.x, v.y, v.scale, v.angle].join(','))
        .join('|')
      if (key !== this.stillKey) {
        this.atlas.clear()
        for (const { piece: p, show: v, model } of still) {
          this.atlas.paint(p.id, v.x, v.y, v.angle, ch * v.scale, model!.shadow, p.locked)
        }
        this.stillKey = key
      }
    }
    if (this.live || hasLivePieces || !this.atlas) this.renderer?.render(this.scene, this.camera)
    this.live = hasLivePieces
  }
  // An accessible software path for browsers where WebGL2 is disabled.
  private drawFlat({ show, cut }: Actor) {
    const ctx = this.ctx!
    if (!this.art) return
    const s = this.layout.ch * show.scale * (1 + show.lift * 0.05)
    ctx.save()
    ctx.translate(show.x, show.y)
    ctx.rotate(show.angle)
    ctx.scale(s, s)
    ctx.fillStyle = '#704424'
    ctx.shadowColor = '#230e00ab'
    ctx.shadowBlur = s * (0.05 + show.lift * 0.08)
    ctx.shadowOffsetY = s * (0.04 + show.lift * 0.09)
    ctx.fill(cut.path)
    ctx.shadowColor = 'transparent'
    ctx.clip(cut.path)
    ctx.drawImage(this.art, -(cut.col + 0.5) * cut.w, -cut.row - 0.5, cut.cols * cut.w, cut.rows)
    ctx.lineWidth = 0.023
    ctx.strokeStyle = '#301400a1'
    ctx.stroke(cut.path)
    ctx.translate(-0.006, -0.009)
    ctx.lineWidth = 0.008
    ctx.strokeStyle = '#fff5'
    ctx.stroke(cut.path)
    ctx.restore()
  }
}
