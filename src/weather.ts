import type { Layout, Pose } from './layout'
import type { Die, Piece } from './pieces'

type Tile = { cut: Die; piece: Piece; show: Pose }
const tau = Math.PI * 2
const fract = (x: number) => x - Math.floor(x)
const random = (n: number) => fract(Math.sin(n * 1357) * 45373.16)
const lamps: Record<string, number[][]> = {
  mamak: [[186, 170, 34], [363, 220, 38], [567, 303, 59], [825, 263, 42], [903, 315, 34], [951, 52, 18], [1036, 65, 17]],
  penang: [[427, 170, 114], [643, 264, 83], [831, 313, 39], [920, 345, 30]],
  pasar: [[104, 110, 82], [270, 148, 64], [750, 207, 33], [875, 184, 36], [1032, 152, 48], [1138, 105, 49]],
  skyline: [[313, 52, 24], [415, 55, 24], [624, 280, 19], [939, 339, 77]],
  sekinchan: [[60, 287, 46], [220, 122, 28], [615, 584, 59]],
}

// A separate, masked light layer lets the illustration keep moving without
// having to shade the woodwork or redraw a single resting piece.
export class Weather {
  private canvas = document.querySelector<HTMLCanvasElement>('#weather')!
  private ctx = this.canvas.getContext('2d')!
  private reduced = matchMedia('(prefers-reduced-motion: reduce)')
  private layout!: Layout
  private memory = ''
  private tiles: Tile[] = []
  private mask = new Path2D()
  private count = -1
  private last = 0
  private frame = 0

