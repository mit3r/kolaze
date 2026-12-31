<script lang="ts">
  import { ImagePlus, ArrowLeftRight, Maximize2, ZoomIn } from '@lucide/svelte'
  import type {
    CanvasStyle,
    CollageTemplate,
    FormatSpec,
    PhotoAsset,
    SlotTransform,
    TextItem,
  } from '../types'
  import { computeCoverDrawMetrics, getSlotRect } from '../utils/canvasRenderer'
  import { isImageFile } from '../utils/images'

  interface Props {
    template: CollageTemplate
    format: FormatSpec
    style: CanvasStyle
    photos: Record<string, PhotoAsset>
    slotTransforms: Record<string, SlotTransform>
    texts: TextItem[]
    selectedSlotId: string | null
    selectedTextId: string | null
    swapSourceSlotId: string | null
    focusTileRequest?: { index: number; nonce: number } | null
    onSelectSlot: (slotId: string) => void
    onSelectText: (textId: string) => void
    onDeselectAll: () => void
    onRequestUploadForSlot: (slotId: string) => void
    onDropFiles: (files: File[], targetSlotId?: string) => void
    onUpdateTransform: (slotId: string, partial: Partial<SlotTransform>) => void
    onUpdateText: (textId: string, partial: Partial<TextItem>) => void
  }

  let {
    template,
    format,
    style,
    photos,
    slotTransforms,
    texts,
    selectedSlotId,
    selectedTextId,
    swapSourceSlotId,
    focusTileRequest = null,
    onSelectSlot,
    onSelectText,
    onDeselectAll,
    onRequestUploadForSlot,
    onDropFiles,
    onUpdateTransform,
    onUpdateText,
  }: Props = $props()

  interface PhotoDragState {
    slotId: string
    startX: number
    startY: number
    startPanX: number
    startPanY: number
    maxOffsetX: number
    maxOffsetY: number
  }

  interface TextDragState {
    textId: string
    startX: number
    startY: number
    origX: number
    origY: number
  }

  let outerEl: HTMLDivElement | undefined = $state()
  let containerSize = $state({ width: 720, height: 540 })
  let photoDrag: PhotoDragState | null = $state(null)
  let textDrag: TextDragState | null = $state(null)
  let dragOverSlotId: string | null = $state(null)
  let isDraggingFileOverStage = $state(false)
  let viewMode = $state<'fit' | 'comfort'>('comfort')

  $effect(() => {
    const el = outerEl
    if (!el) return
    const update = () => {
      const rect = el.getBoundingClientRect()
      containerSize = {
        width: Math.max(200, rect.width - 28),
        height: Math.max(200, rect.height - 28),
      }
    }
    update()
    const obs = new ResizeObserver(update)
    obs.observe(el)
    return () => obs.disconnect()
  })

  // Dla szerokich karuzel / serii Story (5–20 kafelków) używamy wygodnego trybu z przewijaniem poziomym
  const isWideCarousel = $derived(template.tilesX >= 4)

  const refW = $derived(format.width * template.tilesX)
  const refH = $derived(format.height)

  const fitScale = $derived.by(() => {
    const heightScale = containerSize.height / refH
    const widthScale = containerSize.width / refW
    if (isWideCarousel && viewMode === 'comfort') {
      // Każdemu kafelkowi zapewnij czytelną szerokość (ok. 180–320 px na ekranie)
      const minComfortTileW = Math.min(260, Math.max(165, containerSize.width * 0.42))
      const comfortScale = Math.max(heightScale * 0.92, minComfortTileW / format.width)
      return Math.min(comfortScale, heightScale, 0.48)
    }
    return Math.min(widthScale, heightScale, 1)
  })

  const stageW = $derived(Math.round(refW * fitScale))
  const stageH = $derived(Math.round(refH * fitScale))
  const needsScroll = $derived(stageW > containerSize.width + 8)

  // Płynne przewinięcie do wybranego kafelka
  $effect(() => {
    if (!focusTileRequest || !outerEl) return
    const tileDisplayW = stageW / template.tilesX
    const targetLeft = Math.max(
      0,
      focusTileRequest.index * tileDisplayW - outerEl.clientWidth / 2 + tileDisplayW / 2,
    )
    outerEl.scrollTo({ left: targetLeft, behavior: 'smooth' })
  })

  const sortedSlots = $derived(
    [...template.slots].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0)),
  )

  function handlePhotoPointerDown(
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

    photoDrag = {
      slotId,
      startX: e.clientX,
      startY: e.clientY,
      startPanX: transform.panX,
      startPanY: transform.panY,
      maxOffsetX,
      maxOffsetY,
    }
  }

  function handlePhotoPointerMove(e: PointerEvent) {
    if (!photoDrag) return
    const dx = e.clientX - photoDrag.startX
    const dy = e.clientY - photoDrag.startY

    const nextPanX =
      photoDrag.maxOffsetX > 0.5
        ? Math.max(-1, Math.min(1, photoDrag.startPanX + dx / photoDrag.maxOffsetX))
        : 0
    const nextPanY =
      photoDrag.maxOffsetY > 0.5
        ? Math.max(-1, Math.min(1, photoDrag.startPanY + dy / photoDrag.maxOffsetY))
        : 0

    onUpdateTransform(photoDrag.slotId, { panX: nextPanX, panY: nextPanY })
  }

  function handleTextPointerDown(e: PointerEvent, item: TextItem) {
    e.stopPropagation()
    onSelectText(item.id)
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    textDrag = {
      textId: item.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: item.x,
      origY: item.y,
    }
  }

  function handleTextPointerMove(e: PointerEvent) {
    if (!textDrag || stageW <= 0 || stageH <= 0) return
    const dx = (e.clientX - textDrag.startX) / stageW
    const dy = (e.clientY - textDrag.startY) / stageH
    onUpdateText(textDrag.textId, {
      x: Math.max(0.02, Math.min(0.98, textDrag.origX + dx)),
      y: Math.max(0.02, Math.min(0.98, textDrag.origY + dy)),
    })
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

<div class="stage-wrapper">
  {#if isWideCarousel}
    <div class="stage-zoom-pill">
      <button
        type="button"
        class={viewMode === 'comfort' ? 'active' : ''}
        onclick={() => (viewMode = 'comfort')}
        title="Powiększ do wygodnej edycji"
      >
        <ZoomIn size={13} />
        <span>Edycja</span>
      </button>
      <button
        type="button"
        class={viewMode === 'fit' ? 'active' : ''}
        onclick={() => (viewMode = 'fit')}
        title="Pokaż całą szerokość"
      >
        <Maximize2 size={13} />
        <span>Całość</span>
      </button>
    </div>
  {/if}

  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div
    bind:this={outerEl}
    class={['stage-shell', needsScroll ? 'stage-shell--scrollable' : ''].join(' ')}
    ondragover={handleStageDragOver}
    ondragleave={() => (isDraggingFileOverStage = false)}
    ondrop={handleStageDrop}
    onclick={() => onDeselectAll()}
  >
    <div
      class={['collage-stage', isDraggingFileOverStage ? 'collage-stage--file-over' : ''].join(' ')}
      style="width: {stageW}px; height: {stageH}px; background-color: {style.background}; flex-shrink: 0;"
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
          class={[
            'collage-slot',
            slot.polaroid ? 'collage-slot--polaroid' : '',
            isSelected ? 'collage-slot--selected' : '',
            isSwapSource ? 'collage-slot--swap-source' : '',
            isDragTarget ? 'collage-slot--drag-target' : '',
            !photo ? 'collage-slot--empty' : 'collage-slot--filled',
          ]
            .filter(Boolean)
            .join(' ')}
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
              ? (e) => handlePhotoPointerDown(e, slot.id, photo.width, photo.height, photoW, photoH)
              : undefined}
            onpointermove={photo ? handlePhotoPointerMove : undefined}
            onpointerup={photo ? () => (photoDrag = null) : undefined}
            onpointercancel={photo ? () => (photoDrag = null) : undefined}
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
                <ImagePlus size={Math.max(14, Math.min(26, Math.min(photoW, photoH) * 0.24))} />
                {#if photoW > 60 && photoH > 46}
                  <span>{idx + 1}</span>
                {/if}
              </div>
            {/if}

            {#if swapSourceSlotId && swapSourceSlotId !== slot.id}
              <div class="collage-slot__swap-overlay">
                <ArrowLeftRight size={18} />
                <span>Zamień</span>
              </div>
            {/if}
          </div>
        </div>
      {/each}

      <!-- NAPISY (przeciągalne warstwy tekstowe) -->
      {#each texts as item (item.id)}
        {@const fontSizePx = Math.max(8, item.fontSize * fitScale)}
        {@const isTextSelected = selectedTextId === item.id}
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <div
          class={['canvas-text-item', isTextSelected ? 'canvas-text-item--selected' : ''].join(' ')}
          style="
            left: {item.x * 100}%;
            top: {item.y * 100}%;
            font-family: {item.fontFamily};
            font-size: {fontSizePx}px;
            color: {item.color};
            text-align: {item.align};
            background-color: {item.bgColor ?? 'transparent'};
            padding: {item.bgColor ? `${fontSizePx * 0.16}px ${fontSizePx * 0.36}px` : '2px 4px'};
            border-radius: {item.bgColor ? `${Math.min(16 * fitScale, fontSizePx * 0.32)}px` : '4px'};
            transform: translate(-50%, -50%) rotate({item.rotation}deg);
          "
          onclick={(e) => {
            e.stopPropagation()
            onSelectText(item.id)
          }}
          onpointerdown={(e) => handleTextPointerDown(e, item)}
          onpointermove={handleTextPointerMove}
          onpointerup={() => (textDrag = null)}
          onpointercancel={() => (textDrag = null)}
        >
          {item.text || 'Twój napis'}
        </div>
      {/each}

      <!-- Linie podziału kafelków karuzeli -->
      {#if template.tilesX > 1 && style.showSeams}
        <div class="seam-overlay" aria-hidden="true">
          {#each Array(template.tilesX) as _, i (i)}
            <div
              class="seam-tile-label"
              style="left: {(i / template.tilesX) * 100}%; width: {100 / template.tilesX}%;"
            >
              <span>{i + 1}</span>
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
</div>
