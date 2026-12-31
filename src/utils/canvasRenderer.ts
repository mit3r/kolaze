import JSZip from 'jszip'
import { getBgGradientPreset, getPhotoFilterCss } from '../data/presets'
import type {
  CanvasStyle,
  CollageSlot,
  CollageTemplate,
  ComputedRect,
  FormatSpec,
  PhotoAsset,
  SlotTransform,
  TextItem,
} from '../types'

/**
 * Oblicza dokładny prostokąt slotu w pikselach na docelowym płótnie.
 */
export function getSlotRect(
  slot: CollageSlot,
  canvasW: number,
  canvasH: number,
  marginPx: number,
  gapPx: number,
): ComputedRect {
  const innerW = Math.max(10, canvasW - marginPx * 2)
  const innerH = Math.max(10, canvasH - marginPx * 2)

  let x = marginPx + slot.x * innerW
  let y = marginPx + slot.y * innerH
  let w = slot.w * innerW
  let h = slot.h * innerH

  if (!slot.noGap && gapPx > 0) {
    const half = gapPx / 2
    x += half
    y += half
    w = Math.max(4, w - gapPx)
    h = Math.max(4, h - gapPx)
  }

  return { x, y, w, h }
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  if (radius === 0) {
    ctx.rect(x, y, w, h)
  } else {
    ctx.moveTo(x + radius, y)
    ctx.lineTo(x + w - radius, y)
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius)
    ctx.lineTo(x + w, y + h - radius)
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h)
    ctx.lineTo(x + radius, y + h)
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius)
    ctx.lineTo(x, y + radius)
    ctx.quadraticCurveTo(x, y, x + radius, y)
  }
  ctx.closePath()
}

export function computeCoverDrawMetrics(
  imgW: number,
  imgH: number,
  slotW: number,
  slotH: number,
  transform: SlotTransform,
) {
  const normalizedRot = ((transform.rotation % 360) + 360) % 360
  const isSwapped = normalizedRot === 90 || normalizedRot === 270
  const effImgW = isSwapped ? imgH : imgW
  const effImgH = isSwapped ? imgW : imgH

  const coverScale = Math.max(slotW / effImgW, slotH / effImgH)
  const zoom = Math.max(1, transform.zoom)
  const drawEffW = effImgW * coverScale * zoom
  const drawEffH = effImgH * coverScale * zoom

  const maxOffsetX = Math.max(0, (drawEffW - slotW) / 2)
  const maxOffsetY = Math.max(0, (drawEffH - slotH) / 2)

  const clampedPanX = Math.max(-1, Math.min(1, transform.panX))
  const clampedPanY = Math.max(-1, Math.min(1, transform.panY))

  return {
    drawW: imgW * coverScale * zoom,
    drawH: imgH * coverScale * zoom,
    offsetX: clampedPanX * maxOffsetX,
    offsetY: clampedPanY * maxOffsetY,
    maxOffsetX,
    maxOffsetY,
    normalizedRot,
  }
}

async function ensureFontsReady() {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready
    } catch {
      // ignore font loading failures
    }
  }
}

function drawTexts(
  ctx: CanvasRenderingContext2D,
  texts: TextItem[],
  canvasW: number,
  canvasH: number,
  scale: number,
  viewOffsetX: number,
  viewW: number,
) {
  for (const item of texts) {
    const content = item.text.trim()
    if (!content) continue

    const pxX = item.x * canvasW
    const pxY = item.y * canvasH
    const fontSize = item.fontSize * scale
    const approxMargin = Math.max(fontSize * 6, content.length * fontSize * 0.8)

    // Pomiń napisy daleko poza bieżącym kafelkiem
    if (pxX + approxMargin < viewOffsetX || pxX - approxMargin > viewOffsetX + viewW) {
      continue
    }

    ctx.save()
    ctx.translate(pxX, pxY)
    if (item.rotation) ctx.rotate((item.rotation * Math.PI) / 180)
    ctx.font = `500 ${fontSize}px ${item.fontFamily}`
    ctx.textAlign = item.align
    ctx.textBaseline = 'middle'

    const lines = item.text.split('\n')
    const lineHeight = fontSize * 1.18
    const totalH = lines.length * lineHeight

    if (item.bgColor) {
      const maxLineW = Math.max(...lines.map((l) => ctx.measureText(l).width), 20)
      const padX = fontSize * 0.38
      const padY = fontSize * 0.22
      let boxX = -maxLineW / 2 - padX
      if (item.align === 'left') boxX = -padX
      if (item.align === 'right') boxX = -maxLineW - padX

      ctx.fillStyle = item.bgColor
      traceRoundedRect(
        ctx,
        boxX,
        -totalH / 2 - padY,
        maxLineW + padX * 2,
        totalH + padY * 2,
        Math.min(20 * scale, fontSize * 0.35),
      )
      ctx.fill()
    }

    ctx.fillStyle = item.color
    lines.forEach((line, idx) => {
      const y = -totalH / 2 + lineHeight * (idx + 0.5)
      ctx.fillText(line, 0, y)
    })

    ctx.restore()
  }
}

