import { pageDims, useProject } from "@/lib/project"

const MIN_SCALE = 0.4 // px per mm
const MAX_SCALE = 20

/** Fits the whole page into the free area (left of the panel, above the strip). */
export function fitPage() {
  const { stage, settings, setView } = useProject.getState()
  if (!stage.w) return
  const [pw, ph] = pageDims(settings)
  const right = stage.w > 1000 ? 340 : 0
  const bottom = 118
  const top = 14
  const availW = stage.w - right
  const availH = stage.h - bottom - top
  const scale = Math.min((availW * 0.9) / pw, (availH * 0.96) / ph)
  setView({
    scale,
    x: (availW - pw * scale) / 2,
    y: top + (availH - ph * scale) / 2,
  })
}

export function zoomPageAt(cx: number, cy: number, factor: number) {
  const { view, setView } = useProject.getState()
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, view.scale * factor))
  const ratio = scale / view.scale
  setView({
    scale,
    x: cx - (cx - view.x) * ratio,
    y: cy - (cy - view.y) * ratio,
  })
}
