import { create } from "zustand"

import { outputSize, type Quad } from "@/lib/geometry"
import { arrange } from "@/lib/layout"

export type Src = { url: string; name: string; width: number; height: number }

export type Enhance = {
  color: "Color" | "Grayscale" | "Scan"
  brightness: number
  contrast: number
}

export type Item = {
  id: string
  src: Src
  /** Corners of the document inside the source photo, in source pixels. */
  crop: Quad
  /** Centre of the item on the page, in mm. */
  x: number
  y: number
  /** Size on the page in mm (before rotation). */
  w: number
  h: number
  rotation: number
  enhance: Enhance
  /** True once the user has moved or resized it by hand. */
  manual: boolean
}

export type Page = { id: string; items: Item[] }

export type PageSettings = {
  size: string
  orientation: string
  margin: number
  gap: number
  autoArrangeOnAdd: boolean
  autoCropOnAdd: boolean
  showMargins: boolean
}

export type ExportSettings = {
  format: "PDF" | "PNG" | "JPG"
  quality: number
  dpi: number
}

export const PAGE_SIZES: Record<string, [number, number]> = {
  A4: [210, 297],
  A5: [148, 210],
  A3: [297, 420],
  Letter: [215.9, 279.4],
  Legal: [215.9, 355.6],
}

export function pageDims(s: Pick<PageSettings, "size" | "orientation">) {
  const [w, h] = PAGE_SIZES[s.size] ?? PAGE_SIZES.A4
  return s.orientation === "Landscape" ? ([h, w] as const) : ([w, h] as const)
}

export const defaultEnhance = (): Enhance => ({
  color: "Color",
  brightness: 0,
  contrast: 0,
})

export const fullQuad = (w: number, h: number): Quad => [
  { x: 0, y: 0 },
  { x: w, y: 0 },
  { x: w, y: h },
  { x: 0, y: h },
]

export function isFullRect(crop: Quad, src: Src) {
  const eps = 1
  const want = fullQuad(src.width, src.height)
  return crop.every(
    (c, i) => Math.abs(c.x - want[i].x) < eps && Math.abs(c.y - want[i].y) < eps
  )
}

/** Width / height of the straightened document. */
export function cropRatio(crop: Quad, src: Src) {
  const s = outputSize(crop, "Free", src)
  return s.w / s.h
}

export const uid = () => Math.random().toString(36).slice(2, 10)

type View = { x: number; y: number; scale: number }

type State = {
  pages: Page[]
  currentPageId: string
  selectedId: string | null
  settings: PageSettings
  exportSettings: ExportSettings
  mode: "layout" | "crop"
  cropItemId: string | null
  view: View
  stage: { w: number; h: number }

  setSettings: (s: PageSettings) => void
  setExportSettings: (s: ExportSettings) => void
  setView: (v: View) => void
  setStage: (w: number, h: number) => void
  select: (id: string | null) => void
  selectPage: (id: string) => void
  addPage: () => void
  removePage: (id: string) => void
  addImages: (srcs: Src[]) => string[]
  setCrop: (id: string, corners: Quad) => void
  updateItem: (id: string, patch: Partial<Item>, manual?: boolean) => void
  removeItem: (id: string) => void
  duplicateItem: (id: string) => void
  autoArrange: (pageId?: string) => void
  startCrop: (id: string) => void
  finishCrop: (corners: Quad | null) => void
}

const firstPage = (): Page => ({ id: uid(), items: [] })

export function findItem(pages: Page[], id: string | null) {
  if (!id) return null
  for (const p of pages) {
    const it = p.items.find((i) => i.id === id)
    if (it) return it
  }
  return null
}

