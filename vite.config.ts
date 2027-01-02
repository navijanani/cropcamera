import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// Social crawlers and canonical/og:url need absolute URLs. Set SITE_URL to
// override; otherwise the live domain is used.
const siteUrl = (process.env.SITE_URL ?? "https://cc.navijanani.dev").replace(
  /\/$/,
  ""
)

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "site-url",
      transformIndexHtml: (html) => html.replaceAll("__SITE_URL__", siteUrl),
    },
  ],
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "./src"),
    },
  },
})
