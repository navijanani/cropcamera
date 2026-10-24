// Copies the OpenCV.js build into public/ so the worker can importScripts() it.
// Runs on postinstall (also on Vercel). The file is git-ignored.
import { copyFileSync, mkdirSync } from "node:fs"

mkdirSync("public", { recursive: true })
copyFileSync(
  "node_modules/@techstark/opencv-js/dist/opencv.js",
  "public/opencv.js"
)
console.log("copied opencv.js to public/")
