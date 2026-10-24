import { detectCorners } from "@/lib/cv"
import { useStore } from "@/lib/store"

export async function autoDetect(quiet = false) {
  const { image, setNotice } = useStore.getState()
  if (!image) return
  if (!quiet) setNotice("Detecting edges…")
  try {
    const corners = await detectCorners(image.url)
    // Ignore the result if the user opened a different image meanwhile.
    if (useStore.getState().image?.url !== image.url) return
    if (!corners) {
      setNotice(quiet ? null : "No document edges found")
      return
    }
    useStore.setState({ corners })
    if (useStore.getState().settings?.mode === "Rectangle") {
      useStore.getState().snapToRect()
    }
    setNotice("Edges detected")
  } catch (err) {
    setNotice(
      quiet ? null : err instanceof Error ? err.message : "Detection failed"
    )
  }
}