/**
 * Renderuje pojedynczy region [viewOffsetX, viewOffsetX + viewW] bez alokowania gigantycznego płótna!
 * Dzięki temu nawet karuzela z 20 kafelków (21 600 px) działa błyskawicznie i bez limitów pamięci.
 */
export function renderCollageRegionToCanvas(
  template: CollageTemplate,
  format: FormatSpec,
  style: CanvasStyle,
  slotTransforms: Record<string, SlotTransform>,
  photos: Record<string, PhotoAsset>,
  texts: TextItem[],
  viewOffsetX: number,
  viewW: number,
  outW: number = viewW,
  outH: number = format.height * style.exportScale,
): HTMLCanvasElement {
  const scale = style.exportScale
  const canvasW = format.width * scale * template.tilesX
  const canvasH = format.height * scale

  const marginPx = style.margin * scale
  const gapPx = style.gap * scale
  const radiusPx = style.radius * scale

  const outCanvas = document.createElement('canvas')
  outCanvas.width = outW
  outCanvas.height = outH
  const ctx = outCanvas.getContext('2d')
  if (!ctx) {
    throw new Error('Nie udało się utworzyć kontekstu 2D do eksportu.')
  }

  const ratioX = outW / viewW
  const ratioY = outH / canvasH

  const gradientPreset = getBgGradientPreset(style.bgGradientId)
  if (gradientPreset) {
    const grad = ctx.createLinearGradient(0, 0, outW, outH)
    grad.addColorStop(0, gradientPreset.from)
    grad.addColorStop(1, gradientPreset.to)
    ctx.fillStyle = grad
  } else {
    ctx.fillStyle = style.background
  }
  ctx.fillRect(0, 0, outW, outH)

  if (style.paperTexture) {
    // Subtelna proceduralna faktura papieru scrapbookowego
    const grainCanvas = document.createElement('canvas')
    grainCanvas.width = 128
    grainCanvas.height = 128
    const gCtx = grainCanvas.getContext('2d')
    if (gCtx) {
      let seed = 4219
      const rand = () => {
        seed = (seed * 16807) % 2147483647
        return (seed - 1) / 2147483646
      }
      for (let i = 0; i < 1400; i++) {
        const px = Math.floor(rand() * 128)
        const py = Math.floor(rand() * 128)
        const isDark = rand() > 0.45
        gCtx.fillStyle = isDark ? 'rgba(82, 68, 52, 0.045)' : 'rgba(255, 255, 255, 0.05)'
        gCtx.fillRect(px, py, rand() > 0.8 ? 2 : 1, 1)
      }
      const pattern = ctx.createPattern(grainCanvas, 'repeat')
      if (pattern) {
        ctx.save()
        ctx.fillStyle = pattern
        ctx.fillRect(0, 0, outW, outH)
        ctx.restore()
      }
    }
  }

  ctx.save()
  ctx.scale(ratioX, ratioY)
  ctx.translate(-viewOffsetX, 0)

  const sortedSlots = [...template.slots].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0))

  for (const slot of sortedSlots) {
    const rect = getSlotRect(slot, canvasW, canvasH, marginPx, gapPx)
    // Uwzględnij lekki zapas na obrót i cień polaroida podczas testu widoczności
    const cullPad = Math.max(rect.w, rect.h) * 0.25 + 40 * scale
    if (rect.x + rect.w + cullPad < viewOffsetX || rect.x - cullPad > viewOffsetX + viewW) {
      continue
    }

    const cx = rect.x + rect.w / 2
    const cy = rect.y + rect.h / 2
    const rotRad = ((slot.rotation ?? 0) * Math.PI) / 180

    ctx.save()
    ctx.translate(cx, cy)
    if (rotRad !== 0) ctx.rotate(rotRad)

    let photoX = -rect.w / 2
    let photoY = -rect.h / 2
    let photoW = rect.w
    let photoH = rect.h
    const effectiveRadius = (slot.radiusOverride ?? style.radius) * scale
    let photoRadius = effectiveRadius
    const customPad =
      typeof slot.paddingOverride === 'number' && slot.paddingOverride >= 0
        ? slot.paddingOverride * scale
        : undefined

    if (slot.polaroid) {
      const pad = customPad !== undefined ? customPad : Math.round(rect.w * 0.064)
      const bottomPad = Math.round(rect.h * 0.19)

      ctx.save()
      ctx.shadowColor = 'rgba(28, 22, 18, 0.16)'
      ctx.shadowBlur = Math.round(28 * scale)
      ctx.shadowOffsetX = 0
      ctx.shadowOffsetY = Math.round(10 * scale)
      ctx.fillStyle = '#FFFFFF'
      traceRoundedRect(
        ctx,
        -rect.w / 2,
        -rect.h / 2,
        rect.w,
        rect.h,
        slot.radiusOverride !== undefined ? effectiveRadius : Math.min(8 * scale, rect.w * 0.02),
      )
      ctx.fill()
      ctx.restore()

      photoX = -rect.w / 2 + pad
      photoY = -rect.h / 2 + pad
      photoW = Math.max(4, rect.w - pad * 2)
      photoH = Math.max(4, rect.h - pad - bottomPad)
      photoRadius =
        slot.radiusOverride !== undefined
          ? effectiveRadius
          : Math.max(0, Math.min(radiusPx, 6 * scale))
    } else if (customPad !== undefined && customPad > 0) {
      ctx.save()
      ctx.fillStyle = '#FFFFFF'
      traceRoundedRect(ctx, -rect.w / 2, -rect.h / 2, rect.w, rect.h, effectiveRadius)
      ctx.fill()
      ctx.restore()

      photoX = -rect.w / 2 + customPad
      photoY = -rect.h / 2 + customPad
      photoW = Math.max(4, rect.w - customPad * 2)
      photoH = Math.max(4, rect.h - customPad * 2)
    }

    const transform = slotTransforms[slot.id]
    const photo = transform ? photos[transform.photoId] : undefined
    const slotFilterCss = getPhotoFilterCss(slot.photoFilterOverride ?? style.photoFilter)

    ctx.save()
    traceRoundedRect(ctx, photoX, photoY, photoW, photoH, photoRadius)
    ctx.clip()

    if (photo && transform) {
      const { drawW, drawH, offsetX, offsetY, normalizedRot } =
        computeCoverDrawMetrics(photo.width, photo.height, photoW, photoH, transform)

      ctx.translate(photoX + photoW / 2 + offsetX, photoY + photoH / 2 + offsetY)
      if (transform.flipH) ctx.scale(-1, 1)
      if (normalizedRot !== 0) ctx.rotate((normalizedRot * Math.PI) / 180)
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      if (slotFilterCss !== 'none') {
        ctx.filter = slotFilterCss
      }
      ctx.drawImage(photo.image, -drawW / 2, -drawH / 2, drawW, drawH)
      if (slotFilterCss !== 'none') {
        ctx.filter = 'none'
      }
    } else {
      ctx.fillStyle = '#EAE4DB'
      ctx.fillRect(photoX, photoY, photoW, photoH)
    }

    ctx.restore()

    // Podpis / data w dolnym pasku polaroida
    if (slot.polaroid && slot.caption?.trim()) {
      const pad = customPad !== undefined ? customPad : Math.round(rect.w * 0.064)
      const bottomPad = Math.round(rect.h * 0.19)
      const capSize = Math.max(12 * scale, Math.round(bottomPad * 0.54))
      ctx.save()
      const capFont = slot.captionFont ?? "'Caveat', cursive"
      ctx.font = `500 ${capSize}px ${capFont}`
      ctx.fillStyle = '#3B322B'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(slot.caption.trim(), 0, rect.h / 2 - bottomPad / 2, Math.max(20, rect.w - pad * 2))
      ctx.restore()
    }

    ctx.restore()
  }

  // Rysowanie napisów na wierzchu
  if (texts.length > 0) {
    drawTexts(ctx, texts, canvasW, canvasH, scale, viewOffsetX, viewW)
  }

  ctx.restore()
  return outCanvas
}

