<script lang="ts">
  import { ImagePlus, ArrowLeftRight } from '@lucide/svelte'
  import type {
    CanvasStyle,
    CollageTemplate,
    FormatSpec,
    PhotoAsset,
    SlotTransform,
  } from '../types'
  import { computeCoverDrawMetrics, getSlotRect } from '../utils/canvasRenderer'
  import { isImageFile } from '../utils/images'

  interface Props {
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

  let {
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
  }: Props = $props()

  interface DragState {
    slotId: string
    startX: number
    startY: number
    startPanX: number
    startPanY: number
    maxOffsetX: number
    maxOffsetY: number
  }

  let outerEl: HTMLDivElement | undefined = $state()
  let containerSize = $state({ width: 720, height: 540 })
  let dragState: DragState | null = $state(null)
  let dragOverSlotId: string | null = $state(null)
  let isDraggingFileOverStage = $state(false)

  $effect(() => {
    const el = outerEl
    if (!el) return
    const update = () => {
      const rect = el.getBoundingClientRect()
      containerSize = {
        width: Math.max(200, rect.width - 32),
        height: Math.max(200, rect.height - 32),
      }
    }
    update()
    const obs = new ResizeObserver(update)
    obs.observe(el)
    return () => obs.disconnect()
  })

  const refW = $derived(format.width * template.tilesX)
  const refH = $derived(format.height)
  const fitScale = $derived(
    Math.min(containerSize.width / refW, containerSize.height / refH, 1),
  )
  const stageW = $derived(Math.round(refW * fitScale))
  const stageH = $derived(Math.round(refH * fitScale))

  const sortedSlots = $derived(
    [...template.slots].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0)),
  )

  function handlePointerDown(
    e: PointerEvent,
    slotId: string,
    photoW: number,
    photoH: number,
    displayW: number,
    displayH: number,
  ) {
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

    dragState = {
      slotId,
      startX: e.clientX,
      startY: e.clientY,
      startPanX: transform.panX,
      startPanY: transform.panY,
      maxOffsetX,
      maxOffsetY,
    }
  }

  function handlePointerMove(e: PointerEvent) {
    if (!dragState) return
    const dx = e.clientX - dragState.startX
    const dy = e.clientY - dragState.startY

    const nextPanX =
      dragState.maxOffsetX > 0.5
        ? Math.max(-1, Math.min(1, dragState.startPanX + dx / dragState.maxOffsetX))
        : 0
    const nextPanY =
      dragState.maxOffsetY > 0.5
        ? Math.max(-1, Math.min(1, dragState.startPanY + dy / dragState.maxOffsetY))
        : 0

    onUpdateTransform(dragState.slotId, { panX: nextPanX, panY: nextPanY })
  }

  function handlePointerUp() {
    dragState = null
  }

  function handleWheel(e: WheelEvent, slotId: string) {
    const transform = slotTransforms[slotId]
    if (!transform || !photos[transform.photoId]) return
    e.preventDefault()
    const delta = e.deltaY < 0 ? 0.08 : -0.08
    const nextZoom = Math.max(1, Math.min(4, Number((transform.zoom + delta).toFixed(2))))
    onUpdateTransform(slotId, { zoom: nextZoom })
  }

  function handleStageDragOver(e: DragEvent) {
    if (e.dataTransfer?.types.includes('Files')) {
      e.preventDefault()
      isDraggingFileOverStage = true
    }
  }

  function handleStageDrop(e: DragEvent) {
    e.preventDefault()
    isDraggingFileOverStage = false
    dragOverSlotId = null
    const files = e.dataTransfer ? Array.from(e.dataTransfer.files).filter(isImageFile) : []
    if (files.length > 0) onDropFiles(files)
  }

  function handleSlotDrop(e: DragEvent, slotId: string) {
    e.preventDefault()
    e.stopPropagation()
    dragOverSlotId = null
    isDraggingFileOverStage = false
    const files = e.dataTransfer ? Array.from(e.dataTransfer.files).filter(isImageFile) : []
    if (files.length > 0) onDropFiles(files, slotId)
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  bind:this={outerEl}
  class="stage-shell"
  ondragover={handleStageDragOver}
  ondragleave={() => (isDraggingFileOverStage = false)}
  ondrop={handleStageDrop}
>
  <div
    class="collage-stage"
    class:collage-stage--file-over={isDraggingFileOverStage}
    style="width: {stageW}px; height: {stageH}px; background-color: {style.background};"
  >
    {#each sortedSlots as slot, idx (slot.id)}
      {@const rect = getSlotRect(slot, stageW, stageH, style.margin * fitScale, style.gap * fitScale)}
      {@const transform = slotTransforms[slot.id]}
      {@const photo = transform ? photos[transform.photoId] : undefined}
      {@const isSelected = selectedSlotId === slot.id}
      {@const isSwapSource = swapSourceSlotId === slot.id}
      {@const isDragTarget = dragOverSlotId === slot.id}
      {@const pad = slot.polaroid ? Math.round(Math.min(rect.w, rect.h) * 0.045) : 0}
      {@const bottomPad = slot.polaroid ? Math.round(pad * 3.1) : 0}
      {@const photoW = Math.max(4, rect.w - pad * 2)}
      {@const photoH = Math.max(4, rect.h - pad - bottomPad)}
      {@const radiusPx = slot.polaroid
        ? Math.max(0, Math.min(style.radius * fitScale, 6 * fitScale))
        : style.radius * fitScale}
      {@const metrics =
        photo && transform
          ? computeCoverDrawMetrics(photo.width, photo.height, photoW, photoH, transform)
          : null}

      <!-- svelte-ignore a11y_click_events_have_key_events -->
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div
        class="collage-slot"
        class:collage-slot--polaroid={Boolean(slot.polaroid)}
        class:collage-slot--selected={isSelected}
        class:collage-slot--swap-source={isSwapSource}
        class:collage-slot--drag-target={isDragTarget}
        class:collage-slot--empty={!photo}
        class:collage-slot--filled={Boolean(photo)}
        style="
          left: {rect.x}px;
          top: {rect.y}px;
          width: {rect.w}px;
          height: {rect.h}px;
          transform: {slot.rotation ? `rotate(${slot.rotation}deg)` : 'none'};
          z-index: {isSelected ? 50 : (slot.zIndex ?? 1)};
          padding: {slot.polaroid ? `${pad}px ${pad}px ${bottomPad}px` : '0'};
          border-radius: {slot.polaroid ? Math.min(8 * fitScale, rect.w * 0.02) : radiusPx}px;
        "
        onclick={(e) => {
          e.stopPropagation()
          if (!photo && !swapSourceSlotId) {
            onSelectSlot(slot.id)
            onRequestUploadForSlot(slot.id)
          } else {
            onSelectSlot(slot.id)
          }
        }}
        ondragover={(e) => {
          if (e.dataTransfer?.types.includes('Files')) {
            e.preventDefault()
            e.stopPropagation()
            dragOverSlotId = slot.id
          }
        }}
        ondragleave={(e) => {
          e.stopPropagation()
          if (dragOverSlotId === slot.id) dragOverSlotId = null
        }}
        ondrop={(e) => handleSlotDrop(e, slot.id)}
        onwheel={(e) => handleWheel(e, slot.id)}
      >
        <div
          class="collage-slot__inner"
          style="border-radius: {radiusPx}px;"
          onpointerdown={photo
            ? (e) => handlePointerDown(e, slot.id, photo.width, photo.height, photoW, photoH)
            : undefined}
          onpointermove={photo ? handlePointerMove : undefined}
          onpointerup={photo ? handlePointerUp : undefined}
          onpointercancel={photo ? handlePointerUp : undefined}
        >
          {#if photo && transform && metrics}
            <img
              src={photo.url}
              alt={photo.name}
              draggable="false"
              class="collage-slot__img"
              style="
                width: {metrics.drawW}px;
                height: {metrics.drawH}px;
                left: calc(50% + {metrics.offsetX}px);
                top: calc(50% + {metrics.offsetY}px);
                transform: translate(-50%, -50%) {transform.flipH ? 'scaleX(-1)' : ''} {metrics.normalizedRot ? `rotate(${metrics.normalizedRot}deg)` : ''};
              "
            />
          {:else}
            <div class="collage-slot__placeholder">
              <ImagePlus size={Math.max(16, Math.min(28, Math.min(photoW, photoH) * 0.22))} />
              {#if photoW > 75 && photoH > 60}
                <span>Zdjęcie {idx + 1}</span>
              {/if}
            </div>
          {/if}

          {#if swapSourceSlotId && swapSourceSlotId !== slot.id}
            <div class="collage-slot__swap-overlay">
              <ArrowLeftRight size={20} />
              <span>Zamień</span>
            </div>
          {/if}
        </div>
      </div>
    {/each}

    {#if template.tilesX > 1 && style.showSeams}
      <div class="seam-overlay" aria-hidden="true">
        {#each Array(template.tilesX) as _, i (i)}
          <div
            class="seam-tile-label"
            style="left: {(i / template.tilesX) * 100}%; width: {100 / template.tilesX}%;"
          >
            <span>Kafelek {i + 1}</span>
          </div>
        {/each}
        {#each Array(template.tilesX - 1) as _, i (i)}
          <div
            class="seam-line"
            style="left: {((i + 1) / template.tilesX) * 100}%;"
          ></div>
        {/each}
      </div>
    {/if}
  </div>
</div>
