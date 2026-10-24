export const PAGES: Record<string, [number, number]> = {
  A4: [595.28, 841.89],
  Letter: [612, 792],
}

export type LayoutInput = {
  format: string
  pageSize: string
  orientation: string
  margin: number
}

/**
 * Where the cropped image sits on the output page, in PDF points.
 * Shared by the PDF export and the live preview so they always agree.
 * Image formats (PNG / JPG) have no page: the output is the crop itself.
 */
export function pageLayout(cropW: number, cropH: number, s: LayoutInput) {
  if (s.format !== "PDF") {
    return { pageW: cropW, pageH: cropH, x: 0, y: 0, w: cropW, h: cropH }
  }
  const m = s.margin
  let pageW: number
  let pageH: number
  if (s.pageSize === "Fit to crop") {
    pageW = cropW * 0.75 + m * 2 // 96 dpi to points
    pageH = cropH * 0.75 + m * 2
  } else {
    ;[pageW, pageH] = PAGES[s.pageSize]
    const landscape =
      s.orientation === "Auto" ? cropW >= cropH : s.orientation === "Landscape"
    if (landscape !== pageW > pageH) [pageW, pageH] = [pageH, pageW]
  }
  const fit = Math.min((pageW - m * 2) / cropW, (pageH - m * 2) / cropH)
  const w = cropW * fit
  const h = cropH * fit
  return { pageW, pageH, x: (pageW - w) / 2, y: (pageH - h) / 2, w, h }
}