export function renderTileThumbnailDataUrl(
  template: CollageTemplate,
  format: FormatSpec,
  style: CanvasStyle,
  slotTransforms: Record<string, SlotTransform>,
  photos: Record<string, PhotoAsset>,
  texts: TextItem[],
  tileIndex: number,
  thumbW = 180,
): string {
  const thumbH = Math.round((format.height / format.width) * thumbW)
  const previewStyle: CanvasStyle = { ...style, exportScale: 1 }
  const canvas = renderCollageRegionToCanvas(
    template,
    format,
    previewStyle,
    slotTransforms,
    photos,
    texts,
    tileIndex * format.width,
    format.width,
    thumbW,
    thumbH,
  )
  return canvas.toDataURL('image/jpeg', 0.82)
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  format: 'png' | 'jpeg',
  jpegQuality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const mime = format === 'png' ? 'image/png' : 'image/jpeg'
    const quality = format === 'jpeg' ? jpegQuality : undefined
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new Error('Błąd podczas generowania pliku graficznego.'))
      },
      mime,
      quality,
    )
  })
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

function sanitizeFilename(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

export async function exportFullCollage(
  template: CollageTemplate,
  format: FormatSpec,
  style: CanvasStyle,
  slotTransforms: Record<string, SlotTransform>,
  photos: Record<string, PhotoAsset>,
  texts: TextItem[],
) {
  await ensureFontsReady()
  const scale = style.exportScale
  const fullW = format.width * template.tilesX * scale
  const fullH = format.height * scale

  // Ochrona przed limitem szerokości canvas w przeglądarkach (np. Safari 16 384 px)
  const MAX_CANVAS_SIDE = 16000
  let outW = fullW
  let outH = fullH
  if (outW > MAX_CANVAS_SIDE) {
    const down = MAX_CANVAS_SIDE / outW
    outW = MAX_CANVAS_SIDE
    outH = Math.round(fullH * down)
  }

  const canvas = renderCollageRegionToCanvas(
    template,
    format,
    style,
    slotTransforms,
    photos,
    texts,
    0,
    fullW,
    outW,
    outH,
  )
  const ext = style.outputFormat === 'png' ? 'png' : 'jpg'
  const slug = sanitizeFilename(template.name) || 'kolaz'
  const blob = await canvasToBlob(canvas, style.outputFormat, style.jpegQuality)
  triggerBlobDownload(blob, `${slug}-${format.shortLabel.replace(':', 'x')}.${ext}`)
}

export async function exportSingleTile(
  template: CollageTemplate,
  format: FormatSpec,
  style: CanvasStyle,
  slotTransforms: Record<string, SlotTransform>,
  photos: Record<string, PhotoAsset>,
  texts: TextItem[],
  tileIndex: number,
) {
  await ensureFontsReady()
  const scale = style.exportScale
  const tileW = format.width * scale
  const tileH = format.height * scale

  const canvas = renderCollageRegionToCanvas(
    template,
    format,
    style,
    slotTransforms,
    photos,
    texts,
    tileIndex * tileW,
    tileW,
    tileW,
    tileH,
  )

  const ext = style.outputFormat === 'png' ? 'png' : 'jpg'
  const slug = sanitizeFilename(template.name) || 'karuzela'
  const num = String(tileIndex + 1).padStart(2, '0')
  const blob = await canvasToBlob(canvas, style.outputFormat, style.jpegQuality)
  triggerBlobDownload(blob, `${slug}-kafelek-${num}.${ext}`)
}

export async function exportTilesAsZip(
  template: CollageTemplate,
  format: FormatSpec,
  style: CanvasStyle,
  slotTransforms: Record<string, SlotTransform>,
  photos: Record<string, PhotoAsset>,
  texts: TextItem[],
  onProgress?: (current: number, total: number) => void,
) {
  await ensureFontsReady()
  const scale = style.exportScale
  const tileW = format.width * scale
  const tileH = format.height * scale
  const ext = style.outputFormat === 'png' ? 'png' : 'jpg'
  const slug = sanitizeFilename(template.name) || 'karuzela'

  const zip = new JSZip()

  for (let i = 0; i < template.tilesX; i++) {
    onProgress?.(i + 1, template.tilesX)
    const canvas = renderCollageRegionToCanvas(
      template,
      format,
      style,
      slotTransforms,
      photos,
      texts,
      i * tileW,
      tileW,
      tileW,
      tileH,
    )
    const blob = await canvasToBlob(canvas, style.outputFormat, style.jpegQuality)
    const num = String(i + 1).padStart(2, '0')
    zip.file(`${slug}-kafelek-${num}.${ext}`, blob)
    // Oddaj sterowanie pętli zdarzeń przy dużych paczkach (10–20 slajdów)
    if (template.tilesX >= 8) {
      await new Promise((r) => setTimeout(r, 0))
    }
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' })
  triggerBlobDownload(zipBlob, `${slug}-${template.tilesX}-kafelki.zip`)
}
