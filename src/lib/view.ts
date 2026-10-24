import { useStore } from "@/lib/store"

export const MIN_SCALE = 0.05
export const MAX_SCALE = 32

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v))

/** Zoom keeping the point (cx, cy), in stage coordinates, fixed. */
export function zoomAt(cx: number, cy: number, factor: number) {
  const { view, setView } = useStore.getState()
  const scale = clamp(view.scale * factor, MIN_SCALE, MAX_SCALE)
  const ratio = scale / view.scale
  setView({
    scale,
    x: cx - (cx - view.x) * ratio,
    y: cy - (cy - view.y) * ratio,
  })
}

export function setZoom(el: HTMLElement, scale: number) {
  const { image, setView } = useStore.getState()
  if (!image) return
  const r = el.getBoundingClientRect()
  setView({
    scale,
    x: (r.width - image.width * scale) / 2,
    y: (r.height - image.height * scale) / 2,
  })
}

export function fitView(el: HTMLElement) {
  const { image } = useStore.getState()
  if (!image) return
  const r = el.getBoundingClientRect()
  const scale = Math.min(
    (r.width * 0.78) / image.width,
    (r.height * 0.78) / image.height,
    1
  )
  setZoom(el, scale)
}
