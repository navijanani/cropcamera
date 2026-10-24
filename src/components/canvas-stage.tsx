import { useCallback, useEffect, useRef, useState } from "react"
import { ImagePlus } from "lucide-react"

import { CropOverlay } from "@/components/crop-overlay"
import { loadImageFile, pickFile } from "@/lib/files"
import { useStore } from "@/lib/store"
import { fitView, zoomAt } from "@/lib/view"
import { cn } from "@/lib/utils"

export function CanvasStage({
  stageRef,
}: {
  stageRef: React.RefObject<HTMLDivElement | null>
}) {
  const image = useStore((s) => s.image)
  const view = useStore((s) => s.view)
  const setView = useStore((s) => s.setView)
  const showGrid = useStore((s) => s.settings?.grid ?? true)

  const [dragOver, setDragOver] = useState(false)
  const [panning, setPanning] = useState(false)
  const pan = useRef<{ x: number; y: number; vx: number; vy: number } | null>(
    null
  )

  const open = useCallback(
    async (file: File | null) => {
      if (!file) return
      if ((await loadImageFile(file)) && stageRef.current) {
        fitView(stageRef.current)
      }
    },
    [stageRef]
  )

  // Wheel: pinch / ⌘ / ctrl zooms toward the cursor, plain scroll pans.
  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const rect = el.getBoundingClientRect()
      if (e.ctrlKey || e.metaKey) {
        zoomAt(
          e.clientX - rect.left,
          e.clientY - rect.top,
          Math.exp(-e.deltaY * 0.01)
        )
      } else {
        const { view, setView } = useStore.getState()
        setView({ ...view, x: view.x - e.deltaX, y: view.y - e.deltaY })
      }
    }
    el.addEventListener("wheel", onWheel, { passive: false })
    return () => el.removeEventListener("wheel", onWheel)
  }, [stageRef])

  // Keep the image centred when the window resizes.
  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    let w = el.clientWidth
    let h = el.clientHeight
    useStore.getState().setStage(w, h)
    const ro = new ResizeObserver(() => {
      useStore.getState().setStage(el.clientWidth, el.clientHeight)
      const { view, setView } = useStore.getState()
      setView({
        ...view,
        x: view.x + (el.clientWidth - w) / 2,
        y: view.y + (el.clientHeight - h) / 2,
      })
      w = el.clientWidth
      h = el.clientHeight
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [stageRef])

  return (
    <div
      ref={stageRef}
      className={cn(
        "relative h-full w-full touch-none overflow-hidden bg-[oklch(0.12_0.004_270)] select-none",
        image && (panning ? "cursor-grabbing" : "cursor-grab")
      )}
      style={
        showGrid
          ? {
              backgroundImage:
                "radial-gradient(oklch(1 0 0 / 9%) 1px, transparent 1px)",
              backgroundSize: "24px 24px",
            }
          : undefined
      }
      onDragOver={(e) => {
        e.preventDefault()
        setDragOver(true)
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDragOver(false)
        void open(e.dataTransfer.files[0] ?? null)
      }}
      onPointerDown={(e) => {
        if (!image || e.button > 1) return
        e.currentTarget.setPointerCapture(e.pointerId)
        pan.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y }
        setPanning(true)
      }}
      onPointerMove={(e) => {
        const p = pan.current
        if (!p) return
        setView({
          scale: useStore.getState().view.scale,
          x: p.vx + e.clientX - p.x,
          y: p.vy + e.clientY - p.y,
        })
      }}
      onPointerUp={() => {
        pan.current = null
        setPanning(false)
      }}
    >
      {image ? (
        <div
          className="absolute top-0 left-0 origin-top-left will-change-transform"
          style={{
            width: image.width,
            height: image.height,
            transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
          }}
        >
          <img
            src={image.url}
            alt={image.name}
            draggable={false}
            className="block h-full w-full rounded-[2px] shadow-[0_0_0_1px_oklch(1_0_0/10%),0_24px_80px_-12px_oklch(0_0_0/70%)]"
          />
          <CropOverlay />
        </div>
      ) : (
        <button
          type="button"
          onClick={async () => void open(await pickFile())}
          className={cn(
            "absolute top-1/2 left-1/2 flex w-80 -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-3 rounded-2xl border border-dashed border-white/10 px-8 py-10 text-center transition-colors duration-150 outline-none hover:border-white/20 hover:bg-white/[0.02] focus-visible:border-white/30",
            dragOver && "border-white/40 bg-white/[0.04]"
          )}
        >
          <span className="flex size-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-muted-foreground">
            <ImagePlus className="size-4" />
          </span>
          <span className="text-sm font-medium">Drop an image to start</span>
          <span className="text-xs text-muted-foreground">
            or press{" "}
            <kbd className="rounded border border-white/10 px-1 py-0.5 font-mono text-[10px]">
              ⌘O
            </kbd>{" "}
            to browse
          </span>
        </button>
      )}
      {image && dragOver && (
        <div className="pointer-events-none absolute inset-3 rounded-2xl border border-dashed border-white/40 bg-white/[0.03]" />
      )}
    </div>
  )
}
