<script lang="ts">
  import {
    ImagePlus,
    ArrowLeftRight,
    Maximize2,
    Move,
    RotateCw,
  } from '@lucide/svelte'
  import { getBgGradientPreset, getPhotoFilterCss } from '../data/presets'
  import type {
    CanvasStyle,
    CollageSlot,
    CollageTemplate,
    EditorMode,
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
    mode: EditorMode
    selectedSlotId: string | null
    selectedTextId: string | null
    swapSourceSlotId: string | null
    layoutLocked?: boolean
    activeTileIndex?: number
    focusTileRequest?: { index: number; nonce: number } | null
    onChangeMode: (mode: EditorMode) => void
    onSelectSlot: (slotId: string) => void
    onSelectText: (textId: string) => void
    onDeselectAll: () => void
    onRequestUploadForSlot: (slotId: string) => void
    onDropFiles: (files: File[], targetSlotId?: string) => void
    onUpdateTransform: (slotId: string, partial: Partial<SlotTransform>) => void
    onUpdateSlot: (slotId: string, partial: Partial<CollageSlot>) => void
    onUpdateText: (textId: string, partial: Partial<TextItem>) => void
    onDragStart?: () => void
    onVisibleTileChange?: (tileIndex: number) => void
  }

  let {
    template,
    format,
    style,
    photos,
    slotTransforms,
    texts,
    mode,
    selectedSlotId,
    selectedTextId,
    swapSourceSlotId,
    layoutLocked = false,
    activeTileIndex = 0,
    focusTileRequest = null,
    onChangeMode,
    onSelectSlot,
    onSelectText,
    onDeselectAll,
    onRequestUploadForSlot,
    onDropFiles,
    onUpdateTransform,
    onUpdateSlot,
    onUpdateText,
    onDragStart,
    onVisibleTileChange,
  }: Props = $props()

  interface PhotoDragState {
    pointerId: number
    slotId: string
    startX: number
    startY: number
    startPanX: number
    startPanY: number
    maxOffsetX: number
    maxOffsetY: number
    moved: boolean
  }

  interface FrameDragState {
    pointerId: number
    slotId: string
    kind: 'move' | 'resize' | 'rotate'
    startX: number
    startY: number
    origX: number
    origY: number
    origW: number
    origH: number
    origRot: number
    centerX: number
    centerY: number
    startAngle: number
    lockAspect: boolean
    moved: boolean
  }

  interface TextDragState {
    pointerId: number
    textId: string
    startX: number
    startY: number
    origX: number
    origY: number
    moved: boolean
  }

  let outerEl: HTMLDivElement | undefined = $state()
  let stageEl: HTMLDivElement | undefined = $state()
  let containerSize = $state({ width: 720, height: 540 })
  let photoDrag: PhotoDragState | null = $state(null)
  let frameDrag: FrameDragState | null = $state(null)
  let textDrag: TextDragState | null = $state(null)
  let dragOverSlotId: string | null = $state(null)
  let isDraggingFileOverStage = $state(false)
  let suppressNextClick = false
  let lastReportedTile = -1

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

  const isWideCarousel = $derived(template.tilesX >= 4)
  const isLayoutEdit = $derived(mode === 'edit')

  const refW = $derived(format.width * template.tilesX)
  const refH = $derived(format.height)

  const fitScale = $derived.by(() => {
    const heightScale = containerSize.height / refH
    const widthScale = containerSize.width / refW
    if (mode !== 'overview' && isWideCarousel) {
      const minComfortTileW = Math.min(260, Math.max(170, containerSize.width * 0.42))
      const comfortScale = Math.max(heightScale * 0.9, minComfortTileW / format.width)
      return Math.min(comfortScale, heightScale, 0.48)
    }
    return Math.min(widthScale, heightScale, 1)
  })

  const stageW = $derived(Math.round(refW * fitScale))
  const stageH = $derived(Math.round(refH * fitScale))
  const needsScroll = $derived(stageW > containerSize.width + 8)

  const isDraggingAny = $derived(Boolean(photoDrag || frameDrag || textDrag))

  function updateVisibleTileFromScroll() {
    if (!outerEl || template.tilesX <= 1 || stageW <= 0) return
    const tileDisplayW = stageW / template.tilesX
    const center = outerEl.scrollLeft + outerEl.clientWidth / 2
    const idx = Math.max(0, Math.min(template.tilesX - 1, Math.floor(center / tileDisplayW)))
    if (idx !== lastReportedTile) {
      lastReportedTile = idx
      onVisibleTileChange?.(idx)
    }
  }

  $effect(() => {
    if (!focusTileRequest || !outerEl) return
    const tileDisplayW = stageW / template.tilesX
    const targetLeft = Math.max(
      0,
      focusTileRequest.index * tileDisplayW - outerEl.clientWidth / 2 + tileDisplayW / 2,
    )
    outerEl.scrollTo({ left: targetLeft, behavior: 'smooth' })
    lastReportedTile = focusTileRequest.index
  })

  const sortedSlots = $derived(
    [...template.slots].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0)),
  )

  const displayNumberBySlotId = $derived.by(() => {
    const byX = [...template.slots].sort((a, b) => {
      const ax = a.x + a.w / 2
      const bx = b.x + b.w / 2
      if (Math.abs(ax - bx) > 0.015) return ax - bx
      return a.y + a.h / 2 - (b.y + b.h / 2)
    })
    const map: Record<string, number> = {}
    byX.forEach((s, i) => {
      map[s.id] = i + 1
    })
    return map
  })

  const stageBgStyle = $derived.by(() => {
    const grad = getBgGradientPreset(style.bgGradientId)
    return grad ? `background: ${grad.css};` : `background-color: ${style.background};`
  })
  const photoFilterCss = $derived(getPhotoFilterCss(style.photoFilter))

  function handleWindowPointerMove(e: PointerEvent) {
    if (photoDrag && e.pointerId === photoDrag.pointerId) {
      e.preventDefault()
      const dx = e.clientX - photoDrag.startX
      const dy = e.clientY - photoDrag.startY
      if (!photoDrag.moved && Math.hypot(dx, dy) > 3) {
        photoDrag.moved = true
        onDragStart?.()
      }

      const nextPanX =
        photoDrag.maxOffsetX > 0.5
          ? Math.max(-1, Math.min(1, photoDrag.startPanX + dx / photoDrag.maxOffsetX))
          : 0
      const nextPanY =
        photoDrag.maxOffsetY > 0.5
          ? Math.max(-1, Math.min(1, photoDrag.startPanY + dy / photoDrag.maxOffsetY))
          : 0

      onUpdateTransform(photoDrag.slotId, { panX: nextPanX, panY: nextPanY })
      return
    }

    if (frameDrag && e.pointerId === frameDrag.pointerId) {
      e.preventDefault()
      if (stageW <= 0 || stageH <= 0) return

      const rawDx = e.clientX - frameDrag.startX
      const rawDy = e.clientY - frameDrag.startY
      if (!frameDrag.moved && Math.hypot(rawDx, rawDy) > 3) {
        frameDrag.moved = true
        onDragStart?.()
      }

      const innerW = Math.max(10, stageW - style.margin * fitScale * 2)
      const innerH = Math.max(10, stageH - style.margin * fitScale * 2)

      if (frameDrag.kind === 'move') {
        const dx = rawDx / innerW
        const dy = rawDy / innerH
        const nextX = Math.max(-0.02, Math.min(1.02 - frameDrag.origW, frameDrag.origX + dx))
        const nextY = Math.max(-0.02, Math.min(1.02 - frameDrag.origH, frameDrag.origY + dy))
        onUpdateSlot(frameDrag.slotId, { x: nextX, y: nextY })
      } else if (frameDrag.kind === 'resize') {
        const dw = rawDx / innerW
        const dh = rawDy / innerH
        const minW = Math.min(0.18, 0.25 / template.tilesX)
        const minH = 0.08
        const maxW = 1 - frameDrag.origX
        const maxH = 1 - frameDrag.origY

        if (frameDrag.lockAspect || e.shiftKey) {
          const origPxW = frameDrag.origW * innerW
          const origPxH = frameDrag.origH * innerH
          const aspect = origPxH > 0 ? origPxW / origPxH : 1

          const deltaPx = Math.abs(rawDx) >= Math.abs(rawDy) ? rawDx : rawDy * aspect
          let nextPxW = origPxW + deltaPx
          let nextPxH = nextPxW / aspect

          // Clamp to min/max while keeping aspect ratio intact
          const minPxW = Math.max(minW * innerW, minH * innerH * aspect)
          const maxPxW = Math.min(maxW * innerW, maxH * innerH * aspect)
          nextPxW = Math.max(minPxW, Math.min(maxPxW, nextPxW))
          nextPxH = nextPxW / aspect

          onUpdateSlot(frameDrag.slotId, {
            w: nextPxW / innerW,
            h: nextPxH / innerH,
          })
        } else {
          const nextW = Math.max(minW, Math.min(maxW, frameDrag.origW + dw))
          const nextH = Math.max(minH, Math.min(maxH, frameDrag.origH + dh))
          onUpdateSlot(frameDrag.slotId, { w: nextW, h: nextH })
        }
      } else if (frameDrag.kind === 'rotate') {
        const currentAngle =
          (Math.atan2(e.clientY - frameDrag.centerY, e.clientX - frameDrag.centerX) * 180) / Math.PI
        let nextRot = Math.round((frameDrag.origRot + (currentAngle - frameDrag.startAngle)) * 2) / 2
        if (Math.abs(nextRot) < 1.5) nextRot = 0
        nextRot = Math.max(-45, Math.min(45, nextRot))
        onUpdateSlot(frameDrag.slotId, { rotation: nextRot })
      }
      return
    }

    if (textDrag && e.pointerId === textDrag.pointerId) {
      e.preventDefault()
      if (stageW <= 0 || stageH <= 0) return
      const rawDx = e.clientX - textDrag.startX
      const rawDy = e.clientY - textDrag.startY
      if (!textDrag.moved && Math.hypot(rawDx, rawDy) > 3) {
        textDrag.moved = true
        onDragStart?.()
      }
      const dx = rawDx / stageW
      const dy = rawDy / stageH
      onUpdateText(textDrag.textId, {
        x: Math.max(0.02, Math.min(0.98, textDrag.origX + dx)),
        y: Math.max(0.02, Math.min(0.98, textDrag.origY + dy)),
      })
    }
  }

  function handleWindowPointerUp(e: PointerEvent) {
    if (photoDrag && e.pointerId === photoDrag.pointerId) {
      if (photoDrag.moved) suppressNextClick = true
      photoDrag = null
    }
    if (frameDrag && e.pointerId === frameDrag.pointerId) {
      if (frameDrag.moved) suppressNextClick = true
      frameDrag = null
    }
    if (textDrag && e.pointerId === textDrag.pointerId) {
      if (textDrag.moved) suppressNextClick = true
      textDrag = null
    }
    if (suppressNextClick) {
      window.setTimeout(() => {
        suppressNextClick = false
      }, 0)
    }
  }

  function handlePhotoPointerDown(
    e: PointerEvent,
    slotId: string,
    photoW: number,
    photoH: number,
    displayW: number,
    displayH: number,
  ) {
    if (isLayoutEdit || e.button !== 0) return
    const transform = slotTransforms[slotId]
    if (!transform || !photos[transform.photoId]) return

    if (swapSourceSlotId && swapSourceSlotId !== slotId) {
      onSelectSlot(slotId)
      return
    }

    e.preventDefault()
    e.stopPropagation()
    onSelectSlot(slotId)

    const { maxOffsetX, maxOffsetY } = computeCoverDrawMetrics(
      photoW,
      photoH,
      displayW,
      displayH,
      transform,
    )

    photoDrag = {
      pointerId: e.pointerId,
      slotId,
      startX: e.clientX,
      startY: e.clientY,
      startPanX: transform.panX,
      startPanY: transform.panY,
      maxOffsetX,
      maxOffsetY,
      moved: false,
    }
  }

  // ==================== EDYCJA KAFELKÓW (PRZESUWANIE / ZMIANA ROZMIARU / OBRÓT) ====================
  function startFrameMove(e: PointerEvent, slot: CollageSlot) {
    if (!isLayoutEdit || layoutLocked || e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    onSelectSlot(slot.id)

    frameDrag = {
      pointerId: e.pointerId,
      slotId: slot.id,
      kind: 'move',
      startX: e.clientX,
      startY: e.clientY,
      origX: slot.x,
      origY: slot.y,
      origW: slot.w,
      origH: slot.h,
      origRot: slot.rotation ?? 0,
      centerX: 0,
      centerY: 0,
      startAngle: 0,
      lockAspect: Boolean(slot.lockAspect),
      moved: false,
    }
  }

  function startFrameResize(e: PointerEvent, slot: CollageSlot) {
    if (layoutLocked || e.button !== 0) return
    e.stopPropagation()
    e.preventDefault()
    onSelectSlot(slot.id)

    frameDrag = {
      pointerId: e.pointerId,
      slotId: slot.id,
      kind: 'resize',
      startX: e.clientX,
      startY: e.clientY,
      origX: slot.x,
      origY: slot.y,
      origW: slot.w,
      origH: slot.h,
      origRot: slot.rotation ?? 0,
      centerX: 0,
      centerY: 0,
      startAngle: 0,
      lockAspect: Boolean(slot.lockAspect),
      moved: false,
    }
  }

  function startFrameRotate(e: PointerEvent, slot: CollageSlot, rect: { x: number; y: number; w: number; h: number }) {
    if (layoutLocked || e.button !== 0) return
    e.stopPropagation()
    e.preventDefault()
    onSelectSlot(slot.id)

    const stageBounds = stageEl?.getBoundingClientRect()
    const centerX = (stageBounds?.left ?? 0) + rect.x + rect.w / 2
    const centerY = (stageBounds?.top ?? 0) + rect.y + rect.h / 2
    const startAngle = (Math.atan2(e.clientY - centerY, e.clientX - centerX) * 180) / Math.PI

    frameDrag = {
      pointerId: e.pointerId,
      slotId: slot.id,
      kind: 'rotate',
      startX: e.clientX,
      startY: e.clientY,
      origX: slot.x,
      origY: slot.y,
      origW: slot.w,
      origH: slot.h,
      origRot: slot.rotation ?? 0,
      centerX,
      centerY,
      startAngle,
      lockAspect: Boolean(slot.lockAspect),
      moved: false,
    }
  }

  function handleTextPointerDown(e: PointerEvent, item: TextItem) {
    if (layoutLocked || e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    onSelectText(item.id)
    textDrag = {
      pointerId: e.pointerId,
      textId: item.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: item.x,
      origY: item.y,
      moved: false,
    }
  }

  function handleWheel(e: WheelEvent, slotId: string) {
    if (isLayoutEdit) return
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

<svelte:window
  onpointermove={handleWindowPointerMove}
  onpointerup={handleWindowPointerUp}
  onpointercancel={handleWindowPointerUp}
/>

<div class="stage-wrapper">
  <!-- PRZEŁĄCZNIK 3 TRYBÓW: DODAWANIE ZDJĘĆ | EDYCJA | CAŁOŚĆ -->
  <div class="stage-mode-pill" role="tablist" aria-label="Tryb pracy">
    <button
      type="button"
      role="tab"
      aria-selected={mode === 'photos'}
      class={mode === 'photos' ? 'active' : ''}
      onclick={() => onChangeMode('photos')}
      title="Wgrywanie i kadrowanie zdjęć"
    >
      <ImagePlus size={13} />
      <span>Dodawanie zdjęć</span>
    </button>
    <button
      type="button"
      role="tab"
      aria-selected={mode === 'edit'}
      class={mode === 'edit' ? 'active' : ''}
      onclick={() => onChangeMode('edit')}
      title="Przesuwanie, obrót, rozmiar i styl polaroid kafelków"
    >
      <Move size={13} />
      <span>Edycja</span>
    </button>
    <button
      type="button"
      role="tab"
      aria-selected={mode === 'overview'}
      class={mode === 'overview' ? 'active' : ''}
      onclick={() => onChangeMode('overview')}
      title="Podgląd całej szerokości kolażu"
    >
      <Maximize2 size={13} />
      <span>Całość</span>
    </button>
  </div>

  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div
    bind:this={outerEl}
    class={['stage-shell', needsScroll ? 'stage-shell--scrollable' : '', isDraggingAny ? 'stage-shell--dragging' : ''].filter(Boolean).join(' ')}
    onscroll={updateVisibleTileFromScroll}
    ondragover={handleStageDragOver}
    ondragleave={() => (isDraggingFileOverStage = false)}
    ondrop={handleStageDrop}
    onclick={() => {
      if (suppressNextClick) return
      onDeselectAll()
    }}
  >
    <div
      bind:this={stageEl}
      class={[
        'collage-stage',
        isDraggingFileOverStage ? 'collage-stage--file-over' : '',
        isLayoutEdit ? 'collage-stage--layout-edit' : '',
        style.paperTexture ? 'collage-stage--paper' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style="width: {stageW}px; height: {stageH}px; {stageBgStyle} flex-shrink: 0;"
    >
      {#if sortedSlots.length === 0 && texts.length === 0}
        <div class="stage-empty-state">
          <p>Brak kafelków (0)</p>
          <span>Przejdź do trybu <strong>Edycja</strong> i kliknij „Dodaj kafelek”.</span>
        </div>
      {/if}

      {#each sortedSlots as slot (slot.id)}
        {@const rect = getSlotRect(slot, stageW, stageH, style.margin * fitScale, style.gap * fitScale)}
        {@const transform = slotTransforms[slot.id]}
        {@const photo = transform ? photos[transform.photoId] : undefined}
        {@const isSelected = selectedSlotId === slot.id}
        {@const isSwapSource = swapSourceSlotId === slot.id}
        {@const isDragTarget = dragOverSlotId === slot.id}
        {@const customPad =
          typeof slot.paddingOverride === 'number' && slot.paddingOverride >= 0
            ? slot.paddingOverride * fitScale
            : undefined}
        {@const pad = slot.polaroid
          ? customPad !== undefined
            ? customPad
            : Math.round(rect.w * 0.064)
          : (customPad ?? 0)}
        {@const bottomPad = slot.polaroid ? Math.round(rect.h * 0.19) : pad}
        {@const photoW = Math.max(4, rect.w - pad * 2)}
        {@const photoH = Math.max(4, rect.h - pad - bottomPad)}
        {@const effectiveRadius = (slot.radiusOverride ?? style.radius) * fitScale}
        {@const radiusPx = slot.polaroid
          ? slot.radiusOverride !== undefined
            ? effectiveRadius
            : Math.max(0, Math.min(style.radius * fitScale, 6 * fitScale))
          : effectiveRadius}
        {@const slotFilterCss = slot.photoFilterOverride
          ? getPhotoFilterCss(slot.photoFilterOverride)
          : photoFilterCss}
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
            isLayoutEdit ? 'collage-slot--layout-edit' : '',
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
            padding: {slot.polaroid || (customPad !== undefined && customPad > 0) ? `${pad}px ${pad}px ${bottomPad}px` : '0'};
            background: {!slot.polaroid && customPad !== undefined && customPad > 0 ? '#FFFFFF' : undefined};
            border-radius: {slot.polaroid
              ? slot.radiusOverride !== undefined
                ? effectiveRadius
                : Math.min(8 * fitScale, rect.w * 0.02)
              : radiusPx}px;
          "
          onclick={(e) => {
            e.stopPropagation()
            if (suppressNextClick) return
            if (isLayoutEdit) {
              onSelectSlot(slot.id)
              return
            }
            if (!photo && !swapSourceSlotId) {
              onSelectSlot(slot.id)
              onRequestUploadForSlot(slot.id)
            } else {
              onSelectSlot(slot.id)
            }
          }}
          onpointerdown={isLayoutEdit && !layoutLocked ? (e) => startFrameMove(e, slot) : undefined}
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
            onpointerdown={photo && !isLayoutEdit
              ? (e) => handlePhotoPointerDown(e, slot.id, photo.width, photo.height, photoW, photoH)
              : undefined}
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
                  filter: {slotFilterCss};
                  transform: translate(-50%, -50%) {transform.flipH ? 'scaleX(-1)' : ''} {metrics.normalizedRot ? `rotate(${metrics.normalizedRot}deg)` : ''};
                "
              />
            {:else}
              <div class="collage-slot__placeholder">
                <ImagePlus size={Math.max(14, Math.min(24, Math.min(photoW, photoH) * 0.24))} />
                {#if photoW > 52 && photoH > 40}
                  <span>{displayNumberBySlotId[slot.id] ?? 1}</span>
                {/if}
              </div>
            {/if}

            {#if swapSourceSlotId && swapSourceSlotId !== slot.id && !isLayoutEdit}
              <div class="collage-slot__swap-overlay">
                <ArrowLeftRight size={18} />
                <span>Zamień</span>
              </div>
            {/if}
          </div>

          {#if slot.polaroid && slot.caption?.trim()}
            <div
              class="polaroid-caption"
              style="
                height: {bottomPad}px;
                font-size: {Math.max(8, bottomPad * 0.56)}px;
                font-family: {slot.captionFont ?? "'Caveat', cursive"};
              "
            >
              {slot.caption}
            </div>
          {/if}

          <!-- UCHWYTY DO ZMIANY ROZMIARU I OBROTU W TRYBIE EDYCJA -->
          {#if isLayoutEdit && isSelected && !layoutLocked}
            <button
              type="button"
              class="frame-handle frame-handle--rotate"
              title="Przeciągnij, aby obrócić kafelek"
              aria-label="Obróć kafelek"
              onpointerdown={(e) => startFrameRotate(e, slot, rect)}
            >
              <RotateCw size={12} />
            </button>

            <button
              type="button"
              class="frame-handle frame-handle--resize"
              title="Przeciągnij, aby zmienić rozmiar kafelka"
              aria-label="Zmień rozmiar kafelka"
              onpointerdown={(e) => startFrameResize(e, slot)}
            ></button>
          {/if}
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
            if (suppressNextClick) return
            onSelectText(item.id)
          }}
          onpointerdown={!layoutLocked ? (e) => handleTextPointerDown(e, item) : undefined}
        >
          {item.text || 'Twój napis'}
        </div>
      {/each}

      <!-- Linie podziału kafelków karuzeli -->
      {#if template.tilesX > 1 && style.showSeams}
        <div class="seam-overlay" aria-hidden="true">
          {#each Array(template.tilesX) as _, i (i)}
            <div
              class={['seam-tile-label', i === activeTileIndex ? 'seam-tile-label--active' : ''].filter(Boolean).join(' ')}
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
