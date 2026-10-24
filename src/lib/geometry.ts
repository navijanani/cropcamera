export type Pt = { x: number; y: number }
/** Corners in order: top-left, top-right, bottom-right, bottom-left. */
export type Quad = [Pt, Pt, Pt, Pt]

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)

/** Homography (row-major 3x3, h33 = 1) mapping src[i] to dst[i]. */
export function homography(src: Pt[], dst: Pt[]): number[] | null {
  const m: number[][] = []
  for (let i = 0; i < 4; i++) {
    const { x, y } = src[i]
    const { x: u, y: v } = dst[i]
    m.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u])
    m.push([0, 0, 0, x, y, 1, -v * x, -v * y, v])
  }
  for (let c = 0; c < 8; c++) {
    let p = c
    for (let r = c + 1; r < 8; r++) {
      if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r
    }
    if (Math.abs(m[p][c]) < 1e-9) return null
    ;[m[c], m[p]] = [m[p], m[c]]
    for (let r = 0; r < 8; r++) {
      if (r === c) continue
      const f = m[r][c] / m[c][c]
      for (let k = c; k < 9; k++) m[r][k] -= f * m[c][k]
    }
  }
  const h = m.map((row, i) => row[8] / row[i])
  return [...h, 1]
}

/** CSS matrix3d() for a homography; use with transform-origin: 0 0. */
export function toMatrix3d(h: number[]) {
  const [a, b, c, d, e, f, g, i, j] = h
  return `matrix3d(${a},${d},0,${g},${b},${e},0,${i},0,0,1,0,${c},${f},0,${j})`
}

export function outputSize(
  q: Quad,
  aspect: string,
  image: { width: number; height: number }
) {
  let w = (dist(q[0], q[1]) + dist(q[3], q[2])) / 2
  const h = (dist(q[0], q[3]) + dist(q[1], q[2])) / 2
  const landscape = w >= h
  let ratio: number | null = null
  if (aspect === "A4") ratio = landscape ? 297 / 210 : 210 / 297
  else if (aspect === "Letter") ratio = landscape ? 11 / 8.5 : 8.5 / 11
  else if (aspect === "Original") ratio = image.width / image.height
  if (ratio) w = h * ratio
  return { w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)) }
}

export function insetQuad(w: number, h: number, f = 0.08): Quad {
  const x0 = w * f
  const x1 = w * (1 - f)
  const y0 = h * f
  const y1 = h * (1 - f)
  return [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ]
}
