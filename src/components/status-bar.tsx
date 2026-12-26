import { useEffect } from "react"

import { findItem, pageDims, useProject } from "@/lib/project"
import { useStore } from "@/lib/store"

export function StatusBar() {
  const notice = useStore((s) => s.notice)
  const setNotice = useStore((s) => s.setNotice)
  const image = useStore((s) => s.image)
  const cropScale = useStore((s) => s.view.scale)

  const mode = useProject((s) => s.mode)
  const pages = useProject((s) => s.pages)
  const currentPageId = useProject((s) => s.currentPageId)
  const settings = useProject((s) => s.settings)
  const pageScale = useProject((s) => s.view.scale)
  const cropItem = useProject((s) => findItem(s.pages, s.cropItemId))

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 2500)
    return () => clearTimeout(t)
  }, [notice, setNotice])

  const idx = Math.max(
    0,
    pages.findIndex((p) => p.id === currentPageId)
  )
  const [pw, ph] = pageDims(settings)
  const count = pages[idx]?.items.length ?? 0

  const left =
    mode === "crop"
      ? image
        ? `${image.name} · ${image.width} × ${image.height}`
        : ""
      : `Page ${idx + 1} of ${pages.length} · ${settings.size} ${settings.orientation.toLowerCase()} · ${count} ${count === 1 ? "image" : "images"}`
  const right =
    mode === "crop"
      ? cropItem
        ? `${Math.round(cropScale * 100)}%`
        : ""
      : `${Math.round((pageScale / (96 / 25.4)) * 100)}% · ${pw} × ${ph} mm`

  return (
    <>
      {notice && (
        <div className="pointer-events-none absolute top-3 left-1/2 z-20 -translate-x-1/2 rounded-md border border-white/10 bg-[oklch(0.18_0.004_270)] px-2.5 py-1.5 text-xs text-foreground shadow-xl">
          {notice}
        </div>
      )}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between px-4 py-3 text-[11px] text-muted-foreground">
        <span className="truncate">{left}</span>
        <span className="tabular-nums">{right}</span>
      </div>
    </>
  )
}
