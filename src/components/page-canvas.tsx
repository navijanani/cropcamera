import { useEffect, useRef, useState } from "react"
import { ImagePlus } from "lucide-react"

import { ItemView } from "@/components/item-view"
import { addImagesAndCrop } from "@/lib/ingest"
import { pickFiles, readImages } from "@/lib/files"
import { snapBox } from "@/lib/layout"
import { pageDims, useProject, type Item } from "@/lib/project"
import { fitPage, zoomPageAt } from "@/lib/pageview"
import { cn } from "@/lib/utils"

const ACCENT = "oklch(0.72 0.17 265)"

type Guides = { x: number | null; y: number | null }

function ItemBox({
  item,
  selected,
  scale,
  pageRef,
  onGuides,
}: {
  item: Item
  selected: boolean
  scale: number
  pageRef: React.RefObject<HTMLDivElement | null>
  onGuides: (g: Guides | null) => void
}) {
  const select = useProject((s) => s.select)
  const update = useProject((s) => s.updateItem)
  const startCrop = useProject((s) => s.startCrop)
  const drag = useRef<{ sx: number; sy: number; x: number; y: number } | null>(
    null
  )
  const resize = useRef<{
    ax: number
    ay: number
    ratio: number
    sx: number
    sy: number
  } | null>(null)
  const rotate = useRef(false)

  const toMm = (e: { clientX: number; clientY: number }) => {
    const r = pageRef.current!.getBoundingClientRect()
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale }
  }
  const rad = (item.rotation * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)

  const onDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    e.stopPropagation()
    select(item.id)
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { sx: e.clientX, sy: e.clientY, x: item.x, y: item.y }
  }
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    const { settings } = useProject.getState()
    const [pw, ph] = pageDims(settings)
    let x = d.x + (e.clientX - d.sx) / scale
    let y = d.y + (e.clientY - d.sy) / scale
    let g: Guides = { x: null, y: null }
    if (!e.altKey) {
      const s = snapBox(
        x,
        y,
        item.w,
        item.h,
        item.rotation,
        pw,
        ph,
        settings.margin,
        6 / scale
      )
      x = s.x
      y = s.y
      g = { x: s.guideX, y: s.guideY }
    }
    update(item.id, { x, y })
    onGuides(g)
  }
  const onUp = () => {
    drag.current = null
    onGuides(null)
  }

  // Corner handles: resize keeping the aspect ratio, opposite corner fixed.
  const startResize = (e: React.PointerEvent, sx: number, sy: number) => {
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    const lx = -sx * (item.w / 2)
    const ly = -sy * (item.h / 2)
    resize.current = {
      ax: item.x + lx * cos - ly * sin,
      ay: item.y + lx * sin + ly * cos,
      ratio: item.w / item.h,
      sx,
      sy,
    }
  }
  const moveResize = (e: React.PointerEvent) => {
    const r = resize.current
    if (!r) return
    const p = toMm(e)
    const vx = p.x - r.ax
    const vy = p.y - r.ay
    const lx = vx * cos + vy * sin
    const ly = -vx * sin + vy * cos
    const W = Math.max(
      8,
      (r.sx * lx + (r.sy * ly) / r.ratio) / (1 + 1 / (r.ratio * r.ratio))
    )
    const H = W / r.ratio
    const cx = (r.sx * W) / 2
    const cy = (r.sy * H) / 2
    update(item.id, {
      w: W,
      h: H,
      x: r.ax + cx * cos - cy * sin,
      y: r.ay + cx * sin + cy * cos,
    })
  }

  const moveRotate = (e: React.PointerEvent) => {
    if (!rotate.current) return
    const p = toMm(e)
    let a = (Math.atan2(p.y - item.y, p.x - item.x) * 180) / Math.PI + 90
    if (e.shiftKey) a = Math.round(a / 15) * 15
    else {
      const near = Math.round(a / 90) * 90
      if (Math.abs(a - near) < 4) a = near
    }
    a = ((((a + 180) % 360) + 360) % 360) - 180
    update(item.id, { rotation: a })
  }

  const px = (n: number) => n / scale
  const corners: [number, number][] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]

  return (
    <div
      data-item
      className="absolute cursor-move touch-none"
      style={{
        left: item.x - item.w / 2,
        top: item.y - item.h / 2,
        width: item.w,
        height: item.h,
        transform: `rotate(${item.rotation}deg)`,
        boxShadow: selected
          ? undefined
          : `0 0 0 ${px(1)}px oklch(0 0 0 / 14%), 0 ${px(2)}px ${px(8)}px oklch(0 0 0 / 18%)`,
      }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onDoubleClick={(e) => {
        e.stopPropagation()
        startCrop(item.id)
      }}
    >
      <ItemView item={item} />

      {selected && (
        <>
          <div
            className="pointer-events-none absolute inset-0"
            style={{ border: `${px(1.5)}px solid ${ACCENT}` }}
          />
          {corners.map(([sx, sy]) => (
            <div
              key={`${sx}${sy}`}
              className="absolute"
              style={{
                left: sx < 0 ? 0 : "100%",
                top: sy < 0 ? 0 : "100%",
                width: px(16),
                height: px(16),
                transform: "translate(-50%, -50%)",
                cursor: sx * sy > 0 ? "nwse-resize" : "nesw-resize",
              }}
              onPointerDown={(e) => startResize(e, sx, sy)}
              onPointerMove={moveResize}
              onPointerUp={() => (resize.current = null)}
            >
              <div
                className="absolute rounded-[1px] bg-white"
                style={{
                  inset: px(4),
                  border: `${px(1.5)}px solid ${ACCENT}`,
                }}
              />
            </div>
          ))}
          <div
            className="absolute"
            style={{
              left: "50%",
              top: -px(26),
              width: px(16),
              height: px(16),
              transform: "translate(-50%, -50%)",
              cursor: "grab",
            }}
            onPointerDown={(e) => {
              e.stopPropagation()
              e.currentTarget.setPointerCapture(e.pointerId)
              rotate.current = true
            }}
            onPointerMove={moveRotate}
            onPointerUp={() => (rotate.current = false)}
          >
            <div
              className="absolute rounded-full bg-white"
              style={{
                inset: px(3),
                border: `${px(1.5)}px solid ${ACCENT}`,
              }}
            />
          </div>
          <div
            className="pointer-events-none absolute"
            style={{
              left: "50%",
              top: -px(18),
              height: px(18),
              width: px(1.5),
              background: ACCENT,
              transform: "translateX(-50%)",
            }}
          />
          <div
            className="pointer-events-none absolute left-1/2 rounded-md bg-[oklch(0.2_0.004_270)] whitespace-nowrap text-white tabular-nums"
            style={{
              top: `calc(100% + ${px(10)}px)`,
              transform: "translateX(-50%)",
              fontSize: px(11),
              padding: `${px(2)}px ${px(6)}px`,
            }}
          >
            {item.w.toFixed(1)} × {item.h.toFixed(1)} mm
          </div>
        </>
      )}
    </div>
  )
}

