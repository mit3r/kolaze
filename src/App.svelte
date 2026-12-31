<script lang="ts">
  import { onDestroy } from 'svelte'
  import {
    AlignCenter,
    AlignLeft,
    AlignRight,
    ArrowDown,
    ArrowLeftRight,
    ArrowUp,
    Copy,
    Download,
    FlipHorizontal2,
    FolderArchive,
    Frame,
    ImagePlus,
    Layers,
    LayoutGrid,
    Plus,
    RefreshCw,
    RotateCw,
    ShieldCheck,
    SlidersHorizontal,
    Sparkles,
    Trash2,
    Type,
    Upload,
    X,
    ZoomIn,
  } from '@lucide/svelte'
  import CarouselPreview from './components/CarouselPreview.svelte'
  import CollageEditor from './components/CollageEditor.svelte'
  import TemplateThumb from './components/TemplateThumb.svelte'
  import { FONT_OPTIONS, TEXT_COLOR_SWATCHES } from './data/fonts'
  import { FORMAT_LIST, INSTAGRAM_FORMATS } from './data/formats'
  import {
    buildMultiTileTemplate,
    CAROUSEL_PATTERNS,
    COLLAGE_TEMPLATES,
    MULTI_TILE_PRESETS,
  } from './data/templates'
  import type {
    CanvasStyle,
    CarouselPatternId,
    CollageSlot,
    CollageTemplate,
    EditorMode,
    FormatId,
    PhotoAsset,
    SlotTransform,
    TemplateCategory,
    TextItem,
  } from './types'
  import {
    exportFullCollage,
    exportSingleTile,
    exportTilesAsZip,
  } from './utils/canvasRenderer'
  import { isImageFile, loadImageFile } from './utils/images'

  const BG_SWATCHES = [
    { color: '#FFFFFF', label: 'Biały' },
    { color: '#FAF7F2', label: 'Kremowy' },
    { color: '#F3EDE4', label: 'Piaskowy' },
    { color: '#E8DFD7', label: 'Beżowy' },
    { color: '#F6E8E4', label: 'Pudrowy róż' },
    { color: '#DDE4DF', label: 'Szałwiowy' },
    { color: '#262320', label: 'Grafit' },
    { color: '#000000', label: 'Czarny' },
  ]

  const TEXT_BG_PRESETS = [
    { value: '', label: 'Brak' },
    { value: 'rgba(255,255,255,0.88)', label: 'Białe' },
    { value: 'rgba(250,247,242,0.9)', label: 'Krem' },
    { value: 'rgba(34,30,26,0.72)', label: 'Ciemne' },
  ]

  const CATEGORIES: { id: TemplateCategory; label: string }[] = [
    { id: 'all', label: 'Wszystkie' },
    { id: 'story', label: 'Story (10–20)' },
    { id: 'carousel', label: 'Karuzela' },
    { id: 'text', label: 'Z napisem' },
    { id: 'editorial', label: 'Magazyn' },
    { id: 'single', label: 'Pojedyncze' },
  ]

  function createDefaultTransform(photoId: string): SlotTransform {
    return {
      photoId,
      panX: 0,
      panY: 0,
      zoom: 1,
      rotation: 0,
      flipH: false,
    }
  }

  let category = $state<TemplateCategory>('all')
  let activeTemplate = $state<CollageTemplate>(
    COLLAGE_TEMPLATES.find((t) => t.id === 'text-memories-polaroid') ?? COLLAGE_TEMPLATES[0],
  )
  let formatId = $state<FormatId>(activeTemplate.defaultFormatId)
  let photos = $state<Record<string, PhotoAsset>>({})
  let photoOrder = $state<string[]>([])
  let slotTransforms = $state<Record<string, SlotTransform>>({})
  let texts = $state<TextItem[]>(
    activeTemplate.texts ? activeTemplate.texts.map((t) => ({ ...t })) : [],
  )

  let editorMode = $state<EditorMode>('photos')
  let selectedSlotId = $state<string | null>(null)
  let selectedTextId = $state<string | null>(null)
  let swapSourceSlotId = $state<string | null>(null)
  let focusTileRequest = $state<{ index: number; nonce: number } | null>(null)
  let lastFocusedTileIndex = 0

  // Generator dynamicznych karuzel / serii Story (2–20 kafelków)
  let genTiles = $state<number>(10)
  let genPattern = $state<CarouselPatternId>('story-mix')
  let genFormat = $state<FormatId>('ig-story')

  // Prawy panel: zakładki + wysuwane szuflady w trybie portretowym
  let rightTab = $state<'style' | 'text' | 'export'>('style')
  let mobileDrawer = $state<'none' | 'templates' | 'options'>('none')

  let isExporting = $state(false)
  let exportProgress = $state<string | null>(null)
  let toast = $state<string | null>(null)

  let style = $state<CanvasStyle>({
    background: activeTemplate.defaults?.background ?? '#F6F0E8',
    margin: activeTemplate.defaults?.margin ?? 18,
    gap: activeTemplate.defaults?.gap ?? 0,
    radius: activeTemplate.defaults?.radius ?? 4,
    showSeams: true,
    outputFormat: 'png',
    jpegQuality: 0.92,
    exportScale: 1,
  })

  let fileInputEl: HTMLInputElement | undefined = $state()
  let pendingTargetSlotId: string | null = null
  let toastTimer: number | undefined
  let textCounter = 100
  let slotCounter = 100

  onDestroy(() => {
    if (toastTimer) window.clearTimeout(toastTimer)
    Object.values(photos).forEach((p) => URL.revokeObjectURL(p.url))
  })

  function showToast(message: string) {
    toast = message
    if (toastTimer) window.clearTimeout(toastTimer)
    toastTimer = window.setTimeout(() => {
      if (toast === message) toast = null
    }, 2800)
  }

  const activeFormat = $derived(INSTAGRAM_FORMATS[formatId])
  const filteredTemplates = $derived(
    category === 'all'
      ? COLLAGE_TEMPLATES
      : COLLAGE_TEMPLATES.filter((t) => t.category === category),
  )
  const filledCount = $derived(
    activeTemplate.slots.filter((s) => Boolean(slotTransforms[s.id] && photos[slotTransforms[s.id].photoId])).length,
  )
  const selectedSlot = $derived(
    selectedSlotId ? activeTemplate.slots.find((s) => s.id === selectedSlotId) : undefined,
  )
  const selectedTransform = $derived(selectedSlotId ? slotTransforms[selectedSlotId] : undefined)
  const selectedPhoto = $derived(selectedTransform ? photos[selectedTransform.photoId] : undefined)
  const selectedText = $derived(selectedTextId ? texts.find((t) => t.id === selectedTextId) : undefined)
  const finalWidth = $derived(activeFormat.width * activeTemplate.tilesX * style.exportScale)
  const finalHeight = $derived(activeFormat.height * style.exportScale)

  function handleSelectTemplate(nextTemplate: CollageTemplate, closeDrawer = true) {
    activeTemplate = nextTemplate
    formatId = nextTemplate.defaultFormatId
    selectedSlotId = null
    selectedTextId = null
    swapSourceSlotId = null
    texts = nextTemplate.texts ? nextTemplate.texts.map((t) => ({ ...t })) : []

    if (nextTemplate.defaults) {
      style = {
        ...style,
        background: nextTemplate.defaults.background ?? style.background,
        margin: nextTemplate.defaults.margin ?? style.margin,
        gap: nextTemplate.defaults.gap ?? style.gap,
        radius: nextTemplate.defaults.radius ?? style.radius,
      }
    }

    const previousPhotoIds = Object.values(slotTransforms)
      .map((t) => t.photoId)
      .filter((id) => Boolean(photos[id]))
    const uniqueIds = Array.from(new Set([...previousPhotoIds, ...photoOrder]))

    const nextTransforms: Record<string, SlotTransform> = {}
    nextTemplate.slots.forEach((slot, idx) => {
      const photoId = uniqueIds[idx]
      if (photoId && photos[photoId]) {
        nextTransforms[slot.id] = createDefaultTransform(photoId)
      }
    })
    slotTransforms = nextTransforms

    if (closeDrawer && mobileDrawer === 'templates') {
      mobileDrawer = 'none'
    }
  }

  function applyGenerator() {
    const generated = buildMultiTileTemplate(genTiles, genPattern, genFormat)
    handleSelectTemplate(generated, true)
    if (genPattern === 'blank') editorMode = 'edit'
    showToast(`Utworzono: ${generated.name}`)
  }

  function handleUpdateSlot(slotId: string, partial: Partial<CollageSlot>) {
    activeTemplate = {
      ...activeTemplate,
      slots: activeTemplate.slots.map((s) => (s.id === slotId ? { ...s, ...partial } : s)),
    }
  }

  function handleAddSlot(asPolaroid = false) {
    const id = `custom-${Date.now()}-${slotCounter++}`
    const tileIdx = Math.min(activeTemplate.tilesX - 1, Math.max(0, lastFocusedTileIndex))
    const tileW = 1 / activeTemplate.tilesX
    const w = tileW * (asPolaroid ? 0.68 : 0.64)
    const h = asPolaroid ? 0.56 : 0.44
    const offset = ((slotCounter % 4) - 1.5) * 0.025
    const x = Math.max(0.01, Math.min(1 - w - 0.01, tileIdx * tileW + (tileW - w) / 2 + offset * tileW))
    const y = Math.max(0.02, Math.min(1 - h - 0.02, (1 - h) / 2 + offset))
    const maxZ = activeTemplate.slots.reduce((m, s) => Math.max(m, s.zIndex ?? 1), 1)

    const newSlot: CollageSlot = {
      id,
      x,
      y,
      w,
      h,
      rotation: asPolaroid ? (slotCounter % 2 === 0 ? -2.5 : 2.5) : 0,
      zIndex: maxZ + 1,
      polaroid: asPolaroid,
      noGap: asPolaroid ? true : undefined,
    }

    activeTemplate = {
      ...activeTemplate,
      slots: [...activeTemplate.slots, newSlot],
    }
    selectedSlotId = id
    selectedTextId = null
    editorMode = 'edit'
    showToast(asPolaroid ? 'Dodano polaroid — przeciągnij lub obróć' : 'Dodano nowy kafelek')
  }

  function handleDuplicateSlot(slotId: string) {
    const src = activeTemplate.slots.find((s) => s.id === slotId)
    if (!src) return
    const id = `custom-${Date.now()}-${slotCounter++}`
    const tileW = 1 / activeTemplate.tilesX
    const maxZ = activeTemplate.slots.reduce((m, s) => Math.max(m, s.zIndex ?? 1), 1)
    const copy: CollageSlot = {
      ...src,
      id,
      x: Math.min(1 - src.w, src.x + tileW * 0.06),
      y: Math.min(1 - src.h, src.y + 0.03),
      zIndex: maxZ + 1,
    }
    activeTemplate = {
      ...activeTemplate,
      slots: [...activeTemplate.slots, copy],
    }
    selectedSlotId = id
    showToast('Zduplikowano kafelek')
  }

  function handleDeleteSlot(slotId: string) {
    activeTemplate = {
      ...activeTemplate,
      slots: activeTemplate.slots.filter((s) => s.id !== slotId),
    }
    const nextTransforms = { ...slotTransforms }
    delete nextTransforms[slotId]
    slotTransforms = nextTransforms
    if (selectedSlotId === slotId) selectedSlotId = null
    showToast('Usunięto kafelek')
  }

  function handleMoveSlotLayer(slotId: string, dir: 'up' | 'down') {
    const sorted = [...activeTemplate.slots].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0))
    const idx = sorted.findIndex((s) => s.id === slotId)
    if (idx === -1) return
    const swapIdx = dir === 'up' ? idx + 1 : idx - 1
    if (swapIdx < 0 || swapIdx >= sorted.length) return
    const tmp = sorted[idx]
    sorted[idx] = sorted[swapIdx]
    sorted[swapIdx] = tmp
    const reindexed = sorted.map((s, i) => ({ ...s, zIndex: i + 1 }))
    activeTemplate = { ...activeTemplate, slots: reindexed }
  }

  function handleClearAllFrames() {
    activeTemplate = { ...activeTemplate, slots: [] }
    slotTransforms = {}
    selectedSlotId = null
    swapSourceSlotId = null
    showToast('Wyczyszczono wszystkie kafelki (0)')
  }

  async function handleFilesSelected(files: File[], targetSlotId?: string) {
    const imageFiles = files.filter(isImageFile)
    if (imageFiles.length === 0) {
      showToast('Wybierz pliki graficzne (JPG, PNG, WebP).')
      return
    }

    try {
      const loaded = await Promise.all(imageFiles.map(loadImageFile))
      const nextPhotos = { ...photos }
      for (const asset of loaded) {
        nextPhotos[asset.id] = asset
      }
      photos = nextPhotos
      photoOrder = [...photoOrder, ...loaded.map((a) => a.id)]

      const nextTransforms = { ...slotTransforms }
      const remaining = [...loaded]

      if (targetSlotId && remaining.length > 0) {
        const first = remaining.shift()!
        nextTransforms[targetSlotId] = createDefaultTransform(first.id)
        selectedSlotId = targetSlotId
        selectedTextId = null
      }

      if (remaining.length > 0) {
        const emptySlots = activeTemplate.slots.filter(
          (s) => s.id !== targetSlotId && (!nextTransforms[s.id] || !nextPhotos[nextTransforms[s.id].photoId]),
        )
        for (const slot of emptySlots) {
          const asset = remaining.shift()
          if (asset) nextTransforms[slot.id] = createDefaultTransform(asset.id)
        }
      }

      slotTransforms = nextTransforms
      showToast(loaded.length === 1 ? 'Dodano 1 zdjęcie' : `Dodano ${loaded.length} zdjęć`)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Błąd wczytywania zdjęcia.')
    }
  }

  function openFilePicker(targetSlotId?: string) {
    pendingTargetSlotId = targetSlotId ?? null
    if (fileInputEl) {
      fileInputEl.value = ''
      fileInputEl.click()
    }
  }

  function handleSelectSlot(slotId: string) {
    selectedTextId = null
    if (swapSourceSlotId && swapSourceSlotId !== slotId) {
      const next = { ...slotTransforms }
      const a = next[swapSourceSlotId]
      const b = next[slotId]
      if (a) next[slotId] = { ...a }
      else delete next[slotId]
      if (b) next[swapSourceSlotId] = { ...b }
      else delete next[swapSourceSlotId]
      slotTransforms = next
      swapSourceSlotId = null
      selectedSlotId = slotId
      showToast('Zamieniono zdjęcia miejscami')
      return
    }
    selectedSlotId = slotId
  }

  function handleSelectText(textId: string) {
    selectedSlotId = null
    swapSourceSlotId = null
    selectedTextId = textId
    rightTab = 'text'
  }

  function handleDeselectAll() {
    selectedSlotId = null
    selectedTextId = null
  }

  function handleAddText() {
    const id = `txt-${Date.now()}-${textCounter++}`
    const defaultX = activeTemplate.tilesX > 1 ? 0.5 / activeTemplate.tilesX : 0.5
    const nextItem: TextItem = {
      id,
      text: 'Nasze chwile',
      x: defaultX,
      y: 0.5,
      fontFamily: FONT_OPTIONS[0].family,
      fontSize: 96,
      color: style.background.toLowerCase() === '#262320' || style.background === '#000000' ? '#FFFFFF' : '#221E1A',
      rotation: -1.5,
      align: 'center',
    }
    texts = [...texts, nextItem]
    selectedTextId = id
    selectedSlotId = null
    rightTab = 'text'
    showToast('Dodano napis — przeciągnij go w dowolne miejsce')
  }

  function handleUpdateText(textId: string, partial: Partial<TextItem>) {
    texts = texts.map((item) => (item.id === textId ? { ...item, ...partial } : item))
  }

  function handleDeleteText(textId: string) {
    texts = texts.filter((item) => item.id !== textId)
    if (selectedTextId === textId) selectedTextId = null
  }

  function handleUpdateTransform(slotId: string, partial: Partial<SlotTransform>) {
    const current = slotTransforms[slotId]
    if (!current) return
    slotTransforms = {
      ...slotTransforms,
      [slotId]: { ...current, ...partial },
    }
  }

  function handlePlacePhotoFromTray(photoId: string) {
    let target = selectedSlotId
    if (!target) {
      const empty = activeTemplate.slots.find((s) => !slotTransforms[s.id])
      target = empty ? empty.id : activeTemplate.slots[0]?.id ?? null
    }
    if (!target) return
    slotTransforms = {
      ...slotTransforms,
      [target]: createDefaultTransform(photoId),
    }
    selectedSlotId = target
    selectedTextId = null
    swapSourceSlotId = null
  }

  function handleAutoFill() {
    if (photoOrder.length === 0) {
      openFilePicker()
      return
    }
    const next: Record<string, SlotTransform> = {}
    activeTemplate.slots.forEach((slot, idx) => {
      const id = photoOrder[idx % photoOrder.length]
      if (id && photos[id]) next[slot.id] = createDefaultTransform(id)
    })
    slotTransforms = next
    showToast('Uzupełniono kolaż zdjęciami')
  }

  function handleClearSlot(slotId: string) {
    const next = { ...slotTransforms }
    delete next[slotId]
    slotTransforms = next
    swapSourceSlotId = null
  }

  function handleClearAllSlots() {
    slotTransforms = {}
    selectedSlotId = null
    swapSourceSlotId = null
    showToast('Wyczyszczono układ')
  }

  function handleRemoveUploadedPhoto(photoId: string) {
    const asset = photos[photoId]
    if (asset) URL.revokeObjectURL(asset.url)

    const nextPhotos = { ...photos }
    delete nextPhotos[photoId]
    photos = nextPhotos
    photoOrder = photoOrder.filter((id) => id !== photoId)

    const nextTransforms = { ...slotTransforms }
    Object.entries(nextTransforms).forEach(([slotId, t]) => {
      if (t.photoId === photoId) delete nextTransforms[slotId]
    })
    slotTransforms = nextTransforms
  }

  function handleJumpToTile(tileIndex: number) {
    lastFocusedTileIndex = tileIndex
    focusTileRequest = { index: tileIndex, nonce: Date.now() }
  }

  async function handleExportFull() {
    isExporting = true
    exportProgress = null
    try {
      await exportFullCollage(activeTemplate, activeFormat, style, slotTransforms, photos, texts)
      showToast('Pobrano gotowy plik!')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Błąd podczas eksportu.')
    } finally {
      isExporting = false
    }
  }

  async function handleExportZip() {
    isExporting = true
    exportProgress = `0/${activeTemplate.tilesX}`
    try {
      await exportTilesAsZip(
        activeTemplate,
        activeFormat,
        style,
        slotTransforms,
        photos,
        texts,
        (cur, tot) => {
          exportProgress = `${cur}/${tot}`
        },
      )
      showToast(`Pobrano paczkę ZIP (${activeTemplate.tilesX} kafelków)!`)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Błąd podczas tworzenia ZIP.')
    } finally {
      isExporting = false
      exportProgress = null
    }
  }

  async function handleExportTile(tileIndex: number) {
    isExporting = true
    try {
      await exportSingleTile(
        activeTemplate,
        activeFormat,
        style,
        slotTransforms,
        photos,
        texts,
        tileIndex,
      )
      showToast(`Pobrano kafelek ${tileIndex + 1}`)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Błąd podczas eksportu.')
    } finally {
      isExporting = false
    }
  }
