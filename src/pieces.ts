import { Shape, ExtrudeGeometry, Float32BufferAttribute, CanvasTexture } from 'three'
import type { Pose } from './layout'

export interface Piece extends Pose {
  id: number
  group: number
  turn: number
  locked: boolean
  edge: boolean
  layer: number
}

export const blank = (id: number, cols: number, rows: number): Piece => ({
  id,
  x: 0,
  y: 0,
  scale: 1,
  angle: 0,
  group: id,
  turn: 0,
  locked: false,
  layer: id,
  edge: id % cols === 0 || id % cols === cols - 1 || id < cols || id >= (rows - 1) * cols,
})

// Every edge is defined once in increasing grid order. Its neighbour traverses
// the same control points in reverse, including the off-centre neck of the tab.
export function die(id: number, cols: number, rows: number) {
  const col = id % cols,
    row = Math.floor(id / cols)
  const w = (1.5 * rows) / cols,
    h = 1
  const shape = new Shape()
  const left = -w / 2,
    top = h / 2
  shape.moveTo(left, top)
  function edge(x: number, y: number, dx: number, dy: number, key: number, flat: boolean, reverse: boolean) {
    const len = Math.abs(dx + dy)
    const sign = Math.sin(key * 15.367 + 9) > 0 ? 1 : -1
    const mid = len * 0.5 + Math.sin(key * 5.5) * 0.055
    const depth = 1 + Math.sin(key * 171.1) * 0.08
    const bow = Math.sin(key * 10) * 0.028
    // Two shoulders, a narrow neck and a round, slightly asymmetric bulb.
    const nodes = flat
      ? [
          [0, 0],
          [len, 0],
        ]
      : [
          [0, 0],
          [mid * 0.36, bow],
          [mid - 0.075, -0.055],
          [mid - 0.085, 0.017],
          [mid - 0.09, 0.05],
          [mid - 0.145, 0.077],
          [mid - 0.14, 0.142],
          [mid - 0.137, 0.212],
          [mid - 0.076, 0.251],
          [mid, 0.251],
          [mid + 0.084, 0.251],
          [mid + 0.14, 0.2],
          [mid + 0.14, 0.14],
          [mid + 0.14, 0.078],
          [mid + 0.09, 0.048],
          [mid + 0.085, 0.017],
          [mid + 0.069, -0.05],
          [mid + (len - mid) * 0.62, -bow],
          [len, 0],
        ]
    if (reverse) nodes.reverse()
    const points = nodes.map(([a, b]) => [
      x + (dx * a - dy * b * depth * sign) / len,
      y + (dy * a + dx * b * depth * sign) / len,
    ])
    if (flat) shape.lineTo(points[1][0], points[1][1])
    else
      for (let i = 1; i < points.length; i += 3) {
        const [c1, c2, p] = points.slice(i, i + 3)
        shape.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], p[0], p[1])
      }
  }
  edge(left, top, w, 0, id, row === 0, false)
  edge(-left, top, 0, -h, 100 + id + 1, col === cols - 1, false)
  edge(left, -top, w, 0, id + cols, row === rows - 1, true)
  edge(left, top, 0, -h, 100 + id, col === 0, true)
  shape.closePath()
  const contour = shape.getPoints(10)
  const path = new Path2D()
  for (const p of contour) path.lineTo(p.x, -p.y)
  path.closePath()
  return { shape, w, h, path, col, row, cols, rows }
}

export type Die = ReturnType<typeof die>

export function extrude(cut: Die) {
  const { shape, w, h, col, row, cols, rows } = cut
  const geometry = new ExtrudeGeometry(shape, {
    depth: 0.042,
    bevelEnabled: true,
    bevelSize: 0.0105,
    bevelThickness: 0.012,
    bevelOffset: -0.0115,
    bevelSegments: 3,
    curveSegments: 8,
  })
  const { position, uv, normal } = geometry.attributes
  const colours: number[] = []
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i)
    uv.setXY(i, (col + 0.5 + x / w) / cols, 1 - (row + 0.5 - y / h) / rows)
    // Raking light along the varnished edge and darker cut wood beneath.
    const strength = 0.31 + 0.85 * Math.max(0, normal.getY(i) * 0.82 - normal.getX(i) * 0.58)
    if (z >= 0.0539 && normal.getZ(i) > 0.999) colours.push(1, 1, 1)
    else if (z > 0.042) colours.push(strength, 0.96 * strength, 0.86 * strength)
    else colours.push(0.42, 0.235, 0.105)
    position.setY(i, y + z * 0.245)
    position.setX(i, x - z * 0.09)
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3))
  return geometry
}

// Soft contact shadows follow the exact silhouette including the sockets.
// Rasterise once per cut, so movement needs no full-screen shadow blur pass.
export function contactShadow(cut: Die) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 384
  const ctx = canvas.getContext('2d')!
  ctx.translate(192, 192)
  ctx.scale(160, 160)
  ctx.fillStyle = '#0b0201'
  ctx.shadowColor = '#0a0101'
  ctx.shadowBlur = 23
  ctx.fill(cut.path)
  ctx.shadowBlur = 11
  ctx.fill(cut.path)
  ctx.shadowBlur = 4
  ctx.fill(cut.path)
  return new CanvasTexture(canvas)
}