export const useProject = create<State>((set, get) => {
  const content = () => {
    const s = get().settings
    const [pw, ph] = pageDims(s)
    return { pw, ph, W: pw - s.margin * 2, H: ph - s.margin * 2 }
  }

  const mapPage = (pageId: string, fn: (p: Page) => Page) =>
    set((st) => ({
      pages: st.pages.map((p) => (p.id === pageId ? fn(p) : p)),
    }))

  const pageOf = (itemId: string) =>
    get().pages.find((p) => p.items.some((i) => i.id === itemId))

  const arrangePage = (pageId: string) => {
    const page = get().pages.find((p) => p.id === pageId)
    if (!page || !page.items.length) return
    const { W, H } = content()
    const m = get().settings.margin
    const boxes = arrange(
      page.items.map((i) => i.w / i.h),
      W,
      H,
      get().settings.gap
    )
    mapPage(pageId, (p) => ({
      ...p,
      items: p.items.map((it, k) => ({
        ...it,
        w: boxes[k].w,
        h: boxes[k].h,
        x: m + boxes[k].x + boxes[k].w / 2,
        y: m + boxes[k].y + boxes[k].h / 2,
        rotation: 0,
        manual: false,
      })),
    }))
  }

  const initial = firstPage()

  return {
    pages: [initial],
    currentPageId: initial.id,
    selectedId: null,
    settings: {
      size: "A4",
      orientation: "Portrait",
      margin: 10,
      gap: 6,
      autoArrangeOnAdd: true,
      autoCropOnAdd: true,
      showMargins: true,
    },
    exportSettings: { format: "PDF", quality: 90, dpi: 200 },
    mode: "layout",
    cropItemId: null,
    view: { x: 0, y: 0, scale: 1 },
    stage: { w: 0, h: 0 },

    setSettings: (next) => {
      const prev = get().settings
      set({ settings: next })
      const layoutChanged =
        prev.size !== next.size ||
        prev.orientation !== next.orientation ||
        prev.margin !== next.margin ||
        prev.gap !== next.gap
      if (!layoutChanged) return
      // Re-flow pages that were never touched by hand.
      for (const p of get().pages) {
        if (p.items.length && p.items.every((i) => !i.manual)) {
          arrangePage(p.id)
        }
      }
    },
    setExportSettings: (exportSettings) => set({ exportSettings }),
    setView: (v) => {
      const { stage, settings } = get()
      if (!stage.w) return set({ view: v })
      const [pw, ph] = pageDims(settings)
      const keep = 100
      set({
        view: {
          scale: v.scale,
          x: Math.min(stage.w - keep, Math.max(keep - pw * v.scale, v.x)),
          y: Math.min(stage.h - keep, Math.max(keep - ph * v.scale, v.y)),
        },
      })
    },
    setStage: (w, h) => set({ stage: { w, h } }),
    select: (selectedId) => set({ selectedId }),
    selectPage: (currentPageId) => set({ currentPageId, selectedId: null }),

    addPage: () => {
      const page = firstPage()
      set((st) => ({
        pages: [...st.pages, page],
        currentPageId: page.id,
        selectedId: null,
      }))
    },
    removePage: (id) => {
      const { pages, currentPageId } = get()
      if (pages.length <= 1) {
        // Keep one page, just clear it.
        mapPage(id, (p) => ({ ...p, items: [] }))
        set({ selectedId: null })
        return
      }
      const idx = pages.findIndex((p) => p.id === id)
      const next = pages.filter((p) => p.id !== id)
      set({
        pages: next,
        selectedId: null,
        currentPageId:
          currentPageId === id
            ? next[Math.min(idx, next.length - 1)].id
            : currentPageId,
      })
    },

    addImages: (srcs) => {
      if (!srcs.length) return []
      const { settings, currentPageId } = get()
      const { pw, ph, W, H } = content()
      const page = get().pages.find((p) => p.id === currentPageId)!
      const cascade = page.items.length
      const fresh: Item[] = srcs.map((src, k) => {
        const ratio = src.width / src.height
        let w = Math.min(W * 0.7, H * 0.7 * ratio)
        let h = w / ratio
        if (h > H * 0.7) {
          h = H * 0.7
          w = h * ratio
        }
        const off = (cascade + k) * 8
        return {
          id: uid(),
          src,
          crop: fullQuad(src.width, src.height),
          x: pw / 2 + off,
          y: ph / 2 + off,
          w,
          h,
          rotation: 0,
          enhance: defaultEnhance(),
          manual: false,
        }
      })
      const untouched = page.items.every((i) => !i.manual)
      mapPage(currentPageId, (p) => ({ ...p, items: [...p.items, ...fresh] }))
      set({ selectedId: fresh[fresh.length - 1].id })
      if (settings.autoArrangeOnAdd && untouched) arrangePage(currentPageId)
      return fresh.map((i) => i.id)
    },

    updateItem: (id, patch, manual = true) => {
      const page = pageOf(id)
      if (!page) return
      mapPage(page.id, (p) => ({
        ...p,
        items: p.items.map((i) =>
          i.id === id ? { ...i, ...patch, manual: manual || i.manual } : i
        ),
      }))
    },
    removeItem: (id) => {
      const page = pageOf(id)
      if (!page) return
      mapPage(page.id, (p) => ({
        ...p,
        items: p.items.filter((i) => i.id !== id),
      }))
      if (get().selectedId === id) set({ selectedId: null })
    },
    duplicateItem: (id) => {
      const page = pageOf(id)
      const item = findItem(get().pages, id)
      if (!page || !item) return
      const copy: Item = {
        ...item,
        id: uid(),
        x: item.x + 8,
        y: item.y + 8,
        manual: true,
      }
      mapPage(page.id, (p) => ({ ...p, items: [...p.items, copy] }))
      set({ selectedId: copy.id })
    },
    autoArrange: (pageId) => arrangePage(pageId ?? get().currentPageId),

    startCrop: (id) => set({ mode: "crop", cropItemId: id, selectedId: id }),
    setCrop: (id, corners) => {
      const item = findItem(get().pages, id)
      if (!item) return
      const ratio = cropRatio(corners, item.src)
      // Keep the area roughly the same when the shape changes.
      const w = Math.sqrt(item.w * item.h * ratio)
      get().updateItem(id, { crop: corners, w, h: w / ratio }, false)
      const page = pageOf(id)
      if (
        page &&
        get().settings.autoArrangeOnAdd &&
        page.items.every((i) => !i.manual)
      ) {
        arrangePage(page.id)
      }
    },

    finishCrop: (corners) => {
      const { cropItemId, currentPageId } = get()
      if (corners && cropItemId) get().setCrop(cropItemId, corners)
      set({ mode: "layout", cropItemId: null, currentPageId })
    },
  }
})
