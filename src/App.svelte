<script lang="ts">
  import { onDestroy } from 'svelte'
  import {
    ArrowLeftRight,
    Download,
    FlipHorizontal2,
    FolderArchive,
    ImagePlus,
    Layers,
    RefreshCw,
    RotateCw,
    ShieldCheck,
    Sparkles,
    Trash2,
    Upload,
    X,
    ZoomIn,
  } from '@lucide/svelte'
  import CarouselPreview from './components/CarouselPreview.svelte'
  import CollageEditor from './components/CollageEditor.svelte'
  import TemplateThumb from './components/TemplateThumb.svelte'
  import { FORMAT_LIST, INSTAGRAM_FORMATS } from './data/formats'
  import { COLLAGE_TEMPLATES } from './data/templates'
  import type {
    CanvasStyle,
    CollageTemplate,
    FormatId,
    PhotoAsset,
    SlotTransform,
    TemplateCategory,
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
    { color: '#EFEAE2', label: 'Piaskowy' },
    { color: '#E8DFD7', label: 'Beżowy' },
    { color: '#F6E8E4', label: 'Pudrowy róż' },
    { color: '#DDE4DF', label: 'Szałwiowy' },
    { color: '#262320', label: 'Grafit' },
    { color: '#000000', label: 'Czarny' },
  ]

  const CATEGORIES: { id: TemplateCategory; label: string }[] = [
    { id: 'all', label: 'Wszystkie' },
    { id: 'carousel', label: 'Karuzela IG' },
    { id: 'single', label: 'Pojedyncze' },
    { id: 'editorial', label: 'Magazyn' },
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
  let templateId = $state('carousel-3-story')
  let formatId = $state<FormatId>('ig-4-5')
  let photos = $state<Record<string, PhotoAsset>>({})
  let photoOrder = $state<string[]>([])
  let slotTransforms = $state<Record<string, SlotTransform>>({})
  let selectedSlotId = $state<string | null>(null)
  let swapSourceSlotId = $state<string | null>(null)
  let isExporting = $state(false)
  let toast = $state<string | null>(null)

  let style = $state<CanvasStyle>({
    background: '#FAF7F2',
    margin: 0,
    gap: 18,
    radius: 10,
    showSeams: true,
    outputFormat: 'png',
    jpegQuality: 0.92,
    exportScale: 1,
  })

  let fileInputEl: HTMLInputElement | undefined = $state()
  let pendingTargetSlotId: string | null = null
  let toastTimer: number | undefined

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

  const activeTemplate = $derived(
    COLLAGE_TEMPLATES.find((t) => t.id === templateId) ?? COLLAGE_TEMPLATES[0],
  )
  const activeFormat = $derived(INSTAGRAM_FORMATS[formatId])
  const filteredTemplates = $derived(
    category === 'all'
      ? COLLAGE_TEMPLATES
      : COLLAGE_TEMPLATES.filter((t) => t.category === category),
  )
  const filledCount = $derived(
    activeTemplate.slots.filter((s) => Boolean(slotTransforms[s.id] && photos[slotTransforms[s.id].photoId])).length,
  )
  const selectedTransform = $derived(selectedSlotId ? slotTransforms[selectedSlotId] : undefined)
  const selectedPhoto = $derived(selectedTransform ? photos[selectedTransform.photoId] : undefined)
  const finalWidth = $derived(activeFormat.width * activeTemplate.tilesX * style.exportScale)
  const finalHeight = $derived(activeFormat.height * style.exportScale)

  function handleSelectTemplate(nextTemplate: CollageTemplate) {
    templateId = nextTemplate.id
    formatId = nextTemplate.defaultFormatId
    selectedSlotId = null
    swapSourceSlotId = null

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

  async function handleExportFull() {
    isExporting = true
    try {
      await exportFullCollage(activeTemplate, activeFormat, style, slotTransforms, photos)
      showToast('Pobrano gotowy plik!')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Błąd podczas eksportu.')
    } finally {
      isExporting = false
    }
  }

  async function handleExportZip() {
    isExporting = true
    try {
      await exportTilesAsZip(activeTemplate, activeFormat, style, slotTransforms, photos)
      showToast(`Pobrano paczkę ZIP (${activeTemplate.tilesX} kafelków)!`)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Błąd podczas tworzenia ZIP.')
    } finally {
      isExporting = false
    }
  }

  async function handleExportTile(tileIndex: number) {
    isExporting = true
    try {
      await exportSingleTile(activeTemplate, activeFormat, style, slotTransforms, photos, tileIndex)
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
      <div>
        <h1 class="brand-title">Kolażownia</h1>
        <p class="brand-subtitle">
          {activeTemplate.name} ·
          {#if activeTemplate.tilesX > 1}
            {activeTemplate.tilesX} kafelki ({finalWidth}×{finalHeight} px)
          {:else}
            {finalWidth}×{finalHeight} px
          {/if}
        </p>
      </div>
    </div>

    <div class="topbar__actions">
      <button type="button" class="btn btn--secondary" onclick={() => openFilePicker()}>
        <Upload size={16} />
        <span>Dodaj zdjęcia</span>
      </button>

      {#if activeTemplate.tilesX > 1}
        <button
          type="button"
          class="btn btn--primary"
          onclick={handleExportZip}
          disabled={isExporting}
        >
          <FolderArchive size={16} />
          <span>{isExporting ? 'Generowanie…' : `Pobierz kafelki (${activeTemplate.tilesX} ZIP)`}</span>
        </button>
      {:else}
        <button
          type="button"
          class="btn btn--primary"
          onclick={handleExportFull}
          disabled={isExporting}
        >
          <Download size={16} />
          <span>{isExporting ? 'Generowanie…' : `Pobierz ${style.outputFormat.toUpperCase()}`}</span>
        </button>
      {/if}
    </div>
  </header>

  <!-- GŁÓWNY UKŁAD -->
  <div class="workspace">
    <!-- LEWY PANEL: SZABLONY I ZDJĘCIA -->
    <aside class="sidebar sidebar--left">
      <section class="panel-section">
        <div class="section-head">
          <h2>Szablon kolażu</h2>
          <span class="badge-soft">{filteredTemplates.length}</span>
        </div>

        <div class="category-tabs" role="tablist" aria-label="Kategorie szablonów">
          {#each CATEGORIES as cat (cat.id)}
            <button
              type="button"
              role="tab"
              aria-selected={category === cat.id}
              class="tab-pill"
              class:tab-pill--active={category === cat.id}
              onclick={() => (category = cat.id)}
            >
              {cat.label}
            </button>
          {/each}
        </div>

        <div class="template-grid">
          {#each filteredTemplates as tpl (tpl.id)}
            {@const isActive = tpl.id === activeTemplate.id}
            <button
              type="button"
              class="template-card"
              class:template-card--active={isActive}
              onclick={() => handleSelectTemplate(tpl)}
              title={tpl.description}
            >
              <TemplateThumb template={tpl} active={isActive} />
              <div class="template-card__meta">
                <span class="template-card__name">{tpl.name}</span>
                <span class="template-card__info">
                  {tpl.slots.length} {tpl.slots.length === 1 ? 'zdjęcie' : tpl.slots.length < 5 ? 'zdjęcia' : 'zdjęć'}{tpl.tilesX > 1 ? ` · ${tpl.tilesX} slajdy` : ''}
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
              {@const asset = photos[id]}
              {#if asset}
                <div class="photo-tray__item">
                  <button
                    type="button"
                    class="photo-tray__thumb"
                    onclick={() => handlePlacePhotoFromTray(id)}
                    title="Kliknij, aby wstawić do wybranego lub pustego pola"
                  >
                    <img src={asset.url} alt={asset.name} />
                  </button>
                  <button
                    type="button"
                    class="photo-tray__remove"
                    onclick={() => handleRemoveUploadedPhoto(id)}
                    aria-label="Usuń {asset.name}"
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
        {#if selectedSlotId && selectedPhoto && selectedTransform}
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
              class="icon-btn"
              class:icon-btn--active={selectedTransform.flipH}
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
              class="icon-btn"
              class:icon-btn--active={swapSourceSlotId === selectedSlotId}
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
        {:else}
          <div class="toolbar-hint">
            <span>
              {#if swapSourceSlotId}
                Kliknij inne pole, aby zamienić zdjęcia miejscami.
              {:else}
                Wypełniono {filledCount} z {activeTemplate.slots.length} pól · kliknij pole lub przeciągnij zdjęcia, aby zacząć.
              {/if}
            </span>
            {#if filledCount > 0}
              <button
                type="button"
                class="link-btn link-btn--muted"
                onclick={handleClearAllSlots}
              >
                Wyczyść układ
              </button>
            {/if}
          </div>
        {/if}
      </div>

      <CollageEditor
        template={activeTemplate}
        format={activeFormat}
        {style}
        {photos}
        {slotTransforms}
        {selectedSlotId}
        {swapSourceSlotId}
        onSelectSlot={handleSelectSlot}
        onRequestUploadForSlot={(slotId) => openFilePicker(slotId)}
        onDropFiles={handleFilesSelected}
        onUpdateTransform={handleUpdateTransform}
      />

      <CarouselPreview
        template={activeTemplate}
        format={activeFormat}
        {style}
        {photos}
        {slotTransforms}
        onDownloadTile={handleExportTile}
      />
    </main>

    <!-- PRAWY PANEL: FORMAT, STYL, EKSPORT -->
    <aside class="sidebar sidebar--right">
      <section class="panel-section">
        <div class="section-head">
          <h2>Rozmiar na Instagrama</h2>
        </div>

        <div class="format-list">
          {#each FORMAT_LIST as fmt (fmt.id)}
            <button
              type="button"
              class="format-item"
              class:format-item--active={fmt.id === formatId}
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
                class="swatch"
                class:swatch--active={style.background.toLowerCase() === s.color.toLowerCase()}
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
          <input
            id="slider-margin"
            type="range"
            min={0}
            max={80}
            step={2}
            bind:value={style.margin}
          />
        </div>

        <div class="field-group">
          <div class="field-label-row">
            <label for="slider-gap" class="field-label">Odstęp między zdjęciami</label>
            <span class="field-value">{style.gap} px</span>
          </div>
          <input
            id="slider-gap"
            type="range"
            min={0}
            max={60}
            step={2}
            bind:value={style.gap}
          />
        </div>

        <div class="field-group">
          <div class="field-label-row">
            <label for="slider-radius" class="field-label">Zaokrąglenie rogów</label>
            <span class="field-value">{style.radius} px</span>
          </div>
          <input
            id="slider-radius"
            type="range"
            min={0}
            max={64}
            step={2}
            bind:value={style.radius}
          />
        </div>

        {#if activeTemplate.tilesX > 1}
          <label class="toggle-row">
            <input type="checkbox" bind:checked={style.showSeams} />
            <span>Pokaż linie podziału kafelków</span>
          </label>
        {/if}
      </section>

      <section class="panel-section">
        <div class="section-head">
          <h2>Eksport pliku</h2>
        </div>

        <div class="field-group">
          <span class="field-label">Format pliku</span>
          <div class="segmented">
            <button
              type="button"
              class:active={style.outputFormat === 'png'}
              onclick={() => (style = { ...style, outputFormat: 'png' })}
            >
              PNG (bezstratny)
            </button>
            <button
              type="button"
              class:active={style.outputFormat === 'jpeg'}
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
              class:active={style.exportScale === 1}
              onclick={() => (style = { ...style, exportScale: 1 })}
            >
              1× (1080 px IG)
            </button>
            <button
              type="button"
              class:active={style.exportScale === 2}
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
              <span>Pobierz {activeTemplate.tilesX} kafelków (ZIP)</span>
            </button>
            <button
              type="button"
              class="btn btn--secondary btn--full"
              onclick={handleExportFull}
              disabled={isExporting}
            >
              <Download size={16} />
              <span>Pobierz całość ({finalWidth}×{finalHeight})</span>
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
            Wszystko dzieje się w przeglądarce — Twoje zdjęcia nie są wysyłane na żaden serwer.
          </span>
        </div>
      </section>
    </aside>
  </div>

  {#if toast}
    <div class="toast" role="status" aria-live="polite">
      {toast}
    </div>
  {/if}
</div>
