import type { Src } from "@/lib/project"
import { useStore } from "@/lib/store"

export function pickFiles(): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement("input")
    input.type = "file"
    input.accept = "image/*,.heic,.heif"
    input.multiple = true
    input.onchange = () => resolve(Array.from(input.files ?? []))
    input.oncancel = () => resolve([])
    input.click()
  })
}

const isHeic = (f: File) =>
  /^image\/hei[cf]/i.test(f.type) || /\.hei[cf]$/i.test(f.name)

/** Browsers other than Safari can't show HEIC, so convert it to JPEG first. */
async function heicToJpeg(file: File): Promise<File> {
  const { heicTo } = await import("heic-to")
  const blob = await heicTo({ blob: file, type: "image/jpeg", quality: 0.92 })
  return new File([blob], file.name.replace(/\.hei[cf]$/i, ".jpg"), {
    type: "image/jpeg",
  })
}

/** Decodes image files into sources. Files that aren't images are skipped. */
export async function readImages(files: File[]): Promise<Src[]> {
  const out: Src[] = []
  let skipped = 0
  for (let file of files) {
    if (isHeic(file)) {
      try {
        useStore.getState().setNotice(`Converting ${file.name}…`)
        file = await heicToJpeg(file)
      } catch {
        skipped++
        continue
      }
    } else if (!file.type.startsWith("image/")) {
      skipped++
      continue
    }
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.src = url
    try {
      await img.decode()
      out.push({
        url,
        name: file.name,
        width: img.naturalWidth,
        height: img.naturalHeight,
      })
    } catch {
      URL.revokeObjectURL(url)
      skipped++
    }
  }
  if (skipped) {
    useStore
      .getState()
      .setNotice(
        skipped === 1
          ? "Skipped a file that isn't an image"
          : `Skipped ${skipped} files`
      )
  }
  return out
}
