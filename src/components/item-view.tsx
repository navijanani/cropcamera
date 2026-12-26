import { useEffect, useRef } from "react"

import { cropRatio, isFullRect, type Item } from "@/lib/project"
import { drawWarp, enhanceFilter, getSource } from "@/lib/warp"

const LONG_SIDE = 900

function WarpCanvas({ item, filter }: { item: Item; filter: string }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ratio = cropRatio(item.crop, item.src)
    const w = Math.round(ratio >= 1 ? LONG_SIDE : LONG_SIDE * ratio)
    const h = Math.round(ratio >= 1 ? LONG_SIDE / ratio : LONG_SIDE)
    let cancelled = false
    getSource(item.src.url).then((src) => {
      if (!cancelled) drawWarp(canvas, src, item.crop, w, h)
    })
    return () => {
      cancelled = true
    }
  }, [item.crop, item.src])

  return (
    <canvas
      ref={ref}
      className="block h-full w-full select-none"
      style={{ filter }}
    />
  )
}

/** Draws one item: the plain photo, or its straightened crop. */
export function ItemView({ item }: { item: Item }) {
  const filter = enhanceFilter(item.enhance)
  if (isFullRect(item.crop, item.src)) {
    return (
      <img
        src={item.src.url}
        alt={item.src.name}
        draggable={false}
        className="block h-full w-full select-none"
        style={{ filter }}
      />
    )
  }
  return <WarpCanvas item={item} filter={filter} />
}
