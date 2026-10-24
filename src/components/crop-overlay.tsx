import { useRef } from "react"

import { useStore } from "@/lib/store"

const ACCENT = "oklch(0.72 0.17 265)"

export function CropOverlay() {
  const image = useStore((s) => s.image)
  const corners = useStore((s) => s.corners)
  const selected = useStore((s) => s.selected)
  const scale = useStore((s) => s.view.scale)
  const guides = useStore((s) => s.settings?.guides ?? true)
  const select = useStore((s) => s.select)
  const moveCorner = useStore((s) => s.moveCorner)
  const drag = useRef<{
    i: number
    sx: number
    sy: number
    px: number
    py: number
  } | null>(null)

  if (!image || !corners) return null
  const { width: w, height: h } = image
  const px = (n: number) => n / scale // constant on-screen size

  const pts = corners.map((c) => `${c.x},${c.y}`).join(" ")
  const lerp = (
    a: { x: number; y: number },
    b: { x: number; y: number },
    t: number
  ) => ({
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  })
  const [tl, tr, br, bl] = corners
  const lines = [1 / 3, 2 / 3].flatMap((t) => {
    const a = lerp(tl, tr, t)
    const b = lerp(bl, br, t)
    const c = lerp(tl, bl, t)
    const d = lerp(tr, br, t)
    return [
      <line
        key={`v${t}`}
        x1={a.x}
        y1={a.y}
        x2={b.x}
        y2={b.y}
        vectorEffect="non-scaling-stroke"
      />,
      <line
        key={`h${t}`}
        x1={c.x}
        y1={c.y}
        x2={d.x}
        y2={d.y}
        vectorEffect="non-scaling-stroke"
      />,
    ]
  })

  return (
    <svg
      className="pointer-events-none absolute top-0 left-0 overflow-visible"
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
    >
      <path
        d={`M0 0H${w}V${h}H0Z M${pts.replaceAll(" ", "L")}Z`}
        fill="black"
        fillOpacity={0.55}
        fillRule="evenodd"
      />
      <polygon
        points={pts}
        fill="none"
        stroke="white"
        strokeWidth={1.5}
        vectorEffect="non-scaling-stroke"
      />
      {guides && (
        <g
          stroke="white"
          strokeOpacity={0.35}
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        >
          {lines}
        </g>
      )}
      {corners.map((c, i) => (
        <g
          key={i}
          className="pointer-events-auto cursor-move"
          onPointerDown={(e) => {
            e.stopPropagation()
            e.currentTarget.setPointerCapture(e.pointerId)
            drag.current = { i, sx: e.clientX, sy: e.clientY, px: c.x, py: c.y }
            select(i)
          }}
          onPointerMove={(e) => {
            const d = drag.current
            if (!d || d.i !== i) return
            moveCorner(i, {
              x: d.px + (e.clientX - d.sx) / scale,
              y: d.py + (e.clientY - d.sy) / scale,
            })
          }}
          onPointerUp={() => (drag.current = null)}
        >
          <circle cx={c.x} cy={c.y} r={px(16)} fill="transparent" />
          <circle
            cx={c.x}
            cy={c.y}
            r={px(selected === i ? 7 : 5.5)}
            fill={selected === i ? ACCENT : "white"}
            stroke="oklch(0.12 0.004 270)"
            strokeWidth={px(1.5)}
          />
        </g>
      ))}
    </svg>
  )
}
