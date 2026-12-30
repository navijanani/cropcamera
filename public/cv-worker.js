/* OpenCV worker (classic script). Also loadable from Node for tests. */

function orderCorners(pts) {
  const sum = pts.map((p) => p.x + p.y)
  const diff = pts.map((p) => p.y - p.x)
  const at = (arr, fn) => arr.indexOf(fn(...arr))
  return [
    pts[at(sum, Math.min)], // top-left
    pts[at(diff, Math.min)], // top-right
    pts[at(sum, Math.max)], // bottom-right
    pts[at(diff, Math.max)], // bottom-left
  ]
}

/** Finds the largest convex 4-point contour (a document). Returns corners or null. */
function quadFromContour(cv, c, total, minFrac) {
  const hull = new cv.Mat()
  const approx = new cv.Mat()
  try {
    cv.convexHull(c, hull, false, true)
    const area = cv.contourArea(hull)
    if (area < total * minFrac || area > total * 0.97) return null
    const peri = cv.arcLength(hull, true)
    // Rounded corners (ID cards!) need a looser tolerance to reach 4 points.
    for (const eps of [0.01, 0.02, 0.03, 0.045, 0.06, 0.08]) {
      cv.approxPolyDP(hull, approx, eps * peri, true)
      if (approx.rows === 4) {
        const d = approx.data32S
        return { area, pts: [0, 1, 2, 3].map((k) => ({ x: d[k * 2], y: d[k * 2 + 1] })) }
      }
      if (approx.rows < 4) break
    }
    // Fall back to the tightest rotated rectangle when the shape is rect-like.
    const rect = cv.minAreaRect(hull)
    const rectArea = rect.size.width * rect.size.height
    if (rectArea > 0 && area / rectArea > 0.85) {
      const v = cv.RotatedRect.points(rect)
      return { area, pts: v.map((q) => ({ x: Math.round(q.x), y: Math.round(q.y) })) }
    }
    return null
  } finally {
    hull.delete()
    approx.delete()
  }
}

function findQuads(cv, binary, total, minFrac) {
  const contours = new cv.MatVector()
  const hier = new cv.Mat()
  const out = []
  try {
    cv.findContours(binary, contours, hier, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE)
    for (let i = 0; i < contours.size(); i++) {
      const c = contours.get(i)
      if (cv.contourArea(c) > total * minFrac) {
        const q = quadFromContour(cv, c, total, minFrac)
        if (q) out.push(q)
      }
      c.delete()
    }
  } finally {
    contours.delete()
    hier.delete()
  }
  return out
}

function detectPasses(cv, imageData, minFrac) {
  const mats = []
  const track = (m) => (mats.push(m), m)
  try {
    const src = track(cv.matFromImageData(imageData))
    const scale = Math.min(1, 800 / Math.max(src.cols, src.rows))
    const small = track(new cv.Mat())
    cv.resize(
      src,
      small,
      new cv.Size(Math.round(src.cols * scale), Math.round(src.rows * scale)),
      0,
      0,
      cv.INTER_AREA
    )
    const total = small.cols * small.rows
    const gray = track(new cv.Mat())
    cv.cvtColor(small, gray, cv.COLOR_RGBA2GRAY)
    cv.GaussianBlur(gray, gray, new cv.Size(5, 5), 0)

    // Colour contrast catches cards whose brightness matches the table.
    const rgb = track(new cv.Mat())
    cv.cvtColor(small, rgb, cv.COLOR_RGBA2RGB)
    const lab = track(new cv.Mat())
    cv.cvtColor(rgb, lab, cv.COLOR_RGB2Lab)
    cv.GaussianBlur(lab, lab, new cv.Size(5, 5), 0)

    const kernel = track(cv.Mat.ones(3, 3, cv.CV_8U))
    const close = track(cv.Mat.ones(7, 7, cv.CV_8U))
    const maps = []

    const edgeMap = (img, lo, hi) => {
      const e = track(new cv.Mat())
      cv.Canny(img, e, lo, hi)
      cv.dilate(e, e, kernel)
      cv.morphologyEx(e, e, cv.MORPH_CLOSE, close)
      return e
    }

    // 1. Median-adaptive Canny on brightness.
    const med = (() => {
      const d = gray.data
      const hist = new Array(256).fill(0)
      for (let i = 0; i < d.length; i++) hist[d[i]]++
      let acc = 0
      for (let v = 0; v < 256; v++) {
        acc += hist[v]
        if (acc >= d.length / 2) return v
      }
      return 128
    })()
    maps.push(edgeMap(gray, Math.max(10, 0.5 * med), Math.max(30, 1.2 * med)))
    // 2. Fixed thresholds (the original behaviour) and a sensitive pass.
    maps.push(edgeMap(gray, 50, 150))
    maps.push(edgeMap(gray, 15, 45))
    // 3. Colour edges: Canny on the a/b channels.
    const ch = track(new cv.MatVector())
    cv.split(lab, ch)
    for (const k of [1, 2]) {
      const c = ch.get(k)
      maps.push(edgeMap(c, 10, 30))
      c.delete()
    }
    // 4. Otsu foreground/background split, both polarities.
    const otsu = track(new cv.Mat())
    cv.threshold(gray, otsu, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU)
    cv.morphologyEx(otsu, otsu, cv.MORPH_OPEN, kernel)
    cv.morphologyEx(otsu, otsu, cv.MORPH_CLOSE, close)
    maps.push(otsu)
    const inv = track(new cv.Mat())
    cv.bitwise_not(otsu, inv)
    maps.push(inv)

    return {
      scale,
      total,
      passes: maps.map((m) => findQuads(cv, m, total, minFrac)),
    }
  } finally {
    mats.forEach((m) => m.delete())
  }
}

