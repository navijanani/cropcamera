import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Check, ChevronDown, Download, ImagePlus, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cancelCrop, commitCrop } from "@/lib/crop"
import { exportProject } from "@/lib/export"
import { addImagesAndCrop } from "@/lib/ingest"
import { pickFiles, readImages } from "@/lib/files"
import { findItem, useProject } from "@/lib/project"

const FORMATS: { id: "PDF" | "PNG" | "JPG"; hint: string }[] = [
  { id: "PDF", hint: "Document" },
  { id: "PNG", hint: "Lossless" },
  { id: "JPG", hint: "Smaller file" },
]

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded border border-white/10 px-1 py-px font-mono text-[10px] text-muted-foreground">
      {children}
    </kbd>
  )
}

function ExportMenu({ disabled }: { disabled: boolean }) {
  const format = useProject((s) => s.exportSettings.format)
  const pageCount = useProject((s) => s.pages.length)
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ top: 0, right: 0 })

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (!ref.current?.contains(t) && !menuRef.current?.contains(t))
        setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false)
    window.addEventListener("pointerdown", onDown)
    window.addEventListener("keydown", onKey)
    return () => {
      window.removeEventListener("pointerdown", onDown)
      window.removeEventListener("keydown", onKey)
    }
  }, [open])

  return (
    <div ref={ref} className="relative flex">
      <Button
        size="sm"
        disabled={disabled}
        className="rounded-r-none"
        onClick={() => void exportProject()}
      >
        <Download />
        Export {format}
        <kbd className="rounded border border-black/15 px-1 py-px font-mono text-[10px] opacity-60">
          ⌘E
        </kbd>
      </Button>
      <Button
        size="icon-sm"
        disabled={disabled}
        aria-label="Choose export format"
        aria-expanded={open}
        className="rounded-l-none border-l border-black/15"
        onClick={() => {
          const r = ref.current?.getBoundingClientRect()
          if (r)
            setPos({ top: r.bottom + 8, right: window.innerWidth - r.right })
          setOpen((o) => !o)
        }}
      >
        <ChevronDown />
      </Button>

      {open &&
        createPortal(
          <div
            role="menu"
            ref={menuRef}
            style={{ top: pos.top, right: pos.right }}
            className="fixed z-[10001] w-48 rounded-xl border border-white/10 bg-[oklch(0.17_0.004_270)] p-1 shadow-2xl"
          >
            {FORMATS.map((f) => (
              <button
                key={f.id}
                role="menuitem"
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-sm outline-none hover:bg-white/[0.06] focus-visible:bg-white/[0.06]"
                onClick={() => {
                  setOpen(false)
                  void exportProject(f.id)
                }}
              >
                <span>
                  {pageCount > 1 ? `All pages as ${f.id}` : `Export as ${f.id}`}
                </span>
                <span className="text-xs text-muted-foreground">{f.hint}</span>
              </button>
            ))}
          </div>,
          document.body
        )}
    </div>
  )
}

export async function addImagesFromPicker() {
  const files = await pickFiles()
  if (files.length) void addImagesAndCrop(await readImages(files))
}

export function Navbar() {
  const mode = useProject((s) => s.mode)
  const hasItems = useProject((s) => s.pages.some((p) => p.items.length))
  const cropName = useProject(
    (s) => findItem(s.pages, s.cropItemId)?.src.name ?? ""
  )

  return (
    <header className="relative z-[10000] flex h-12 shrink-0 items-center justify-between border-b border-white/[0.07] bg-[oklch(0.14_0.004_270)] px-4">
      <div className="flex min-w-0 items-center gap-2.5">
        <img
          src="/favicon.svg"
          alt=""
          className="size-6 shrink-0 rounded-md"
          draggable={false}
        />
        <span className="text-sm font-semibold tracking-tight">
          Crop Camera
        </span>
        {mode === "crop" && (
          <>
            <span className="text-white/20 select-none">/</span>
            <span className="truncate text-sm text-muted-foreground">
              Crop · {cropName}
            </span>
          </>
        )}
      </div>

      {mode === "crop" ? (
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={cancelCrop}>
            <X />
            Cancel
            <Kbd>Esc</Kbd>
          </Button>
          <Button size="sm" onClick={commitCrop}>
            <Check />
            Done
            <kbd className="rounded border border-black/15 px-1 py-px font-mono text-[10px] opacity-60">
              ⏎
            </kbd>
          </Button>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void addImagesFromPicker()}
          >
            <ImagePlus />
            Add images
            <Kbd>⌘O</Kbd>
          </Button>
          <ExportMenu disabled={!hasItems} />
        </div>
      )}
    </header>
  )
}
