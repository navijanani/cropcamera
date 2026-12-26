export type Box = { x: number; y: number; w: number; h: number }

/** Every way to split n ordered items into k consecutive, non-empty rows. */
function* splits(n: number, k: number): Generator<number[]> {
  if (k === 1) {
    yield [n]
    return
  }
  for (let first = 1; first <= n - (k - 1); first++) {
    for (const rest of splits(n - first, k - 1)) yield [first, ...rest]
  }
}

/** Fallback for long lists: rows of near-equal length. */
function balanced(n: number, k: number) {
  const base = Math.floor(n / k)
  const extra = n % k
  return Array.from({ length: k }, (_, i) => base + (i < extra ? 1 : 0))
}

/**
 * Packs items (given as width/height ratios) into rows inside a W x H box.
 * Rows fill the width; if they are too tall everything is scaled down.
 * Tries every row split and keeps the one that uses the most area.
 * Returned boxes are relative to the box's top-left corner.
 */
export function arrange(
  ratios: number[],
  W: number,
  H: number,
  gap: number
): Box[] {
  const n = ratios.length
  if (!n) return []

  let best: { score: number; rows: number[]; s: number } | null = null

  for (let k = 1; k <= n; k++) {
    const candidates: Iterable<number[]> =
      n <= 12 ? splits(n, k) : [balanced(n, k)]
    for (const rows of candidates) {
      let idx = 0
      let sumH = 0
      const geo: { sumA: number; m: number }[] = []
      for (const m of rows) {
        let sumA = 0
        for (let j = 0; j < m; j++) sumA += ratios[idx + j]
        idx += m
        const h = (W - (m - 1) * gap) / sumA
        sumH += h
        geo.push({ sumA, m })
      }
      const free = H - (k - 1) * gap
      const s = sumH > free ? free / sumH : 1
      if (s <= 0) continue
      let area = 0
      geo.forEach(({ sumA, m }) => {
        const h = ((W - (m - 1) * gap) / sumA) * s
        area += h * h * sumA
      })
      if (!best || area > best.score + 1e-6) best = { score: area, rows, s }
    }
  }

  const { rows, s } = best!
  const out: Box[] = new Array(n)
  const heights = rows.map((m, r) => {
    const start = rows.slice(0, r).reduce((a, b) => a + b, 0)
    let sumA = 0
    for (let j = 0; j < m; j++) sumA += ratios[start + j]
    return ((W - (m - 1) * gap) / sumA) * s
  })
  const blockH = heights.reduce((a, b) => a + b, 0) + (rows.length - 1) * gap
  let y = (H - blockH) / 2
  let idx = 0
  rows.forEach((m, r) => {
    const h = heights[r]
    let rowW = (m - 1) * gap
    for (let j = 0; j < m; j++) rowW += ratios[idx + j] * h
    let x = (W - rowW) / 2
    for (let j = 0; j < m; j++) {
      const w = ratios[idx + j] * h
      out[idx + j] = { x, y, w, h }
      x += w + gap
    }
    idx += m
    y += h + gap
  })
  return out
}

/** Snap a rotated box's centre to page centre lines and margin edges. */
export function snapBox(
  cx: number,
  cy: number,
  w: number,
  h: number,
  rotationDeg: number,
  pageW: number,
  pageH: number,
  margin: number,
  tol: number
) {
  const r = (rotationDeg * Math.PI) / 180
  const hw = (Math.abs(w * Math.cos(r)) + Math.abs(h * Math.sin(r))) / 2
  const hh = (Math.abs(w * Math.sin(r)) + Math.abs(h * Math.cos(r))) / 2

  const pick = (pairs: [number, number][]) => {
    let best: { d: number; line: number } | null = null
    for (const [pos, line] of pairs) {
      const d = line - pos
      if (Math.abs(d) <= tol && (!best || Math.abs(d) < Math.abs(best.d))) {
        best = { d, line }
      }
    }
    return best
  }

  const sx = pick([
    [cx, pageW / 2],
    [cx - hw, margin],
    [cx + hw, pageW - margin],
  ])
  const sy = pick([
    [cy, pageH / 2],
    [cy - hh, margin],
    [cy + hh, pageH - margin],
  ])
  return {
    x: cx + (sx?.d ?? 0),
    y: cy + (sy?.d ?? 0),
    guideX: sx?.line ?? null,
    guideY: sy?.line ?? null,
  }
}
