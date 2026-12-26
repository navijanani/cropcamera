import { detectCorners } from "@/lib/cv"
import { cropRatio, useProject, type Src } from "@/lib/project"
import { useStore } from "@/lib/store"

/** Area of a quad (shoelace). */
const area = (q: { x: number; y: number }[]) =>
  Math.abs(
    q.reduce((a, p, i) => {
      const n = q[(i + 1) % q.length]
      return a + p.x * n.y - n.x * p.y
    }, 0)
  ) / 2

/**
 * Puts images on the current page, then (if enabled) finds each document's
 * edges and straightens it, so photos of cards arrive already cropped.
 */
export async function addImagesAndCrop(srcs: Src[]) {
  const ids = useProject.getState().addImages(srcs)
  if (!useProject.getState().settings.autoCropOnAdd) return
  const notice = useStore.getState().setNotice
  let found = 0
  for (const [k, id] of ids.entries()) {
    const src = srcs[k]
    notice(`Detecting edges… ${k + 1}/${ids.length}`)
    try {
      const corners = await detectCorners(src.url)
      // Ignore tiny or degenerate detections.
      if (
        corners &&
        area(corners) > src.width * src.height * 0.12 &&
        isFinite(cropRatio(corners, src))
      ) {
        useProject.getState().setCrop(id, corners)
        found++
      }
    } catch {
      /* leave the photo uncropped */
    }
  }
  notice(
    found === ids.length
      ? null
      : `Cropped ${found} of ${ids.length} — double-click an image to adjust`
  )
}
