import { homography } from "@/lib/geometry"
import type { Quad } from "@/lib/geometry"
import type { Enhance } from "@/lib/project"

const SOURCE_SIDE = 1200 // previews sample from a downscaled copy

export type Source = { url: string; data: ImageData; scale: number }

const cache = new Map<string, Promise<Source>>()

export function getSource(url: string): Promise<Source> {
  let p = cache.get(url)
  if (!p) {
    p = new Promise<Source>((resolve, reject) => {
      const img = new Image()
      img.onload = () => {
        const scale = Math.min(1, SOURCE_SIDE / Math.max(img.width, img.height))
        const c = document.createElement("canvas")
        c.width = Math.max(1, Math.round(img.width * scale))
        c.height = Math.max(1, Math.round(img.height * scale))
        const g = c.getContext("2d", { willReadFrequently: true })!
        g.drawImage(img, 0, 0, c.width, c.height)
        resolve({ url, data: g.getImageData(0, 0, c.width, c.height), scale })
      }
      img.onerror = reject
      img.src = url
    })
    cache.set(url, p)
  }
  return p
}

/**
 * Warps the quad onto a w x h canvas by inverse-mapping every output pixel.
 * Unlike a CSS 3D transform this works for any quad, however skewed.
 */
export function drawWarp(
  canvas: HTMLCanvasElement,
  src: Source,
  corners: Quad,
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

/** Quick on-screen approximation of the enhance settings (export is exact). */
export function enhanceFilter(e: Enhance) {
  return [
    e.color === "Grayscale" || e.color === "Scan" ? "grayscale(1)" : "",
    `brightness(${1 + e.brightness / 100})`,
    `contrast(${(1 + e.contrast / 100) * (e.color === "Scan" ? 1.6 : 1)})`,
  ].join(" ")
}
