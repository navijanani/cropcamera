import { autoDetect } from "@/lib/detect"
import { useStore } from "@/lib/store"

export function pickFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input")
    input.type = "file"
    input.accept = "image/*"
    input.onchange = () => resolve(input.files?.[0] ?? null)
    input.oncancel = () => resolve(null)
    input.click()
  })
}

/** Decodes a file and stores it. Resolves true when an image was loaded. */
export async function loadImageFile(file: File): Promise<boolean> {
  if (!file.type.startsWith("image/")) {
    useStore.getState().setNotice("That file isn't an image")
    return false
  }
  const url = URL.createObjectURL(file)
  const img = new Image()
  img.src = url
  try {
    await img.decode()
  } catch {
    URL.revokeObjectURL(url)
    useStore.getState().setNotice("Couldn't read that image")
    return false
  }
  const prev = useStore.getState().image
  if (prev) URL.revokeObjectURL(prev.url)
  useStore.getState().setImage({
    url,
    name: file.name,
    width: img.naturalWidth,
    height: img.naturalHeight,
  })
  void autoDetect(true)
  return true
}
