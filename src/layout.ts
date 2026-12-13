import { levels } from './memories'

export type Point = { x: number; y: number }
export type Pose = Point & { angle: number; scale: number }

export function layout(level: number) {
  const w = window.innerWidth
  const h = window.innerHeight
  const compact = w / h < 1.1
  const mobile = compact && w < 620
  const { cols, rows } = levels[level]
  const low = !compact && h < 521
  const width = Math.round(
    compact ? Math.min(0.89 * w, 0.64 * h) : Math.min(0.55 * w, (low ? 0.872 : 0.935) * h),
  )
  const height = width / 1.5
  const x = (w - width) / 2
  const y = (compact ? h * 0.455 : h * (low ? 0.45 : 0.464)) - height / 2
  const frame = Math.max(8, Math.round(0.027 * width))
  const side = x - frame
  const cw = width / cols,
    ch = height / rows
  const unit = Math.min(cw, ch)
  const root = document.getElementById('table')!
  root.classList.toggle('compact', compact)
  root.classList.toggle('mobile', mobile)
  const top = mobile ? Math.min(128, h * 0.04 + 95) : h * 0.115 + 38
  const above = Math.max(0, y - frame - top - 6)
  const deco = Math.max(0, Math.min(w * 0.215, above * 0.84))
  const decoY = top + above / 2
  const props = { deco, decoY, width, height, x, y, frame, side, unit, h, w }
  for (const [name, val] of Object.entries(props)) root.style.setProperty('--' + name, val + 'px')
  const target = (id: number) => ({
    x: x + cw * ((id % cols) + 0.5),
    y: y + ch * (Math.floor(id / cols) + 0.5),
  })
  const turnPoint = (p: Point, n: number) => {
    switch (((n % 4) + 4) % 4) {
      case 1:
        return { x: -p.y, y: p.x }
      case 2:
        return { x: -p.x, y: -p.y }
      case 3:
        return { x: p.y, y: -p.x }
      default:
        return p
    }
  }
  function offset(from: number, to: number, turns: number) {
    return turnPoint({ x: target(to).x - target(from).x, y: target(to).y - target(from).y }, turns)
  }
  function tray(count: number, tidy: boolean): Pose[] {
    // Leave the space occupied by the postcard and kopi clear on both sides.
    const bottom = h - (mobile ? 90 : 126)
    const gap = h * 0.055 + 10
    const below = Math.max(0, bottom - y - height - frame - gap)
    const weight = above * (1 - (deco * 2.5) / w)
    const upper = compact
      ? Math.min(count, Math.round((count * weight) / (weight + below || 1)))
      : Math.ceil(count / 2)
    const start = h * 0.412
    const end = h * 0.842
    const centered = w * 0.93
    const spaces = compact
      ? [
          {
            n: upper,
            x: (w - centered) / 2 + deco * 1.24,
            y: top,
            width: centered - deco * 2.48,
            height: above,
          },
          { n: count - upper, x: (w - centered) / 2, y: bottom - below, width: centered, height: below },
        ]
      : [
          { n: upper, x: side * 0.04, y: start, width: side * 0.92, height: end - start },
          { n: count - upper, x: w - side * 0.96, y: start, width: side * 0.92, height: end - start },
        ]
    const poses: Pose[] = []
    spaces.forEach((area, sideIndex) => {
      if (!area.n) return
      if (!tidy && !compact && area.n === 4 && level === 1) {
        const spots =
          sideIndex === 0
            ? [
                [0.29, 0.483, -14],
                [0.696, 0.562, 13],
                [0.29, 0.671, 11],
                [0.7, 0.77, -16],
              ]
            : [
                [0.67, 0.5, 16],
                [0.27, 0.584, -13],
                [0.708, 0.697, -10],
                [0.31, 0.79, 14],
              ]
        const scale = Math.min(0.88, (side * 0.34) / cw, (h * 0.13) / ch)
        for (const [px, py, angle] of spots)
          poses.push({
            x: sideIndex ? w - side * (1 - px) : side * px,
            y: py * h,
            angle: (angle * Math.PI) / 180,
            scale,
          })
        return
      }
      let best = 0,
        across = 1,
        down = 1
      for (let columns = 1; columns <= area.n; columns++) {
        const lines = Math.ceil(area.n / columns)
        const s = Math.min(area.width / columns / cw, area.height / lines / ch)
        if (s > best) {
          best = s
          across = columns
          down = lines
        }
      }
      const dx = area.width / across,
        dy = area.height / down
      const scale = Math.max(0.18, Math.min(1, best * (tidy ? 0.74 : 0.78)))
      for (let n = 0; n < area.n; n++) {
        const row = Math.floor(n / across)
        const rowSize = Math.min(area.n - row * across, across)
        const jitter = () => (tidy ? 0 : Math.random() - 0.5)
        poses.push({
          x: area.x + dx * (0.5 + (n % across) + (across - rowSize) / 2 + jitter() * 0.13),
          y: area.y + dy * (0.5 + row + jitter() * 0.14),
          angle: jitter() * 0.58,
          scale,
        })
      }
    })
    return poses
  }
  return { ...props, cols, rows, cw, ch, compact, mobile, offset, target, tray }
}

export type Layout = ReturnType<typeof layout>
