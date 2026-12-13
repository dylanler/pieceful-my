import type { Point } from './layout'

export function songket(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  const particles: (Point & { xv: number; yv: number; size: number; born: number; end: number })[] = []
  let running = false
  function frame(now: number) {
    ctx.clearRect(0, 0, innerWidth, innerHeight)
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]
      if (now > p.end) {
        particles.splice(i, 1)
        continue
      }
      const t = (now - p.born) / (p.end - p.born)
      if (t < 0) continue
      ctx.save()
      ctx.translate(p.x + p.xv * (1 - (1 - t) ** 3), p.y + p.yv * (1 - (1 - t) ** 3) + t * t * 55)
      const s = p.size * Math.sin(Math.PI * t ** 0.64)
      ctx.scale(s, s)
      ctx.rotate(Math.PI * t * 0.5)
      ctx.shadowBlur = 9
      ctx.shadowColor = '#ffad0d'
      ctx.fillStyle = ['#ffbb36', '#fff5b3', '#ffd85a'][i % 3]
      ctx.beginPath()
      const n = i % 3 ? 8 : 16
      for (let j = 0; j < n; j++) {
        const r = j % 2 ? 0.29 : 1
        ctx.lineTo(r * Math.cos((j * 2 * Math.PI) / n), r * Math.sin((j * 2 * Math.PI) / n))
      }
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }
    running = particles.length > 0
    if (running) requestAnimationFrame(frame)
  }
  return (pt: Point, finish: boolean) => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    if (!running) {
      canvas.width = innerWidth * devicePixelRatio
      canvas.height = innerHeight * devicePixelRatio
      ctx.scale(devicePixelRatio, devicePixelRatio)
    }
    for (let i = 0; i < (finish ? 96 : 17); i++) {
      const a = Math.random() * Math.PI * 2,
        d = 28 + Math.random() * 70
      const born = performance.now() + Math.random() * (finish ? 650 : 100)
      const wide = finish && i > 16
      particles.push({
        x: wide ? innerWidth * (0.22 + 0.56 * Math.random()) : pt.x,
        y: wide ? innerHeight * (0.22 + 0.52 * Math.random()) : pt.y,
        xv: Math.cos(a) * d,
        yv: Math.sin(a) * d - 30,
        size: 3 + Math.random() * 8,
        born,
        end: born + 520 + Math.random() * 350,
      })
    }
    if (!running) {
      running = true
      requestAnimationFrame(frame)
    }
  }
}
