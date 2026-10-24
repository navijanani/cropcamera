import { create } from "zustand"

import { insetQuad, type Pt, type Quad } from "@/lib/geometry"

export type LoadedImage = {
  url: string
  name: string
  width: number
  height: number
}

export type View = { x: number; y: number; scale: number }

export type Settings = {
  mode: string
  format: string
  aspect: string
  guides: boolean
  grid: boolean
  color: string
  brightness: number
  contrast: number
  pageSize: string
  orientation: string
  margin: number
  quality: number
}

type State = {
  image: LoadedImage | null
  view: View
  stage: { w: number; h: number }
  settings: Settings | null
  notice: string | null
  corners: Quad | null
  selected: number | null
  setImage: (image: LoadedImage | null) => void
  setView: (view: View) => void
  setStage: (w: number, h: number) => void
  setSettings: (settings: Settings) => void
  setNotice: (notice: string | null) => void
  select: (i: number | null) => void
  moveCorner: (i: number, p: Pt) => void
  nudge: (dx: number, dy: number) => void
  resetCorners: () => void
  snapToRect: () => void
}

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v))

export const useStore = create<State>((set, get) => {
  /** Moves corner i; in Rectangle mode its neighbours follow to stay square. */
  const move = (i: number, p: Pt) => {
    const { image, corners, settings } = get()
    if (!image || !corners) return
    const x = clamp(p.x, 0, image.width)
    const y = clamp(p.y, 0, image.height)
    const next = corners.map((c) => ({ ...c })) as Quad
    next[i] = { x, y }
    if (settings?.mode === "Rectangle") {
      const sameY = [1, 0, 3, 2][i] // shares a horizontal edge
      const sameX = [3, 2, 1, 0][i] // shares a vertical edge
      next[sameY].y = y
      next[sameX].x = x
    }
    set({ corners: next })
  }

  return {
    image: null,
    view: { x: 0, y: 0, scale: 1 },
    stage: { w: 0, h: 0 },
    settings: null,
    notice: null,
    corners: null,
    selected: null,
    setImage: (image) =>
      set({
        image,
        selected: null,
        corners: image ? insetQuad(image.width, image.height) : null,
      }),
    setView: (view) => {
      // Keep a slice of the image on screen so it can't be panned away.
      const { image, stage } = get()
      if (!image || !stage.w) return set({ view })
      const keep = 120
      const iw = image.width * view.scale
      const ih = image.height * view.scale
      set({
        view: {
          scale: view.scale,
          x: clamp(view.x, keep - iw, stage.w - keep),
          y: clamp(view.y, keep - ih, stage.h - keep),
        },
      })
    },
    setStage: (w, h) => set({ stage: { w, h } }),
    setSettings: (settings) => set({ settings }),
    setNotice: (notice) => set({ notice }),
    select: (selected) => set({ selected }),
    moveCorner: move,
    nudge: (dx, dy) => {
      const { selected, corners } = get()
      if (selected === null || !corners) return
      const c = corners[selected]
      move(selected, { x: c.x + dx, y: c.y + dy })
    },
    resetCorners: () => {
      const { image } = get()
      if (image) set({ corners: insetQuad(image.width, image.height) })
    },
    snapToRect: () => {
      const { corners } = get()
      if (!corners) return
      const x0 = Math.min(...corners.map((c) => c.x))
      const x1 = Math.max(...corners.map((c) => c.x))
      const y0 = Math.min(...corners.map((c) => c.y))
      const y1 = Math.max(...corners.map((c) => c.y))
      set({
        corners: [
          { x: x0, y: y0 },
          { x: x1, y: y0 },
          { x: x1, y: y1 },
          { x: x0, y: y1 },
        ],
      })
    },
  }
})
