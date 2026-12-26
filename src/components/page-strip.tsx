import { Plus, X } from "lucide-react"

import { ItemView } from "@/components/item-view"
import { pageDims, useProject } from "@/lib/project"
import { cn } from "@/lib/utils"

const THUMB_W = 64

/** Row of page thumbnails along the bottom: switch, add and delete pages. */
export function PageStrip() {
  const pages = useProject((s) => s.pages)
  const currentPageId = useProject((s) => s.currentPageId)
  const settings = useProject((s) => s.settings)
  const selectPage = useProject((s) => s.selectPage)
  const addPage = useProject((s) => s.addPage)
  const removePage = useProject((s) => s.removePage)

  const [pw, ph] = pageDims(settings)
  const t = THUMB_W / pw

  return (
    <div className="absolute bottom-3 left-1/2 z-10 flex max-w-[calc(100%-2rem)] -translate-x-1/2 items-end gap-2 overflow-x-auto rounded-2xl border border-white/10 bg-[oklch(0.16_0.004_270)] p-2 shadow-2xl">
      {pages.map((page, i) => {
        const active = page.id === currentPageId
        return (
          <div key={page.id} className="group relative shrink-0">
            <button
              type="button"
              aria-label={`Page ${i + 1}`}
              onClick={() => selectPage(page.id)}
              className={cn(
                "relative block overflow-hidden rounded-[3px] bg-white ring-1 ring-white/15 transition-shadow outline-none",
                active && "ring-2 ring-[oklch(0.72_0.17_265)]"
              )}
              style={{ width: THUMB_W, height: ph * t }}
            >
              <div
                className="absolute top-0 left-0 origin-top-left"
                style={{ width: pw, height: ph, transform: `scale(${t})` }}
              >
                {page.items.map((it) => (
                  <div
                    key={it.id}
                    className="absolute"
                    style={{
                      left: it.x - it.w / 2,
                      top: it.y - it.h / 2,
                      width: it.w,
                      height: it.h,
                      transform: `rotate(${it.rotation}deg)`,
                    }}
                  >
                    <ItemView item={it} />
                  </div>
                ))}
              </div>
            </button>
            <span className="mt-1 block text-center text-[10px] text-muted-foreground tabular-nums">
              {i + 1}
            </span>
            <button
              type="button"
              aria-label={`Delete page ${i + 1}`}
              onClick={() => removePage(page.id)}
              className="absolute -top-1.5 -right-1.5 hidden size-4 items-center justify-center rounded-full border border-white/15 bg-[oklch(0.22_0.004_270)] text-muted-foreground group-hover:flex hover:text-white"
            >
              <X className="size-2.5" />
            </button>
          </div>
        )
      })}
      <button
        type="button"
        aria-label="Add page"
        onClick={addPage}
        className="mb-[17px] flex shrink-0 items-center justify-center rounded-[3px] border border-dashed border-white/20 text-muted-foreground transition-colors hover:border-white/40 hover:text-white"
        style={{ width: THUMB_W * 0.6, height: ph * t }}
      >
        <Plus className="size-4" />
      </button>
    </div>
  )
}
