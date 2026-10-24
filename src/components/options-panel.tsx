import { useEffect } from "react"
import { DialRoot, useDialKit } from "dialkit"
import "dialkit/styles.css"

import { autoDetect } from "@/lib/detect"
import { exportOutput } from "@/lib/export"
import { useStore } from "@/lib/store"

export function OptionsPanel() {
  const setSettings = useStore((s) => s.setSettings)

  const v = useDialKit(
    "Crop",
    {
      mode: {
        type: "select",
        options: ["Perspective", "Rectangle"],
        default: "Perspective",
      },
      aspect: {
        type: "select",
        options: ["Free", "A4", "Letter", "Original"],
        default: "Free",
      },
      guides: true,
      grid: true,
      enhance: {
        color: {
          type: "select",
          options: ["Color", "Grayscale", "Scan"],
          default: "Color",
        },
        brightness: [0, -100, 100, 1],
        contrast: [0, -100, 100, 1],
      },
      output: {
        format: {
          type: "select",
          options: ["PDF", "PNG", "JPG"],
          default: "PDF",
        },
        pageSize: {
          type: "select",
          options: ["Fit to crop", "A4", "Letter"],
          default: "Fit to crop",
        },
        orientation: {
          type: "select",
          options: ["Auto", "Portrait", "Landscape"],
          default: "Auto",
        },
        margin: [0, 0, 48, 1],
        quality: [90, 40, 100, 1],
      },
      autoDetect: { type: "action", label: "Auto-detect edges" },
      resetCrop: { type: "action", label: "Reset crop" },
      export: { type: "action", label: "Export" },
    },
    {
      id: "crop",
      persist: true,
      onAction: (path) => {
        if (path === "resetCrop") useStore.getState().resetCorners()
        if (path === "autoDetect") void autoDetect()
        if (path === "export") void exportOutput()
      },
    }
  )

  useEffect(() => {
    if (v.mode === "Rectangle") useStore.getState().snapToRect()
  }, [v.mode])

  useEffect(() => {
    setSettings({
      mode: v.mode,
      format: v.output.format,
      aspect: v.aspect,
      guides: v.guides,
      grid: v.grid,
      color: v.enhance.color,
      brightness: v.enhance.brightness,
      contrast: v.enhance.contrast,
      pageSize: v.output.pageSize,
      orientation: v.output.orientation,
      margin: v.output.margin,
      quality: v.output.quality,
    })
  }, [v, setSettings])

  return <DialRoot position="top-right" theme="dark" productionEnabled />
}
