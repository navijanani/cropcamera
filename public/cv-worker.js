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
function quadFromContour(cv, c, total) {
  const hull = new cv.Mat()
  const approx = new cv.Mat()
  try {
    cv.convexHull(c, hull, false, true)
    const area = cv.contourArea(hull)
    if (area < total * 0.08 || area > total * 0.97) return null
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

function findBestQuad(cv, binary, total) {
  const contours = new cv.MatVector()
  const hier = new cv.Mat()
  let best = null
  try {
    cv.findContours(binary, contours, hier, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE)
    for (let i = 0; i < contours.size(); i++) {
      const c = contours.get(i)
      const area = cv.contourArea(c)
      if (area > total * 0.08 && (!best || area > best.area * 0.6)) {
        const q = quadFromContour(cv, c, total)
        if (q && (!best || q.area > best.area)) best = q
      }
      c.delete()
    }
  } finally {
    contours.delete()
    hier.delete()
  }
  return best
}

function detectCorners(cv, imageData) {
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

    let best = null
    for (const m of maps) {
      const q = findBestQuad(cv, m, total)
      // Passes are ordered by reliability: the first plausible result wins.
      if (q && q.area < total * 0.92) {
        best = q
        break
      }
    }
    return best
      ? orderCorners(best.pts.map((p) => ({ x: p.x / scale, y: p.y / scale })))
      : null
  } finally {
    mats.forEach((m) => m.delete())
  }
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
  module.exports = { detectCorners, warpImage, orderCorners }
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