const toCorners = (q, scale) =>
  orderCorners(q.pts.map((p) => ({ x: p.x / scale, y: p.y / scale })))

function detectCorners(cv, imageData) {
  const { scale, total, passes } = detectPasses(cv, imageData, 0.08)
  for (const quads of passes) {
    // Passes are ordered by reliability: the first plausible result wins.
    const best = quads
      .filter((q) => q.area < total * 0.92)
      .sort((a, b) => b.area - a.area)[0]
    if (best) return toCorners(best, scale)
  }
  return null
}

const bbox = (pts) => {
  const xs = pts.map((p) => p.x)
  const ys = pts.map((p) => p.y)
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}
const inter = (a, b) => {
  const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0])
  const h = Math.min(a[3], b[3]) - Math.max(a[1], b[1])
  return w > 0 && h > 0 ? w * h : 0
}
const boxArea = (a) => (a[2] - a[0]) * (a[3] - a[1])

/** Finds every separate document in a photo (e.g. both sides of a card). */
function detectMany(cv, imageData) {
  const { scale, total, passes } = detectPasses(cv, imageData, 0.04)
  const all = passes.flat().filter((q) => q.area < total * 0.92)
  all.forEach((q) => (q.box = bbox(q.pts)))
  all.sort((a, b) => b.area - a.area)

  // Merge duplicates found by different passes.
  const uniq = []
  for (const q of all) {
    const dup = uniq.some(
      (u) => inter(u.box, q.box) / Math.min(boxArea(u.box), boxArea(q.box)) > 0.7
    )
    if (!dup) uniq.push(q)
  }
  // A big region that holds two or more similar-sized regions is a table,
  // not a document: keep the regions inside it instead.
  const inside = (c, p) => inter(c.box, p.box) / boxArea(c.box) > 0.8
  const drop = new Set()
  for (const p of uniq) {
    const kids = uniq.filter((c) => c !== p && c.area < p.area && inside(c, p))
    const big = kids.filter((c) => c.area > p.area * 0.15)
    if (big.length >= 2) {
      const hi = Math.max(...big.map((c) => c.area))
      const lo = Math.min(...big.map((c) => c.area))
      if (hi / lo < 2.5) drop.add(p)
    }
  }
  let docs = uniq.filter((q) => !drop.has(q))
  // Anything nested inside another kept region is a photo or a barcode.
  docs = docs.filter(
    (c) => !docs.some((p) => p !== c && p.area > c.area && inside(c, p))
  )
  // Ignore specks much smaller than the main document.
  const top = Math.max(0, ...docs.map((q) => q.area))
  docs = docs.filter((q) => q.area > top * 0.3).slice(0, 12)
  // Reading order: top-to-bottom rows, then left-to-right.
  const rowH = Math.max(1, ...docs.map((q) => q.box[3] - q.box[1])) * 0.5
  docs.sort(
    (a, b) =>
      Math.round(a.box[1] / rowH) - Math.round(b.box[1] / rowH) ||
      a.box[0] - b.box[0]
  )
  return docs.map((q) => toCorners(q, scale))
}

