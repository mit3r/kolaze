<script lang="ts">
  import { onDestroy } from 'svelte'
  import JSZip from 'jszip'
  import {
    ChevronLeft,
    ChevronRight,
    Download,
    FlipHorizontal2,
    FolderArchive,
    ImagePlus,
    Layers,
    Printer,
    RefreshCw,
    RotateCw,
    Scissors,
    SlidersHorizontal,
    Trash2,
    X,
    ZoomIn,
  } from '@lucide/svelte'
  import { FONT_OPTIONS } from '../data/fonts'
  import { PHOTO_FILTERS, getPhotoFilterCss } from '../data/presets'
  import type { PhotoAsset, PhotoFilterId, SlotTransform } from '../types'
  import { computeCoverDrawMetrics, triggerBlobDownload } from '../utils/canvasRenderer'
  import { isImageFile, loadImageFile } from '../utils/images'

  interface Props {
    onBack: () => void
  }

  let { onBack }: Props = $props()

  interface PrintItem {
    id: string
    asset: PhotoAsset
    caption: string
    captionFontOverride?: string
    photoFilterOverride?: PhotoFilterId
    transform: SlotTransform
  }

  interface SheetLayoutPreset {
    id: '2x2' | '3x3' | '3x4'
    label: string
    sub: string
    cols: number
    rows: number
    pageMarginMm: number
    gapMm: number
  }

  const SHEET_PRESETS: SheetLayoutPreset[] = [
    { id: '2x2', label: '2×2 (4 szt.)', sub: '~88×106 mm · klasyczny', cols: 2, rows: 2, pageMarginMm: 12, gapMm: 8 },
    { id: '3x3', label: '3×3 (9 szt.)', sub: '~60×72 mm · idealny rozmiar', cols: 3, rows: 3, pageMarginMm: 10, gapMm: 6 },
    { id: '3x4', label: '3×4 (12 szt.)', sub: '~54×65 mm · mini / ekonomiczny', cols: 3, rows: 4, pageMarginMm: 9, gapMm: 5 },
  ]

  // A4 at 300 DPI: 210mm × 297mm
  const A4_W_MM = 210
  const A4_H_MM = 297
  const EXPORT_W_PX = 2480
  const EXPORT_H_PX = 3508
  const PX_PER_MM = EXPORT_W_PX / A4_W_MM

  let items = $state<PrintItem[]>([])
  let selectedItemId = $state<string | null>(null)
  let rightTab = $state<'sheet' | 'photo'>('sheet')
  let layoutId = $state<'2x2' | '3x3' | '3x4'>('3x3')
  let captionFont = $state<string>(FONT_OPTIONS[0].family)
  let photoFilter = $state<PhotoFilterId>('none')
  let showCutLines = $state(true)
  let showCutMarks = $state(true)
  let showHeaderNote = $state(true)
  let pageIndex = $state(0)
  let isBusy = $state(false)
  let statusMsg = $state<string | null>(null)
  let fileInputEl: HTMLInputElement | undefined = $state()
  let sheetEl: HTMLDivElement | undefined = $state()
  let sheetPixelSize = $state({ w: 480, h: 679 })

  interface DragState {
    pointerId: number
    itemId: string
    startX: number
    startY: number
    startPanX: number
    startPanY: number
    maxOffsetX: number
    maxOffsetY: number
  }
  let dragState: DragState | null = $state(null)

  $effect(() => {
    const el = sheetEl
    if (!el) return
    const update = () => {
      const rect = el.getBoundingClientRect()
      if (rect.width > 40 && rect.height > 40) {
        sheetPixelSize = { w: rect.width, h: rect.height }
      }
    }
    update()
    const obs = new ResizeObserver(update)
    obs.observe(el)
    return () => obs.disconnect()
  })

  onDestroy(() => {
    items.forEach((it) => URL.revokeObjectURL(it.asset.url))
  })

  const preset = $derived(SHEET_PRESETS.find((p) => p.id === layoutId) ?? SHEET_PRESETS[1])
  const perPage = $derived(preset.cols * preset.rows)
  const totalPages = $derived(Math.max(1, Math.ceil(items.length / perPage)))
  const currentPageItems = $derived(
    items.slice(pageIndex * perPage, (pageIndex + 1) * perPage),
  )
  const selectedItem = $derived(
    selectedItemId ? items.find((it) => it.id === selectedItemId) : undefined,
  )

  const cellDimsMm = $derived.by(() => {
    const usableW = A4_W_MM - preset.pageMarginMm * 2 - preset.gapMm * (preset.cols - 1)
    const usableH = A4_H_MM - preset.pageMarginMm * 2 - preset.gapMm * (preset.rows - 1)
    const maxCellW = usableW / preset.cols
    const maxCellH = usableH / preset.rows
    // Polaroid 5:6 proportion (height = 1.2 * width)
    let w = maxCellW
    let h = w * 1.2
    if (h > maxCellH) {
      h = maxCellH
      w = h / 1.2
    }
    const gridW = preset.cols * w + (preset.cols - 1) * preset.gapMm
    const gridH = preset.rows * h + (preset.rows - 1) * preset.gapMm
    const offsetX = (A4_W_MM - gridW) / 2
    const offsetY = (A4_H_MM - gridH) / 2
    return { w, h, offsetX, offsetY }
  })

  $effect(() => {
    if (pageIndex >= totalPages) pageIndex = Math.max(0, totalPages - 1)
  })

  function updateItem(id: string, partial: Partial<PrintItem>) {
    items = items.map((it) => (it.id === id ? { ...it, ...partial } : it))
  }

  function updateTransform(id: string, partial: Partial<SlotTransform>) {
    items = items.map((it) =>
      it.id === id ? { ...it, transform: { ...it.transform, ...partial } } : it,
    )
  }

  function selectItem(id: string, jumpToPage = false) {
    selectedItemId = id
    rightTab = 'photo'
    if (jumpToPage) {
      const idx = items.findIndex((it) => it.id === id)
      if (idx !== -1) pageIndex = Math.floor(idx / perPage)
    }
  }

  async function handleFiles(files: File[]) {
    const valid = files.filter(isImageFile)
    if (valid.length === 0) return
    try {
      const loaded = await Promise.all(valid.map(loadImageFile))
      const created: PrintItem[] = loaded.map((asset, i) => ({
        id: `pr-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        asset,
        caption: '',
        transform: {
          photoId: asset.id,
          panX: 0,
          panY: 0,
          zoom: 1,
          rotation: 0,
          flipH: false,
        },
      }))
      items = [...items, ...created]
      if (!selectedItemId && created.length > 0) {
        selectedItemId = created[0].id
      }
      statusMsg = `Dodano ${loaded.length} zdjęć do druku`
      window.setTimeout(() => (statusMsg = null), 2400)
    } catch {
      statusMsg = 'Nie udało się wczytać niektórych zdjęć.'
    }
  }

  function removeItem(id: string) {
    const found = items.find((it) => it.id === id)
    if (found) URL.revokeObjectURL(found.asset.url)
    items = items.filter((it) => it.id !== id)
    if (selectedItemId === id) {
      selectedItemId = items[0]?.id ?? null
      if (!selectedItemId) rightTab = 'sheet'
    }
  }

  function clearAll() {
    items.forEach((it) => URL.revokeObjectURL(it.asset.url))
    items = []
    selectedItemId = null
    rightTab = 'sheet'
    pageIndex = 0
  }

  // ==================== PŁYNNE KADROWANIE (PAN + ZOOM) ====================
  function handlePhotoPointerDown(e: PointerEvent, item: PrintItem, photoW: number, photoH: number) {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    selectItem(item.id)

    const { maxOffsetX, maxOffsetY } = computeCoverDrawMetrics(
      item.asset.width,
      item.asset.height,
      photoW,
      photoH,
      item.transform,
    )

    dragState = {
      pointerId: e.pointerId,
      itemId: item.id,
      startX: e.clientX,
      startY: e.clientY,
      startPanX: item.transform.panX,
      startPanY: item.transform.panY,
      maxOffsetX,
      maxOffsetY,
    }
  }

  function handleWindowPointerMove(e: PointerEvent) {
    if (!dragState || e.pointerId !== dragState.pointerId) return
    e.preventDefault()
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

    updateTransform(dragState.itemId, { panX: nextPanX, panY: nextPanY })
  }

  function handleWindowPointerUp(e: PointerEvent) {
    if (dragState && e.pointerId === dragState.pointerId) {
      dragState = null
    }
  }

  function handlePhotoWheel(e: WheelEvent, item: PrintItem) {
    e.preventDefault()
    selectItem(item.id)
    const delta = e.deltaY < 0 ? 0.08 : -0.08
    const nextZoom = Math.max(1, Math.min(4, Number((item.transform.zoom + delta).toFixed(2))))
    updateTransform(item.id, { zoom: nextZoom })
  }

  async function ensureFontsReady() {
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      try {
        await document.fonts.ready
      } catch {
        // ignore
      }
    }
  }

  function renderPageToCanvas(pIdx: number): HTMLCanvasElement {
    const canvas = document.createElement('canvas')
    canvas.width = EXPORT_W_PX
    canvas.height = EXPORT_H_PX
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Brak kontekstu 2D')

    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, EXPORT_W_PX, EXPORT_H_PX)

    const { w, h, offsetX, offsetY } = cellDimsMm
    const gap = preset.gapMm
    const pageSlice = items.slice(pIdx * perPage, (pIdx + 1) * perPage)

    if (showHeaderNote) {
      ctx.save()
      ctx.fillStyle = '#9E968C'
      ctx.font = `500 ${Math.round(2.7 * PX_PER_MM)}px 'Plus Jakarta Sans', sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(
        `A4 · ${preset.cols}×${preset.rows} (${w.toFixed(0)}×${h.toFixed(0)} mm) · Strona ${pIdx + 1}/${totalPages} · Tnij po przerywanych liniach (skala 100%)`,
        EXPORT_W_PX / 2,
        4.2 * PX_PER_MM,
      )
      ctx.restore()
    }

    for (let r = 0; r < preset.rows; r++) {
      for (let c = 0; c < preset.cols; c++) {
        const idx = r * preset.cols + c
        const item = pageSlice[idx]
        if (!item) continue

        const xMm = offsetX + c * (w + gap)
        const yMm = offsetY + r * (h + gap)
        const xPx = xMm * PX_PER_MM
        const yPx = yMm * PX_PER_MM
        const wPx = w * PX_PER_MM
        const hPx = h * PX_PER_MM

        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(xPx, yPx, wPx, hPx)

        // Marginesy polaroida (spójne z podglądem CSS)
        const sidePad = wPx * 0.068
        const topPad = sidePad
        const bottomPad = hPx * 0.19
        const photoX = xPx + sidePad
        const photoY = yPx + topPad
        const photoW = Math.max(10, wPx - sidePad * 2)
        const photoH = Math.max(10, hPx - topPad - bottomPad)

        const { drawW, drawH, offsetX: offX, offsetY: offY, normalizedRot } =
          computeCoverDrawMetrics(
            item.asset.width,
            item.asset.height,
            photoW,
            photoH,
            item.transform,
          )
        const filterCss = getPhotoFilterCss(item.photoFilterOverride ?? photoFilter)

        ctx.save()
        ctx.beginPath()
        ctx.rect(photoX, photoY, photoW, photoH)
        ctx.clip()
        ctx.translate(photoX + photoW / 2 + offX, photoY + photoH / 2 + offY)
        if (item.transform.flipH) ctx.scale(-1, 1)
        if (normalizedRot !== 0) ctx.rotate((normalizedRot * Math.PI) / 180)
        if (filterCss !== 'none') ctx.filter = filterCss
        ctx.imageSmoothingEnabled = true
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(item.asset.image, -drawW / 2, -drawH / 2, drawW, drawH)
        if (filterCss !== 'none') ctx.filter = 'none'
        ctx.restore()

        // Podpis na dole polaroida
        if (item.caption.trim()) {
          const capSize = Math.max(24, bottomPad * 0.5)
          const font = item.captionFontOverride ?? captionFont
          ctx.save()
          ctx.font = `500 ${capSize}px ${font}`
          ctx.fillStyle = '#2B2520'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText(item.caption.trim(), xPx + wPx / 2, yPx + hPx - bottomPad / 2, photoW)
          ctx.restore()
        }

        // Przerywana linia cięcia wokół polaroida
        if (showCutLines) {
          ctx.save()
          ctx.strokeStyle = '#9C948A'
          ctx.lineWidth = 1.6
          ctx.setLineDash([12, 9])
          ctx.strokeRect(xPx, yPx, wPx, hPx)
          ctx.restore()
        }

        // Wyraźne znaczniki cięcia w 4 rogach
        if (showCutMarks) {
          const markLen = Math.min(gap * 0.48, 4.2) * PX_PER_MM
          const markOff = 0.8 * PX_PER_MM
          ctx.save()
          ctx.strokeStyle = '#221E1A'
          ctx.lineWidth = 2.6
          ctx.setLineDash([])

          ctx.beginPath()
          ctx.moveTo(xPx - markOff - markLen, yPx)
          ctx.lineTo(xPx - markOff, yPx)
          ctx.moveTo(xPx, yPx - markOff - markLen)
          ctx.lineTo(xPx, yPx - markOff)
          ctx.moveTo(xPx + wPx + markOff, yPx)
          ctx.lineTo(xPx + wPx + markOff + markLen, yPx)
          ctx.moveTo(xPx + wPx, yPx - markOff - markLen)
          ctx.lineTo(xPx + wPx, yPx - markOff)
          ctx.moveTo(xPx - markOff - markLen, yPx + hPx)
          ctx.lineTo(xPx - markOff, yPx + hPx)
          ctx.moveTo(xPx, yPx + hPx + markOff)
          ctx.lineTo(xPx, yPx + hPx + markOff + markLen)
          ctx.moveTo(xPx + wPx + markOff, yPx + hPx)
          ctx.lineTo(xPx + wPx + markOff + markLen, yPx + hPx)
          ctx.moveTo(xPx + wPx, yPx + hPx + markOff)
          ctx.lineTo(xPx + wPx, yPx + hPx + markOff + markLen)
          ctx.stroke()
          ctx.restore()
        }
      }
    }

    return canvas
  }

  function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('Błąd generowania PNG'))),
        'image/png',
      )
    })
  }

  async function handleDownloadCurrentPng() {
    if (items.length === 0) return
    isBusy = true
    try {
      await ensureFontsReady()
      const canvas = renderPageToCanvas(pageIndex)
      const blob = await canvasToBlob(canvas)
      triggerBlobDownload(blob, `polaroidy-a4-strona-${pageIndex + 1}.png`)
      statusMsg = `Pobrano stronę ${pageIndex + 1} (300 DPI)`
    } finally {
      isBusy = false
    }
  }

  async function handleDownloadAllZip() {
    if (items.length === 0) return
    isBusy = true
    try {
      await ensureFontsReady()
      const zip = new JSZip()
      for (let i = 0; i < totalPages; i++) {
        const canvas = renderPageToCanvas(i)
        const blob = await canvasToBlob(canvas)
        zip.file(`polaroidy-a4-strona-${String(i + 1).padStart(2, '0')}.png`, blob)
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' })
      triggerBlobDownload(zipBlob, `polaroidy-a4-${totalPages}-strony.zip`)
      statusMsg = `Pobrano ZIP (${totalPages} stron A4, 300 DPI)`
    } finally {
      isBusy = false
    }
  }

  async function handlePrintPdf() {
    if (items.length === 0) return
    isBusy = true
    try {
      await ensureFontsReady()
      const dataUrls: string[] = []
      for (let i = 0; i < totalPages; i++) {
        dataUrls.push(renderPageToCanvas(i).toDataURL('image/png'))
      }

      const printWin = window.open('', '_blank')
      if (!printWin) {
        statusMsg = 'Przeglądarka zablokowała okno druku — pobierz plik PNG i wydrukuj go ręcznie.'
        return
      }

      const pagesHtml = dataUrls
        .map((url) => `<div class="page"><img src="${url}" alt="Arkusz A4" /></div>`)
        .join('')

      printWin.document.write(`<!doctype html>
<html lang="pl">
<head>
  <meta charset="utf-8" />
  <title>Druk polaroidów A4</title>
  <style>
    @page { size: A4 portrait; margin: 0; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: #fff; }
    .page { width: 210mm; height: 297mm; page-break-after: always; overflow: hidden; }
    .page:last-child { page-break-after: auto; }
    .page img { width: 210mm; height: 297mm; display: block; object-fit: contain; }
  </style>
</head>
<body>
  ${pagesHtml}
</body>
</html>`)
      printWin.document.close()
      printWin.focus()
      window.setTimeout(() => {
        printWin.print()
      }, 300)
    } finally {
      isBusy = false
    }
  }
</script>

<svelte:window
  onpointermove={handleWindowPointerMove}
  onpointerup={handleWindowPointerUp}
  onpointercancel={handleWindowPointerUp}
/>

<div class="print-shell">
  <input
    bind:this={fileInputEl}
    type="file"
    accept="image/*"
    multiple
    hidden
    onchange={(e) => {
      const input = e.currentTarget as HTMLInputElement
      const files = input.files ? Array.from(input.files) : []
      if (files.length > 0) handleFiles(files)
      input.value = ''
    }}
  />

  <header class="picker-topbar">
    <div class="topbar__brand">
      <div class="brand-mark" aria-hidden="true">
        <Printer size={18} />
      </div>
      <div class="brand-copy">
        <h1 class="brand-title">Kolażownia</h1>
        <p class="brand-subtitle">
          {items.length} zdjęć · {totalPages} {totalPages === 1 ? 'arkusz' : 'arkuszy'} A4 (300 DPI)
        </p>
      </div>
    </div>

    <nav class="module-switcher" aria-label="Wybierz moduł">
      <button type="button" class="module-switcher__btn" onclick={onBack}>
        <Layers size={15} />
        <span>Kolaże</span>
      </button>
      <button type="button" class="module-switcher__btn module-switcher__btn--active">
        <Printer size={15} />
        <span>Wydruki</span>
      </button>
    </nav>

    <div class="topbar__actions">
      <button type="button" class="btn btn--secondary btn--sm" onclick={() => fileInputEl?.click()}>
        <ImagePlus size={15} />
        <span class="btn-label">Dodaj zdjęcia</span>
      </button>

      {#if totalPages > 1}
        <button
          type="button"
          class="btn btn--secondary btn--sm"
          disabled={items.length === 0 || isBusy}
          onclick={handleDownloadAllZip}
        >
          <FolderArchive size={15} />
          <span class="btn-label">ZIP ({totalPages})</span>
        </button>
      {:else}
        <button
          type="button"
          class="btn btn--secondary btn--sm"
          disabled={items.length === 0 || isBusy}
          onclick={handleDownloadCurrentPng}
        >
          <Download size={15} />
          <span class="btn-label">PNG</span>
        </button>
      {/if}

      <button
        type="button"
        class="btn btn--primary btn--sm"
        disabled={items.length === 0 || isBusy}
        onclick={handlePrintPdf}
      >
        <Printer size={15} />
        <span>Drukuj / PDF</span>
      </button>
    </div>
  </header>

  <div class="print-workspace print-workspace--3col">
    <!-- LEWY PANEL: LISTA ZDJĘĆ -->
    <aside class="print-sidebar print-sidebar--left">
      <section class="panel-section">
        <div class="section-head">
          <h2>Zdjęcia ({items.length})</h2>
          {#if items.length > 0}
            <button type="button" class="link-btn link-btn--muted" onclick={clearAll}>
              <Trash2 size={12} />
              Wyczyść
            </button>
          {/if}
        </div>

        <button
          type="button"
          class="upload-dropzone"
          style="margin-bottom: 10px;"
          onclick={() => fileInputEl?.click()}
        >
          <ImagePlus size={18} />
          <span>Dodaj zdjęcia do arkusza</span>
        </button>

        {#if items.length > 0}
          <div class="print-item-list">
            {#each items as item, idx (item.id)}
              <div
                class={['print-item-row', selectedItemId === item.id ? 'print-item-row--active' : ''].filter(Boolean).join(' ')}
              >
                <button
                  type="button"
                  class="print-item-select"
                  onclick={() => selectItem(item.id, true)}
                >
                  <img src={item.asset.url} alt={item.asset.name} class="print-item-thumb" />
                  <span class="print-item-info">
                    <span class="print-item-num">#{idx + 1}</span>
                    <span class="print-item-name">
                      {item.caption.trim() || item.asset.name}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  class="icon-btn icon-btn--xs icon-btn--danger"
                  onclick={() => removeItem(item.id)}
                  aria-label="Usuń zdjęcie"
                >
                  <X size={13} />
                </button>
              </div>
            {/each}
          </div>
        {:else}
          <p class="empty-hint">
            Wgraj kilka lub kilkanaście zdjęć — same podzielą się na kolejne kartki A4 z liniami cięcia.
          </p>
        {/if}
      </section>
    </aside>

    <!-- ŚRODEK: PODGLĄD ARKUSZA A4 Z KADROWANIEM -->
    <main class="print-stage-area">
      {#if totalPages > 1}
        <div class="print-pager">
          <button
            type="button"
            class="icon-btn icon-btn--xs"
            disabled={pageIndex <= 0}
            onclick={() => (pageIndex = Math.max(0, pageIndex - 1))}
            aria-label="Poprzednia strona"
          >
            <ChevronLeft size={15} />
          </button>
          <span>Strona <strong>{pageIndex + 1}</strong> z {totalPages}</span>
          <button
            type="button"
            class="icon-btn icon-btn--xs"
            disabled={pageIndex >= totalPages - 1}
            onclick={() => (pageIndex = Math.min(totalPages - 1, pageIndex + 1))}
            aria-label="Następna strona"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      {/if}

      <div bind:this={sheetEl} class="a4-sheet">
        {#if showHeaderNote}
          <div class="a4-header-note">
            A4 · {preset.cols}×{preset.rows} ({cellDimsMm.w.toFixed(0)}×{cellDimsMm.h.toFixed(0)} mm) · Strona {pageIndex + 1}/{totalPages} · Tnij po przerywanych liniach (skala 100%)
          </div>
        {/if}

        {#if items.length === 0}
          <div class="a4-empty">
            <Scissors size={28} />
            <p>Dodaj zdjęcia, żeby zobaczyć arkusz A4 do wycinania</p>
            <button type="button" class="btn btn--primary btn--sm" onclick={() => fileInputEl?.click()}>
              <ImagePlus size={15} />
              <span>Wgraj zdjęcia</span>
            </button>
          </div>
        {:else}
          {#each Array(preset.rows) as _, r (r)}
            {#each Array(preset.cols) as _, c (c)}
              {@const idx = r * preset.cols + c}
              {@const item = currentPageItems[idx]}
              {#if item}
                {@const leftPct = ((cellDimsMm.offsetX + c * (cellDimsMm.w + preset.gapMm)) / A4_W_MM) * 100}
                {@const topPct = ((cellDimsMm.offsetY + r * (cellDimsMm.h + preset.gapMm)) / A4_H_MM) * 100}
                {@const wPct = (cellDimsMm.w / A4_W_MM) * 100}
                {@const hPct = (cellDimsMm.h / A4_H_MM) * 100}
                {@const cellWpx = (cellDimsMm.w / A4_W_MM) * sheetPixelSize.w}
                {@const cellHpx = (cellDimsMm.h / A4_H_MM) * sheetPixelSize.h}
                {@const photoWpx = Math.max(8, cellWpx * (1 - 0.068 * 2))}
                {@const photoHpx = Math.max(8, cellHpx * (1 - 0.19) - cellWpx * 0.068)}
                {@const metrics = computeCoverDrawMetrics(
                  item.asset.width,
                  item.asset.height,
                  photoWpx,
                  photoHpx,
                  item.transform,
                )}
                {@const isSelected = selectedItemId === item.id}
                <!-- svelte-ignore a11y_click_events_have_key_events -->
                <!-- svelte-ignore a11y_no_static_element_interactions -->
                <div
                  class={[
                    'a4-polaroid',
                    showCutLines ? 'a4-polaroid--cut-lines' : '',
                    showCutMarks ? 'a4-polaroid--cut-marks' : '',
                    isSelected ? 'a4-polaroid--selected' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  style="left: {leftPct}%; top: {topPct}%; width: {wPct}%; height: {hPct}%; padding: {(cellWpx * 0.068).toFixed(1)}px {(cellWpx * 0.068).toFixed(1)}px 0;"
                  onclick={() => selectItem(item.id)}
                >
                  <div
                    class="a4-polaroid__photo a4-polaroid__photo--interactive"
                    onpointerdown={(e) => handlePhotoPointerDown(e, item, photoWpx, photoHpx)}
                    onwheel={(e) => handlePhotoWheel(e, item)}
                    title="Przeciągnij, aby wykadrować · scroll powiększa"
                  >
                    <img
                      src={item.asset.url}
                      alt={item.asset.name}
                      draggable="false"
                      class="a4-polaroid__img"
                      style="
                        width: {metrics.drawW}px;
                        height: {metrics.drawH}px;
                        left: calc(50% + {metrics.offsetX}px);
                        top: calc(50% + {metrics.offsetY}px);
                        filter: {getPhotoFilterCss(item.photoFilterOverride ?? photoFilter)};
                        transform: translate(-50%, -50%) {item.transform.flipH ? 'scaleX(-1)' : ''} {metrics.normalizedRot ? `rotate(${metrics.normalizedRot}deg)` : ''};
                      "
                    />
                  </div>
                  <div
                    class="a4-polaroid__caption"
                    style="font-family: {item.captionFontOverride ?? captionFont};"
                  >
                    {item.caption}
                  </div>
                </div>
              {/if}
            {/each}
          {/each}
        {/if}
      </div>

      {#if statusMsg}
        <div class="toast" role="status">{statusMsg}</div>
      {/if}
    </main>

    <!-- PRAWY PANEL EDYCJI: ARKUSZ A4 / WYBRANE ZDJĘCIE -->
    <aside class="print-sidebar print-sidebar--right">
      <div class="scope-switcher-wrap" style="padding-bottom: 8px; border-bottom: 1px solid var(--border);">
        <div class="segmented">
          <button
            type="button"
            class={rightTab === 'sheet' ? 'active' : ''}
            onclick={() => (rightTab = 'sheet')}
          >
            <Scissors size={13} />
            <span>Arkusz A4</span>
          </button>
          <button
            type="button"
            class={rightTab === 'photo' ? 'active' : ''}
            onclick={() => (rightTab = 'photo')}
          >
            <SlidersHorizontal size={13} />
            <span>Zdjęcie{selectedItem ? ' •' : ''}</span>
          </button>
        </div>
      </div>

      {#if rightTab === 'sheet'}
        <section class="panel-section">
          <div class="section-head">
            <h2>Układ na kartce A4</h2>
          </div>

          <div class="format-list">
            {#each SHEET_PRESETS as p (p.id)}
              <button
                type="button"
                class={['format-item', layoutId === p.id ? 'format-item--active' : ''].join(' ')}
                onclick={() => (layoutId = p.id)}
              >
                <div class="format-item__top">
                  <span class="format-item__label">{p.label}</span>
                </div>
                <span class="format-item__note">{p.sub}</span>
              </button>
            {/each}
          </div>
        </section>

        <section class="panel-section">
          <div class="section-head">
            <h2>Linie cięcia</h2>
          </div>

          <label class="toggle-row" style="margin-bottom: 8px;">
            <input type="checkbox" bind:checked={showCutLines} />
            <span>Przerywane linie cięcia</span>
          </label>
          <label class="toggle-row" style="margin-bottom: 8px;">
            <input type="checkbox" bind:checked={showCutMarks} />
            <span>Znaczniki startu cięcia w rogach</span>
          </label>
          <label class="toggle-row">
            <input type="checkbox" bind:checked={showHeaderNote} />
            <span>Opis strony na marginesie</span>
          </label>
        </section>

        <section class="panel-section">
          <div class="section-head">
            <h2>Domyślny styl arkusza</h2>
          </div>

          <div class="field-group">
            <label for="print-font-select" class="field-label">Czcionka podpisów</label>
            <select
              id="print-font-select"
              class="select-input"
              bind:value={captionFont}
              style="font-family: {captionFont};"
            >
              {#each FONT_OPTIONS as font (font.id)}
                <option value={font.family} style="font-family: {font.family};">
                  {font.label}
                </option>
              {/each}
            </select>
          </div>

          <div class="field-group" style="margin-bottom: 0;">
            <span class="field-label">Filtr wszystkich zdjęć</span>
            <div class="filter-chips">
              {#each PHOTO_FILTERS as f (f.id)}
                <button
                  type="button"
                  class={['tab-pill', photoFilter === f.id ? 'tab-pill--active' : ''].join(' ')}
                  onclick={() => (photoFilter = f.id)}
                >
                  {f.label}
                </button>
              {/each}
            </div>
          </div>
        </section>
      {:else if selectedItem}
        <section class="panel-section">
          <div class="section-head">
            <h2>Kadrowanie</h2>
            <button
              type="button"
              class="link-btn"
              onclick={() =>
                updateTransform(selectedItem!.id, {
                  panX: 0,
                  panY: 0,
                  zoom: 1,
                  rotation: 0,
                  flipH: false,
                })}
            >
              Resetuj kadr
            </button>
          </div>

          <p class="empty-hint" style="margin: 0 0 10px;">
            Przeciągnij zdjęcie myszką na arkuszu A4 albo użyj kółka myszy, żeby je przybliżyć.
          </p>

          <div class="field-group">
            <div class="field-label-row">
              <label for="print-zoom" class="field-label">
                <ZoomIn size={13} style="vertical-align: -2px;" /> Powiększenie
              </label>
              <span class="field-value">{Math.round(selectedItem.transform.zoom * 100)}%</span>
            </div>
            <input
              id="print-zoom"
              type="range"
              min={1}
              max={3.5}
              step={0.05}
              value={selectedItem.transform.zoom}
              oninput={(e) =>
                updateTransform(selectedItem!.id, {
                  zoom: Number((e.currentTarget as HTMLInputElement).value),
                })}
            />
          </div>

          <div class="print-crop-actions">
            <button
              type="button"
              class="btn btn--secondary btn--xs"
              onclick={() =>
                updateTransform(selectedItem!.id, {
                  rotation: (selectedItem!.transform.rotation + 90) % 360,
                })}
            >
              <RotateCw size={13} />
              <span>Obróć 90°</span>
            </button>
            <button
              type="button"
              class={['btn btn--secondary btn--xs', selectedItem.transform.flipH ? 'btn-chip--active' : ''].join(' ')}
              onclick={() =>
                updateTransform(selectedItem!.id, {
                  flipH: !selectedItem!.transform.flipH,
                })}
            >
              <FlipHorizontal2 size={13} />
              <span>Odbij</span>
            </button>
            <button
              type="button"
              class="btn btn--secondary btn--xs"
              onclick={() =>
                updateTransform(selectedItem!.id, {
                  panX: 0,
                  panY: 0,
                  zoom: 1,
                })}
            >
              <RefreshCw size={13} />
              <span>Wycentruj</span>
            </button>
          </div>
        </section>

        <section class="panel-section">
          <div class="section-head">
            <h2>Podpis i styl zdjęcia</h2>
          </div>

          <div class="field-group">
            <label for="print-cap-input" class="field-label">Podpis pod polaroidem</label>
            <input
              id="print-cap-input"
              type="text"
              class="select-input"
              value={selectedItem.caption}
              oninput={(e) =>
                updateItem(selectedItem!.id, {
                  caption: (e.currentTarget as HTMLInputElement).value,
                })}
              placeholder="Np. Nasze wakacje 2026"
              maxlength={40}
            />
          </div>

          <div class="field-group">
            <div class="field-label-row">
              <label for="print-cap-font" class="field-label">Czcionka podpisu</label>
              {#if selectedItem.captionFontOverride}
                <button
                  type="button"
                  class="link-btn"
                  onclick={() => updateItem(selectedItem!.id, { captionFontOverride: undefined })}
                >
                  Jak arkusz
                </button>
              {/if}
            </div>
            <select
              id="print-cap-font"
              class="select-input"
              value={selectedItem.captionFontOverride ?? captionFont}
              style="font-family: {selectedItem.captionFontOverride ?? captionFont};"
              onchange={(e) =>
                updateItem(selectedItem!.id, {
                  captionFontOverride: (e.currentTarget as HTMLSelectElement).value,
                })}
            >
              {#each FONT_OPTIONS as font (font.id)}
                <option value={font.family} style="font-family: {font.family};">
                  {font.label}
                </option>
              {/each}
            </select>
          </div>

          <div class="field-group" style="margin-bottom: 0;">
            <span class="field-label">Filtr tylko dla tego zdjęcia</span>
            <div class="filter-chips">
              <button
                type="button"
                class={['tab-pill', selectedItem.photoFilterOverride === undefined ? 'tab-pill--active' : ''].join(' ')}
                onclick={() => updateItem(selectedItem!.id, { photoFilterOverride: undefined })}
              >
                Jak arkusz
              </button>
              {#each PHOTO_FILTERS as f (f.id)}
                <button
                  type="button"
                  class={['tab-pill', selectedItem.photoFilterOverride === f.id ? 'tab-pill--active' : ''].join(' ')}
                  onclick={() => updateItem(selectedItem!.id, { photoFilterOverride: f.id })}
                >
                  {f.label}
                </button>
              {/each}
            </div>
          </div>
        </section>

        <section class="panel-section">
          <button
            type="button"
            class="btn btn--secondary btn--full btn--sm btn--danger-text"
            onclick={() => removeItem(selectedItem!.id)}
          >
            <Trash2 size={14} />
            <span>Usuń to zdjęcie</span>
          </button>
        </section>
      {:else}
        <section class="panel-section">
          <p class="empty-hint" style="margin-top: 0;">
            Kliknij dowolnego polaroida na arkuszu A4 albo na liście po lewej, żeby go wykadrować, zmienić filtr lub podpis.
          </p>
        </section>
      {/if}
    </aside>
  </div>
</div>
