import { useEffect, useRef } from "react"

import { addImagesFromPicker, Navbar } from "@/components/navbar"
import { CropEditor } from "@/components/crop-editor"
import { OptionsPanel } from "@/components/options-panel"
import { PageCanvas } from "@/components/page-canvas"
import { PageStrip } from "@/components/page-strip"
import { StatusBar } from "@/components/status-bar"
import { cancelCrop, commitCrop } from "@/lib/crop"
import { exportProject } from "@/lib/export"
import { zoomPageAt } from "@/lib/pageview"
import { useProject } from "@/lib/project"
import { useStore } from "@/lib/store"
import { fitView, setZoom, zoomAt } from "@/lib/view"

export function App() {
  const stageRef = useRef<HTMLDivElement>(null)
  const mode = useProject((s) => s.mode)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest("input, textarea, select, [contenteditable]")) return
      const el = stageRef.current
      const meta = e.metaKey || e.ctrlKey
      const key = e.key.toLowerCase()
      const project = useProject.getState()

      if (meta && key === "e") {
        e.preventDefault()
        void exportProject()
        return
      }

      // ---- Crop editor ----
      if (project.mode === "crop") {
        if (e.key === "Enter") {
          e.preventDefault()
          commitCrop()
          return
        }
        if (e.key === "Escape") {
          cancelCrop()
          return
        }
        if (meta || e.altKey || !el) return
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
        const cx = el.clientWidth / 2
        const cy = el.clientHeight / 2
        if (e.key === "0") fitView(el)
        else if (e.key === "1") setZoom(el, 1)
        else if (e.key === "=" || e.key === "+") zoomAt(cx, cy, 1.25)
        else if (e.key === "-") zoomAt(cx, cy, 0.8)
        return
      }

      // ---- Page layout ----
      if (meta && key === "o") {
        e.preventDefault()
        void addImagesFromPicker()
        return
      }
      if (meta && key === "d") {
        e.preventDefault()
        if (project.selectedId) project.duplicateItem(project.selectedId)
        return
      }
      if (meta || e.altKey) return

      const id = project.selectedId
      if (e.key === "Delete" || e.key === "Backspace") {
        if (id) {
          e.preventDefault()
          project.removeItem(id)
        }
      } else if (e.key === "Enter") {
        if (id) project.startCrop(id)
      } else if (e.key === "Escape") {
        project.select(null)
      } else if (e.key.startsWith("Arrow")) {
        if (!id) return
        e.preventDefault()
        const n = e.shiftKey ? 10 : 1
        const it = project.pages
          .flatMap((p) => p.items)
          .find((i) => i.id === id)
        if (!it) return
        const dx = e.key === "ArrowLeft" ? -n : e.key === "ArrowRight" ? n : 0
        const dy = e.key === "ArrowUp" ? -n : e.key === "ArrowDown" ? n : 0
        project.updateItem(id, { x: it.x + dx, y: it.y + dy })
      } else if (e.key === "0") {
        window.dispatchEvent(new Event("fit-page"))
      } else if (el && (e.key === "=" || e.key === "+")) {
        zoomPageAt(el.clientWidth / 2, el.clientHeight / 2, 1.25)
      } else if (el && e.key === "-") {
        zoomPageAt(el.clientWidth / 2, el.clientHeight / 2, 0.8)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  return (
    <div className="fixed inset-0 flex flex-col">
      <h1 className="sr-only">Crop Camera: straighten photos and export PDF</h1>
      <Navbar />
      <main className="relative min-h-0 flex-1">
        {mode === "crop" ? (
          <CropEditor stageRef={stageRef} />
        ) : (
          <>
            <PageCanvas stageRef={stageRef} />
            <PageStrip />
          </>
        )}
        <StatusBar />
      </main>
      <OptionsPanel />
    </div>
  )
}

export default App
