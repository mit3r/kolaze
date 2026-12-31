import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
} from 'lucide-react'
import { CarouselPreview } from './components/CarouselPreview'
import { CollageEditor } from './components/CollageEditor'
import { TemplateThumb } from './components/TemplateThumb'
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

export function App() {
  const [category, setCategory] = useState<TemplateCategory>('all')
  const [templateId, setTemplateId] = useState<string>('carousel-3-story')
  const [formatId, setFormatId] = useState<FormatId>('ig-4-5')
  const [photos, setPhotos] = useState<Record<string, PhotoAsset>>({})
  const [photoOrder, setPhotoOrder] = useState<string[]>([])
  const [slotTransforms, setSlotTransforms] = useState<Record<string, SlotTransform>>({})
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null)
  const [swapSourceSlotId, setSwapSourceSlotId] = useState<string | null>(null)
  const [isExporting, setIsExporting] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const [style, setStyle] = useState<CanvasStyle>({
    background: '#FAF7F2',
    margin: 0,
    gap: 18,
    radius: 10,
    showSeams: true,
    outputFormat: 'png',
    jpegQuality: 0.92,
    exportScale: 1,
  })

  const fileInputRef = useRef<HTMLInputElement>(null)
  const pendingTargetSlotRef = useRef<string | null>(null)
  const photosRef = useRef<Record<string, PhotoAsset>>(photos)
  photosRef.current = photos

  // Sprzątanie ObjectURL przy zamykaniu aplikacji
  useEffect(() => {
    return () => {
      Object.values(photosRef.current).forEach((p) => URL.revokeObjectURL(p.url))
    }
  }, [])

  const showToast = useCallback((message: string) => {
    setToast(message)
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev))
    }, 2800)
  }, [])

  const activeTemplate: CollageTemplate = useMemo(
    () => COLLAGE_TEMPLATES.find((t) => t.id === templateId) ?? COLLAGE_TEMPLATES[0],
    [templateId],
  )

  const activeFormat = INSTAGRAM_FORMATS[formatId]

  const filteredTemplates = useMemo(() => {
    if (category === 'all') return COLLAGE_TEMPLATES
    return COLLAGE_TEMPLATES.filter((t) => t.category === category)
  }, [category])

  const filledCount = useMemo(
    () => activeTemplate.slots.filter((s) => Boolean(slotTransforms[s.id] && photos[slotTransforms[s.id].photoId])).length,
    [activeTemplate.slots, photos, slotTransforms],
  )

  const selectedTransform = selectedSlotId ? slotTransforms[selectedSlotId] : undefined
  const selectedPhoto = selectedTransform ? photos[selectedTransform.photoId] : undefined

  // Zmiana szablonu z zachowaniem już wgranych zdjęć (kolejno do nowych slotów)
  const handleSelectTemplate = useCallback(
    (nextTemplate: CollageTemplate) => {
      setTemplateId(nextTemplate.id)
      setFormatId(nextTemplate.defaultFormatId)
      setSelectedSlotId(null)
      setSwapSourceSlotId(null)

      if (nextTemplate.defaults) {
        setStyle((prev) => ({
          ...prev,
          background: nextTemplate.defaults?.background ?? prev.background,
          margin: nextTemplate.defaults?.margin ?? prev.margin,
          gap: nextTemplate.defaults?.gap ?? prev.gap,
          radius: nextTemplate.defaults?.radius ?? prev.radius,
        }))
      }

      // Przepisz dotychczasowe zdjęcia do slotów nowego szablonu w kolejności
      setSlotTransforms((prev) => {
        const previousPhotoIds = Object.values(prev)
          .map((t) => t.photoId)
          .filter((id) => Boolean(photosRef.current[id]))
        const uniqueIds = Array.from(new Set([...previousPhotoIds, ...photoOrder]))

        const next: Record<string, SlotTransform> = {}
        nextTemplate.slots.forEach((slot, idx) => {
          const photoId = uniqueIds[idx]
          if (photoId && photosRef.current[photoId]) {
            next[slot.id] = createDefaultTransform(photoId)
          }
        })
        return next
      })
    },
    [photoOrder],
  )

  // Wgrywanie i automatyczne rozmieszczanie zdjęć
  const handleFilesSelected = useCallback(
    async (files: File[], targetSlotId?: string) => {
      const imageFiles = files.filter(isImageFile)
      if (imageFiles.length === 0) {
        showToast('Wybierz pliki graficzne (JPG, PNG, WebP).')
        return
      }

      try {
        const loaded = await Promise.all(imageFiles.map(loadImageFile))

        setPhotos((prev) => {
          const next = { ...prev }
          loaded.forEach((asset) => {
            next[asset.id] = asset
          })
          return next
        })

        setPhotoOrder((prev) => [...prev, ...loaded.map((a) => a.id)])

        setSlotTransforms((prev) => {
          const next = { ...prev }
          let remaining = [...loaded]

          // Jeśli wskazano konkretny slot (kliknięcie / drop na kafelek)
          if (targetSlotId && remaining.length > 0) {
            const first = remaining.shift()!
            next[targetSlotId] = createDefaultTransform(first.id)
            setSelectedSlotId(targetSlotId)
          }

          // Resztę zdjęć automatycznie włóż do kolejnych pustych slotów
          if (remaining.length > 0) {
            const emptySlots = activeTemplate.slots.filter(
              (s) => s.id !== targetSlotId && (!next[s.id] || !photosRef.current[next[s.id].photoId]),
            )
            emptySlots.forEach((slot) => {
              const asset = remaining.shift()
              if (asset) {
                next[slot.id] = createDefaultTransform(asset.id)
              }
            })
          }

          return next
        })

        showToast(
          loaded.length === 1
            ? 'Dodano 1 zdjęcie'
            : `Dodano ${loaded.length} zdjęć`,
        )
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Błąd wczytywania zdjęcia.')
      }
    },
    [activeTemplate.slots, showToast],
  )

  const openFilePicker = useCallback((targetSlotId?: string) => {
    pendingTargetSlotRef.current = targetSlotId ?? null
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
      fileInputRef.current.click()
    }
  }, [])

  const handleSelectSlot = useCallback(
    (slotId: string) => {
      if (swapSourceSlotId && swapSourceSlotId !== slotId) {
        setSlotTransforms((prev) => {
          const next = { ...prev }
          const a = next[swapSourceSlotId]
          const b = next[slotId]
          if (a) next[slotId] = { ...a }
          else delete next[slotId]
          if (b) next[swapSourceSlotId] = { ...b }
          else delete next[swapSourceSlotId]
          return next
        })
        setSwapSourceSlotId(null)
        setSelectedSlotId(slotId)
        showToast('Zamieniono zdjęcia miejscami')
        return
      }
      setSelectedSlotId(slotId)
    },
    [showToast, swapSourceSlotId],
  )

  const handleUpdateTransform = useCallback(
    (slotId: string, partial: Partial<SlotTransform>) => {
      setSlotTransforms((prev) => {
        const current = prev[slotId]
        if (!current) return prev
        return {
          ...prev,
          [slotId]: { ...current, ...partial },
        }
      })
    },
    [],
  )

  const handlePlacePhotoFromTray = useCallback(
    (photoId: string) => {
      let target = selectedSlotId
      if (!target) {
        const empty = activeTemplate.slots.find((s) => !slotTransforms[s.id])
        target = empty ? empty.id : activeTemplate.slots[0]?.id ?? null
      }
      if (!target) return
      setSlotTransforms((prev) => ({
        ...prev,
        [target!]: createDefaultTransform(photoId),
      }))
      setSelectedSlotId(target)
      setSwapSourceSlotId(null)
    },
    [activeTemplate.slots, selectedSlotId, slotTransforms],
  )

  const handleAutoFill = useCallback(() => {
    if (photoOrder.length === 0) {
      openFilePicker()
      return
    }
    setSlotTransforms(() => {
      const next: Record<string, SlotTransform> = {}
      activeTemplate.slots.forEach((slot, idx) => {
        const id = photoOrder[idx % photoOrder.length]
        if (id && photos[id]) {
          next[slot.id] = createDefaultTransform(id)
        }
      })
      return next
    })
    showToast('Uzupełniono kolaż zdjęciami')
  }, [activeTemplate.slots, openFilePicker, photoOrder, photos, showToast])

  const handleClearSlot = useCallback((slotId: string) => {
    setSlotTransforms((prev) => {
      const next = { ...prev }
      delete next[slotId]
      return next
    })
    setSwapSourceSlotId(null)
  }, [])

  const handleClearAllSlots = useCallback(() => {
    setSlotTransforms({})
    setSelectedSlotId(null)
    setSwapSourceSlotId(null)
    showToast('Wyczyszczono układ')
  }, [showToast])

  const handleRemoveUploadedPhoto = useCallback((photoId: string) => {
    const asset = photosRef.current[photoId]
    if (asset) URL.revokeObjectURL(asset.url)

    setPhotos((prev) => {
      const next = { ...prev }
      delete next[photoId]
      return next
    })
    setPhotoOrder((prev) => prev.filter((id) => id !== photoId))
    setSlotTransforms((prev) => {
      const next = { ...prev }
      Object.entries(next).forEach(([slotId, t]) => {
        if (t.photoId === photoId) delete next[slotId]
      })
      return next
    })
  }, [])

  const handleExportFull = async () => {
    setIsExporting(true)
    try {
      await exportFullCollage(activeTemplate, activeFormat, style, slotTransforms, photos)
      showToast('Pobrano gotowy plik!')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Błąd podczas eksportu.')
    } finally {
      setIsExporting(false)
    }
  }

  const handleExportZip = async () => {
    setIsExporting(true)
    try {
      await exportTilesAsZip(activeTemplate, activeFormat, style, slotTransforms, photos)
      showToast(`Pobrano paczkę ZIP (${activeTemplate.tilesX} kafelków)!`)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Błąd podczas tworzenia ZIP.')
    } finally {
      setIsExporting(false)
    }
  }

  const handleExportTile = async (tileIndex: number) => {
    setIsExporting(true)
    try {
      await exportSingleTile(activeTemplate, activeFormat, style, slotTransforms, photos, tileIndex)
      showToast(`Pobrano kafelek ${tileIndex + 1}`)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Błąd podczas eksportu.')
    } finally {
      setIsExporting(false)
    }
  }

  const finalWidth = activeFormat.width * activeTemplate.tilesX * style.exportScale
  const finalHeight = activeFormat.height * style.exportScale

  return (
    <div className="app-shell">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          const files = e.target.files ? Array.from(e.target.files) : []
          if (files.length > 0) {
            handleFilesSelected(files, pendingTargetSlotRef.current ?? undefined)
          }
          pendingTargetSlotRef.current = null
        }}
      />

      {/* NAGŁÓWEK */}
      <header className="topbar">
        <div className="topbar__brand">
          <div className="brand-mark" aria-hidden="true">
            <Layers size={18} />
          </div>
          <div>
            <h1 className="brand-title">Kolażownia</h1>
            <p className="brand-subtitle">
              {activeTemplate.name} ·{' '}
              {activeTemplate.tilesX > 1
                ? `${activeTemplate.tilesX} kafelki (${finalWidth}×${finalHeight} px)`
                : `${finalWidth}×${finalHeight} px`}
            </p>
          </div>
        </div>

        <div className="topbar__actions">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => openFilePicker()}
          >
            <Upload size={16} />
            <span>Dodaj zdjęcia</span>
          </button>

          {activeTemplate.tilesX > 1 ? (
            <button
              type="button"
              className="btn btn--primary"
              onClick={handleExportZip}
              disabled={isExporting}
            >
              <FolderArchive size={16} />
              <span>{isExporting ? 'Generowanie…' : `Pobierz kafelki (${activeTemplate.tilesX} ZIP)`}</span>
            </button>
          ) : (
            <button
              type="button"
              className="btn btn--primary"
              onClick={handleExportFull}
              disabled={isExporting}
            >
              <Download size={16} />
              <span>{isExporting ? 'Generowanie…' : `Pobierz ${style.outputFormat.toUpperCase()}`}</span>
            </button>
          )}
        </div>
      </header>

      {/* GŁÓWNY UKŁAD */}
      <div className="workspace">
        {/* LEWY PANEL: SZABLONY I ZDJĘCIA */}
        <aside className="sidebar sidebar--left">
          <section className="panel-section">
            <div className="section-head">
              <h2>Szablon kolażu</h2>
              <span className="badge-soft">{filteredTemplates.length}</span>
            </div>

            <div className="category-tabs" role="tablist" aria-label="Kategorie szablonów">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={category === cat.id}
                  className={`tab-pill ${category === cat.id ? 'tab-pill--active' : ''}`}
                  onClick={() => setCategory(cat.id)}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="template-grid">
              {filteredTemplates.map((tpl) => {
                const isActive = tpl.id === activeTemplate.id
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    className={`template-card ${isActive ? 'template-card--active' : ''}`}
                    onClick={() => handleSelectTemplate(tpl)}
                    title={tpl.description}
                  >
                    <TemplateThumb template={tpl} active={isActive} />
                    <div className="template-card__meta">
                      <span className="template-card__name">{tpl.name}</span>
                      <span className="template-card__info">
                        {tpl.slots.length} {tpl.slots.length === 1 ? 'zdjęcie' : tpl.slots.length < 5 ? 'zdjęcia' : 'zdjęć'}
                        {tpl.tilesX > 1 ? ` · ${tpl.tilesX} slajdy` : ''}
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          </section>

          <section className="panel-section panel-section--photos">
            <div className="section-head">
              <h2>Twoje zdjęcia</h2>
              <div className="section-head__actions">
                {photoOrder.length > 0 && (
                  <button
                    type="button"
                    className="link-btn"
                    onClick={handleAutoFill}
                    title="Automatycznie wypełnij wszystkie pola"
                  >
                    <Sparkles size={13} />
                    Auto
                  </button>
                )}
              </div>
            </div>

            <button
              type="button"
              className="upload-dropzone"
              onClick={() => openFilePicker()}
            >
              <ImagePlus size={18} />
              <span>Wybierz lub upuść zdjęcia</span>
            </button>

            {photoOrder.length > 0 && (
              <div className="photo-tray">
                {photoOrder.map((id) => {
                  const asset = photos[id]
                  if (!asset) return null
                  return (
                    <div key={id} className="photo-tray__item">
                      <button
                        type="button"
                        className="photo-tray__thumb"
                        onClick={() => handlePlacePhotoFromTray(id)}
                        title="Kliknij, aby wstawić do wybranego lub pustego pola"
                      >
                        <img src={asset.url} alt={asset.name} />
                      </button>
                      <button
                        type="button"
                        className="photo-tray__remove"
                        onClick={() => handleRemoveUploadedPhoto(id)}
                        aria-label={`Usuń ${asset.name}`}
                      >
                        <X size={11} />
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        </aside>

        {/* ŚRODEK: EDYTOR KOLAŻU */}
        <main className="editor-area">
          {/* Pasek statusu i narzędzi wybranego zdjęcia */}
          <div className="editor-toolbar">
            {selectedSlotId && selectedPhoto && selectedTransform ? (
              <div className="slot-controls">
                <div className="control-inline">
                  <ZoomIn size={15} />
                  <input
                    type="range"
                    min={1}
                    max={3.5}
                    step={0.05}
                    value={selectedTransform.zoom}
                    onChange={(e) =>
                      handleUpdateTransform(selectedSlotId, {
                        zoom: Number(e.target.value),
                      })
                    }
                    aria-label="Powiększenie zdjęcia"
                  />
                  <span className="control-inline__val">
                    {Math.round(selectedTransform.zoom * 100)}%
                  </span>
                </div>

                <div className="toolbar-divider" />

                <button
                  type="button"
                  className="icon-btn"
                  onClick={() =>
                    handleUpdateTransform(selectedSlotId, {
                      rotation: (selectedTransform.rotation + 90) % 360,
                    })
                  }
                  title="Obróć o 90°"
                >
                  <RotateCw size={15} />
                </button>
                <button
                  type="button"
                  className={`icon-btn ${selectedTransform.flipH ? 'icon-btn--active' : ''}`}
                  onClick={() =>
                    handleUpdateTransform(selectedSlotId, {
                      flipH: !selectedTransform.flipH,
                    })
                  }
                  title="Odbij w poziomie"
                >
                  <FlipHorizontal2 size={15} />
                </button>
                <button
                  type="button"
                  className={`icon-btn ${swapSourceSlotId === selectedSlotId ? 'icon-btn--active' : ''}`}
                  onClick={() =>
                    setSwapSourceSlotId((prev) =>
                      prev === selectedSlotId ? null : selectedSlotId,
                    )
                  }
                  title="Zamień miejscem z innym zdjęciem"
                >
                  <ArrowLeftRight size={15} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() =>
                    handleUpdateTransform(selectedSlotId, {
                      panX: 0,
                      panY: 0,
                      zoom: 1,
                      rotation: 0,
                      flipH: false,
                    })
                  }
                  title="Wycentruj i zresetuj kadr"
                >
                  <RefreshCw size={15} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => openFilePicker(selectedSlotId)}
                  title="Podmień zdjęcie"
                >
                  <ImagePlus size={15} />
                </button>
                <button
                  type="button"
                  className="icon-btn icon-btn--danger"
                  onClick={() => handleClearSlot(selectedSlotId)}
                  title="Usuń zdjęcie z tego pola"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ) : (
              <div className="toolbar-hint">
                <span>
                  {swapSourceSlotId
                    ? 'Kliknij inne pole, aby zamienić zdjęcia miejscami.'
                    : `Wypełniono ${filledCount} z ${activeTemplate.slots.length} pól · kliknij pole lub przeciągnij zdjęcia, aby zacząć.`}
                </span>
                {filledCount > 0 && (
                  <button
                    type="button"
                    className="link-btn link-btn--muted"
                    onClick={handleClearAllSlots}
                  >
                    Wyczyść układ
                  </button>
                )}
              </div>
            )}
          </div>

          <CollageEditor
            template={activeTemplate}
            format={activeFormat}
            style={style}
            photos={photos}
            slotTransforms={slotTransforms}
            selectedSlotId={selectedSlotId}
            swapSourceSlotId={swapSourceSlotId}
            onSelectSlot={handleSelectSlot}
            onRequestUploadForSlot={(slotId) => openFilePicker(slotId)}
            onDropFiles={handleFilesSelected}
            onUpdateTransform={handleUpdateTransform}
          />

          <CarouselPreview
            template={activeTemplate}
            format={activeFormat}
            style={style}
            photos={photos}
            slotTransforms={slotTransforms}
            onDownloadTile={handleExportTile}
          />
        </main>

        {/* PRAWY PANEL: FORMAT, STYL, EKSPORT */}
        <aside className="sidebar sidebar--right">
          <section className="panel-section">
            <div className="section-head">
              <h2>Rozmiar na Instagrama</h2>
            </div>

            <div className="format-list">
              {FORMAT_LIST.map((fmt) => {
                const isActive = fmt.id === formatId
                return (
                  <button
                    key={fmt.id}
                    type="button"
                    className={`format-item ${isActive ? 'format-item--active' : ''}`}
                    onClick={() => setFormatId(fmt.id)}
                  >
                    <div className="format-item__top">
                      <span className="format-item__label">{fmt.label}</span>
                      <span className="format-item__dim">
                        {fmt.width}×{fmt.height}
                      </span>
                    </div>
                    <span className="format-item__note">{fmt.note}</span>
                  </button>
                )
              })}
            </div>
          </section>

          <section className="panel-section">
            <div className="section-head">
              <h2>Wygląd kolażu</h2>
            </div>

            <div className="field-group">
              <label className="field-label">Kolor tła</label>
              <div className="swatches">
                {BG_SWATCHES.map((s) => (
                  <button
                    key={s.color}
                    type="button"
                    title={s.label}
                    aria-label={s.label}
                    className={`swatch ${style.background.toLowerCase() === s.color.toLowerCase() ? 'swatch--active' : ''}`}
                    style={{ backgroundColor: s.color }}
                    onClick={() => setStyle((prev) => ({ ...prev, background: s.color }))}
                  />
                ))}
                <label className="swatch swatch--picker" title="Własny kolor">
                  <input
                    type="color"
                    value={style.background}
                    onChange={(e) =>
                      setStyle((prev) => ({ ...prev, background: e.target.value }))
                    }
                  />
                </label>
              </div>
            </div>

            <div className="field-group">
              <div className="field-label-row">
                <label htmlFor="slider-margin" className="field-label">
                  Margines zewnętrzny
                </label>
                <span className="field-value">{style.margin} px</span>
              </div>
              <input
                id="slider-margin"
                type="range"
                min={0}
                max={80}
                step={2}
                value={style.margin}
                onChange={(e) => setStyle((prev) => ({ ...prev, margin: Number(e.target.value) }))}
              />
            </div>

            <div className="field-group">
              <div className="field-label-row">
                <label htmlFor="slider-gap" className="field-label">
                  Odstęp między zdjęciami
                </label>
                <span className="field-value">{style.gap} px</span>
              </div>
              <input
                id="slider-gap"
                type="range"
                min={0}
                max={60}
                step={2}
                value={style.gap}
                onChange={(e) => setStyle((prev) => ({ ...prev, gap: Number(e.target.value) }))}
              />
            </div>

            <div className="field-group">
              <div className="field-label-row">
                <label htmlFor="slider-radius" className="field-label">
                  Zaokrąglenie rogów
                </label>
                <span className="field-value">{style.radius} px</span>
              </div>
              <input
                id="slider-radius"
                type="range"
                min={0}
                max={64}
                step={2}
                value={style.radius}
                onChange={(e) => setStyle((prev) => ({ ...prev, radius: Number(e.target.value) }))}
              />
            </div>

            {activeTemplate.tilesX > 1 && (
              <label className="toggle-row">
                <input
                  type="checkbox"
                  checked={style.showSeams}
                  onChange={(e) =>
                    setStyle((prev) => ({ ...prev, showSeams: e.target.checked }))
                  }
                />
                <span>Pokaż linie podziału kafelków</span>
              </label>
            )}
          </section>

          <section className="panel-section">
            <div className="section-head">
              <h2>Eksport pliku</h2>
            </div>

            <div className="field-group">
              <label className="field-label">Format pliku</label>
              <div className="segmented">
                <button
                  type="button"
                  className={style.outputFormat === 'png' ? 'active' : ''}
                  onClick={() => setStyle((prev) => ({ ...prev, outputFormat: 'png' }))}
                >
                  PNG (bezstratny)
                </button>
                <button
                  type="button"
                  className={style.outputFormat === 'jpeg' ? 'active' : ''}
                  onClick={() => setStyle((prev) => ({ ...prev, outputFormat: 'jpeg' }))}
                >
                  JPG (mniejszy)
                </button>
              </div>
            </div>

            {style.outputFormat === 'jpeg' && (
              <div className="field-group">
                <div className="field-label-row">
                  <label htmlFor="slider-quality" className="field-label">
                    Jakość JPG
                  </label>
                  <span className="field-value">{Math.round(style.jpegQuality * 100)}%</span>
                </div>
                <input
                  id="slider-quality"
                  type="range"
                  min={0.7}
                  max={1}
                  step={0.02}
                  value={style.jpegQuality}
                  onChange={(e) =>
                    setStyle((prev) => ({ ...prev, jpegQuality: Number(e.target.value) }))
                  }
                />
              </div>
            )}

            <div className="field-group">
              <label className="field-label">Rozdzielczość</label>
              <div className="segmented">
                <button
                  type="button"
                  className={style.exportScale === 1 ? 'active' : ''}
                  onClick={() => setStyle((prev) => ({ ...prev, exportScale: 1 }))}
                >
                  1× (1080 px IG)
                </button>
                <button
                  type="button"
                  className={style.exportScale === 2 ? 'active' : ''}
                  onClick={() => setStyle((prev) => ({ ...prev, exportScale: 2 }))}
                >
                  2× (2160 px HD)
                </button>
              </div>
            </div>

            <div className="export-buttons">
              {activeTemplate.tilesX > 1 ? (
                <>
                  <button
                    type="button"
                    className="btn btn--primary btn--full"
                    onClick={handleExportZip}
                    disabled={isExporting}
                  >
                    <FolderArchive size={16} />
                    <span>Pobierz {activeTemplate.tilesX} kafelków (ZIP)</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn--secondary btn--full"
                    onClick={handleExportFull}
                    disabled={isExporting}
                  >
                    <Download size={16} />
                    <span>Pobierz całość ({finalWidth}×{finalHeight})</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn btn--primary btn--full"
                  onClick={handleExportFull}
                  disabled={isExporting}
                >
                  <Download size={16} />
                  <span>Pobierz gotowy kolaż</span>
                </button>
              )}
            </div>

            <div className="privacy-note">
              <ShieldCheck size={15} />
              <span>
                Wszystko dzieje się w przeglądarce — Twoje zdjęcia nie są wysyłane na żaden serwer.
              </span>
            </div>
          </section>
        </aside>
      </div>

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  )
}

export default App