</script>

<div class="app-shell">
  <input
    bind:this={fileInputEl}
    type="file"
    accept="image/*"
    multiple
    hidden
    onchange={(e) => {
      const input = e.currentTarget as HTMLInputElement
      const files = input.files ? Array.from(input.files) : []
      if (files.length > 0) handleFilesSelected(files, pendingTargetSlotId ?? undefined)
      pendingTargetSlotId = null
    }}
  />

  <!-- NAGŁÓWEK -->
  <header class="topbar">
    <div class="topbar__brand">
      <div class="brand-mark" aria-hidden="true">
        <Layers size={18} />
      </div>
      <div class="brand-copy">
        <h1 class="brand-title">Kolażownia</h1>
        <p class="brand-subtitle">
          {activeTemplate.name} ·
          {#if activeTemplate.tilesX > 1}
            {activeTemplate.tilesX} kafelków ({finalWidth}×{finalHeight} px)
          {:else}
            {finalWidth}×{finalHeight} px
          {/if}
        </p>
      </div>
    </div>

    <div class="topbar__actions">
      <!-- Przyciski szuflad wysuwanych z prawej strony (tryb portretowy / tablet / telefon) -->
      <button
        type="button"
        class={['btn btn--secondary drawer-trigger', mobileDrawer === 'templates' ? 'drawer-trigger--active' : ''].join(' ')}
        onclick={() => (mobileDrawer = mobileDrawer === 'templates' ? 'none' : 'templates')}
        title="Otwórz listę szablonów"
      >
        <LayoutGrid size={16} />
        <span class="btn-label-sm">Szablony</span>
      </button>

      <button
        type="button"
        class={['btn btn--secondary drawer-trigger', mobileDrawer === 'options' ? 'drawer-trigger--active' : ''].join(' ')}
        onclick={() => (mobileDrawer = mobileDrawer === 'options' ? 'none' : 'options')}
        title="Otwórz opcje i napisy"
      >
        <SlidersHorizontal size={16} />
        <span class="btn-label-sm">Opcje</span>
      </button>

      <button type="button" class="btn btn--secondary btn--upload" onclick={() => openFilePicker()}>
        <Upload size={16} />
        <span class="btn-label">Dodaj zdjęcia</span>
      </button>

      {#if activeTemplate.tilesX > 1}
        <button
          type="button"
          class="btn btn--primary"
          onclick={handleExportZip}
          disabled={isExporting}
        >
          <FolderArchive size={16} />
          <span class="btn-label">
            {#if isExporting}
              Pakowanie {exportProgress ?? '…'}
            {:else}
              Pobierz ({activeTemplate.tilesX} ZIP)
            {/if}
          </span>
        </button>
      {:else}
        <button
          type="button"
          class="btn btn--primary"
          onclick={handleExportFull}
          disabled={isExporting}
        >
          <Download size={16} />
          <span class="btn-label">
            {isExporting ? 'Generowanie…' : `Pobierz ${style.outputFormat.toUpperCase()}`}
          </span>
        </button>
      {/if}
    </div>
  </header>

  <!-- GŁÓWNY UKŁAD -->
  <div class="workspace">
    <!-- PRZYCIEMNIENIE TŁA DLA SZUFLADY W TRYBIE PORTRETOWYM -->
    {#if mobileDrawer !== 'none'}
      <button
        type="button"
        class="drawer-backdrop"
        aria-label="Zamknij panel"
        onclick={() => (mobileDrawer = 'none')}
      ></button>
    {/if}

    <!-- LEWY PANEL: SZABLONY, GENERATOR 2–20 KAFELKÓW I ZDJĘCIA -->
    <aside
      class={['sidebar sidebar--left', mobileDrawer === 'templates' ? 'sidebar--drawer-open' : ''].join(' ')}
    >
      <div class="drawer-header">
        <span>Szablony i zdjęcia</span>
        <button
          type="button"
          class="icon-btn"
          onclick={() => (mobileDrawer = 'none')}
          aria-label="Zamknij"
        >
          <X size={16} />
        </button>
      </div>

      <!-- GENERATOR SERII STORY / KARUZELI (do 20 kafelków!) -->
      <section class="panel-section panel-section--generator">
        <div class="section-head">
          <h2>Kreator serii (2–20)</h2>
          <span class="badge-accent">{genTiles} slajdów</span>
        </div>

        <div class="gen-tiles-row">
          {#each MULTI_TILE_PRESETS as count (count)}
            <button
              type="button"
              class={['tile-count-pill', genTiles === count ? 'tile-count-pill--active' : ''].join(' ')}
              onclick={() => (genTiles = count)}
            >
              {count}
            </button>
          {/each}
        </div>

        <div class="gen-row">
          <select class="select-input" bind:value={genPattern} aria-label="Styl serii">
            {#each CAROUSEL_PATTERNS as pat (pat.id)}
              <option value={pat.id}>{pat.label}</option>
            {/each}
          </select>

          <select class="select-input select-input--narrow" bind:value={genFormat} aria-label="Format serii">
            <option value="ig-story">Story 9:16</option>
            <option value="ig-4-5">Post 4:5</option>
            <option value="ig-3-4">Pion 3:4</option>
            <option value="ig-1-1">Kwadrat</option>
          </select>
        </div>

        <button type="button" class="btn btn--primary btn--full btn--sm" onclick={applyGenerator}>
          <Sparkles size={14} />
          <span>Utwórz układ ({genTiles} kafelków)</span>
        </button>
      </section>

      <section class="panel-section">
        <div class="section-head">
          <h2>Gotowe szablony</h2>
          <span class="badge-soft">{filteredTemplates.length}</span>
        </div>

        <div class="category-tabs" role="tablist" aria-label="Kategorie szablonów">
          {#each CATEGORIES as cat (cat.id)}
            <button
              type="button"
              role="tab"
              aria-selected={category === cat.id}
              class={['tab-pill', category === cat.id ? 'tab-pill--active' : ''].join(' ')}
              onclick={() => (category = cat.id)}
            >
              {cat.label}
            </button>
          {/each}
        </div>

        <div class="template-grid">
          {#each filteredTemplates as tpl (tpl.id)}
            <button
              type="button"
              class={['template-card', tpl.id === activeTemplate.id ? 'template-card--active' : ''].join(' ')}
              onclick={() => handleSelectTemplate(tpl)}
              title={tpl.description}
            >
              <TemplateThumb template={tpl} active={tpl.id === activeTemplate.id} />
              <div class="template-card__meta">
                <span class="template-card__name">{tpl.name}</span>
                <span class="template-card__info">
                  {tpl.slots.length} {tpl.slots.length === 1 ? 'zdjęcie' : tpl.slots.length < 5 ? 'zdjęcia' : 'zdjęć'}{tpl.tilesX > 1 ? ` · ${tpl.tilesX} sl.` : ''}
                </span>
              </div>
            </button>
          {/each}
        </div>
      </section>

      <section class="panel-section panel-section--photos">
        <div class="section-head">
          <h2>Twoje zdjęcia</h2>
          {#if photoOrder.length > 0}
            <button
              type="button"
              class="link-btn"
              onclick={handleAutoFill}
              title="Automatycznie wypełnij wszystkie pola"
            >
              <Sparkles size={13} />
              Auto
            </button>
          {/if}
        </div>

        <button type="button" class="upload-dropzone" onclick={() => openFilePicker()}>
          <ImagePlus size={18} />
          <span>Wybierz lub upuść zdjęcia</span>
        </button>

        {#if photoOrder.length > 0}
          <div class="photo-tray">
            {#each photoOrder as id (id)}
              {#if photos[id]}
                <div class="photo-tray__item">
                  <button
                    type="button"
                    class="photo-tray__thumb"
                    onclick={() => handlePlacePhotoFromTray(id)}
                    title="Kliknij, aby wstawić do wybranego lub pustego pola"
                  >
                    <img src={photos[id].url} alt={photos[id].name} />
                  </button>
                  <button
                    type="button"
                    class="photo-tray__remove"
                    onclick={() => handleRemoveUploadedPhoto(id)}
                    aria-label="Usuń {photos[id].name}"
                  >
                    <X size={11} />
                  </button>
                </div>
              {/if}
            {/each}
          </div>
        {/if}
      </section>
    </aside>

    <!-- ŚRODEK: EDYTOR KOLAŻU -->
    <main class="editor-area">
      <div class="editor-toolbar">
        {#if editorMode === 'edit'}
          {#if selectedSlot}
            <div class="slot-controls">
              <button
                type="button"
                class={['btn-chip', selectedSlot.polaroid ? 'btn-chip--active' : ''].join(' ')}
                onclick={() =>
                  handleUpdateSlot(selectedSlot!.id, {
                    polaroid: !selectedSlot!.polaroid,
                    noGap: !selectedSlot!.polaroid ? true : undefined,
                  })}
                title="Zamień kafelek na polaroida i z powrotem"
              >
                <Frame size={14} />
                <span>Polaroid</span>
              </button>

              <div class="toolbar-divider"></div>

              <div class="control-inline control-inline--rot">
                <RotateCw size={14} />
                <input
                  type="range"
                  min={-45}
                  max={45}
                  step={0.5}
                  value={selectedSlot.rotation ?? 0}
                  oninput={(e) =>
                    handleUpdateSlot(selectedSlot!.id, {
                      rotation: Number((e.currentTarget as HTMLInputElement).value),
                    })}
                  aria-label="Obrót kafelka"
                />
                <button
                  type="button"
                  class="control-inline__reset"
                  onclick={() => handleUpdateSlot(selectedSlot!.id, { rotation: 0 })}
                  title="Wyprostuj (0°)"
                >
                  {selectedSlot.rotation ?? 0}°
                </button>
              </div>

              <div class="toolbar-divider"></div>

              <button
                type="button"
                class="icon-btn"
                onclick={() => handleMoveSlotLayer(selectedSlot!.id, 'down')}
                title="Przesuń pod spód"
              >
                <ArrowDown size={15} />
              </button>
              <button
                type="button"
                class="icon-btn"
                onclick={() => handleMoveSlotLayer(selectedSlot!.id, 'up')}
                title="Przesuń na wierzch"
              >
                <ArrowUp size={15} />
              </button>
              <button
                type="button"
                class="icon-btn"
                onclick={() => handleDuplicateSlot(selectedSlot!.id)}
                title="Duplikuj kafelek"
              >
                <Copy size={15} />
              </button>
              <button
                type="button"
                class="icon-btn icon-btn--danger"
                onclick={() => handleDeleteSlot(selectedSlot!.id)}
                title="Usuń ten kafelek"
              >
                <Trash2 size={15} />
              </button>
            </div>
          {:else}
            <div class="slot-controls">
              <button type="button" class="btn-chip btn-chip--primary" onclick={() => handleAddSlot(false)}>
                <Plus size={14} />
                <span>Dodaj kafelek</span>
              </button>
              <button type="button" class="btn-chip" onclick={() => handleAddSlot(true)}>
                <Frame size={14} />
                <span>Dodaj polaroid</span>
              </button>
              {#if activeTemplate.slots.length > 0}
                <button
                  type="button"
                  class="btn-chip btn-chip--danger"
                  onclick={handleClearAllFrames}
                  title="Usuń wszystkie kafelki i zacznij od zera"
                >
                  <Trash2 size={13} />
                  <span>Wyczyść (0)</span>
                </button>
              {/if}
              <span class="toolbar-edit-hint">
                Kliknij kafelek, aby go przestawić, obrócić lub zmienić na polaroid
              </span>
            </div>
          {/if}
        {:else if selectedSlotId && selectedPhoto && selectedTransform}
          <div class="slot-controls">
            <div class="control-inline">
              <ZoomIn size={15} />
              <input
                type="range"
                min={1}
                max={3.5}
                step={0.05}
                value={selectedTransform.zoom}
                oninput={(e) =>
                  handleUpdateTransform(selectedSlotId!, {
                    zoom: Number((e.currentTarget as HTMLInputElement).value),
                  })}
                aria-label="Powiększenie zdjęcia"
              />
              <span class="control-inline__val">
                {Math.round(selectedTransform.zoom * 100)}%
              </span>
            </div>

            <div class="toolbar-divider"></div>

            <button
              type="button"
              class="icon-btn"
              onclick={() =>
                handleUpdateTransform(selectedSlotId!, {
                  rotation: (selectedTransform!.rotation + 90) % 360,
                })}
              title="Obróć o 90°"
            >
              <RotateCw size={15} />
            </button>
            <button
              type="button"
              class={['icon-btn', selectedTransform.flipH ? 'icon-btn--active' : ''].join(' ')}
              onclick={() =>
                handleUpdateTransform(selectedSlotId!, {
                  flipH: !selectedTransform!.flipH,
                })}
              title="Odbij w poziomie"
            >
              <FlipHorizontal2 size={15} />
            </button>
            <button
              type="button"
              class={['icon-btn', swapSourceSlotId === selectedSlotId ? 'icon-btn--active' : ''].join(' ')}
              onclick={() =>
                (swapSourceSlotId = swapSourceSlotId === selectedSlotId ? null : selectedSlotId)}
              title="Zamień miejscem z innym zdjęciem"
            >
              <ArrowLeftRight size={15} />
            </button>
            <button
              type="button"
              class="icon-btn"
              onclick={() =>
                handleUpdateTransform(selectedSlotId!, {
                  panX: 0,
                  panY: 0,
                  zoom: 1,
                  rotation: 0,
                  flipH: false,
                })}
              title="Wycentruj i zresetuj kadr"
            >
              <RefreshCw size={15} />
            </button>
            <button
              type="button"
              class="icon-btn"
              onclick={() => openFilePicker(selectedSlotId!)}
              title="Podmień zdjęcie"
            >
              <ImagePlus size={15} />
            </button>
            <button
              type="button"
              class="icon-btn icon-btn--danger"
              onclick={() => handleClearSlot(selectedSlotId!)}
              title="Usuń zdjęcie z tego pola"
            >
              <Trash2 size={15} />
            </button>
          </div>
        {:else if selectedText}
          <div class="slot-controls">
            <span class="toolbar-text-badge">
              <Type size={14} />
              Napis
            </span>
            <input
              type="text"
              class="toolbar-text-input"
              value={selectedText.text}
              oninput={(e) =>
                handleUpdateText(selectedText!.id, {
                  text: (e.currentTarget as HTMLInputElement).value,
                })}
              placeholder="Wpisz tekst..."
            />
            <button
              type="button"
              class="icon-btn"
              onclick={() => {
                rightTab = 'text'
                mobileDrawer = 'options'
              }}
              title="Czcionka, kolor i rozmiar"
            >
              <SlidersHorizontal size={15} />
            </button>
            <button
              type="button"
              class="icon-btn icon-btn--danger"
              onclick={() => handleDeleteText(selectedText!.id)}
              title="Usuń napis"
            >
              <Trash2 size={15} />
            </button>
          </div>
        {:else}
          <div class="toolbar-hint">
            <span>
              {#if swapSourceSlotId}
                Kliknij inne pole, aby zamienić zdjęcia miejscami.
              {:else}
                {filledCount}/{activeTemplate.slots.length} pól · kliknij pole lub przeciągnij zdjęcia
              {/if}
            </span>
            <div class="toolbar-hint__actions">
              <button type="button" class="link-btn" onclick={handleAddText}>
                <Type size={13} />
                Dodaj napis
              </button>
              {#if filledCount > 0}
                <button
                  type="button"
                  class="link-btn link-btn--muted"
                  onclick={handleClearAllSlots}
                >
                  Wyczyść
                </button>
              {/if}
            </div>
          </div>
        {/if}
      </div>

      <CollageEditor
        template={activeTemplate}
        format={activeFormat}
        {style}
        {photos}
        {slotTransforms}
        {texts}
        mode={editorMode}
        {selectedSlotId}
        {selectedTextId}
        {swapSourceSlotId}
        {focusTileRequest}
        onChangeMode={(m) => {
          editorMode = m
          swapSourceSlotId = null
        }}
        onSelectSlot={handleSelectSlot}
        onSelectText={handleSelectText}
        onDeselectAll={handleDeselectAll}
        onRequestUploadForSlot={(slotId) => openFilePicker(slotId)}
        onDropFiles={handleFilesSelected}
        onUpdateTransform={handleUpdateTransform}
        onUpdateSlot={handleUpdateSlot}
        onUpdateText={handleUpdateText}
      />

      <CarouselPreview
        template={activeTemplate}
        format={activeFormat}
        {style}
        {photos}
        {slotTransforms}
        {texts}
        onDownloadTile={handleExportTile}
        onJumpToTile={handleJumpToTile}
      />
    </main>

    <!-- PRAWY PANEL: ZAKŁADKI STYL / NAPISY / EKSPORT -->
    <aside
      class={['sidebar sidebar--right', mobileDrawer === 'options' ? 'sidebar--drawer-open' : ''].join(' ')}
    >
      <div class="drawer-header">
        <span>Opcje i napisy</span>
        <button
          type="button"
          class="icon-btn"
          onclick={() => (mobileDrawer = 'none')}
          aria-label="Zamknij"
        >
          <X size={16} />
        </button>
      </div>

      <div class="right-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={rightTab === 'style'}
          class={rightTab === 'style' ? 'active' : ''}
          onclick={() => (rightTab = 'style')}
        >
          <SlidersHorizontal size={14} />
          <span>Styl</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={rightTab === 'text'}
          class={rightTab === 'text' ? 'active' : ''}
          onclick={() => (rightTab = 'text')}
        >
          <Type size={14} />
          <span>Napisy{texts.length > 0 ? ` (${texts.length})` : ''}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={rightTab === 'export'}
          class={rightTab === 'export' ? 'active' : ''}
          onclick={() => (rightTab = 'export')}
        >
          <Download size={14} />
          <span>Eksport</span>
        </button>
      </div>

      {#if rightTab === 'style'}
        <section class="panel-section">
          <div class="section-head">
            <h2>Rozmiar na Instagrama</h2>
          </div>

          <div class="format-list">
            {#each FORMAT_LIST as fmt (fmt.id)}
              <button
                type="button"
                class={['format-item', fmt.id === formatId ? 'format-item--active' : ''].join(' ')}
                onclick={() => (formatId = fmt.id)}
              >
                <div class="format-item__top">
                  <span class="format-item__label">{fmt.label}</span>
                  <span class="format-item__dim">{fmt.width}×{fmt.height}</span>
                </div>
                <span class="format-item__note">{fmt.note}</span>
              </button>
            {/each}
          </div>
        </section>

        <section class="panel-section">
          <div class="section-head">
            <h2>Wygląd kolażu</h2>
          </div>

          <div class="field-group">
            <span class="field-label">Kolor tła</span>
            <div class="swatches">
              {#each BG_SWATCHES as s (s.color)}
                <button
                  type="button"
                  title={s.label}
                  aria-label={s.label}
                  class={['swatch', style.background.toLowerCase() === s.color.toLowerCase() ? 'swatch--active' : ''].join(' ')}
                  style="background-color: {s.color};"
                  onclick={() => (style = { ...style, background: s.color })}
                ></button>
              {/each}
              <label class="swatch swatch--picker" title="Własny kolor">
                <input
                  type="color"
                  value={style.background}
                  oninput={(e) =>
                    (style = { ...style, background: (e.currentTarget as HTMLInputElement).value })}
                />
              </label>
            </div>
          </div>

          <div class="field-group">
            <div class="field-label-row">
              <label for="slider-margin" class="field-label">Margines zewnętrzny</label>
              <span class="field-value">{style.margin} px</span>
            </div>
            <input id="slider-margin" type="range" min={0} max={80} step={2} bind:value={style.margin} />
          </div>

          <div class="field-group">
            <div class="field-label-row">
              <label for="slider-gap" class="field-label">Odstęp między zdjęciami</label>
              <span class="field-value">{style.gap} px</span>
            </div>
            <input id="slider-gap" type="range" min={0} max={60} step={2} bind:value={style.gap} />
          </div>

          <div class="field-group">
            <div class="field-label-row">
              <label for="slider-radius" class="field-label">Zaokrąglenie rogów</label>
              <span class="field-value">{style.radius} px</span>
            </div>
            <input id="slider-radius" type="range" min={0} max={64} step={2} bind:value={style.radius} />
          </div>

          {#if activeTemplate.tilesX > 1}
            <label class="toggle-row">
              <input type="checkbox" bind:checked={style.showSeams} />
              <span>Pokaż linie podziału kafelków</span>
            </label>
          {/if}
        </section>
      {:else if rightTab === 'text'}
        <section class="panel-section">
          <button type="button" class="btn btn--primary btn--full btn--sm" onclick={handleAddText}>
            <Plus size={15} />
            <span>Dodaj nowy napis</span>
          </button>

          {#if texts.length > 0}
            <div class="text-list">
              {#each texts as item (item.id)}
                <div class={['text-list-item', selectedTextId === item.id ? 'text-list-item--active' : ''].join(' ')}>
                  <button
                    type="button"
                    class="text-list-item__select"
                    onclick={() => (selectedTextId = item.id)}
                    style="font-family: {item.fontFamily};"
                  >
                    {item.text || '(pusty napis)'}
                  </button>
                  <button
                    type="button"
                    class="icon-btn icon-btn--xs icon-btn--danger"
                    onclick={() => handleDeleteText(item.id)}
                    aria-label="Usuń napis"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              {/each}
            </div>
          {:else}
            <p class="empty-hint">
              Kliknij „Dodaj nowy napis” lub wybierz gotowy szablon z zakładki <strong>Z napisem</strong>.
            </p>
          {/if}
        </section>

        {#if selectedText}
          <section class="panel-section">
            <div class="section-head">
              <h2>Edytuj napis</h2>
            </div>

            <div class="field-group">
              <label for="text-content-area" class="field-label">Treść</label>
              <textarea
                id="text-content-area"
                rows={2}
                class="textarea-input"
                value={selectedText.text}
                oninput={(e) =>
                  handleUpdateText(selectedText!.id, {
                    text: (e.currentTarget as HTMLTextAreaElement).value,
                  })}
              ></textarea>
            </div>

            <div class="field-group">
              <span class="field-label">Czcionka</span>
              <div class="font-grid">
                {#each FONT_OPTIONS as font (font.id)}
                  <button
                    type="button"
                    class={['font-card', selectedText.fontFamily === font.family ? 'font-card--active' : ''].join(' ')}
                    onclick={() => handleUpdateText(selectedText!.id, { fontFamily: font.family })}
                  >
                    <span class="font-card__sample" style="font-family: {font.family};">
                      {font.sample}
                    </span>
                    <span class="font-card__name">{font.label}</span>
                  </button>
                {/each}
              </div>
            </div>

            <div class="field-group">
              <div class="field-label-row">
                <label for="slider-font-size" class="field-label">Rozmiar</label>
                <span class="field-value">{selectedText.fontSize} px</span>
              </div>
              <input
                id="slider-font-size"
                type="range"
                min={24}
                max={200}
                step={2}
                value={selectedText.fontSize}
                oninput={(e) =>
                  handleUpdateText(selectedText!.id, {
                    fontSize: Number((e.currentTarget as HTMLInputElement).value),
                  })}
              />
            </div>

            <div class="field-group">
              <div class="field-label-row">
                <label for="slider-text-rot" class="field-label">Obrót</label>
                <span class="field-value">{selectedText.rotation}°</span>
              </div>
              <input
                id="slider-text-rot"
                type="range"
                min={-30}
                max={30}
                step={0.5}
                value={selectedText.rotation}
                oninput={(e) =>
                  handleUpdateText(selectedText!.id, {
                    rotation: Number((e.currentTarget as HTMLInputElement).value),
                  })}
              />
            </div>

            <div class="field-group">
              <span class="field-label">Kolor napisu</span>
              <div class="swatches">
                {#each TEXT_COLOR_SWATCHES as col (col)}
                  <button
                    type="button"
                    class={['swatch', selectedText.color.toLowerCase() === col.toLowerCase() ? 'swatch--active' : ''].join(' ')}
                    style="background-color: {col};"
                    aria-label="Kolor {col}"
                    onclick={() => handleUpdateText(selectedText!.id, { color: col })}
                  ></button>
                {/each}
                <label class="swatch swatch--picker" title="Własny kolor">
                  <input
                    type="color"
                    value={selectedText.color}
                    oninput={(e) =>
                      handleUpdateText(selectedText!.id, {
                        color: (e.currentTarget as HTMLInputElement).value,
                      })}
                  />
                </label>
              </div>
            </div>

            <div class="field-group">
              <span class="field-label">Wyrównanie</span>
              <div class="segmented segmented--3">
                <button
                  type="button"
                  class={selectedText.align === 'left' ? 'active' : ''}
                  onclick={() => handleUpdateText(selectedText!.id, { align: 'left' })}
                  aria-label="Do lewej"
                >
                  <AlignLeft size={14} />
                </button>
                <button
                  type="button"
                  class={selectedText.align === 'center' ? 'active' : ''}
                  onclick={() => handleUpdateText(selectedText!.id, { align: 'center' })}
                  aria-label="Wyśrodkuj"
                >
                  <AlignCenter size={14} />
                </button>
                <button
                  type="button"
                  class={selectedText.align === 'right' ? 'active' : ''}
                  onclick={() => handleUpdateText(selectedText!.id, { align: 'right' })}
                  aria-label="Do prawej"
                >
                  <AlignRight size={14} />
                </button>
              </div>
            </div>

            <div class="field-group">
              <span class="field-label">Tło pod napisem</span>
              <div class="segmented segmented--4">
                {#each TEXT_BG_PRESETS as preset (preset.label)}
                  <button
                    type="button"
                    class={(selectedText.bgColor ?? '') === preset.value ? 'active' : ''}
                    onclick={() =>
                      handleUpdateText(selectedText!.id, {
                        bgColor: preset.value || undefined,
                      })}
                  >
                    {preset.label}
                  </button>
                {/each}
              </div>
            </div>
          </section>
        {/if}
      {:else}
        <section class="panel-section">
          <div class="section-head">
            <h2>Eksport pliku</h2>
          </div>

          <div class="field-group">
            <span class="field-label">Format pliku</span>
            <div class="segmented">
              <button
                type="button"
                class={style.outputFormat === 'png' ? 'active' : ''}
                onclick={() => (style = { ...style, outputFormat: 'png' })}
              >
                PNG (bezstratny)
              </button>
              <button
                type="button"
                class={style.outputFormat === 'jpeg' ? 'active' : ''}
                onclick={() => (style = { ...style, outputFormat: 'jpeg' })}
              >
                JPG (mniejszy)
              </button>
            </div>
          </div>

          {#if style.outputFormat === 'jpeg'}
            <div class="field-group">
              <div class="field-label-row">
                <label for="slider-quality" class="field-label">Jakość JPG</label>
                <span class="field-value">{Math.round(style.jpegQuality * 100)}%</span>
              </div>
              <input
                id="slider-quality"
                type="range"
                min={0.7}
                max={1}
                step={0.02}
                bind:value={style.jpegQuality}
              />
            </div>
          {/if}

          <div class="field-group">
            <span class="field-label">Rozdzielczość</span>
            <div class="segmented">
              <button
                type="button"
                class={style.exportScale === 1 ? 'active' : ''}
                onclick={() => (style = { ...style, exportScale: 1 })}
              >
                1× (1080 px IG)
              </button>
              <button
                type="button"
                class={style.exportScale === 2 ? 'active' : ''}
                onclick={() => (style = { ...style, exportScale: 2 })}
              >
                2× (2160 px HD)
              </button>
            </div>
          </div>

          <div class="export-buttons">
            {#if activeTemplate.tilesX > 1}
              <button
                type="button"
                class="btn btn--primary btn--full"
                onclick={handleExportZip}
                disabled={isExporting}
              >
                <FolderArchive size={16} />
                <span>
                  {#if isExporting}
                    Pakowanie {exportProgress ?? '…'}
                  {:else}
                    Pobierz {activeTemplate.tilesX} kafelków (ZIP)
                  {/if}
                </span>
              </button>
              <button
                type="button"
                class="btn btn--secondary btn--full"
                onclick={handleExportFull}
                disabled={isExporting}
              >
                <Download size={16} />
                <span>Pobierz całość</span>
              </button>
            {:else}
              <button
                type="button"
                class="btn btn--primary btn--full"
                onclick={handleExportFull}
                disabled={isExporting}
              >
                <Download size={16} />
                <span>Pobierz gotowy kolaż</span>
              </button>
            {/if}
          </div>

          <div class="privacy-note">
            <ShieldCheck size={15} />
            <span>
              Każdy kafelek renderuje się osobno w przeglądarce — nawet seria 20 slajdów działa szybko i bez wysyłania zdjęć na serwer.
            </span>
          </div>
        </section>
      {/if}
    </aside>
  </div>

  {#if toast}
    <div class="toast" role="status" aria-live="polite">
      {toast}
    </div>
  {/if}
</div>
