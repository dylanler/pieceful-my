import {
  OrthographicCamera,
  type Scene,
  type WebGLRenderer,
  type Mesh,
  type MeshBasicMaterial,
  type PlaneGeometry,
} from 'three'

// On software WebGL, a full redraw of all the bevels can cost several hundred
// milliseconds. Cache a still of each *actual mesh* from the overhead camera.
// The lifted group continues to render in WebGL, with live lighting and tilt.
export class RestingAtlas {
  private sheet = document.createElement('canvas')
  private base = document.createElement('canvas')
  private ctx = this.base.getContext('2d')!
  private cell = 0
  private cols = 0
  constructor() {
    this.base.ariaHidden = 'true'
    this.base.style.pointerEvents = 'none'
    document.getElementById('world')!.append(this.base)
  }
  bake(
    renderer: WebGLRenderer,
    scene: Scene,
    actors: { model?: { piece: Mesh; shadow: Mesh } }[],
    cols: number,
    rows: number,
  ) {
    this.cols = cols
    this.cell = Math.round(1730 / cols)
    const w = (this.sheet.width = cols * this.cell)
    const h = (this.sheet.height = rows * this.cell)
    const camera = new OrthographicCamera(0, w, 0, -h, 0.1, 5000)
    camera.position.z = 3000
    renderer.setPixelRatio(1)
    renderer.setSize(w, h, false)
    actors.forEach(({ model }, i) => {
      if (!model) return
      model.piece.position.set(((i % cols) + 0.5) * this.cell, -(Math.floor(i / cols) + 0.5) * this.cell, 0)
      model.piece.scale.setScalar(this.cell / 1.8)
      model.piece.rotation.set(0, 0, 0)
      model.piece.visible = true
      model.shadow.visible = false
    })
    renderer.render(scene, camera)
    this.sheet.getContext('2d')!.drawImage(renderer.domElement, 0, 0)
  }
  resize(width: number, height: number, resolution: number) {
    this.base.width = width * resolution
    this.base.height = height * resolution
    this.ctx.setTransform(resolution, 0, 0, resolution, 0, 0)
  }
  clear() {
    this.ctx.clearRect(0, 0, this.base.width, this.base.height)
  }
  paint(
    id: number,
    x: number,
    y: number,
    angle: number,
    s: number,
    shadow: Mesh<PlaneGeometry, MeshBasicMaterial>,
    locked: boolean,
  ) {
    const { ctx, cell, cols, sheet } = this
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    ctx.scale(s, s)
    if (locked) ctx.globalCompositeOperation = 'destination-over'
    ctx.globalAlpha = locked ? 0.71 : 0.94
    ctx.drawImage(shadow.material.map!.image as HTMLCanvasElement, locked ? -1.186 : -1.175, locked ? -1.176 : -1.15, 2.4, 2.4)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.drawImage(sheet, (id % cols) * cell, Math.floor(id / cols) * cell, cell, cell, -0.9, -0.9, 1.8, 1.8)
    ctx.restore()
  }
}