  resize(layout: Layout, tiles: Tile[], art: HTMLImageElement) {
    this.layout = layout
    this.tiles = tiles
    this.memory = art.src.split('/').pop()!.split('.')[0]
    this.count = -1
    const ratio = Math.min(2, devicePixelRatio)
    this.canvas.width = layout.width * ratio
    this.canvas.height = layout.height * ratio
    this.update()
  }
  update() {
    if (this.reduced.matches || !this.layout) return
    const locked = this.tiles.filter(a => a.piece.locked)
    if (this.count === locked.length) return
    this.count = locked.length
    const { cw, ch, x, y } = this.layout
    this.mask = new Path2D()
    for (const { piece, cut } of locked) {
      this.mask.addPath(cut.path, new DOMMatrix([ch,0,0,ch,piece.x-x,piece.y-y]))
    }
    this.canvas.style.transformOrigin = (cw*this.layout.cols/2) + 'px ' + (this.layout.h/2-y) + 'px'
    if (!this.frame && this.count) this.frame = requestAnimationFrame(this.tick)
  }
  private tick = (now: number) => {
    this.frame = 0
    const ctx = this.ctx
    if (!this.count || this.reduced.matches) {
      ctx.clearRect(0,0,this.canvas.width,this.canvas.height)
      return
    }
    this.frame = requestAnimationFrame(this.tick)
    if (now - this.last < 32 || document.querySelector('dialog[open]')) return
    this.last = now
    const { width, height, x, y, ch } = this.layout
    const t = now / 1000
    ctx.clearRect(0,0,this.canvas.width,this.canvas.height)
    ctx.save()
    ctx.scale(this.canvas.width / width, this.canvas.height / height)
    ctx.save()
    ctx.clip(this.mask)
    ctx.scale(width / 1152, height / 768)
    ctx.globalCompositeOperation = 'lighter'
    for (const [lx,ly,r] of lamps[this.memory]) {
      const pulse = .8 + .14*Math.sin(t*2.4+lx) + .06*Math.sin(t*5.7+ly)
      const halo = ctx.createRadialGradient(lx,ly,0,lx,ly,r*pulse)
      halo.addColorStop(0,'#fff7c2df')
      halo.addColorStop(.12,'#ffe88b96')
      halo.addColorStop(.34,'#ffae3359')
      halo.addColorStop(1,'#ff7a0000')
      ctx.fillStyle = halo
      ctx.fillRect(lx-r,ly-r,r*2,r*2)
    }
    if (this.memory === 'mamak') this.rain(t)
    if (this.memory === 'pasar') this.smoke(t)
    if (this.memory === 'penang') this.petals(t)
    if (this.memory === 'skyline' || this.memory === 'sekinchan') this.twinkle(t)
    ctx.restore()
    // Lifted pieces can pass between the lens and the lit print.
    ctx.globalCompositeOperation = 'destination-out'
    for (const { piece, cut, show } of this.tiles) {
      if (piece.locked || show.x < x-ch || show.x > x+width+ch || show.y < y-ch || show.y > y+height+ch) continue
      ctx.save()
      ctx.translate(show.x - x, show.y - y)
      ctx.rotate(show.angle)
      ctx.scale(ch * show.scale, ch * show.scale)
      ctx.fill(cut.path)
      ctx.restore()
    }
    ctx.restore()
  }
  private rain(t: number) {
    const ctx = this.ctx
    ctx.lineWidth = 1.25
    ctx.strokeStyle = '#d4efff66'
    ctx.beginPath()
    for (let i = 0; i < 120; i++) {
      const y = fract(random(i+72)+t*(.78+random(i+98)*.5))*612
      const x = 740+random(i)*480-y*.117
      if (x < 700+y*.36 || (x < 953 && y > 364)) continue
      const length = 8+random(i+10)*22
      ctx.moveTo(x,y)
      ctx.lineTo(x-length*.117,y+length)
    }
    ctx.stroke()
    for (let i = 1; i < 28; i++) {
      const p = fract(random(i)*3 + t * (.72+random(i+4)))
      const x = 991+random(i+9)*176
      const y = 406+random(i+7)*315
      const r = (4+p*23)*(y/700)
      ctx.strokeStyle = i % 2 ? '#66efff' : '#ff99c2'
      ctx.globalAlpha = .62*Math.sin(p*Math.PI)
      ctx.beginPath()
      ctx.ellipse(x,y,r,r*.18,0,0,tau)
      ctx.stroke()
    }
  }
  private smoke(t: number) {
    const ctx = this.ctx
    for (let i = 0; i < 8; i++) {
      const p = fract(i/8 + t*.2)
      const x = 126 - p*68 + 20*Math.cos(p*11+t)
      const y = 534 - p*386
      const r = 52 + 47*p
      const mist = ctx.createRadialGradient(x,y,0,x,y,r)
      mist.addColorStop(0, '#fff5d85c')
      mist.addColorStop(1, '#ffffff00')
      ctx.fillStyle = mist
      ctx.globalAlpha = Math.sin(p*Math.PI)
      ctx.fillRect(x-r,y-r,2*r,2*r)
    }
  }
  private petals(t: number) {
    const ctx = this.ctx
    ctx.globalCompositeOperation = 'source-over'
    for (let i = 0; i < 11; i++) {
      const p = fract(random(i)+t*.13)
      const x = 40+random(i+3)*370+Math.sin(t*.95+i)*44+p*210
      ctx.globalAlpha = .86*Math.sin(p*Math.PI)
      ctx.fillStyle = i%2 ? '#ff4379' : '#ffadab'
      ctx.beginPath()
      ctx.ellipse(x,p*768,6,3,t+i,0,tau)
      ctx.fill()
    }
  }
  private twinkle(t: number) {
    const ctx = this.ctx
    ctx.fillStyle = '#ffe1a2'
    const field = this.memory === 'sekinchan'
    for (let i = 0; i < 60; i++) {
      const x = random(i+8)*1152
      const y = 376+random(i+18)*235
      ctx.globalAlpha = Math.pow((1+Math.sin(i*78+t*1.9))*.5,4)
      if (field) {
        ctx.beginPath()
        ctx.arc(x+Math.sin(t+i)*23, y+Math.cos(t+i)*13, 2.9,0,tau)
        ctx.fill()
      } else ctx.fillRect(x,y,3,4)
    }
  }
}