/** Perspective-warps to outW x outH and applies enhancement. Returns RGBA pixels. */
function warpImage(cv, imageData, corners, outW, outH, opts) {
  const mats = []
  const track = (m) => (mats.push(m), m)
  try {
    const src = track(cv.matFromImageData(imageData))
    const from = track(
      cv.matFromArray(4, 1, cv.CV_32FC2, corners.flatMap((p) => [p.x, p.y]))
    )
    const to = track(
      cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, outW, 0, outW, outH, 0, outH])
    )
    const M = track(cv.getPerspectiveTransform(from, to))
    const warped = track(new cv.Mat())
    cv.warpPerspective(
      src,
      warped,
      M,
      new cv.Size(outW, outH),
      cv.INTER_CUBIC,
      cv.BORDER_REPLICATE,
      new cv.Scalar()
    )
    const rgb = track(new cv.Mat())
    cv.cvtColor(warped, rgb, cv.COLOR_RGBA2RGB)

    if (opts.brightness || opts.contrast) {
      rgb.convertTo(rgb, -1, 1 + opts.contrast / 100, opts.brightness * 2.55)
    }
    if (opts.color === "Grayscale" || opts.color === "Scan") {
      const g = track(new cv.Mat())
      cv.cvtColor(rgb, g, cv.COLOR_RGB2GRAY)
      if (opts.color === "Scan") {
        const block = (Math.max(11, Math.round(Math.min(outW, outH) / 25)) | 1)
        cv.adaptiveThreshold(
          g,
          g,
          255,
          cv.ADAPTIVE_THRESH_GAUSSIAN_C,
          cv.THRESH_BINARY,
          block,
          12
        )
      }
      cv.cvtColor(g, rgb, cv.COLOR_GRAY2RGB)
    }
    const out = track(new cv.Mat())
    cv.cvtColor(rgb, out, cv.COLOR_RGB2RGBA)
    return { data: new Uint8ClampedArray(out.data), width: outW, height: outH }
  } finally {
    mats.forEach((m) => m.delete())
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { detectCorners, detectMany, warpImage, orderCorners }
}

if (typeof importScripts === "function") {
  importScripts("/opencv.js")

  const ready = (async () => {
    let c = self.cv
    if (c instanceof Promise) return await c
    if (!c.Mat) await new Promise((r) => (c.onRuntimeInitialized = r))
    return c
  })()

  const toImageData = (bitmap) => {
    const c = new OffscreenCanvas(bitmap.width, bitmap.height)
    const g = c.getContext("2d", { willReadFrequently: true })
    g.drawImage(bitmap, 0, 0)
    return g.getImageData(0, 0, bitmap.width, bitmap.height)
  }

  self.onmessage = async (e) => {
    const { id, type, bitmap } = e.data
    try {
      const cv = await ready
      if (type === "warmup") {
        postMessage({ id, ok: true })
      } else if (type === "detect") {
        const corners = detectCorners(cv, toImageData(bitmap))
        bitmap.close()
        postMessage({ id, ok: true, corners })
      } else if (type === "detectMany") {
        const docs = detectMany(cv, toImageData(bitmap))
        bitmap.close()
        postMessage({ id, ok: true, docs })
      } else if (type === "warp") {
        const { corners, outW, outH, opts, quality, mime } = e.data
        const r = warpImage(cv, toImageData(bitmap), corners, outW, outH, opts)
        bitmap.close()
        const oc = new OffscreenCanvas(outW, outH)
        oc.getContext("2d").putImageData(new ImageData(r.data, outW, outH), 0, 0)
        const blob = await oc.convertToBlob({ type: mime || "image/jpeg", quality })
        const buffer = await blob.arrayBuffer()
        postMessage({ id, ok: true, buffer, width: outW, height: outH }, [buffer])
      }
    } catch (err) {
      postMessage({ id, ok: false, error: String((err && err.message) || err) })
    }
  }
}
