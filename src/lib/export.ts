import { PDFDocument } from "pdf-lib"
import { zipSync } from "fflate"

import { warpToImage } from "@/lib/cv"
import { pageDims, useProject, type Page } from "@/lib/project"
import { useStore } from "@/lib/store"

const MAX_SIDE = 4096
const MM_TO_PT = 72 / 25.4

function download(bytes: Uint8Array, mime: string, filename: string) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }))
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

const clamp = (v: number) => Math.max(1, Math.min(MAX_SIDE, Math.round(v)))

async function renderPage(
  page: Page,
  pageW: number,
  pageH: number,
  ppm: number
) {
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(pageW * ppm)
  canvas.height = Math.round(pageH * ppm)
  const ctx = canvas.getContext("2d")!
  ctx.fillStyle = "#ffffff"
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  for (const it of page.items) {
    // Warp straight from the original photo at the size it prints at.
    const bytes = await warpToImage(
      it.src.url,
      it.crop,
      clamp(it.w * ppm),
      clamp(it.h * ppm),
      it.enhance,
      "image/png",
      1
    )
    const bmp = await createImageBitmap(new Blob([bytes as BlobPart]))
    ctx.save()
    ctx.translate(it.x * ppm, it.y * ppm)
    ctx.rotate((it.rotation * Math.PI) / 180)
    ctx.drawImage(
      bmp,
      (-it.w * ppm) / 2,
      (-it.h * ppm) / 2,
      it.w * ppm,
      it.h * ppm
    )
    ctx.restore()
    bmp.close()
  }
  return canvas
}

const toBytes = (canvas: HTMLCanvasElement, mime: string, quality: number) =>
  new Promise<Uint8Array>((resolve, reject) =>
    canvas.toBlob(
      async (b) =>
        b
          ? resolve(new Uint8Array(await b.arrayBuffer()))
          : reject(new Error("Couldn't encode the page")),
      mime,
      quality
    )
  )

/** Exports every page in the given (or the chosen) format. */
export async function exportProject(override?: "PDF" | "PNG" | "JPG") {
  const { pages, settings, exportSettings } = useProject.getState()
  const { setNotice } = useStore.getState()
  const format = override ?? exportSettings.format

  if (!pages.some((p) => p.items.length)) {
    setNotice("Add an image first")
    return
  }

  const [pageW, pageH] = pageDims(settings)
  const ppm = exportSettings.dpi / 25.4
  const quality = exportSettings.quality / 100
  const firstName =
    pages.flatMap((p) => p.items)[0]?.src.name.replace(/\.[^.]+$/, "") ??
    "cropcamera"
  const base = `${firstName}-cropped`

  try {
    const files: { name: string; bytes: Uint8Array }[] = []
    const pdf = format === "PDF" ? await PDFDocument.create() : null

    for (let i = 0; i < pages.length; i++) {
      setNotice(`Exporting page ${i + 1} of ${pages.length}…`)
      const canvas = await renderPage(pages[i], pageW, pageH, ppm)
      if (pdf) {
        const jpg = await pdf.embedJpg(
          await toBytes(canvas, "image/jpeg", quality)
        )
        const page = pdf.addPage([pageW * MM_TO_PT, pageH * MM_TO_PT])
        page.drawImage(jpg, {
          x: 0,
          y: 0,
          width: pageW * MM_TO_PT,
          height: pageH * MM_TO_PT,
        })
      } else {
        const png = format === "PNG"
        files.push({
          name: `page-${i + 1}.${png ? "png" : "jpg"}`,
          bytes: await toBytes(
            canvas,
            png ? "image/png" : "image/jpeg",
            quality
          ),
        })
      }
      canvas.width = canvas.height = 0 // release memory
    }

    if (pdf) {
      download(await pdf.save(), "application/pdf", `${base}.pdf`)
    } else if (files.length === 1) {
      const png = format === "PNG"
      download(
        files[0].bytes,
        png ? "image/png" : "image/jpeg",
        `${base}.${png ? "png" : "jpg"}`
      )
    } else {
      const zip = zipSync(
        Object.fromEntries(files.map((f) => [f.name, f.bytes])),
        { level: 0 }
      )
      download(zip, "application/zip", `${base}.zip`)
    }
    setNotice(
      pages.length > 1 && format !== "PDF"
        ? `${pages.length} pages saved as .zip`
        : `${format} saved`
    )
  } catch (err) {
    setNotice(err instanceof Error ? err.message : "Export failed")
  }
}
