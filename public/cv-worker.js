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
    const gray = track(new cv.Mat())
    cv.cvtColor(small, gray, cv.COLOR_RGBA2GRAY)
    cv.GaussianBlur(gray, gray, new cv.Size(5, 5), 0)
    const edges = track(new cv.Mat())
    cv.Canny(gray, edges, 50, 150)
    const kernel = track(cv.Mat.ones(3, 3, cv.CV_8U))
    cv.dilate(edges, edges, kernel)

    const contours = track(new cv.MatVector())
    const hier = track(new cv.Mat())
    cv.findContours(edges, contours, hier, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE)

    const total = small.cols * small.rows
    let best = null
    let bestArea = 0
    for (let i = 0; i < contours.size(); i++) {
      const c = contours.get(i)
      const area = cv.contourArea(c)
      if (area > total * 0.1 && area < total * 0.98 && area > bestArea) {
        const approx = new cv.Mat()
        cv.approxPolyDP(c, approx, 0.02 * cv.arcLength(c, true), true)
        if (approx.rows === 4 && cv.isContourConvex(approx)) {
          const d = approx.data32S
          best = [0, 1, 2, 3].map((k) => ({
            x: d[k * 2] / scale,
            y: d[k * 2 + 1] / scale,
          }))
          bestArea = area
        }
        approx.delete()
      }
      c.delete()
    }
    return best ? orderCorners(best) : null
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
