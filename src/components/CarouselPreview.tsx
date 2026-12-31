import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import type {
  CanvasStyle,
  CollageTemplate,
  FormatSpec,
  PhotoAsset,
  SlotTransform,
} from '../types'
import { renderCollageToCanvas } from '../utils/canvasRenderer'

interface CarouselPreviewProps {
  template: CollageTemplate
  format: FormatSpec
  style: CanvasStyle
  photos: Record<string, PhotoAsset>
  slotTransforms: Record<string, SlotTransform>
  onDownloadTile: (tileIndex: number) => void
}

export function CarouselPreview({
  template,
  format,
  style,
  photos,
  slotTransforms,
  onDownloadTile,
}: CarouselPreviewProps) {
  const [tileUrls, setTileUrls] = useState<string[]>([])

  useEffect(() => {
    if (template.tilesX <= 1) return
    const timer = setTimeout(() => {
      try {
        // Lekki podgląd 1x (lub mniejszy) dla płynnego odświeżania
        const previewStyle: CanvasStyle = { ...style, exportScale: 1 }
        const master = renderCollageToCanvas(template, format, previewStyle, slotTransforms, photos)
        const thumbW = 240
        const thumbH = Math.round((format.height / format.width) * thumbW)
        const urls: string[] = []

        const tileCanvas = document.createElement('canvas')
        tileCanvas.width = thumbW
        tileCanvas.height = thumbH
        const ctx = tileCanvas.getContext('2d')
        if (!ctx) return

        for (let i = 0; i < template.tilesX; i++) {
          ctx.clearRect(0, 0, thumbW, thumbH)
          ctx.drawImage(
            master,
            i * format.width,
            0,
            format.width,
            format.height,
            0,
            0,
            thumbW,
            thumbH,
          )
          urls.push(tileCanvas.toDataURL('image/jpeg', 0.85))
        }
        setTileUrls(urls)
      } catch {
        setTileUrls([])
      }
    }, 120)

    return () => clearTimeout(timer)
  }, [format, photos, slotTransforms, style, template])

  if (template.tilesX <= 1) return null

  return (
    <div className="carousel-preview">
      <div className="carousel-preview__header">
        <span>Podgląd kafelków na Instagrama ({template.tilesX} × {format.width}×{format.height} px)</span>
        <span className="carousel-preview__hint">Linie cięcia znikają przy pobieraniu</span>
      </div>
      <div className="carousel-preview__strip">
        {Array.from({ length: template.tilesX }).map((_, i) => (
          <div key={i} className="carousel-tile-card">
            <div className="carousel-tile-card__frame">
              {tileUrls[i] ? (
                <img src={tileUrls[i]} alt={`Podgląd kafelka ${i + 1}`} />
              ) : (
                <div className="carousel-tile-card__loading" />
              )}
              <span className="carousel-tile-card__badge">{i + 1}</span>
            </div>
            <button
              type="button"
              className="carousel-tile-card__btn"
              onClick={() => onDownloadTile(i)}
              title={`Pobierz kafelek ${i + 1}`}
            >
              <Download size={13} />
              <span>Slajd {i + 1}</span>
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
