import { PDFDocument } from "pdf-lib"

import { warpToImage } from "@/lib/cv"
import { outputSize } from "@/lib/geometry"
import { pageLayout } from "@/lib/layout"
import { useStore } from "@/lib/store"

const MAX_SIDE = 4096

function download(bytes: Uint8Array, mime: string, filename: string) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }))
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export async function exportOutput(override?: string) {
  const { image, corners, settings, setNotice } = useStore.getState()
  if (!image || !corners || !settings) {
    setNotice("Open an image first")
    return
  }
  const format = override ?? settings.format
  setNotice("Exporting…")
  try {
    const size = outputSize(corners, settings.aspect, image)
    const k = Math.min(1, MAX_SIDE / Math.max(size.w, size.h))
    const outW = Math.max(1, Math.round(size.w * k))
    const outH = Math.max(1, Math.round(size.h * k))

    const bytes = await warpToImage(
      image.url,
      corners,
      outW,
      outH,
      {
        color: settings.color,
        brightness: settings.brightness,
        contrast: settings.contrast,
      },
      format === "PNG" ? "image/png" : "image/jpeg",
      settings.quality / 100
    )

    const base = image.name.replace(/\.[^.]+$/, "") + "-cropped"

    if (format === "PNG") {
      download(bytes, "image/png", `${base}.png`)
    } else if (format === "JPG") {
      download(bytes, "image/jpeg", `${base}.jpg`)
    } else {
      const pdf = await PDFDocument.create()
      const pic = await pdf.embedJpg(bytes)
      const L = pageLayout(size.w, size.h, { ...settings, format })
      const page = pdf.addPage([L.pageW, L.pageH])
      page.drawImage(pic, { x: L.x, y: L.y, width: L.w, height: L.h })
      download(await pdf.save(), "application/pdf", `${base}.pdf`)
    }
    setNotice(`${format} saved`)
  } catch (err) {
    setNotice(err instanceof Error ? err.message : "Export failed")
  }
}
