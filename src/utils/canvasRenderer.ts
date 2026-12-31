import JSZip from 'jszip'
import type {
  CanvasStyle,
  CollageSlot,
  CollageTemplate,
  ComputedRect,
  FormatSpec,
  PhotoAsset,
  SlotTransform,
} from '../types'

/**
 * Oblicza dokładny prostokąt slotu w pikselach na docelowym płótnie.
 * Ta sama funkcja jest używana zarówno do podglądu, jak i eksportu PNG/JPG.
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

/**
 * Rysuje zaokrąglony prostokąt jako ścieżkę na kontekście 2D.
 */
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

export interface DrawPhotoOptions {
  img: HTMLImageElement
  slotW: number
  slotH: number
  transform: SlotTransform
}

/**
 * Wylicza parametry rysowania zdjęcia z zachowaniem proporcji (object-fit: cover),
 * zoomu, przesunięcia (panX/panY), obrotu oraz odbicia lustrzanego.
 */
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

export function renderCollageToCanvas(
  template: CollageTemplate,
  format: FormatSpec,
  style: CanvasStyle,
  slotTransforms: Record<string, SlotTransform>,
  photos: Record<string, PhotoAsset>,
): HTMLCanvasElement {
  const scale = style.exportScale
  const tileW = format.width * scale
  const tileH = format.height * scale
  const canvasW = tileW * template.tilesX
  const canvasH = tileH

  const marginPx = style.margin * scale
  const gapPx = style.gap * scale
  const radiusPx = style.radius * scale

  const canvas = document.createElement('canvas')
  canvas.width = canvasW
  canvas.height = canvasH
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Nie udało się utworzyć kontekstu 2D do eksportu.')
  }

  // Tło całego kolażu
  ctx.fillStyle = style.background
  ctx.fillRect(0, 0, canvasW, canvasH)

  // Sortowanie wg zIndex
  const sortedSlots = [...template.slots].sort(
    (a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0),
  )

  for (const slot of sortedSlots) {
    const rect = getSlotRect(slot, canvasW, canvasH, marginPx, gapPx)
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
    let photoRadius = radiusPx

    if (slot.polaroid) {
      const pad = Math.round(Math.min(rect.w, rect.h) * 0.045)
      const bottomPad = Math.round(pad * 3.1)

      // Subtelny cień odbitki polaroida
      ctx.save()
      ctx.shadowColor = 'rgba(28, 22, 18, 0.16)'
      ctx.shadowBlur = Math.round(28 * scale)
      ctx.shadowOffsetX = 0
      ctx.shadowOffsetY = Math.round(10 * scale)
      ctx.fillStyle = '#FFFFFF'
      traceRoundedRect(ctx, -rect.w / 2, -rect.h / 2, rect.w, rect.h, Math.min(8 * scale, rect.w * 0.02))
      ctx.fill()
      ctx.restore()

      photoX = -rect.w / 2 + pad
      photoY = -rect.h / 2 + pad
      photoW = Math.max(4, rect.w - pad * 2)
      photoH = Math.max(4, rect.h - pad - bottomPad)
      photoRadius = Math.max(0, Math.min(radiusPx, 6 * scale))
    }

    const transform = slotTransforms[slot.id]
    const photo = transform ? photos[transform.photoId] : undefined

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
      ctx.drawImage(photo.image, -drawW / 2, -drawH / 2, drawW, drawH)
    } else {
      // Neutralny placeholder, jeśli użytkownik zostawił puste pole
      ctx.fillStyle = '#EAE4DB'
      ctx.fillRect(photoX, photoY, photoW, photoH)
    }

    ctx.restore()
    ctx.restore()
  }

  return canvas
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
  setTimeout(() => URL.revokeObjectURL(url), 3000)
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
) {
  const master = renderCollageToCanvas(template, format, style, slotTransforms, photos)
  const ext = style.outputFormat === 'png' ? 'png' : 'jpg'
  const slug = sanitizeFilename(template.name) || 'kolaz'
  const blob = await canvasToBlob(master, style.outputFormat, style.jpegQuality)
  triggerBlobDownload(blob, `${slug}-${format.shortLabel.replace(':', 'x')}.${ext}`)
}

export async function exportSingleTile(
  template: CollageTemplate,
  format: FormatSpec,
  style: CanvasStyle,
  slotTransforms: Record<string, SlotTransform>,
  photos: Record<string, PhotoAsset>,
  tileIndex: number,
) {
  const master = renderCollageToCanvas(template, format, style, slotTransforms, photos)
  const scale = style.exportScale
  const tileW = format.width * scale
  const tileH = format.height * scale

  const tileCanvas = document.createElement('canvas')
  tileCanvas.width = tileW
  tileCanvas.height = tileH
  const ctx = tileCanvas.getContext('2d')
  if (!ctx) throw new Error('Brak kontekstu 2D.')

  ctx.drawImage(
    master,
    tileIndex * tileW,
    0,
    tileW,
    tileH,
    0,
    0,
    tileW,
    tileH,
  )

  const ext = style.outputFormat === 'png' ? 'png' : 'jpg'
  const slug = sanitizeFilename(template.name) || 'karuzela'
  const num = String(tileIndex + 1).padStart(2, '0')
  const blob = await canvasToBlob(tileCanvas, style.outputFormat, style.jpegQuality)
  triggerBlobDownload(blob, `${slug}-kafelek-${num}.${ext}`)
}

export async function exportTilesAsZip(
  template: CollageTemplate,
  format: FormatSpec,
  style: CanvasStyle,
  slotTransforms: Record<string, SlotTransform>,
  photos: Record<string, PhotoAsset>,
) {
  const master = renderCollageToCanvas(template, format, style, slotTransforms, photos)
  const scale = style.exportScale
  const tileW = format.width * scale
  const tileH = format.height * scale
  const ext = style.outputFormat === 'png' ? 'png' : 'jpg'
  const slug = sanitizeFilename(template.name) || 'karuzela'

  const zip = new JSZip()

  const tileCanvas = document.createElement('canvas')
  tileCanvas.width = tileW
  tileCanvas.height = tileH
  const ctx = tileCanvas.getContext('2d')
  if (!ctx) throw new Error('Brak kontekstu 2D.')

  for (let i = 0; i < template.tilesX; i++) {
    ctx.clearRect(0, 0, tileW, tileH)
    ctx.drawImage(master, i * tileW, 0, tileW, tileH, 0, 0, tileW, tileH)
    const blob = await canvasToBlob(tileCanvas, style.outputFormat, style.jpegQuality)
    const num = String(i + 1).padStart(2, '0')
    zip.file(`${slug}-kafelek-${num}.${ext}`, blob)
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' })
  triggerBlobDownload(zipBlob, `${slug}-${template.tilesX}-kafelki.zip`)
}
