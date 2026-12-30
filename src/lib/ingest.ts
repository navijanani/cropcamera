import { detectCorners, detectDocuments } from "@/lib/cv"
import type { Quad } from "@/lib/geometry"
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
  let extra = 0
  const ok = (q: Quad, src: Src) =>
    area(q) > src.width * src.height * 0.03 && isFinite(cropRatio(q, src))
  for (const [k, id] of ids.entries()) {
    const src = srcs[k]
    notice(`Detecting edges… ${k + 1}/${ids.length}`)
    try {
      const docs = (await detectDocuments(src.url)).filter((q) => ok(q, src))
      if (docs.length > 1) {
        // One photo with several documents (e.g. both sides of a card).
        useProject.getState().setCrop(id, docs[0])
        for (const q of docs.slice(1)) {
          const [nid] = useProject.getState().addImages([src])
          useProject.getState().setCrop(nid, q)
          extra++
        }
        found++
      } else {
        const corners = await detectCorners(src.url)
        if (corners && area(corners) > src.width * src.height * 0.12) {
          useProject.getState().setCrop(id, corners)
          found++
        }
      }
    } catch {
      /* leave the photo uncropped */
    }
  }
  notice(
    extra
      ? `Found ${extra + 1 + (ids.length - 1)} documents — double-click one to adjust`
      : found === ids.length
        ? null
        : `Cropped ${found} of ${ids.length} — double-click an image to adjust`
  )
}
