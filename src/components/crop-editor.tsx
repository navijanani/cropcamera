import { useEffect } from "react"

import { CanvasStage } from "@/components/canvas-stage"
import { PreviewPanel } from "@/components/preview-panel"
import { autoDetect } from "@/lib/detect"
import type { Quad } from "@/lib/geometry"
import { findItem, isFullRect, useProject } from "@/lib/project"
import { useStore } from "@/lib/store"
import { fitView } from "@/lib/view"

/** Edits one item's crop on its original photo. */
export function CropEditor({
  stageRef,
}: {
  stageRef: React.RefObject<HTMLDivElement | null>
}) {
  const itemId = useProject((s) => s.cropItemId)

  useEffect(() => {
    const item = findItem(useProject.getState().pages, itemId)
    if (!item) return
    const st = useStore.getState()
    st.setImage(item.src)
    const fresh = isFullRect(item.crop, item.src)
    if (!fresh) {
      useStore.setState({
        corners: item.crop.map((c) => ({ ...c })) as Quad,
      })
    }
    const raf = requestAnimationFrame(() => {
      if (stageRef.current) fitView(stageRef.current)
    })
    // A photo that hasn't been cropped yet: look for the document edges.
    if (fresh) void autoDetect(true)
    return () => {
      cancelAnimationFrame(raf)
      useStore.getState().setImage(null)
    }
  }, [itemId, stageRef])

  return (
    <>
      <CanvasStage stageRef={stageRef} />
      <PreviewPanel />
    </>
  )
}
