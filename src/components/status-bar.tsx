import { useEffect } from "react"

import { useStore } from "@/lib/store"

export function StatusBar() {
  const image = useStore((s) => s.image)
  const scale = useStore((s) => s.view.scale)
  const notice = useStore((s) => s.notice)
  const setNotice = useStore((s) => s.setNotice)

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 2500)
    return () => clearTimeout(t)
  }, [notice, setNotice])

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between px-4 py-3 text-[11px] text-muted-foreground">
      <span className="truncate">
        {image
          ? `${image.name} · ${image.width} × ${image.height}`
          : "Crop Camera"}
      </span>
      {notice && (
        <span className="rounded-md border border-white/10 bg-[oklch(0.18_0.004_270)] px-2 py-1 text-foreground">
          {notice}
        </span>
      )}
      <span className="tabular-nums">
        {image ? `${Math.round(scale * 100)}%` : ""}
      </span>
    </div>
  )
}
