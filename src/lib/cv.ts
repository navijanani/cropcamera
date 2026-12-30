import type { Quad } from "@/lib/geometry"

type Reply = {
  id: number
  ok: boolean
  error?: string
  corners?: Quad | null
  docs?: Quad[]
  buffer?: ArrayBuffer
}

export type EnhanceOpts = {
  color: string
  brightness: number
  contrast: number
}

let worker: Worker | null = null
let seq = 0
const pending = new Map<number, (r: Reply) => void>()

function getWorker() {
  if (worker) return worker
  worker = new Worker("/cv-worker.js")
  worker.onmessage = (e: MessageEvent<Reply>) => {
    pending.get(e.data.id)?.(e.data)
    pending.delete(e.data.id)
  }
  worker.onerror = () => {
    pending.forEach((resolve, id) =>
      resolve({ id, ok: false, error: "OpenCV worker failed to start" })
    )
    pending.clear()
    worker = null
  }
  return worker
}

function call(msg: object, transfer: Transferable[] = []) {
  return new Promise<Reply>((resolve) => {
    const id = ++seq
    pending.set(id, resolve)
    getWorker().postMessage({ id, ...msg }, transfer)
  }).then((r) => {
    if (!r.ok) throw new Error(r.error ?? "OpenCV failed")
    return r
  })
}

async function bitmapOf(url: string) {
  const blob = await (await fetch(url)).blob()
  return createImageBitmap(blob)
}

/** Starts loading OpenCV in the background. */
export function warmUp() {
  void call({ type: "warmup" }).catch(() => {})
}

export async function detectCorners(url: string): Promise<Quad | null> {
  const bitmap = await bitmapOf(url)
  const r = await call({ type: "detect", bitmap }, [bitmap])
  return r.corners ?? null
}

/** Every separate document in the photo, in reading order. */
export async function detectDocuments(url: string): Promise<Quad[]> {
  const bitmap = await bitmapOf(url)
  const r = await call({ type: "detectMany", bitmap }, [bitmap])
  return r.docs ?? []
}

export async function warpToImage(
  url: string,
  corners: Quad,
  outW: number,
  outH: number,
  opts: EnhanceOpts,
  mime: string,
  quality: number
) {
  const bitmap = await bitmapOf(url)
  const r = await call(
    { type: "warp", bitmap, corners, outW, outH, opts, mime, quality },
    [bitmap]
  )
  return new Uint8Array(r.buffer!)
}
