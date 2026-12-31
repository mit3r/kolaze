import { useCallback, useEffect, useRef, useState } from 'react'
import { ImagePlus, ArrowLeftRight } from 'lucide-react'
import type {
  CanvasStyle,
  CollageTemplate,
  FormatSpec,
  PhotoAsset,
  SlotTransform,
} from '../types'
import { computeCoverDrawMetrics, getSlotRect } from '../utils/canvasRenderer'
import { isImageFile } from '../utils/images'

interface CollageEditorProps {
  template: CollageTemplate
  format: FormatSpec
  style: CanvasStyle
  photos: Record<string, PhotoAsset>
  slotTransforms: Record<string, SlotTransform>
  selectedSlotId: string | null
  swapSourceSlotId: string | null
  onSelectSlot: (slotId: string) => void
  onRequestUploadForSlot: (slotId: string) => void
  onDropFiles: (files: File[], targetSlotId?: string) => void
  onUpdateTransform: (slotId: string, partial: Partial<SlotTransform>) => void
}

interface DragState {
  slotId: string
  startX: number
  startY: number
  startPanX: number
  startPanY: number
  maxOffsetX: number
  maxOffsetY: number
  slotScale: number
}

export function CollageEditor({
  template,
  format,
  style,
  photos,
  slotTransforms,
  selectedSlotId,
  swapSourceSlotId,
  onSelectSlot,
  onRequestUploadForSlot,
  onDropFiles,
  onUpdateTransform,
}: CollageEditorProps) {
  const outerRef = useRef<HTMLDivElement>(null)
  const [containerSize, setContainerSize] = useState({ width: 720, height: 540 })
  const [dragState, setDragState] = useState<DragState | null>(null)
  const [dragOverSlotId, setDragOverSlotId] = useState<string | null>(null)
  const [isDraggingFileOverStage, setIsDraggingFileOverStage] = useState(false)

  const refW = format.width * template.tilesX
  const refH = format.height

  // Śledzenie dostępnego miejsca na podgląd kolażu
  useEffect(() => {
    const el = outerRef.current
    if (!el) return
    const update = () => {
      const rect = el.getBoundingClientRect()
      setContainerSize({
        width: Math.max(200, rect.width - 32),
        height: Math.max(200, rect.height - 32),
      })
    }
    update()
    const obs = new ResizeObserver(update)
    obs.observe(el)
    return () => obs.disconnect()
  }, [])

  // Dopasowanie płótna do dostępnego obszaru z zachowaniem idealnych proporcji
  const fitScale = Math.min(
    containerSize.width / refW,
    containerSize.height / refH,
    1,
  )
  const stageW = Math.round(refW * fitScale)
  const stageH = Math.round(refH * fitScale)

  const handlePointerDown = useCallback(
    (e: React.PointerEvent, slotId: string, photoW: number, photoH: number, displayW: number, displayH: number) => {
      const transform = slotTransforms[slotId]
      if (!transform || !photos[transform.photoId]) return

      if (swapSourceSlotId && swapSourceSlotId !== slotId) {
        onSelectSlot(slotId)
        return
      }

      e.stopPropagation()
      onSelectSlot(slotId)
      ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)

      const { maxOffsetX, maxOffsetY } = computeCoverDrawMetrics(
        photoW,
        photoH,
        displayW,
        displayH,
        transform,
      )

      setDragState({
        slotId,
        startX: e.clientX,
        startY: e.clientY,
        startPanX: transform.panX,
        startPanY: transform.panY,
        maxOffsetX,
        maxOffsetY,
        slotScale: 1,
      })
    },
    [onSelectSlot, photos, slotTransforms, swapSourceSlotId],
  )

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!dragState) return
      const dx = (e.clientX - dragState.startX) / dragState.slotScale
      const dy = (e.clientY - dragState.startY) / dragState.slotScale

      const nextPanX =
        dragState.maxOffsetX > 0.5
          ? Math.max(-1, Math.min(1, dragState.startPanX + dx / dragState.maxOffsetX))
          : 0
      const nextPanY =
        dragState.maxOffsetY > 0.5
          ? Math.max(-1, Math.min(1, dragState.startPanY + dy / dragState.maxOffsetY))
          : 0

      onUpdateTransform(dragState.slotId, { panX: nextPanX, panY: nextPanY })
    },
    [dragState, onUpdateTransform],
  )

  const handlePointerUp = useCallback(() => {
    setDragState(null)
  }, [])

  const handleWheel = useCallback(
    (e: React.WheelEvent, slotId: string) => {
      const transform = slotTransforms[slotId]
      if (!transform || !photos[transform.photoId]) return
      e.preventDefault()
      const delta = e.deltaY < 0 ? 0.08 : -0.08
      const nextZoom = Math.max(1, Math.min(4, Number((transform.zoom + delta).toFixed(2))))
      onUpdateTransform(slotId, { zoom: nextZoom })
    },
    [onUpdateTransform, photos, slotTransforms],
  )

  const handleStageDragOver = (e: React.DragEvent) => {
    if (e.dataTransfer.types.includes('Files')) {
      e.preventDefault()
      setIsDraggingFileOverStage(true)
    }
  }

  const handleStageDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDraggingFileOverStage(false)
    setDragOverSlotId(null)
    const files = Array.from(e.dataTransfer.files).filter(isImageFile)
    if (files.length > 0) {
      onDropFiles(files)
    }
  }

  const sortedSlots = [...template.slots].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0))

  return (
    <div
      ref={outerRef}
      className="stage-shell"
      onDragOver={handleStageDragOver}
      onDragLeave={() => setIsDraggingFileOverStage(false)}
      onDrop={handleStageDrop}
    >
      <div
        className={`collage-stage ${isDraggingFileOverStage ? 'collage-stage--file-over' : ''}`}
        style={{
          width: `${stageW}px`,
          height: `${stageH}px`,
          backgroundColor: style.background,
        }}
      >
        {sortedSlots.map((slot, idx) => {
          const rect = getSlotRect(
            slot,
            stageW,
            stageH,
            style.margin * fitScale,
            style.gap * fitScale,
          )
          const transform = slotTransforms[slot.id]
          const photo = transform ? photos[transform.photoId] : undefined
          const isSelected = selectedSlotId === slot.id
          const isSwapSource = swapSourceSlotId === slot.id
          const isDragTarget = dragOverSlotId === slot.id

          const pad = slot.polaroid ? Math.round(Math.min(rect.w, rect.h) * 0.045) : 0
          const bottomPad = slot.polaroid ? Math.round(pad * 3.1) : 0
          const photoW = Math.max(4, rect.w - pad * 2)
          const photoH = Math.max(4, rect.h - pad - bottomPad)
          const radiusPx = slot.polaroid
            ? Math.max(0, Math.min(style.radius * fitScale, 6 * fitScale))
            : style.radius * fitScale

          const metrics =
            photo && transform
              ? computeCoverDrawMetrics(photo.width, photo.height, photoW, photoH, transform)
              : null

          return (
            <div
              key={slot.id}
              className={[
                'collage-slot',
                slot.polaroid ? 'collage-slot--polaroid' : '',
                isSelected ? 'collage-slot--selected' : '',
                isSwapSource ? 'collage-slot--swap-source' : '',
                isDragTarget ? 'collage-slot--drag-target' : '',
                !photo ? 'collage-slot--empty' : 'collage-slot--filled',
              ]
                .filter(Boolean)
                .join(' ')}
              style={{
                left: `${rect.x}px`,
                top: `${rect.y}px`,
                width: `${rect.w}px`,
                height: `${rect.h}px`,
                transform: slot.rotation ? `rotate(${slot.rotation}deg)` : undefined,
                zIndex: isSelected ? 50 : (slot.zIndex ?? 1),
                padding: slot.polaroid ? `${pad}px ${pad}px ${bottomPad}px` : undefined,
                borderRadius: slot.polaroid
                  ? `${Math.min(8 * fitScale, rect.w * 0.02)}px`
                  : `${radiusPx}px`,
              }}
              onClick={(e) => {
                e.stopPropagation()
                if (!photo && !swapSourceSlotId) {
                  onSelectSlot(slot.id)
                  onRequestUploadForSlot(slot.id)
                } else {
                  onSelectSlot(slot.id)
                }
              }}
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes('Files')) {
                  e.preventDefault()
                  e.stopPropagation()
                  setDragOverSlotId(slot.id)
                }
              }}
              onDragLeave={(e) => {
                e.stopPropagation()
                if (dragOverSlotId === slot.id) setDragOverSlotId(null)
              }}
              onDrop={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setDragOverSlotId(null)
                setIsDraggingFileOverStage(false)
                const files = Array.from(e.dataTransfer.files).filter(isImageFile)
                if (files.length > 0) {
                  onDropFiles(files, slot.id)
                }
              }}
              onWheel={(e) => handleWheel(e, slot.id)}
            >
              <div
                className="collage-slot__inner"
                style={{ borderRadius: `${radiusPx}px` }}
                onPointerDown={
                  photo
                    ? (e) => handlePointerDown(e, slot.id, photo.width, photo.height, photoW, photoH)
                    : undefined
                }
                onPointerMove={photo ? handlePointerMove : undefined}
                onPointerUp={photo ? handlePointerUp : undefined}
                onPointerCancel={photo ? handlePointerUp : undefined}
              >
                {photo && transform && metrics ? (
                  <img
                    src={photo.url}
                    alt={photo.name}
                    draggable={false}
                    className="collage-slot__img"
                    style={{
                      width: `${metrics.drawW}px`,
                      height: `${metrics.drawH}px`,
                      left: `calc(50% + ${metrics.offsetX}px)`,
                      top: `calc(50% + ${metrics.offsetY}px)`,
                      transform: `translate(-50%, -50%) ${
                        transform.flipH ? 'scaleX(-1)' : ''
                      } ${metrics.normalizedRot ? `rotate(${metrics.normalizedRot}deg)` : ''}`,
                    }}
                  />
                ) : (
                  <div className="collage-slot__placeholder">
                    <ImagePlus size={Math.max(16, Math.min(28, Math.min(photoW, photoH) * 0.22))} />
                    {photoW > 75 && photoH > 60 && (
                      <span>Zdjęcie {idx + 1}</span>
                    )}
                  </div>
                )}

                {swapSourceSlotId && swapSourceSlotId !== slot.id && (
                  <div className="collage-slot__swap-overlay">
                    <ArrowLeftRight size={20} />
                    <span>Zamień</span>
                  </div>
                )}
              </div>
            </div>
          )
        })}

        {/* Linie cięcia dla karuzeli na Instagrama (tylko w podglądzie!) */}
        {template.tilesX > 1 && style.showSeams && (
          <div className="seam-overlay" aria-hidden="true">
            {Array.from({ length: template.tilesX }).map((_, i) => (
              <div
                key={i}
                className="seam-tile-label"
                style={{
                  left: `${(i / template.tilesX) * 100}%`,
                  width: `${100 / template.tilesX}%`,
                }}
              >
                <span>Kafelek {i + 1}</span>
              </div>
            ))}
            {Array.from({ length: template.tilesX - 1 }).map((_, i) => (
              <div
                key={i}
                className="seam-line"
                style={{ left: `${((i + 1) / template.tilesX) * 100}%` }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
