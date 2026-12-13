import { OrthographicCamera } from 'three'
import type { Layout, Point } from './layout'

// Closed-form critically damped response. A slow frame can't make the camera
// overshoot or change the feel of a pickup.
class Spring {
  velocity = 0
  value = 0
  step(target: number, dt: number) {
    const d = this.value - target
    const slope = this.velocity + 15 * d
    const decay = Math.exp(-15 * dt)
    this.value = target + (d + slope * dt) * decay
    this.velocity = (this.velocity - 15 * slope * dt) * decay
    if (Math.abs(target - this.value) < .00012 && Math.abs(this.velocity) < .001) {
      this.value = target
      this.velocity = 0
    }
    return this.value !== target
  }
}

export class TableCamera extends OrthographicCamera {
  private push = new Spring()
  private panX = new Spring()
  private panY = new Spring()
  private world = document.getElementById('world')!
  private weather = document.getElementById('weather')!
  private photo = document.getElementById('photo')!
  private reduced = matchMedia('(prefers-reduced-motion: reduce)')
  private origin = { x: 0, y: 0 }

  constructor() {
    super(0, 1, 1, 0, .1, 5000)
    this.position.z = 3000
  }
  settle() {
    if (!this.reduced.matches) this.push.value = .035
  }
  step(layout: Layout, focus: Point | undefined, delta: number) {
    const { w, h } = layout
    const dt = Math.min(.05, delta / 1000)
    const held = focus && !this.reduced.matches
    const z = this.push.step(held ? .016 : 0, dt)
    const x = this.panX.step(held ? (focus.x / w - .5) * .009 : 0, dt)
    const y = this.panY.step(held ? (focus.y / h - .5) * .009 : 0, dt)
    this.zoom = 1 + this.push.value
    const dx = this.panX.value * w, dy = this.panY.value * h
    this.position.x = dx / this.zoom
    this.position.y = -dy / this.zoom
    this.right = w
    this.bottom = -h
    this.updateProjectionMatrix()
    this.origin.x = w * (1 - this.zoom) / 2 - dx
    this.origin.y = h * (1 - this.zoom) / 2 - dy
    // Move cached layers through the same frustum as the live meshes.
    this.world.style.transform = this.zoom === 1 && dx === 0 && dy === 0
      ? '' : 'translate3d(' + -dx + 'px,' + -dy + 'px,0) scale(' + this.zoom + ')'
    this.weather.style.transform = this.world.style.transform
    this.photo.style.translate = this.origin.x * .8 + 'px ' + this.origin.y * .55 + 'px'
    return x || y || z
  }
  tablePoint(p: Point): Point {
    return { x: (p.x - this.origin.x) / this.zoom, y: (p.y - this.origin.y) / this.zoom }
  }
  flat(ctx: CanvasRenderingContext2D) {
    ctx.translate(this.origin.x, this.origin.y)
    ctx.scale(this.zoom, this.zoom)
  }
}
