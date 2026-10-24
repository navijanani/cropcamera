import { useEffect, useMemo, useRef } from "react"

import { homography, outputSize } from "@/lib/geometry"
import { pageLayout } from "@/lib/layout"
import { useStore } from "@/lib/store"

const MAX_W = 220
const MAX_H = 170
const SOURCE_SIDE = 1200 // preview samples from a downscaled copy

type Source = { url: string; data: ImageData; scale: number }
let source: Source | null = null
let loading: { url: string; promise: Promise<Source> } | null = null

function getSource(url: string): Promise<Source> {
  if (source?.url === url) return Promise.resolve(source)
  if (loading?.url === url) return loading.promise
  const promise = new Promise<Source>((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const scale = Math.min(1, SOURCE_SIDE / Math.max(img.width, img.height))
      const c = document.createElement("canvas")
      c.width = Math.max(1, Math.round(img.width * scale))
      c.height = Math.max(1, Math.round(img.height * scale))
      const g = c.getContext("2d", { willReadFrequently: true })!
      g.drawImage(img, 0, 0, c.width, c.height)
      source = { url, data: g.getImageData(0, 0, c.width, c.height), scale }
      resolve(source)
    }
    img.onerror = reject
    img.src = url
  }).finally(() => {
    if (loading?.promise === promise) loading = null
  })
  loading = { url, promise }
  return promise
}

/**
 * Warps the quad onto a w x h canvas by inverse-mapping every output pixel.
 * Unlike a CSS 3D transform this works for any quad, however skewed.
 */
function drawWarp(
  canvas: HTMLCanvasElement,
  src: Source,
  corners: { x: number; y: number }[],
  w: number,
  h: number
) {
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext("2d")!
  const inv = homography(
    [
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: w, y: h },
      { x: 0, y: h },
    ],
    corners.map((c) => ({ x: c.x * src.scale, y: c.y * src.scale }))
  )
  if (!inv) return
  const [a, b, c, d, e, f, gg, hh] = inv
  const { data: sd, width: sw, height: sh } = src.data
  const out = g.createImageData(w, h)
  const od = out.data
  let o = 0
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++, o += 4) {
      const px = x + 0.5
      const py = y + 0.5
      const den = gg * px + hh * py + 1
      const u = (a * px + b * py + c) / den - 0.5
      const v = (d * px + e * py + f) / den - 0.5
      const x0 = Math.floor(u)
      const y0 = Math.floor(v)
      const fx = u - x0
      const fy = v - y0
      const xa = Math.min(sw - 1, Math.max(0, x0))
      const xb = Math.min(sw - 1, Math.max(0, x0 + 1))
      const ya = Math.min(sh - 1, Math.max(0, y0))
      const yb = Math.min(sh - 1, Math.max(0, y0 + 1))
      const i00 = (ya * sw + xa) * 4
      const i10 = (ya * sw + xb) * 4
      const i01 = (yb * sw + xa) * 4
      const i11 = (yb * sw + xb) * 4
      for (let k = 0; k < 3; k++) {
        const top = sd[i00 + k] * (1 - fx) + sd[i10 + k] * fx
        const bot = sd[i01 + k] * (1 - fx) + sd[i11 + k] * fx
        od[o + k] = top * (1 - fy) + bot * fy
      }
      od[o + 3] = 255
    }
  }
  g.putImageData(out, 0, 0)
}

export function PreviewPanel() {
  const image = useStore((s) => s.image)
  const corners = useStore((s) => s.corners)
  const s = useStore((st) => st.settings)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const layout = useMemo(() => {
    if (!image || !corners || !s) return null
    const size = outputSize(corners, s.aspect, image)
    const L = pageLayout(size.w, size.h, s)
    const k = Math.min(MAX_W / L.pageW, MAX_H / L.pageH)
    return {
      size,
      pw: L.pageW * k,
      ph: L.pageH * k,
      x: L.x * k,
      y: L.y * k,
      w: L.w * k,
      h: L.h * k,
    }
  }, [image, corners, s])

  useEffect(() => {
    if (!image || !corners || !layout || !canvasRef.current) return
    const canvas = canvasRef.current
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const w = Math.max(1, Math.round(layout.w * dpr))
    const h = Math.max(1, Math.round(layout.h * dpr))
    let cancelled = false
    getSource(image.url).then((src) => {
      if (!cancelled) drawWarp(canvas, src, corners, w, h)
    })
    return () => {
      cancelled = true
    }
  }, [image, corners, layout])

  if (!image || !layout || !s) return null

  const isPdf = s.format === "PDF"
  const filter = [
    s.color === "Grayscale" || s.color === "Scan" ? "grayscale(1)" : "",
    `brightness(${1 + s.brightness / 100})`,
    `contrast(${(1 + s.contrast / 100) * (s.color === "Scan" ? 1.6 : 1)})`,
  ].join(" ")

  return (
    <div className="absolute bottom-10 left-4 rounded-xl border border-white/10 bg-[oklch(0.16_0.004_270)] p-2 shadow-2xl">
      <div
        className="relative overflow-hidden rounded-[3px] bg-white shadow-[0_0_0_1px_oklch(1_0_0/12%)]"
        style={{ width: layout.pw, height: layout.ph }}
      >
        <canvas
          ref={canvasRef}
          className="absolute"
          style={{
            left: layout.x,
            top: layout.y,
            width: layout.w,
            height: layout.h,
            filter,
          }}
        />
      </div>
      <div className="mt-1.5 flex justify-between gap-4 px-0.5 text-[11px] text-muted-foreground tabular-nums">
        <span>
          {s.format}
          {isPdf && s.pageSize !== "Fit to crop" ? ` · ${s.pageSize}` : ""}
        </span>
        <span>
          {layout.size.w} × {layout.size.h}
        </span>
      </div>
    </div>
  )
}
