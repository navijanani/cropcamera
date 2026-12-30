// Browser smoke test: add a photo of a card, expect it to be auto-cropped,
// then export a PDF. Run with `node e2e/smoke.mjs` (builds must exist in dist/).
import { spawn } from "node:child_process"
import { chromium } from "playwright"

const PORT = 4199
const server = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort"], {
  stdio: "ignore",
})
const stop = () => server.kill()
process.on("exit", stop)

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://localhost:${PORT}/`)
      if (r.ok) return
    } catch {}
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error("preview server did not start")
}

const fail = (msg) => {
  console.error("FAIL:", msg)
  process.exit(1)
}

await waitForServer()
const browser = await chromium.launch()
const page = await browser.newPage({
  viewport: { width: 1440, height: 900 },
  acceptDownloads: true,
})
const errors = []
page.on("pageerror", (e) => errors.push(String(e)))

// Make a test photo in the browser: a card on a light table, slightly rotated.
await page.goto(`http://localhost:${PORT}/`)
const dataUrl = await page.evaluate(() => {
  const c = document.createElement("canvas")
  c.width = 1600
  c.height = 1200
  const g = c.getContext("2d")
  g.fillStyle = "#dededc"
  g.fillRect(0, 0, c.width, c.height)
  g.translate(800, 600)
  g.rotate(0.07)
  g.fillStyle = "#e8c8a8"
  g.beginPath()
  g.roundRect(-420, -270, 840, 540, 36)
  g.fill()
  g.fillStyle = "#505060"
  g.fillRect(-380, -230, 170, 200)
  return c.toDataURL("image/jpeg", 0.92)
})
const buffer = Buffer.from(dataUrl.split(",")[1], "base64")

const chooser = page.waitForEvent("filechooser")
await page.getByText("Add images").first().click()
await (await chooser).setFiles({ name: "card.jpg", mimeType: "image/jpeg", buffer })

await page.locator("[data-item]").first().waitFor({ timeout: 10000 })
// Auto-crop changes the item's aspect ratio away from the 4:3 photo.
await page.waitForFunction(
  () => {
    const el = document.querySelector("[data-item]")
    if (!el) return false
    const r = el.getBoundingClientRect()
    return Math.abs(r.width / r.height - 4 / 3) > 0.08
  },
  null,
  { timeout: 30000 }
).catch(() => fail("photo was not auto-cropped"))

const download = page.waitForEvent("download", { timeout: 60000 })
await page.getByRole("button", { name: "Export PDF" }).click()
const file = await download
if (!file.suggestedFilename().endsWith(".pdf")) fail("export was not a PDF")
const path = await file.path()
const { size } = await import("node:fs").then((fs) => fs.statSync(path))
if (size < 5000) fail(`PDF is suspiciously small (${size} bytes)`)

if (errors.length) fail("page errors: " + errors.join(" | "))
console.log(`OK: auto-crop + PDF export (${size} bytes)`)
await browser.close()
stop()