export function PageCanvas({
  stageRef,
}: {
  stageRef: React.RefObject<HTMLDivElement | null>
}) {
  const pages = useProject((s) => s.pages)
  const currentPageId = useProject((s) => s.currentPageId)
  const selectedId = useProject((s) => s.selectedId)
  const settings = useProject((s) => s.settings)
  const view = useProject((s) => s.view)
  const select = useProject((s) => s.select)
  const setView = useProject((s) => s.setView)
  const setStage = useProject((s) => s.setStage)

  const page = pages.find((p) => p.id === currentPageId) ?? pages[0]
  const [pw, ph] = pageDims(settings)
  const pageRef = useRef<HTMLDivElement>(null)
  const autoFit = useRef(true)
  const [guides, setGuides] = useState<Guides | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const [panning, setPanning] = useState(false)
  const pan = useRef<{ x: number; y: number; vx: number; vy: number } | null>(
    null
  )

  // Wheel: ⌘ / ctrl / pinch zooms toward the cursor, plain scroll pans.
  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      autoFit.current = false
      const rect = el.getBoundingClientRect()
      if (e.ctrlKey || e.metaKey) {
        zoomPageAt(
          e.clientX - rect.left,
          e.clientY - rect.top,
          Math.exp(-e.deltaY * 0.01)
        )
      } else {
        const { view, setView } = useProject.getState()
        setView({ ...view, x: view.x - e.deltaX, y: view.y - e.deltaY })
      }
    }
    el.addEventListener("wheel", onWheel, { passive: false })
    return () => el.removeEventListener("wheel", onWheel)
  }, [stageRef])

  // Track the stage size and keep the page fitted until the user zooms.
  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const measure = () => {
      setStage(el.clientWidth, el.clientHeight)
      if (autoFit.current) fitPage()
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [stageRef, setStage])

  // A different page size needs a fresh fit.
  useEffect(() => {
    autoFit.current = true
    fitPage()
  }, [settings.size, settings.orientation])

  // "0" and the page strip ask for a refit through this event.
  useEffect(() => {
    const refit = () => {
      autoFit.current = true
      fitPage()
    }
    window.addEventListener("fit-page", refit)
    return () => window.removeEventListener("fit-page", refit)
  }, [])

  const scale = view.scale
  const px = (n: number) => n / scale

  return (
    <div
      ref={stageRef}
      className={cn(
        "relative h-full w-full touch-none overflow-hidden bg-[oklch(0.12_0.004_270)] select-none",
        panning && "cursor-grabbing"
      )}
      style={{
        backgroundImage:
          "radial-gradient(oklch(1 0 0 / 9%) 1px, transparent 1px)",
        backgroundSize: "24px 24px",
      }}
      onDragOver={(e) => {
        e.preventDefault()
        setDragOver(true)
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={async (e) => {
        e.preventDefault()
        setDragOver(false)
        void addImagesAndCrop(
          await readImages(Array.from(e.dataTransfer.files))
        )
      }}
      onPointerDown={(e) => {
        if (e.button > 1) return
        if ((e.target as HTMLElement).closest("[data-item]")) return
        select(null)
        e.currentTarget.setPointerCapture(e.pointerId)
        pan.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y }
        autoFit.current = false
        setPanning(true)
      }}
      onPointerMove={(e) => {
        const p = pan.current
        if (!p) return
        setView({
          scale: useProject.getState().view.scale,
          x: p.vx + e.clientX - p.x,
          y: p.vy + e.clientY - p.y,
        })
      }}
      onPointerUp={() => {
        pan.current = null
        setPanning(false)
      }}
    >
      <div
        ref={pageRef}
        className="absolute top-0 left-0 origin-top-left bg-white"
        style={{
          width: pw,
          height: ph,
          transform: `translate(${view.x}px, ${view.y}px) scale(${scale})`,
          boxShadow: `0 0 0 ${px(1)}px oklch(1 0 0 / 12%), 0 ${px(24)}px ${px(80)}px ${px(-12)}px oklch(0 0 0 / 70%)`,
        }}
      >
        {settings.showMargins && (
          <div
            className="pointer-events-none absolute"
            style={{
              inset: settings.margin,
              border: `${px(1)}px dashed oklch(0 0 0 / 16%)`,
            }}
          />
        )}

        {page.items.length === 0 && (
          <div
            className="absolute inset-0 flex items-center justify-center"
            style={{ fontSize: px(13) }}
          >
            <button
              type="button"
              className="flex cursor-pointer flex-col items-center rounded-lg text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-600"
              style={{
                gap: px(10),
                paddingBlock: px(24),
                paddingInline: px(36),
              }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={async () => {
                const files = await pickFiles()
                if (files.length) void addImagesAndCrop(await readImages(files))
              }}
            >
              <ImagePlus style={{ width: px(22), height: px(22) }} />
              <span>Click to add images, or drop them here</span>
              <span style={{ fontSize: px(11) }} className="opacity-70">
                JPG, PNG, WebP, HEIC · ⌘O
              </span>
            </button>
          </div>
        )}

        {page.items.map((item) => (
          <ItemBox
            key={item.id}
            item={item}
            selected={item.id === selectedId}
            scale={scale}
            pageRef={pageRef}
            onGuides={setGuides}
          />
        ))}

        {guides?.x != null && (
          <div
            className="pointer-events-none absolute top-0 bottom-0"
            style={{ left: guides.x, width: px(1), background: ACCENT }}
          />
        )}
        {guides?.y != null && (
          <div
            className="pointer-events-none absolute right-0 left-0"
            style={{ top: guides.y, height: px(1), background: ACCENT }}
          />
        )}
      </div>

      {dragOver && (
        <div className="pointer-events-none absolute inset-3 rounded-2xl border border-dashed border-white/40 bg-white/[0.03]" />
      )}
    </div>
  )
}
