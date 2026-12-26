import { useProject } from "@/lib/project"
import { useStore } from "@/lib/store"

/** Saves the crop being edited back onto its item and returns to the page. */
export function commitCrop() {
  const corners = useStore.getState().corners
  useProject.getState().finishCrop(corners)
}

export function cancelCrop() {
  useProject.getState().finishCrop(null)
}
