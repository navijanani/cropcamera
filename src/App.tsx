import { useEffect, useRef } from "react"

import { CanvasStage } from "@/components/canvas-stage"
import { Navbar } from "@/components/navbar"
import { OptionsPanel } from "@/components/options-panel"
import { PreviewPanel } from "@/components/preview-panel"
import { StatusBar } from "@/components/status-bar"
import { loadImageFile, pickFile } from "@/lib/files"
import { useStore } from "@/lib/store"
import { exportOutput } from "@/lib/export"
import { fitView, setZoom, zoomAt } from "@/lib/view"

export function App() {
  const stageRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onKey = async (e: KeyboardEvent) => {
      const el = stageRef.current
      if (!el) return
      const t = e.target as HTMLElement
      if (t.closest("input, textarea, select, [contenteditable]")) return

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "o") {
        e.preventDefault()
        const file = await pickFile()
        if (file && (await loadImageFile(file))) fitView(el)
        return
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "e") {
        e.preventDefault()
        void exportOutput()
        return
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return

      if (e.key.startsWith("Arrow")) {
        const n = e.shiftKey ? 10 : 1
        const dx = e.key === "ArrowLeft" ? -n : e.key === "ArrowRight" ? n : 0
        const dy = e.key === "ArrowUp" ? -n : e.key === "ArrowDown" ? n : 0
        if (useStore.getState().selected !== null) {
          e.preventDefault()
          useStore.getState().nudge(dx, dy)
        }
        return
      }
      if (e.key === "Escape") useStore.getState().select(null)

      const cx = el.clientWidth / 2
      const cy = el.clientHeight / 2
      if (e.key === "0") fitView(el)
      else if (e.key === "1") setZoom(el, 1)
      else if (e.key === "=" || e.key === "+") zoomAt(cx, cy, 1.25)
      else if (e.key === "-") zoomAt(cx, cy, 0.8)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  return (
    <div className="fixed inset-0 flex flex-col">
      <Navbar stageRef={stageRef} />
      <main className="relative min-h-0 flex-1">
        <CanvasStage stageRef={stageRef} />
        <PreviewPanel />
        <StatusBar />
      </main>
      <OptionsPanel />
    </div>
  )
}

export default App
