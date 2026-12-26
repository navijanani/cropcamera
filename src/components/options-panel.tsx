import { useEffect, useState } from "react"
import { DialRoot, useDialKit, useDialKitController } from "dialkit"
import "dialkit/styles.css"

import { autoDetect } from "@/lib/detect"
import { exportProject } from "@/lib/export"
import {
  findItem,
  pageDims,
  PAGE_SIZES,
  useProject,
  type Enhance,
} from "@/lib/project"
import { useStore } from "@/lib/store"

const round = (n: number, d = 0) => {
  const k = 10 ** d
  return Math.round(n * k) / k
}

function PagePanel() {
  const v = useDialKit(
    "Page",
    {
      size: {
        type: "select",
        options: Object.keys(PAGE_SIZES),
        default: "A4",
      },
      orientation: {
        type: "select",
        options: ["Portrait", "Landscape"],
        default: "Portrait",
      },
      margin: [10, 0, 40, 1],
      gap: [6, 0, 30, 1],
      autoArrangeOnAdd: true,
      autoCropOnAdd: true,
      showMargins: true,
      output: {
        format: {
          type: "select",
          options: ["PDF", "PNG", "JPG"],
          default: "PDF",
        },
        quality: [90, 40, 100, 1],
        dpi: { type: "select", options: ["150", "200", "300"], default: "200" },
      },
      autoArrange: { type: "action", label: "Auto-arrange page" },
      addPage: { type: "action", label: "Add page" },
      exportAll: { type: "action", label: "Export all pages" },
    },
    {
      id: "page-v1",
      persist: true,
      onAction: (path) => {
        const p = useProject.getState()
        if (path === "autoArrange") p.autoArrange()
        if (path === "addPage") p.addPage()
        if (path === "exportAll") void exportProject()
      },
    }
  )

  const {
    size,
    orientation,
    margin,
    gap,
    autoArrangeOnAdd,
    autoCropOnAdd,
    showMargins,
  } = v
  useEffect(() => {
    useProject.getState().setSettings({
      size,
      orientation,
      margin,
      gap,
      autoArrangeOnAdd,
      autoCropOnAdd,
      showMargins,
    })
  }, [
    size,
    orientation,
    margin,
    gap,
    autoArrangeOnAdd,
    autoCropOnAdd,
    showMargins,
  ])

  const { format, quality, dpi } = v.output
  useEffect(() => {
    useProject.getState().setExportSettings({
      format: format as "PDF" | "PNG" | "JPG",
      quality,
      dpi: Number(dpi),
    })
  }, [format, quality, dpi])

  return null
}

function ItemPanel({ id }: { id: string }) {
  const [init] = useState(() => findItem(useProject.getState().pages, id)!)

  const dial = useDialKitController(
    "Item",
    {
      width: [round(init.w, 1), 5, 420, 0.5],
      rotation: [round(init.rotation), -180, 180, 1],
      color: {
        type: "select",
        options: ["Color", "Grayscale", "Scan"],
        default: init.enhance.color,
      },
      brightness: [init.enhance.brightness, -100, 100, 1],
      contrast: [init.enhance.contrast, -100, 100, 1],
      cropAction: { type: "action", label: "Crop & straighten…" },
      idSize: { type: "action", label: "ID card size (85.6 mm)" },
      fitPage: { type: "action", label: "Fit to page" },
      duplicate: { type: "action", label: "Duplicate" },
      remove: { type: "action", label: "Delete" },
    },
    {
      onAction: (path) => {
        const p = useProject.getState()
        const it = findItem(p.pages, id)
        if (!it) return
        if (path === "cropAction") p.startCrop(id)
        if (path === "duplicate") p.duplicateItem(id)
        if (path === "remove") p.removeItem(id)
        if (path === "idSize") {
          // The long side of a standard ID card is 85.6 mm.
          const ratio = it.w / it.h
          const w = ratio >= 1 ? 85.6 : 85.6 * ratio
          p.updateItem(id, { w, h: w / ratio })
        }
        if (path === "fitPage") {
          const [pw, ph] = pageDims(p.settings)
          const W = pw - p.settings.margin * 2
          const H = ph - p.settings.margin * 2
          const ratio = it.w / it.h
          const w = Math.min(W, H * ratio)
          p.updateItem(id, {
            w,
            h: w / ratio,
            x: pw / 2,
            y: ph / 2,
            rotation: 0,
          })
        }
      },
    }
  )
  const v = dial.values

  // Dial -> item.
  useEffect(() => {
    const p = useProject.getState()
    const it = findItem(p.pages, id)
    if (!it) return
    if (Math.abs(v.width - it.w) > 0.05) {
      p.updateItem(id, { w: v.width, h: v.width / (it.w / it.h) })
    }
    if (Math.abs(v.rotation - it.rotation) > 0.5) {
      p.updateItem(id, { rotation: v.rotation })
    }
    const e = it.enhance
    if (
      e.color !== v.color ||
      e.brightness !== v.brightness ||
      e.contrast !== v.contrast
    ) {
      const enhance: Enhance = {
        color: v.color as Enhance["color"],
        brightness: v.brightness,
        contrast: v.contrast,
      }
      p.updateItem(id, { enhance }, false)
    }
  }, [id, v.width, v.rotation, v.color, v.brightness, v.contrast])

  // Item -> dial (when it's resized or rotated on the canvas).
  const w = useProject((s) => findItem(s.pages, id)?.w)
  const rot = useProject((s) => findItem(s.pages, id)?.rotation)
  useEffect(() => {
    if (w != null && Math.abs(dial.getValues().width - w) > 0.05) {
      dial.setValue("width", round(w, 1))
    }
  }, [w, dial])
  useEffect(() => {
    if (rot != null && Math.abs(dial.getValues().rotation - rot) > 0.5) {
      dial.setValue("rotation", round(rot))
    }
  }, [rot, dial])

  return null
}

function CropPanel() {
  const v = useDialKit(
    "Crop",
    {
      mode: {
        type: "select",
        options: ["Perspective", "Rectangle"],
        default: "Perspective",
      },
      guides: true,
      grid: true,
      autoDetect: { type: "action", label: "Auto-detect edges" },
      resetCrop: { type: "action", label: "Reset crop" },
    },
    {
      id: "crop-v2",
      persist: true,
      onAction: (path) => {
        if (path === "autoDetect") void autoDetect()
        if (path === "resetCrop") useStore.getState().resetCorners()
      },
    }
  )

  useEffect(() => {
    useStore
      .getState()
      .setSettings({ mode: v.mode, guides: v.guides, grid: v.grid })
    if (v.mode === "Rectangle") useStore.getState().snapToRect()
  }, [v.mode, v.guides, v.grid])

  return null
}

/** DialKit panels follow what is selected: page, item, or the crop editor. */
export function OptionsPanel() {
  const mode = useProject((s) => s.mode)
  const selectedId = useProject((s) => s.selectedId)
  const hasSelected = useProject((s) => !!findItem(s.pages, s.selectedId))

  return (
    <>
      {mode === "layout" && hasSelected && selectedId && (
        <ItemPanel key={selectedId} id={selectedId} />
      )}
      {mode === "layout" && <PagePanel />}
      {mode === "crop" && <CropPanel />}
      <DialRoot position="top-right" theme="dark" productionEnabled />
    </>
  )
}
