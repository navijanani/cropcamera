import { useEffect, useMemo, useRef } from "react"

import { outputSize } from "@/lib/geometry"
import { findItem, useProject } from "@/lib/project"
import { useStore } from "@/lib/store"
import { drawWarp, enhanceFilter, getSource } from "@/lib/warp"

const MAX_W = 220
const MAX_H = 170

/** Small live preview of the straightened document while cropping. */
export function PreviewPanel() {
  const image = useStore((s) => s.image)
  const corners = useStore((s) => s.corners)
  const enhance = useProject((s) => findItem(s.pages, s.cropItemId)?.enhance)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const layout = useMemo(() => {
    if (!image || !corners) return null
    const size = outputSize(corners, "Free", image)
    const k = Math.min(MAX_W / size.w, MAX_H / size.h)
    return { size, w: size.w * k, h: size.h * k }
  }, [image, corners])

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

  if (!image || !layout) return null

  return (
    <div className="absolute bottom-10 left-4 rounded-xl border border-white/10 bg-[oklch(0.16_0.004_270)] p-2 shadow-2xl">
      <canvas
        ref={canvasRef}
        className="block rounded-[3px] bg-white shadow-[0_0_0_1px_oklch(1_0_0/12%)]"
        style={{
          width: layout.w,
          height: layout.h,
          filter: enhance ? enhanceFilter(enhance) : undefined,
        }}
      />
      <div className="mt-1.5 flex justify-between gap-4 px-0.5 text-[11px] text-muted-foreground tabular-nums">
        <span>Preview</span>
        <span>
          {layout.size.w} × {layout.size.h}
        </span>
      </div>
    </div>
  )
}
