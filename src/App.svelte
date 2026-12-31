<script lang="ts">
  import { onDestroy, onMount } from 'svelte'
  import {
    AlignCenter,
    AlignLeft,
    AlignRight,
    ArrowDown,
    ArrowLeftRight,
    ArrowUp,
    BookmarkPlus,
    CheckSquare,
    ChevronLeft,
    ChevronRight,
    Copy,
    Download,
    FlipHorizontal2,
    FolderArchive,
    Frame,
    ImagePlus,
    Layers,
    LayoutGrid,
    LayoutTemplate,
    Lock,
    PanelLeftClose,
    PanelLeftOpen,
    Plus,
    Redo2,
    RefreshCw,
    RotateCw,
    ShieldCheck,
    SlidersHorizontal,
    Sparkles,
    Trash2,
    Type,
    Undo2,
    Unlock,
    Upload,
    X,
    ZoomIn,
  } from '@lucide/svelte'
  import CarouselPreview from './components/CarouselPreview.svelte'
  import CollageEditor from './components/CollageEditor.svelte'
  import ConfirmActionModal from './components/ConfirmActionModal.svelte'
  import PolaroidPrintSheet from './components/PolaroidPrintSheet.svelte'
  import SaveTemplateModal from './components/SaveTemplateModal.svelte'
  import TemplatePickerScreen from './components/TemplatePickerScreen.svelte'
  import TileLayoutThumb from './components/TileLayoutThumb.svelte'
  import { FONT_OPTIONS, TEXT_COLOR_SWATCHES } from './data/fonts'
  import { FORMAT_LIST, INSTAGRAM_FORMATS } from './data/formats'
  import { BG_GRADIENTS, PHOTO_FILTERS } from './data/presets'
  import {
    buildMultiTileTemplate,
    COLLAGE_TEMPLATES,
    fitSlotToPolaroidRatio,
  } from './data/templates'
  import { TILE_LAYOUT_PRESETS } from './data/tileLayouts'
  import type {
    CanvasStyle,
    CarouselPatternId,
    CollageSlot,
    CollageTemplate,
    EditorMode,
    FormatId,
    HistorySnapshot,
    PhotoAsset,
    ProjectDraft,
    SlotTransform,
    TextItem,
    TileLayoutPreset,
  } from './types'
  import {
    exportFullCollage,
    exportSingleTile,
    exportTilesAsZip,
  } from './utils/canvasRenderer'
  import { isImageFile, loadImageFile } from './utils/images'
  import {
    clearProjectDraft,
    cloneTemplate,
    exportTemplatesToJson,
    importTemplatesFromJsonFile,
    loadCustomTemplates,
    loadProjectDraft,
    loadUiPrefs,
    saveCustomTemplates,
    saveProjectDraft,
    saveUiPrefs,
  } from './utils/storage'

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

  const MAX_HISTORY = 35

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

  function makeStyleFromTemplate(tpl: CollageTemplate, prev?: CanvasStyle): CanvasStyle {
    return {
      background: tpl.defaults?.background ?? prev?.background ?? '#F6F0E8',
      bgGradientId: undefined,
      paperTexture: prev?.paperTexture ?? false,
      photoFilter: prev?.photoFilter ?? 'none',
      margin: tpl.defaults?.margin ?? prev?.margin ?? 18,
      gap: tpl.defaults?.gap ?? prev?.gap ?? 0,
      radius: tpl.defaults?.radius ?? prev?.radius ?? 4,
      showSeams: prev?.showSeams ?? true,
      outputFormat: prev?.outputFormat ?? 'png',
      jpegQuality: prev?.jpegQuality ?? 0.92,
      exportScale: prev?.exportScale ?? 1,
    }
  }

  function serializeStateForDirtyCheck(
    tpl: CollageTemplate,
    fmtId: FormatId,
    txts: TextItem[],
    st: CanvasStyle,
  ): string {
    return JSON.stringify({
      tilesX: tpl.tilesX,
      slots: tpl.slots.map((s) => ({
        x: Math.round(s.x * 1000),
        y: Math.round(s.y * 1000),
        w: Math.round(s.w * 1000),
        h: Math.round(s.h * 1000),
        r: s.rotation ?? 0,
        p: Boolean(s.polaroid),
        z: s.zIndex ?? 0,
        c: s.caption ?? '',
        cf: s.captionFont ?? '',
        la: Boolean(s.lockAspect),
        ro: s.radiusOverride ?? null,
        po: s.paddingOverride ?? null,
        fo: s.photoFilterOverride ?? '',
      })),
      formatId: fmtId,
      texts: txts.map((t) => ({
        text: t.text,
        x: Math.round(t.x * 1000),
        y: Math.round(t.y * 1000),
        f: t.fontFamily,
        s: t.fontSize,
        c: t.color,
        r: t.rotation,
        a: t.align,
        b: t.bgColor ?? '',
      })),
      bg: st.background,
      bgG: st.bgGradientId ?? '',
      pap: Boolean(st.paperTexture),
      flt: st.photoFilter ?? 'none',
      m: st.margin,
      g: st.gap,
      rad: st.radius,
    })
  }

  function cloneTransforms(map: Record<string, SlotTransform>): Record<string, SlotTransform> {
    const out: Record<string, SlotTransform> = {}
    for (const [k, v] of Object.entries(map)) {
      out[k] = { ...v }
    }
    return out
  }

  function getSlotTileIndex(slot: CollageSlot, tilesX: number): number {
    if (tilesX <= 1) return 0
    const center = slot.x + slot.w / 2
    return Math.max(0, Math.min(tilesX - 1, Math.floor(center * tilesX)))
  }

  const defaultTemplate =
    COLLAGE_TEMPLATES.find((t) => t.id === 'text-memories-polaroid') ?? COLLAGE_TEMPLATES[0]

  let customTemplates = $state<CollageTemplate[]>([])
  let appView = $state<'picker' | 'editor' | 'print-a4'>('picker')
  let hasEnteredEditor = $state(false)
  let savedDraftOnLoad = $state<ProjectDraft | null>(null)
  let activeTemplate = $state<CollageTemplate>(cloneTemplate(defaultTemplate))
  let formatId = $state<FormatId>(defaultTemplate.defaultFormatId)
  let photos = $state<Record<string, PhotoAsset>>({})
  let photoOrder = $state<string[]>([])
  let slotTransforms = $state<Record<string, SlotTransform>>({})
  const initialTexts: TextItem[] = defaultTemplate.texts
    ? defaultTemplate.texts.map((t) => ({ ...t }))
    : []
  const initialStyle: CanvasStyle = makeStyleFromTemplate(defaultTemplate)

  let texts = $state<TextItem[]>(initialTexts)
  let style = $state<CanvasStyle>(initialStyle)

  // Snapshot bazowy do wykrywania niezapisanych zmian układu
  let baselineSignature = $state(
    serializeStateForDirtyCheck(
      defaultTemplate,
      defaultTemplate.defaultFormatId,
      initialTexts,
      initialStyle,
    ),
  )

  // Historia Cofnij / Ponów
  let undoStack = $state<HistorySnapshot[]>([])
  let redoStack = $state<HistorySnapshot[]>([])

  // Stan nawigacji i paneli
  let leftTab = $state<'blocks' | 'photos'>('blocks')
  let leftPanelCollapsed = $state(false)
  let rightTab = $state<'style' | 'text' | 'export'>('style')
  let styleScope = $state<'collage' | 'slot'>('collage')
  let mobileDrawer = $state<'none' | 'blocks' | 'options'>('none')

  let editorMode = $state<EditorMode>('photos')
  let layoutLocked = $state(false)
  let selectedSlotId = $state<string | null>(null)
  let selectedTextId = $state<string | null>(null)
  let swapSourceSlotId = $state<string | null>(null)
  let activeTileIndex = $state(0)
  let focusTileRequest = $state<{ index: number; nonce: number } | null>(null)

  // Modułowe bloki per slajd
  let blockApplyMode = $state<'replace' | 'add'>('replace')

  // Seryjne wstawianie zdjęć
  let batchSelectMode = $state(false)
  let batchSelectedIds = $state<string[]>([])
  let batchTargetMode = $state<'from-active-empty' | 'all-empty' | 'from-active-replace'>(
    'from-active-empty',
  )

  // Autozapis / odzyskiwanie kopii roboczej
  let draftRestoredBanner = $state(false)
  let hydrated = false
  let draftTimer: number | undefined

  // Modale potwierdzenia i zapisywania własnych szablonów
  let pendingConfirm = $state<{
    title: string
    description: string
    confirmLabel: string
    secondaryLabel?: string
    danger?: boolean
    onConfirm: () => void
    onSecondary?: () => void
  } | null>(null)

  let saveModal = $state<{
    mode: 'create' | 'rename'
    targetId?: string
    initialName: string
    summary: string
    onAfterSave?: () => void
  } | null>(null)

  let isExporting = $state(false)
  let exportProgress = $state<string | null>(null)
  let toast = $state<string | null>(null)

  let fileInputEl: HTMLInputElement | undefined = $state()
  let importJsonInputEl: HTMLInputElement | undefined = $state()
  let pendingTargetSlotId: string | null = null
  let pendingBatchFromActive = false
  let toastTimer: number | undefined
  let textCounter = 100
  let slotCounter = 100

  function captureSnapshot(): HistorySnapshot {
    return {
      template: cloneTemplate(activeTemplate),
      formatId,
      slotTransforms: cloneTransforms(slotTransforms),
      texts: texts.map((t) => ({ ...t })),
      style: { ...style },
    }
  }

  function pushHistory() {
    undoStack = [...undoStack.slice(-(MAX_HISTORY - 1)), captureSnapshot()]
    redoStack = []
  }

  function handleUndo() {
    if (undoStack.length === 0) return
    const prev = undoStack[undoStack.length - 1]
    redoStack = [...redoStack.slice(-(MAX_HISTORY - 1)), captureSnapshot()]
    undoStack = undoStack.slice(0, -1)
    activeTemplate = cloneTemplate(prev.template)
    formatId = prev.formatId
    slotTransforms = cloneTransforms(prev.slotTransforms)
    texts = prev.texts.map((t) => ({ ...t }))
    style = { ...prev.style }
    if (activeTileIndex >= activeTemplate.tilesX) {
      activeTileIndex = Math.max(0, activeTemplate.tilesX - 1)
    }
    showToast('Cofnięto ostatnią zmianę')
  }

  function handleRedo() {
    if (redoStack.length === 0) return
    const next = redoStack[redoStack.length - 1]
    undoStack = [...undoStack.slice(-(MAX_HISTORY - 1)), captureSnapshot()]
    redoStack = redoStack.slice(0, -1)
    activeTemplate = cloneTemplate(next.template)
    formatId = next.formatId
    slotTransforms = cloneTransforms(next.slotTransforms)
    texts = next.texts.map((t) => ({ ...t }))
    style = { ...next.style }
    if (activeTileIndex >= activeTemplate.tilesX) {
      activeTileIndex = Math.max(0, activeTemplate.tilesX - 1)
    }
    showToast('Ponowiono zmianę')
  }

  function handleWindowKeydown(e: KeyboardEvent) {
    const tag = (e.target as HTMLElement | null)?.tagName
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
    if (isTyping) return

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault()
      if (e.shiftKey) handleRedo()
      else handleUndo()
      return
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault()
      handleRedo()
      return
    }

    // Precyzyjne przesuwanie zaznaczonej ramki strzałkami klawiatury w trybie Edycja
    if (
      editorMode === 'edit' &&
      !layoutLocked &&
      selectedSlotId &&
      ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)
    ) {
      const slot = activeTemplate.slots.find((s) => s.id === selectedSlotId)
      if (!slot) return
      e.preventDefault()
      const step = e.shiftKey ? 0.02 : 0.004
      let dx = 0
      let dy = 0
      if (e.key === 'ArrowLeft') dx = -step / Math.max(1, activeTemplate.tilesX)
      if (e.key === 'ArrowRight') dx = step / Math.max(1, activeTemplate.tilesX)
      if (e.key === 'ArrowUp') dy = -step
      if (e.key === 'ArrowDown') dy = step
      pushHistory()
      handleUpdateSlot(slot.id, {
        x: Math.max(-0.02, Math.min(1.02 - slot.w, slot.x + dx)),
        y: Math.max(-0.02, Math.min(1.02 - slot.h, slot.y + dy)),
      })
    }
  }

  onMount(() => {
    customTemplates = loadCustomTemplates()
    const prefs = loadUiPrefs()
    leftPanelCollapsed = prefs.leftPanelCollapsed

    const draft = loadProjectDraft()
    if (draft) {
      savedDraftOnLoad = draft
    }

    hydrated = true

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasWorkToProtect) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload)
    }
  })

  onDestroy(() => {
    if (toastTimer) window.clearTimeout(toastTimer)
    if (draftTimer) window.clearTimeout(draftTimer)
    Object.values(photos).forEach((p) => URL.revokeObjectURL(p.url))
  })

  // Autozapis kopii roboczej projektu (układ, ramki, napisy, styl)
  $effect(() => {
    if (!hydrated || !hasEnteredEditor) return
    const snapshot = {
      version: 1 as const,
      savedAt: new Date().toISOString(),
      template: cloneTemplate(activeTemplate),
      formatId,
      texts: texts.map((t) => ({ ...t })),
      style: {
        background: style.background,
        bgGradientId: style.bgGradientId,
        paperTexture: style.paperTexture,
        photoFilter: style.photoFilter,
        margin: style.margin,
        gap: style.gap,
        radius: style.radius,
        showSeams: style.showSeams,
      },
    }
    if (draftTimer) window.clearTimeout(draftTimer)
    draftTimer = window.setTimeout(() => {
      saveProjectDraft(snapshot)
      savedDraftOnLoad = snapshot
    }, 500)
  })

  // Zapamiętanie zwinięcia panelu szablonów
  $effect(() => {
    if (!hydrated) return
    saveUiPrefs({ leftPanelCollapsed })
  })

  function showToast(message: string) {
    toast = message
    if (toastTimer) window.clearTimeout(toastTimer)
    toastTimer = window.setTimeout(() => {
      if (toast === message) toast = null
    }, 2800)
  }

  const activeFormat = $derived(INSTAGRAM_FORMATS[formatId])
  const filledCount = $derived(
    activeTemplate.slots.filter((s) =>
      Boolean(slotTransforms[s.id] && photos[slotTransforms[s.id].photoId]),
    ).length,
  )
  const currentSignature = $derived(
    serializeStateForDirtyCheck(activeTemplate, formatId, texts, style),
  )
  const isLayoutModified = $derived(currentSignature !== baselineSignature)
  const hasWorkToProtect = $derived(filledCount > 0 || isLayoutModified)
  const selectedSlot = $derived(
    selectedSlotId ? activeTemplate.slots.find((s) => s.id === selectedSlotId) : undefined,
  )
  const selectedTransform = $derived(selectedSlotId ? slotTransforms[selectedSlotId] : undefined)
  const selectedPhoto = $derived(selectedTransform ? photos[selectedTransform.photoId] : undefined)
  const selectedText = $derived(
    selectedTextId ? texts.find((t) => t.id === selectedTextId) : undefined,
  )
  const finalWidth = $derived(activeFormat.width * activeTemplate.tilesX * style.exportScale)
  const finalHeight = $derived(activeFormat.height * style.exportScale)
  const slotsOnActiveTile = $derived(
    activeTemplate.slots.filter((s) => getSlotTileIndex(s, activeTemplate.tilesX) === activeTileIndex),
  )

  function toggleLeftPanel() {
    leftPanelCollapsed = !leftPanelCollapsed
  }

  function applyTemplateImmediate(nextTemplate: CollageTemplate, closeDrawer = true) {
    pushHistory()
    const cloned = cloneTemplate(nextTemplate)
    activeTemplate = cloned
    formatId = cloned.defaultFormatId
    selectedSlotId = null
    selectedTextId = null
    swapSourceSlotId = null
    activeTileIndex = 0
    texts = cloned.texts ? cloned.texts.map((t) => ({ ...t })) : []
    style = makeStyleFromTemplate(cloned, style)

    const previousPhotoIds = Object.values(slotTransforms)
      .map((t) => t.photoId)
      .filter((id) => Boolean(photos[id]))
    const uniqueIds = Array.from(new Set([...previousPhotoIds, ...photoOrder]))

    const nextTransforms: Record<string, SlotTransform> = {}
    cloned.slots.forEach((slot, idx) => {
      const photoId = uniqueIds[idx]
      if (photoId && photos[photoId]) {
        nextTransforms[slot.id] = createDefaultTransform(photoId)
      }
    })
    slotTransforms = nextTransforms
    baselineSignature = serializeStateForDirtyCheck(cloned, cloned.defaultFormatId, texts, style)
    draftRestoredBanner = false
    hasEnteredEditor = true
    appView = 'editor'
    if (cloned.patternId === 'blank') editorMode = 'edit'

    if (closeDrawer && mobileDrawer === 'blocks') {
      mobileDrawer = 'none'
    }
  }

  function handleContinueSavedDraft() {
    if (!savedDraftOnLoad) return
    const draft = savedDraftOnLoad
    activeTemplate = cloneTemplate(draft.template)
    formatId = draft.formatId
    texts = draft.texts.map((t) => ({ ...t }))
    style = {
      ...style,
      ...draft.style,
    }
    baselineSignature = serializeStateForDirtyCheck(activeTemplate, formatId, texts, style)
    draftRestoredBanner = true
    hasEnteredEditor = true
    appView = 'editor'
  }

  function handleOpenTemplatePicker() {
    appView = 'picker'
    mobileDrawer = 'none'
  }

  function requestProtectedChange(title: string, description: string, action: () => void, confirmLabel = 'Zmień mimo to', danger = false) {
    if (!hasWorkToProtect) {
      action()
      return
    }
    pendingConfirm = {
      title,
      description,
      confirmLabel,
      secondaryLabel: 'Zapisz jako własny i kontynuuj',
      danger,
      onConfirm: () => {
        pendingConfirm = null
        action()
      },
      onSecondary: () => {
        pendingConfirm = null
        openSaveCurrentTemplateModal(action)
      },
    }
  }

  function handleSelectTemplate(nextTemplate: CollageTemplate, closeDrawer = true) {
    if (!hasEnteredEditor) {
      applyTemplateImmediate(nextTemplate, closeDrawer)
      return
    }
    const desc =
      filledCount > 0 && isLayoutModified
        ? `Masz już ${filledCount} uzupełnionych zdjęć i wprowadzone zmiany w układzie. Zmiana szablonu zastąpi obecny układ.`
        : isLayoutModified
          ? 'Zmieniłeś obecny układ (ramki, napisy lub styl). Jeśli nie zapiszesz go jako własnego szablonu, zmiany zostaną zastąpione.'
          : `Masz już ${filledCount} wstawionych zdjęć w obecnym szablonie. Chcesz na pewno zmienić szablon na „${nextTemplate.name}”?`

    requestProtectedChange(
      'Zmienić szablon?',
      desc,
      () => applyTemplateImmediate(nextTemplate, closeDrawer),
      'Zmień szablon',
    )
  }

  function handleFitSlotsToPhotos() {
    const needed = Math.min(200, photoOrder.length)
    if (needed <= 0) return
    const nextPattern: CarouselPatternId =
      activeTemplate.patternId &&
      activeTemplate.patternId !== 'blank' &&
      activeTemplate.patternId !== 'panorama'
        ? activeTemplate.patternId
        : 'story-mix'
    const tiles = Math.max(2, activeTemplate.tilesX)
    const generated = buildMultiTileTemplate(tiles, nextPattern, formatId, needed)
    applyTemplateImmediate(generated, false)
    showToast(`Rozszerzono układ do ${needed} miejsc na zdjęcia`)
  }

  // ==================== WŁASNE SZABLONY ====================
  function openSaveCurrentTemplateModal(onAfterSave?: () => void) {
    saveModal = {
      mode: 'create',
      initialName: activeTemplate.isCustom ? `${activeTemplate.name} (kopia)` : activeTemplate.name,
      summary: `Zapiszemy układ (${activeTemplate.tilesX} sl., ${activeTemplate.slots.length} ramek${texts.length > 0 ? `, ${texts.length} napisów` : ''}) oraz tło i odstępy w pamięci przeglądarki.`,
      onAfterSave,
    }
  }

  function openRenameCustomTemplateModal(tpl: CollageTemplate) {
    saveModal = {
      mode: 'rename',
      targetId: tpl.id,
      initialName: tpl.name,
      summary: 'Zmień nazwę swojego zapisanego szablonu.',
    }
  }

  function handleConfirmSaveModal(name: string) {
    if (!saveModal) return
    const afterSave = saveModal.onAfterSave

    if (saveModal.mode === 'rename' && saveModal.targetId) {
      const updated = customTemplates.map((t) =>
        t.id === saveModal!.targetId ? { ...t, name } : t,
      )
      customTemplates = updated
      saveCustomTemplates(updated)
      if (activeTemplate.id === saveModal.targetId) {
        activeTemplate = { ...activeTemplate, name }
      }
      saveModal = null
      showToast('Zmieniono nazwę szablonu')
      return
    }

    const newTpl: CollageTemplate = {
      ...cloneTemplate(activeTemplate),
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      defaultFormatId: formatId,
      isCustom: true,
      isDynamic: false,
      savedAt: new Date().toISOString(),
      description: `Własny szablon · ${activeTemplate.tilesX} sl., ${activeTemplate.slots.length} ramek.`,
      texts: texts.map((t) => ({ ...t })),
      defaults: {
        background: style.background,
        margin: style.margin,
        gap: style.gap,
        radius: style.radius,
      },
    }

    const updated = [newTpl, ...customTemplates]
    customTemplates = updated
    const saved = saveCustomTemplates(updated)
    baselineSignature = serializeStateForDirtyCheck(activeTemplate, formatId, texts, style)
    saveModal = null

    if (saved) showToast(`Zapisano szablon „${name}”`)
    else showToast('Uwaga: przeglądarka zablokowała zapis w pamięci lokalnej')

    afterSave?.()
  }

  function handleDeleteCustomTemplate(tpl: CollageTemplate) {
    pendingConfirm = {
      title: 'Usunąć własny szablon?',
      description: `Szablon „${tpl.name}” zostanie trwale usunięty z listy zapisanych szablonów.`,
      confirmLabel: 'Usuń',
      danger: true,
      onConfirm: () => {
        const updated = customTemplates.filter((t) => t.id !== tpl.id)
        customTemplates = updated
        saveCustomTemplates(updated)
        pendingConfirm = null
        showToast(`Usunięto „${tpl.name}”`)
      },
    }
  }

  function handleExportCustomTemplates() {
    if (customTemplates.length === 0) {
      showToast('Nie masz jeszcze własnych szablonów do eksportu.')
      return
    }
    exportTemplatesToJson(customTemplates)
    showToast(`Wyeksportowano ${customTemplates.length} szablonów (.json)`)
  }

  async function handleImportCustomTemplates(file: File) {
    try {
      const imported = await importTemplatesFromJsonFile(file)
      if (imported.length === 0) {
        showToast('Plik nie zawiera poprawnych szablonów.')
        return
      }
      const updated = [...imported, ...customTemplates]
      customTemplates = updated
      saveCustomTemplates(updated)
      showToast(`Zaimportowano ${imported.length} szablonów!`)
    } catch {
      showToast('Nie udało się odczytać pliku JSON.')
    }
  }

  // ==================== MODUŁOWE SLAJDY I BLOKI PER OKIENKO ====================
  function handleJumpToTile(tileIndex: number) {
    const clamped = Math.max(0, Math.min(activeTemplate.tilesX - 1, tileIndex))
    activeTileIndex = clamped
    focusTileRequest = { index: clamped, nonce: Date.now() }
  }

  function handleAddSlide() {
    if (activeTemplate.tilesX >= 20) {
      showToast('Maksymalnie 20 slajdów w jednej serii.')
      return
    }
    pushHistory()
    const oldN = activeTemplate.tilesX
    const newN = oldN + 1
    const ratio = oldN / newN

    const remappedSlots = activeTemplate.slots.map((s) => ({
      ...s,
      x: s.x * ratio,
      w: s.w * ratio,
    }))
    const remappedTexts = texts.map((t) => ({
      ...t,
      x: t.x * ratio,
    }))

    activeTemplate = {
      ...activeTemplate,
      tilesX: newN,
      slots: remappedSlots,
    }
    texts = remappedTexts
    handleJumpToTile(newN - 1)
    showToast(`Dodano slajd #${newN}`)
  }

  function handleDuplicateActiveSlide() {
    if (activeTemplate.tilesX >= 20) {
      showToast('Maksymalnie 20 slajdów w jednej serii.')
      return
    }
    pushHistory()
    const oldN = activeTemplate.tilesX
    const newN = oldN + 1
    const oldTileW = 1 / oldN
    const newTileW = 1 / newN
    const targetIdx = activeTileIndex

    const nextSlots: CollageSlot[] = []
    for (const s of activeTemplate.slots) {
      const sTile = getSlotTileIndex(s, oldN)
      const localX = s.x - sTile * oldTileW
      const shiftedTile = sTile > targetIdx ? sTile + 1 : sTile
      nextSlots.push({
        ...s,
        x: shiftedTile * newTileW + localX * (newTileW / oldTileW),
        w: s.w * (newTileW / oldTileW),
      })
      if (sTile === targetIdx) {
        nextSlots.push({
          ...s,
          id: `dup-${Date.now()}-${slotCounter++}`,
          x: (targetIdx + 1) * newTileW + localX * (newTileW / oldTileW),
          w: s.w * (newTileW / oldTileW),
        })
      }
    }

    const nextTexts: TextItem[] = []
    for (const t of texts) {
      const tTile = Math.max(0, Math.min(oldN - 1, Math.floor(t.x * oldN)))
      const localX = t.x - tTile * oldTileW
      const shiftedTile = tTile > targetIdx ? tTile + 1 : tTile
      nextTexts.push({
        ...t,
        x: shiftedTile * newTileW + localX * (newTileW / oldTileW),
      })
      if (tTile === targetIdx) {
        nextTexts.push({
          ...t,
          id: `txt-${Date.now()}-${textCounter++}`,
          x: (targetIdx + 1) * newTileW + localX * (newTileW / oldTileW),
        })
      }
    }

    activeTemplate = { ...activeTemplate, tilesX: newN, slots: nextSlots }
    texts = nextTexts
    handleJumpToTile(targetIdx + 1)
    showToast(`Zduplikowano slajd #${targetIdx + 1} → #${targetIdx + 2}`)
  }

  function handleSwapSlideWith(dir: -1 | 1) {
    const a = activeTileIndex
    const b = a + dir
    if (b < 0 || b >= activeTemplate.tilesX) return
    pushHistory()
    const tileW = 1 / activeTemplate.tilesX

    const nextSlots = activeTemplate.slots.map((s) => {
      const sTile = getSlotTileIndex(s, activeTemplate.tilesX)
      if (sTile === a) return { ...s, x: s.x + (b - a) * tileW }
      if (sTile === b) return { ...s, x: s.x + (a - b) * tileW }
      return s
    })

    const nextTexts = texts.map((t) => {
      const tTile = Math.max(0, Math.min(activeTemplate.tilesX - 1, Math.floor(t.x * activeTemplate.tilesX)))
      if (tTile === a) return { ...t, x: t.x + (b - a) * tileW }
      if (tTile === b) return { ...t, x: t.x + (a - b) * tileW }
      return t
    })

    activeTemplate = { ...activeTemplate, slots: nextSlots }
    texts = nextTexts
    handleJumpToTile(b)
    showToast(`Zamieniono slajd #${a + 1} z #${b + 1}`)
  }

  function handleRemoveActiveSlide() {
    if (activeTemplate.tilesX <= 1) {
      showToast('Kolaż musi mieć co najmniej 1 slajd.')
      return
    }
    const targetIdx = activeTileIndex
    const hasContentOnTile = slotsOnActiveTile.some((s) => Boolean(slotTransforms[s.id]))

    const doRemove = () => {
      pushHistory()
      const oldN = activeTemplate.tilesX
      const newN = oldN - 1
      const oldTileW = 1 / oldN
      const newTileW = 1 / newN

      const keptSlots: CollageSlot[] = []
      const removedSlotIds = new Set<string>()

      for (const s of activeTemplate.slots) {
        const sTile = getSlotTileIndex(s, oldN)
        if (sTile === targetIdx) {
          removedSlotIds.add(s.id)
          continue
        }
        const shiftedTile = sTile > targetIdx ? sTile - 1 : sTile
        const localX = s.x - sTile * oldTileW
        keptSlots.push({
          ...s,
          x: shiftedTile * newTileW + localX * (newTileW / oldTileW),
          w: s.w * (newTileW / oldTileW),
        })
      }

      const nextTexts: TextItem[] = []
      for (const t of texts) {
        const tTile = Math.max(0, Math.min(oldN - 1, Math.floor(t.x * oldN)))
        if (tTile === targetIdx) continue
        const shiftedTile = tTile > targetIdx ? tTile - 1 : tTile
        const localX = t.x - tTile * oldTileW
        nextTexts.push({
          ...t,
          x: shiftedTile * newTileW + localX * (newTileW / oldTileW),
        })
      }

      const nextTransforms = { ...slotTransforms }
      removedSlotIds.forEach((id) => delete nextTransforms[id])

      activeTemplate = { ...activeTemplate, tilesX: newN, slots: keptSlots }
      texts = nextTexts
      slotTransforms = nextTransforms
      if (selectedSlotId && removedSlotIds.has(selectedSlotId)) selectedSlotId = null
      activeTileIndex = Math.max(0, Math.min(newN - 1, targetIdx))
      handleJumpToTile(activeTileIndex)
      showToast(`Usunięto slajd #${targetIdx + 1}`)
    }

    if (hasContentOnTile || slotsOnActiveTile.length > 0) {
      pendingConfirm = {
        title: `Usunąć slajd #${targetIdx + 1}?`,
        description: hasContentOnTile
          ? 'Na tym slajdzie znajdują się zdjęcia. Usunięcie slajdu przeniesie kolejne slajdy w lewo (możesz użyć Cofnij).'
          : `Usunąć slajd #${targetIdx + 1} wraz z ${slotsOnActiveTile.length} ramkami?`,
        confirmLabel: 'Usuń slajd',
        danger: true,
        onConfirm: () => {
          pendingConfirm = null
          doRemove()
        },
      }
    } else {
      doRemove()
    }
  }

  function handleApplyTileLayout(preset: TileLayoutPreset, mode: 'replace' | 'add' = blockApplyMode) {
    const tileIdx = Math.max(0, Math.min(activeTemplate.tilesX - 1, activeTileIndex))
    const tileW = 1 / activeTemplate.tilesX
    const base = tileIdx * tileW

    pushHistory()

    let baseSlots = activeTemplate.slots
    const nextTransforms = { ...slotTransforms }

    if (mode === 'replace') {
      const removed = new Set<string>()
      baseSlots = activeTemplate.slots.filter((s) => {
        if (getSlotTileIndex(s, activeTemplate.tilesX) === tileIdx) {
          removed.add(s.id)
          return false
        }
        return true
      })
      removed.forEach((id) => delete nextTransforms[id])
      if (selectedSlotId && removed.has(selectedSlotId)) selectedSlotId = null
    }

    const maxZ = baseSlots.reduce((m, s) => Math.max(m, s.zIndex ?? 1), 1)
    const createdSlots: CollageSlot[] = preset.slots.map((ps, idx) => {
      const baseSlot: CollageSlot = {
        id: `blk-${Date.now()}-${slotCounter++}-${idx}`,
        x: base + ps.x * tileW,
        y: ps.y,
        w: ps.w * tileW,
        h: ps.h,
        rotation: ps.rotation,
        zIndex: maxZ + (ps.zIndex ?? idx + 1),
        polaroid: ps.polaroid,
        noGap: ps.noGap,
      }
      return baseSlot.polaroid
        ? fitSlotToPolaroidRatio(baseSlot, activeTemplate.tilesX, formatId)
        : baseSlot
    })

    activeTemplate = {
      ...activeTemplate,
      slots: [...baseSlots, ...createdSlots],
    }
    slotTransforms = nextTransforms
    handleJumpToTile(tileIdx)
    showToast(
      preset.slots.length === 0
        ? `Wyczyszczono slajd #${tileIdx + 1}`
        : `${mode === 'add' ? 'Dodano' : 'Wstawiono'} „${preset.name}” na slajd #${tileIdx + 1}`,
    )
  }

  // ==================== RAMKI I EDYCJA ====================
  function handleChangeFormat(nextFormatId: FormatId) {
    if (nextFormatId === formatId) return
    const prevFormat = INSTAGRAM_FORMATS[formatId]
    const nextFormat = INSTAGRAM_FORMATS[nextFormatId]
    const prevTotalW = prevFormat.width * activeTemplate.tilesX
    const prevTotalH = prevFormat.height
    const nextTotalW = nextFormat.width * activeTemplate.tilesX
    const nextTotalH = nextFormat.height

    const updatedSlots = activeTemplate.slots.map((slot) => {
      if (slot.polaroid) {
        return fitSlotToPolaroidRatio(slot, activeTemplate.tilesX, nextFormatId)
      }
      if (!slot.lockAspect) return slot

      // Zachowaj dotychczasowe proporcje pikseli dla ramek z zablokowanymi proporcjami
      const prevPxW = slot.w * prevTotalW
      const prevPxH = slot.h * prevTotalH
      const ratioHPerW = prevPxW > 0 ? prevPxH / prevPxW : 1
      const cx = slot.x + slot.w / 2
      const cy = slot.y + slot.h / 2

      let w = slot.w
      let h = (w * nextTotalW * ratioHPerW) / nextTotalH
      if (h > 0.94) {
        h = 0.94
        w = (h * nextTotalH) / (nextTotalW * ratioHPerW)
      }
      if (w > 0.96) {
        w = 0.96
        h = (w * nextTotalW * ratioHPerW) / nextTotalH
      }
      return {
        ...slot,
        w,
        h,
        x: Math.max(0.005, Math.min(1 - w - 0.005, cx - w / 2)),
        y: Math.max(0.015, Math.min(1 - h - 0.015, cy - h / 2)),
      }
    })

    activeTemplate = { ...activeTemplate, slots: updatedSlots }
    formatId = nextFormatId
  }

  function handleUpdateSlot(slotId: string, partial: Partial<CollageSlot>) {
    activeTemplate = {
      ...activeTemplate,
      slots: activeTemplate.slots.map((s) => (s.id === slotId ? { ...s, ...partial } : s)),
    }
  }

  function applySlotAspectRatio(slot: CollageSlot, ratioW: number, ratioH: number) {
    pushHistory()
    const totalW = activeFormat.width * activeTemplate.tilesX
    const totalH = activeFormat.height
    const curPxW = slot.w * totalW
    const curCenterY = slot.y + slot.h / 2
    const targetPxH = curPxW * (ratioH / ratioW)
    const nextH = Math.max(0.08, Math.min(0.96, targetPxH / totalH))
    const nextY = Math.max(0.01, Math.min(0.99 - nextH, curCenterY - nextH / 2))
    handleUpdateSlot(slot.id, { h: nextH, y: nextY, lockAspect: true })
    showToast(`Ustawiono proporcje ${ratioW}:${ratioH}`)
  }

  function resetSlotStyleOverrides(slotId: string) {
    pushHistory()
    handleUpdateSlot(slotId, {
      radiusOverride: undefined,
      paddingOverride: undefined,
      photoFilterOverride: undefined,
    })
    showToast('Przywrócono styl całego kolażu dla tego zdjęcia')
  }

  function handleAddSlot(asPolaroid = false, forceTileIdx?: number) {
    pushHistory()
    const id = `custom-${Date.now()}-${slotCounter++}`
    const tileIdx = Math.min(
      activeTemplate.tilesX - 1,
      Math.max(0, forceTileIdx ?? activeTileIndex),
    )
    const tileW = 1 / activeTemplate.tilesX
    const totalW = activeFormat.width * activeTemplate.tilesX
    const totalH = activeFormat.height
    const w = tileW * (asPolaroid ? 0.64 : 0.64)
    const h = asPolaroid
      ? Math.max(0.24, Math.min(0.76, (w * totalW * 1.2) / totalH))
      : 0.44
    const offset = ((slotCounter % 4) - 1.5) * 0.025
    const x = Math.max(
      0.005,
      Math.min(1 - w - 0.005, tileIdx * tileW + (tileW - w) / 2 + offset * tileW),
    )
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
      lockAspect: asPolaroid ? true : false,
    }

    activeTemplate = {
      ...activeTemplate,
      slots: [...activeTemplate.slots, newSlot],
    }
    selectedSlotId = id
    selectedTextId = null
    editorMode = 'edit'
    handleJumpToTile(tileIdx)
    showToast(
      asPolaroid
        ? `Dodano polaroid na slajd #${tileIdx + 1}`
        : `Dodano kafelek na slajd #${tileIdx + 1}`,
    )
  }

  function handleDuplicateSlot(slotId: string) {
    const src = activeTemplate.slots.find((s) => s.id === slotId)
    if (!src) return
    pushHistory()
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
    pushHistory()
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
    pushHistory()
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
    requestProtectedChange(
      'Wyczyścić wszystkie kafelki?',
      'Wszystkie ramki i ułożone zdjęcia zostaną usunięte z płótna.',
      () => {
        pushHistory()
        activeTemplate = { ...activeTemplate, slots: [] }
        slotTransforms = {}
        selectedSlotId = null
        swapSourceSlotId = null
        showToast('Wyczyszczono wszystkie kafelki (0)')
      },
      'Wyczyść wszystko',
      true,
    )
  }

  // ==================== ZDJĘCIA I SERYJNE WSTAWIANIE ====================
  function getOrderedSlotsForBatch(mode: 'from-active-empty' | 'all-empty' | 'from-active-replace'): CollageSlot[] {
    const sorted = [...activeTemplate.slots].sort((a, b) => {
      const ta = getSlotTileIndex(a, activeTemplate.tilesX)
      const tb = getSlotTileIndex(b, activeTemplate.tilesX)
      if (ta !== tb) return ta - tb
      if (Math.abs(a.y - b.y) > 0.05) return a.y - b.y
      return a.x - b.x
    })

    if (mode === 'all-empty') {
      return sorted.filter((s) => !slotTransforms[s.id] || !photos[slotTransforms[s.id].photoId])
    }
    const startingSlots = sorted.filter(
      (s) => getSlotTileIndex(s, activeTemplate.tilesX) >= activeTileIndex,
    )
    if (mode === 'from-active-replace') {
      return startingSlots
    }
    return startingSlots.filter(
      (s) => !slotTransforms[s.id] || !photos[slotTransforms[s.id].photoId],
    )
  }

  function insertPhotoIdsIntoSlots(ids: string[], mode: 'from-active-empty' | 'all-empty' | 'from-active-replace') {
    if (ids.length === 0) return
    const targetSlots = getOrderedSlotsForBatch(mode)
    if (targetSlots.length === 0) {
      showToast('Brak pasujących ramek do uzupełnienia.')
      return
    }
    pushHistory()
    const nextTransforms = { ...slotTransforms }
    let placed = 0
    for (let i = 0; i < targetSlots.length && i < ids.length; i++) {
      const id = ids[i]
      if (photos[id]) {
        nextTransforms[targetSlots[i].id] = createDefaultTransform(id)
        placed++
      }
    }
    slotTransforms = nextTransforms
    batchSelectedIds = []
    batchSelectMode = false
    showToast(`Wstawiono seryjnie ${placed} ${placed === 1 ? 'zdjęcie' : placed < 5 ? 'zdjęcia' : 'zdjęć'}`)
  }

  function toggleBatchSelectPhoto(photoId: string) {
    if (batchSelectedIds.includes(photoId)) {
      batchSelectedIds = batchSelectedIds.filter((id) => id !== photoId)
    } else {
      batchSelectedIds = [...batchSelectedIds, photoId]
    }
  }

  async function handleFilesSelected(files: File[], targetSlotId?: string, startFromActive = false) {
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

      pushHistory()
      const nextTransforms = { ...slotTransforms }
      const remaining = [...loaded]

      if (targetSlotId && remaining.length > 0) {
        const first = remaining.shift()!
        nextTransforms[targetSlotId] = createDefaultTransform(first.id)
        selectedSlotId = targetSlotId
        selectedTextId = null
      }

      if (remaining.length > 0) {
        const targetPool = getOrderedSlotsForBatch(
          startFromActive ? 'from-active-empty' : 'all-empty',
        ).filter((s) => s.id !== targetSlotId)
        for (const slot of targetPool) {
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

  function openFilePicker(targetSlotId?: string, startFromActive = false) {
    pendingTargetSlotId = targetSlotId ?? null
    pendingBatchFromActive = startFromActive
    if (fileInputEl) {
      fileInputEl.value = ''
      fileInputEl.click()
    }
  }

  function handleSelectSlot(slotId: string) {
    selectedTextId = null
    const found = activeTemplate.slots.find((s) => s.id === slotId)
    if (found) {
      activeTileIndex = getSlotTileIndex(found, activeTemplate.tilesX)
    }

    if (swapSourceSlotId && swapSourceSlotId !== slotId) {
      pushHistory()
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
    if (editorMode === 'edit') {
      rightTab = 'style'
      styleScope = 'slot'
    }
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
    styleScope = 'collage'
  }

  function handleAddText() {
    pushHistory()
    const id = `txt-${Date.now()}-${textCounter++}`
    const tileW = 1 / activeTemplate.tilesX
    const defaultX = activeTileIndex * tileW + tileW * 0.5
    const nextItem: TextItem = {
      id,
      text: 'Nasze chwile',
      x: defaultX,
      y: 0.5,
      fontFamily: FONT_OPTIONS[0].family,
      fontSize: 96,
      color:
        style.background.toLowerCase() === '#262320' || style.background === '#000000'
          ? '#FFFFFF'
          : '#221E1A',
      rotation: -1.5,
      align: 'center',
    }
    texts = [...texts, nextItem]
    selectedTextId = id
    selectedSlotId = null
    rightTab = 'text'
    showToast(`Dodano napis na slajd #${activeTileIndex + 1}`)
  }

  function handleUpdateText(textId: string, partial: Partial<TextItem>) {
    texts = texts.map((item) => (item.id === textId ? { ...item, ...partial } : item))
  }

  function handleDeleteText(textId: string) {
    pushHistory()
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
    if (batchSelectMode) {
      toggleBatchSelectPhoto(photoId)
      return
    }
    let target = selectedSlotId
    if (!target) {
      const empty = getOrderedSlotsForBatch('from-active-empty')[0] ??
        activeTemplate.slots.find((s) => !slotTransforms[s.id])
      target = empty ? empty.id : activeTemplate.slots[0]?.id ?? null
    }
    if (!target) return
    pushHistory()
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
    pushHistory()
    const next: Record<string, SlotTransform> = {}
    activeTemplate.slots.forEach((slot, idx) => {
      const id = photoOrder[idx % photoOrder.length]
      if (id && photos[id]) next[slot.id] = createDefaultTransform(id)
    })
    slotTransforms = next
    showToast('Uzupełniono kolaż zdjęciami')
  }

  function handleClearSlot(slotId: string) {
    pushHistory()
    const next = { ...slotTransforms }
    delete next[slotId]
    slotTransforms = next
    swapSourceSlotId = null
  }

  function handleClearAllSlots() {
    requestProtectedChange(
      'Wyczyścić wstawione zdjęcia?',
      'Wszystkie zdjęcia zostaną zdjęte z ramek (układ ramek i wgrane zdjęcia w zasobniku zostaną zachowane).',
      () => {
        pushHistory()
        slotTransforms = {}
        selectedSlotId = null
        swapSourceSlotId = null
        showToast('Zdjęto zdjęcia z ramek')
      },
      'Wyczyść zdjęcia',
      true,
    )
  }

  function handleRemoveUploadedPhoto(photoId: string) {
    const asset = photos[photoId]
    if (asset) URL.revokeObjectURL(asset.url)

    const nextPhotos = { ...photos }
    delete nextPhotos[photoId]
    photos = nextPhotos
    photoOrder = photoOrder.filter((id) => id !== photoId)
    batchSelectedIds = batchSelectedIds.filter((id) => id !== photoId)

    const nextTransforms = { ...slotTransforms }
    Object.entries(nextTransforms).forEach(([slotId, t]) => {
      if (t.photoId === photoId) delete nextTransforms[slotId]
    })
    slotTransforms = nextTransforms
  }

  function handleDiscardDraft() {
    clearProjectDraft()
    savedDraftOnLoad = null
    draftRestoredBanner = false
    hasEnteredEditor = false
    appView = 'picker'
    showToast('Usunięto szkic ostatniego projektu')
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

<svelte:window onkeydown={handleWindowKeydown} />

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
      if (files.length > 0) {
        handleFilesSelected(files, pendingTargetSlotId ?? undefined, pendingBatchFromActive)
      }
      pendingTargetSlotId = null
      pendingBatchFromActive = false
    }}
  />

  <input
    bind:this={importJsonInputEl}
    type="file"
    accept="application/json,.json"
    hidden
    onchange={(e) => {
      const input = e.currentTarget as HTMLInputElement
      const file = input.files?.[0]
      if (file) handleImportCustomTemplates(file)
      input.value = ''
    }}
  />

  {#if appView === 'print-a4'}
    <PolaroidPrintSheet onBack={() => (appView = 'picker')} />
  {:else if appView === 'picker'}
    <TemplatePickerScreen
      {customTemplates}
      activeTemplateId={hasEnteredEditor ? activeTemplate.id : null}
      hasDraft={Boolean(savedDraftOnLoad)}
      draft={savedDraftOnLoad}
      canReturnToEditor={hasEnteredEditor}
      onSelectTemplate={(tpl) => handleSelectTemplate(tpl, true)}
      onOpenPrintA4={() => (appView = 'print-a4')}
      onContinueDraft={handleContinueSavedDraft}
      onDiscardDraft={handleDiscardDraft}
      onReturnToEditor={() => (appView = 'editor')}
      onRenameCustomTemplate={openRenameCustomTemplateModal}
      onDeleteCustomTemplate={handleDeleteCustomTemplate}
      onExportCustomTemplates={handleExportCustomTemplates}
      onImportCustomTemplates={() => importJsonInputEl?.click()}
    />
  {:else}
  <!-- NAGŁÓWEK -->
  <header class="topbar">
    <div class="topbar__brand">
      <button
        type="button"
        class="icon-btn desktop-only-btn"
        onclick={toggleLeftPanel}
        title={leftPanelCollapsed ? 'Pokaż panel bloków i zdjęć' : 'Schowaj panel bloków i zdjęć'}
        aria-label={leftPanelCollapsed ? 'Pokaż panel bloków i zdjęć' : 'Schowaj panel bloków i zdjęć'}
      >
        {#if leftPanelCollapsed}
          <PanelLeftOpen size={18} />
        {:else}
          <PanelLeftClose size={18} />
        {/if}
      </button>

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
          {#if isLayoutModified}
            <span class="dirty-dot" title="Niezapisane zmiany układu"> · zmodyfikowano</span>
          {/if}
        </p>
      </div>
    </div>

    <div class="topbar__actions">
      <button
        type="button"
        class="btn btn--secondary btn--icon-label"
        onclick={handleOpenTemplatePicker}
        title="Otwórz duży ekran wyboru szablonu"
      >
        <LayoutGrid size={15} />
        <span class="btn-label">Zmień szablon</span>
      </button>

      <button
        type="button"
        class="btn btn--secondary btn--icon-label"
        onclick={() => openSaveCurrentTemplateModal()}
        title="Zapisz obecny układ jako własny szablon"
      >
        <BookmarkPlus size={15} />
        <span class="btn-label">Zapisz układ</span>
      </button>

      <!-- Przyciski szuflad wysuwanych (tryb portretowy / tablet / telefon) -->
      <button
        type="button"
        class={['btn btn--secondary drawer-trigger', mobileDrawer === 'blocks' ? 'drawer-trigger--active' : ''].join(' ')}
        onclick={() => (mobileDrawer = mobileDrawer === 'blocks' ? 'none' : 'blocks')}
        title="Otwórz bloki slajdu i zdjęcia"
      >
        <LayoutTemplate size={16} />
        <span class="btn-label-sm">Bloki</span>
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
  <div class={['workspace', leftPanelCollapsed ? 'workspace--left-collapsed' : ''].filter(Boolean).join(' ')}>
    {#if mobileDrawer !== 'none'}
      <button
        type="button"
        class="drawer-backdrop"
        aria-label="Zamknij panel"
        onclick={() => (mobileDrawer = 'none')}
      ></button>
    {/if}

    <!-- LEWY PANEL: BLOKI PER SLAJD / ZDJĘCIA -->
    <aside
      class={[
        'sidebar sidebar--left',
        leftPanelCollapsed ? 'sidebar--collapsed' : '',
        mobileDrawer === 'blocks' ? 'sidebar--drawer-open' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div class="drawer-header">
        <span>Bloki i zdjęcia</span>
        <button
          type="button"
          class="icon-btn"
          onclick={() => (mobileDrawer = 'none')}
          aria-label="Zamknij"
        >
          <X size={16} />
        </button>
      </div>

      <div class="left-tabs left-tabs--2" role="tablist" aria-label="Sekcje lewego panelu">
        <button
          type="button"
          role="tab"
          aria-selected={leftTab === 'blocks'}
          class={leftTab === 'blocks' ? 'active' : ''}
          onclick={() => (leftTab = 'blocks')}
        >
          <LayoutTemplate size={13} />
          <span>Bloki slajdu</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={leftTab === 'photos'}
          class={leftTab === 'photos' ? 'active' : ''}
          onclick={() => (leftTab = 'photos')}
        >
          <ImagePlus size={13} />
          <span>Zdjęcia{photoOrder.length > 0 ? ` (${photoOrder.length})` : ''}</span>
        </button>
      </div>

      {#if leftTab === 'blocks'}
        <!-- MODUŁOWE UKŁADY PER SLAJD -->
        <section class="panel-section panel-section--generator">
          <div class="section-head">
            <h2>Buduj slajd po slajdzie</h2>
            <span class="badge-accent">#{activeTileIndex + 1} / {activeTemplate.tilesX}</span>
          </div>

          <div class="slide-nav-bar">
            <button
              type="button"
              class="icon-btn icon-btn--xs"
              disabled={activeTileIndex <= 0}
              onclick={() => handleJumpToTile(activeTileIndex - 1)}
              aria-label="Poprzedni slajd"
            >
              <ChevronLeft size={14} />
            </button>
            <span class="slide-nav-label">
              Slajd <strong>{activeTileIndex + 1}</strong> z {activeTemplate.tilesX}
            </span>
            <button
              type="button"
              class="icon-btn icon-btn--xs"
              disabled={activeTileIndex >= activeTemplate.tilesX - 1}
              onclick={() => handleJumpToTile(activeTileIndex + 1)}
              aria-label="Następny slajd"
            >
              <ChevronRight size={14} />
            </button>
          </div>

          <div class="slide-manage-row">
            <button
              type="button"
              class="btn btn--secondary btn--xs"
              onclick={handleAddSlide}
              disabled={activeTemplate.tilesX >= 20}
            >
              <Plus size={13} />
              <span>Nowy slajd</span>
            </button>
            <button
              type="button"
              class="btn btn--secondary btn--xs"
              onclick={handleDuplicateActiveSlide}
              disabled={activeTemplate.tilesX >= 20}
              title="Powiel obecny slajd jako kolejny"
            >
              <Copy size={13} />
              <span>Duplikuj #{activeTileIndex + 1}</span>
            </button>
            <button
              type="button"
              class="btn btn--secondary btn--xs"
              onclick={() => handleSwapSlideWith(-1)}
              disabled={activeTileIndex <= 0}
              title="Przesuń ten slajd w lewo"
            >
              <ChevronLeft size={13} />
              <span>W lewo</span>
            </button>
            <button
              type="button"
              class="btn btn--secondary btn--xs"
              onclick={() => handleSwapSlideWith(1)}
              disabled={activeTileIndex >= activeTemplate.tilesX - 1}
              title="Przesuń ten slajd w prawo"
            >
              <span>W prawo</span>
              <ChevronRight size={13} />
            </button>
          </div>
          {#if activeTemplate.tilesX > 1}
            <button
              type="button"
              class="btn btn--secondary btn--xs btn--danger-text btn--full"
              style="margin-top: 6px;"
              onclick={handleRemoveActiveSlide}
            >
              <Trash2 size={13} />
              <span>Usuń slajd #{activeTileIndex + 1}</span>
            </button>
          {/if}

          <div class="segmented" style="margin-top: 9px;">
            <button
              type="button"
              class={blockApplyMode === 'replace' ? 'active' : ''}
              onclick={() => (blockApplyMode = 'replace')}
            >
              Zastąp slajd
            </button>
            <button
              type="button"
              class={blockApplyMode === 'add' ? 'active' : ''}
              onclick={() => (blockApplyMode = 'add')}
            >
              Dodaj do slajdu
            </button>
          </div>
        </section>

        <section class="panel-section">
          <div class="section-head">
            <h2>Układy na slajd #{activeTileIndex + 1}</h2>
            <span class="badge-soft">{TILE_LAYOUT_PRESETS.length}</span>
          </div>

          <div class="block-list">
            {#each TILE_LAYOUT_PRESETS as preset (preset.id)}
              <button
                type="button"
                class="block-card"
                onclick={() => handleApplyTileLayout(preset, blockApplyMode)}
              >
                <TileLayoutThumb {preset} />
                <div class="block-card__meta">
                  <span class="block-card__name">{preset.name}</span>
                  <span class="block-card__desc">{preset.description}</span>
                </div>
              </button>
            {/each}
          </div>
        </section>
      {:else}
        <!-- TWOJE ZDJĘCIA + SERYJNE WSTAWIANIE -->
        <section class="panel-section">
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

          <button
            type="button"
            class="btn btn--soft-accent btn--full btn--sm"
            style="margin-top: 7px;"
            onclick={() => openFilePicker(undefined, true)}
          >
            <Upload size={14} />
            <span>Wgraj i wstaw od slajdu #{activeTileIndex + 1}</span>
          </button>

          {#if activeTemplate.tilesX >= 2 && activeTemplate.patternId !== 'panorama' && photoOrder.length > activeTemplate.slots.length}
            <div class="slots-mismatch-banner">
              <span>
                Masz <strong>{photoOrder.length}</strong> zdj., a <strong>{activeTemplate.slots.length}</strong> miejsc.
              </span>
              <button
                type="button"
                class="slots-mismatch-btn"
                onclick={handleFitSlotsToPhotos}
              >
                Dopasuj ({photoOrder.length})
              </button>
            </div>
          {/if}
        </section>

        {#if photoOrder.length > 0}
          <section class="panel-section panel-section--generator">
            <div class="section-head">
              <h2>Wstawianie seryjne</h2>
              <button
                type="button"
                class={['tab-pill', batchSelectMode ? 'tab-pill--active' : ''].join(' ')}
                onclick={() => {
                  batchSelectMode = !batchSelectMode
                  if (!batchSelectMode) batchSelectedIds = []
                }}
              >
                <CheckSquare size={12} />
                <span>{batchSelectMode ? 'Zakończ wybór' : 'Wybierz kolejność'}</span>
              </button>
            </div>

            <select class="select-input" bind:value={batchTargetMode} aria-label="Gdzie wstawić zdjęcia">
              <option value="from-active-empty">Puste ramki od slajdu #{activeTileIndex + 1}</option>
              <option value="all-empty">Wszystkie puste ramki od #1</option>
              <option value="from-active-replace">Zastąp kolejno od slajdu #{activeTileIndex + 1}</option>
            </select>

            <div class="batch-actions">
              {#if batchSelectMode}
                <button
                  type="button"
                  class="btn btn--primary btn--full btn--sm"
                  disabled={batchSelectedIds.length === 0}
                  onclick={() => insertPhotoIdsIntoSlots(batchSelectedIds, batchTargetMode)}
                >
                  Wstaw zaznaczone ({batchSelectedIds.length})
                </button>
              {:else}
                <button
                  type="button"
                  class="btn btn--primary btn--full btn--sm"
                  onclick={() => insertPhotoIdsIntoSlots(photoOrder, batchTargetMode)}
                >
                  Wstaw wszystkie po kolei ({photoOrder.length})
                </button>
              {/if}
            </div>
          </section>

          <section class="panel-section">
            <div class="photo-tray">
              {#each photoOrder as id (id)}
                {#if photos[id]}
                  {@const orderNum = batchSelectedIds.indexOf(id)}
                  <div class={['photo-tray__item', orderNum !== -1 ? 'photo-tray__item--selected' : ''].filter(Boolean).join(' ')}>
                    <button
                      type="button"
                      class="photo-tray__thumb"
                      onclick={() => handlePlacePhotoFromTray(id)}
                      title={batchSelectMode
                        ? 'Kliknij, aby dodać/usunąć z kolejki seryjnej'
                        : 'Kliknij, aby wstawić do wybranego lub pustego pola'}
                    >
                      <img src={photos[id].url} alt={photos[id].name} />
                      {#if orderNum !== -1}
                        <span class="photo-tray__order">{orderNum + 1}</span>
                      {/if}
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
          </section>
        {/if}
      {/if}
    </aside>

    <!-- ŚRODEK: EDYTOR KOLAŻU -->
    <main class="editor-area">
      {#if draftRestoredBanner}
        <div class="draft-banner" role="status">
          <span>
            Przywróciliśmy Twój ostatni układ (<strong>{activeTemplate.name}</strong>). Wgraj ponownie zdjęcia, aby je wstawić.
          </span>
          <div class="draft-banner__actions">
            <button type="button" class="link-btn" onclick={() => (draftRestoredBanner = false)}>
              OK
            </button>
            <button type="button" class="link-btn link-btn--muted" onclick={handleDiscardDraft}>
              Zacznij od nowa
            </button>
          </div>
        </div>
      {/if}

      <div class="editor-toolbar">
        <div class="toolbar-safety-group">
          <button
            type="button"
            class="icon-btn icon-btn--xs"
            disabled={undoStack.length === 0}
            onclick={handleUndo}
            title="Cofnij (Ctrl+Z)"
            aria-label="Cofnij"
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            class="icon-btn icon-btn--xs"
            disabled={redoStack.length === 0}
            onclick={handleRedo}
            title="Ponów (Ctrl+Y)"
            aria-label="Ponów"
          >
            <Redo2 size={14} />
          </button>
          <button
            type="button"
            class={['icon-btn icon-btn--xs', layoutLocked ? 'icon-btn--active' : ''].join(' ')}
            onclick={() => {
              layoutLocked = !layoutLocked
              showToast(layoutLocked ? 'Układ zablokowany' : 'Układ odblokowany')
            }}
            title={layoutLocked ? 'Odblokuj przesuwanie ramek' : 'Zablokuj ramki przed przypadkowym przesunięciem'}
            aria-label={layoutLocked ? 'Odblokuj układ' : 'Zablokuj układ'}
          >
            {#if layoutLocked}
              <Lock size={14} />
            {:else}
              <Unlock size={14} />
            {/if}
          </button>
        </div>

        <div class="toolbar-divider"></div>

        {#if editorMode === 'edit'}
          {#if selectedSlot}
            <div class="slot-controls">
              <span class="toolbar-context-label">
                {selectedSlot.polaroid ? 'Polaroid' : 'Ramka'}
              </span>

              <button
                type="button"
                class="btn-chip mobile-only-chip"
                onclick={() => {
                  rightTab = 'style'
                  styleScope = 'slot'
                  mobileDrawer = 'options'
                }}
              >
                <SlidersHorizontal size={13} />
                <span>Opcje</span>
              </button>

              <div class="toolbar-divider"></div>

              <button
                type="button"
                class="icon-btn icon-btn--xs"
                onclick={() => handleMoveSlotLayer(selectedSlot!.id, 'down')}
                title="Przesuń pod spód"
              >
                <ArrowDown size={15} />
              </button>
              <button
                type="button"
                class="icon-btn icon-btn--xs"
                onclick={() => handleMoveSlotLayer(selectedSlot!.id, 'up')}
                title="Przesuń na wierzch"
              >
                <ArrowUp size={15} />
              </button>
              <button
                type="button"
                class="icon-btn icon-btn--xs"
                onclick={() => handleDuplicateSlot(selectedSlot!.id)}
                title="Duplikuj ramkę"
              >
                <Copy size={15} />
              </button>
              <button
                type="button"
                class="icon-btn icon-btn--xs icon-btn--danger"
                onclick={() => handleDeleteSlot(selectedSlot!.id)}
                title="Usuń ramkę"
              >
                <Trash2 size={15} />
              </button>
            </div>
          {:else}
            <div class="slot-controls">
              {#if activeTemplate.tilesX > 1}
                <div class="toolbar-slide-pill">
                  <button
                    type="button"
                    class="slide-mini-btn"
                    disabled={activeTileIndex <= 0}
                    onclick={() => handleJumpToTile(activeTileIndex - 1)}
                    aria-label="Poprzedni slajd"
                  >
                    <ChevronLeft size={13} />
                  </button>
                  <span>Slajd {activeTileIndex + 1}/{activeTemplate.tilesX}</span>
                  <button
                    type="button"
                    class="slide-mini-btn"
                    disabled={activeTileIndex >= activeTemplate.tilesX - 1}
                    onclick={() => handleJumpToTile(activeTileIndex + 1)}
                    aria-label="Następny slajd"
                  >
                    <ChevronRight size={13} />
                  </button>
                </div>
              {/if}

              <button
                type="button"
                class="btn-chip btn-chip--primary"
                onclick={() => handleAddSlot(false)}
                title="Dodaj ramkę na aktualnie widoczny slajd"
              >
                <Plus size={14} />
                <span>Dodaj ramkę</span>
              </button>
              <button
                type="button"
                class="btn-chip"
                onclick={() => handleAddSlot(true)}
                title="Dodaj polaroid na aktualnie widoczny slajd"
              >
                <Frame size={14} />
                <span>Polaroid</span>
              </button>
              <button
                type="button"
                class="btn-chip"
                onclick={() => {
                  leftTab = 'blocks'
                  leftPanelCollapsed = false
                }}
                title="Wstaw gotowy blok na ten slajd"
              >
                <LayoutTemplate size={14} />
                <span>Bloki</span>
              </button>
              {#if activeTemplate.slots.length > 0}
                <button
                  type="button"
                  class="btn-chip btn-chip--danger"
                  onclick={handleClearAllFrames}
                  title="Usuń wszystkie kafelki"
                >
                  <Trash2 size={13} />
                  <span>Wyczyść (0)</span>
                </button>
              {/if}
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
              class="icon-btn icon-btn--xs"
              onclick={() => {
                pushHistory()
                handleUpdateTransform(selectedSlotId!, {
                  rotation: (selectedTransform!.rotation + 90) % 360,
                })
              }}
              title="Obróć o 90°"
            >
              <RotateCw size={15} />
            </button>
            <button
              type="button"
              class={['icon-btn icon-btn--xs', selectedTransform.flipH ? 'icon-btn--active' : ''].join(' ')}
              onclick={() => {
                pushHistory()
                handleUpdateTransform(selectedSlotId!, {
                  flipH: !selectedTransform!.flipH,
                })
              }}
              title="Odbij w poziomie"
            >
              <FlipHorizontal2 size={15} />
            </button>
            <button
              type="button"
              class={['icon-btn icon-btn--xs', swapSourceSlotId === selectedSlotId ? 'icon-btn--active' : ''].join(' ')}
              onclick={() =>
                (swapSourceSlotId = swapSourceSlotId === selectedSlotId ? null : selectedSlotId)}
              title="Zamień miejscem z innym zdjęciem"
            >
              <ArrowLeftRight size={15} />
            </button>
            <button
              type="button"
              class="icon-btn icon-btn--xs"
              onclick={() => {
                pushHistory()
                handleUpdateTransform(selectedSlotId!, {
                  panX: 0,
                  panY: 0,
                  zoom: 1,
                  rotation: 0,
                  flipH: false,
                })
              }}
              title="Wycentruj i zresetuj kadr"
            >
              <RefreshCw size={15} />
            </button>
            <button
              type="button"
              class="icon-btn icon-btn--xs"
              onclick={() => openFilePicker(selectedSlotId!)}
              title="Podmień zdjęcie"
            >
              <ImagePlus size={15} />
            </button>
            <button
              type="button"
              class="icon-btn icon-btn--xs icon-btn--danger"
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
            <span class="toolbar-edit-hint desktop-only-hint">
              Edycja po prawej w zakładce Napisy
            </span>
            <button
              type="button"
              class="btn-chip mobile-only-chip"
              onclick={() => {
                rightTab = 'text'
                mobileDrawer = 'options'
              }}
            >
              <SlidersHorizontal size={13} />
              <span>Edytuj</span>
            </button>
            <button
              type="button"
              class="icon-btn icon-btn--xs icon-btn--danger"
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
                {filledCount}/{activeTemplate.slots.length} pól{#if activeTemplate.tilesX > 1} · slajd #{activeTileIndex + 1}/{activeTemplate.tilesX}{/if}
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
                  Wyczyść zdjęcia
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
        {layoutLocked}
        {activeTileIndex}
        {focusTileRequest}
        onChangeMode={(m) => {
          editorMode = m
          swapSourceSlotId = null
        }}
        onSelectSlot={handleSelectSlot}
        onSelectText={handleSelectText}
        onDeselectAll={handleDeselectAll}
        onRequestUploadForSlot={(slotId) => openFilePicker(slotId)}
        onDropFiles={(files, targetId) => handleFilesSelected(files, targetId)}
        onUpdateTransform={handleUpdateTransform}
        onUpdateSlot={handleUpdateSlot}
        onUpdateText={handleUpdateText}
        onDragStart={pushHistory}
        onVisibleTileChange={(idx) => (activeTileIndex = idx)}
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
        <div class="scope-switcher-wrap">
          <div class="segmented">
            <button
              type="button"
              class={styleScope === 'collage' ? 'active' : ''}
              onclick={() => (styleScope = 'collage')}
            >
              Cały kolaż
            </button>
            <button
              type="button"
              class={styleScope === 'slot' ? 'active' : ''}
              onclick={() => (styleScope = 'slot')}
            >
              Wybrane zdjęcie{selectedSlot ? ' •' : ''}
            </button>
          </div>
        </div>

        {#if styleScope === 'slot'}
          {#if selectedSlot}
            {@const hasSlotOverrides =
              selectedSlot.radiusOverride !== undefined ||
              selectedSlot.paddingOverride !== undefined ||
              selectedSlot.photoFilterOverride !== undefined}
            <section class="panel-section">
              <div class="section-head">
                <h2>Wybrana ramka</h2>
                {#if hasSlotOverrides}
                  <button
                    type="button"
                    class="link-btn"
                    onclick={() => resetSlotStyleOverrides(selectedSlot!.id)}
                  >
                    Resetuj
                  </button>
                {/if}
              </div>

              <div class="field-group">
                <span class="field-label">Styl ramki</span>
                <div class="segmented">
                  <button
                    type="button"
                    class={!selectedSlot.polaroid ? 'active' : ''}
                    onclick={() => {
                      pushHistory()
                      handleUpdateSlot(selectedSlot!.id, { polaroid: false, noGap: undefined })
                    }}
                  >
                    Klasyczna
                  </button>
                  <button
                    type="button"
                    class={selectedSlot.polaroid ? 'active' : ''}
                    onclick={() => {
                      pushHistory()
                      const fitted = fitSlotToPolaroidRatio(
                        { ...selectedSlot!, polaroid: true, noGap: true, lockAspect: true },
                        activeTemplate.tilesX,
                        formatId,
                      )
                      handleUpdateSlot(selectedSlot!.id, fitted)
                    }}
                  >
                    Polaroid
                  </button>
                </div>
              </div>

              {#if selectedSlot.polaroid}
                <div class="field-group">
                  <label for="slot-caption-input" class="field-label">Podpis polaroida</label>
                  <input
                    id="slot-caption-input"
                    type="text"
                    class="select-input"
                    value={selectedSlot.caption ?? ''}
                    oninput={(e) =>
                      handleUpdateSlot(selectedSlot!.id, {
                        caption: (e.currentTarget as HTMLInputElement).value,
                      })}
                    placeholder="Np. Rzym, lipiec 2026"
                    maxlength={40}
                  />
                  <select
                    class="select-input"
                    style="margin-top: 6px; font-family: {selectedSlot.captionFont ?? FONT_OPTIONS[0].family};"
                    value={selectedSlot.captionFont ?? FONT_OPTIONS[0].family}
                    onchange={(e) =>
                      handleUpdateSlot(selectedSlot!.id, {
                        captionFont: (e.currentTarget as HTMLSelectElement).value,
                      })}
                    aria-label="Czcionka podpisu polaroida"
                  >
                    {#each FONT_OPTIONS as font (font.id)}
                      <option value={font.family} style="font-family: {font.family};">
                        {font.label}
                      </option>
                    {/each}
                  </select>
                </div>
              {/if}

              <div class="field-group">
                <div class="field-label-row">
                  <span class="field-label">Proporcje</span>
                  <button
                    type="button"
                    class="link-btn"
                    onclick={() => {
                      pushHistory()
                      handleUpdateSlot(selectedSlot!.id, { lockAspect: !selectedSlot!.lockAspect })
                    }}
                  >
                    {selectedSlot.lockAspect ? 'Zablokowane' : 'Swobodne'}
                  </button>
                </div>
                <div class="filter-chips">
                  {#each [
                    [5, 6, 'Polaroid 5:6'],
                    [1, 1, '1:1'],
                    [4, 5, '4:5'],
                    [3, 4, '3:4'],
                    [4, 3, '4:3'],
                    [9, 16, '9:16'],
                  ] as [rw, rh, label] (label)}
                    <button
                      type="button"
                      class="tab-pill"
                      onclick={() => applySlotAspectRatio(selectedSlot!, rw, rh)}
                    >
                      {label}
                    </button>
                  {/each}
                </div>
              </div>

              <div class="field-group">
                <div class="field-label-row">
                  <label for="slider-slot-rot" class="field-label">Obrót ramki</label>
                  <button
                    type="button"
                    class="control-inline__reset"
                    onclick={() => {
                      pushHistory()
                      handleUpdateSlot(selectedSlot!.id, { rotation: 0 })
                    }}
                  >
                    {selectedSlot.rotation ?? 0}°
                  </button>
                </div>
                <input
                  id="slider-slot-rot"
                  type="range"
                  min={-45}
                  max={45}
                  step={0.5}
                  value={selectedSlot.rotation ?? 0}
                  oninput={(e) =>
                    handleUpdateSlot(selectedSlot!.id, {
                      rotation: Number((e.currentTarget as HTMLInputElement).value),
                    })}
                />
              </div>
            </section>

            <section class="panel-section">
              <div class="section-head">
                <h2>Nadpisz styl tego zdjęcia</h2>
              </div>

              <div class="field-group">
                <div class="field-label-row">
                  <label for="slider-slot-radius" class="field-label">Zaokrąglenie rogów</label>
                  <button
                    type="button"
                    class="link-btn"
                    onclick={() => handleUpdateSlot(selectedSlot!.id, { radiusOverride: undefined })}
                  >
                    {selectedSlot.radiusOverride !== undefined ? `${selectedSlot.radiusOverride} px (reset)` : `Jak kolaż (${style.radius} px)`}
                  </button>
                </div>
                <input
                  id="slider-slot-radius"
                  type="range"
                  min={0}
                  max={64}
                  step={2}
                  value={selectedSlot.radiusOverride ?? style.radius}
                  oninput={(e) =>
                    handleUpdateSlot(selectedSlot!.id, {
                      radiusOverride: Number((e.currentTarget as HTMLInputElement).value),
                    })}
                />
              </div>

              <div class="field-group">
                <div class="field-label-row">
                  <label for="slider-slot-pad" class="field-label">Wewnętrzny margines</label>
                  <button
                    type="button"
                    class="link-btn"
                    onclick={() => handleUpdateSlot(selectedSlot!.id, { paddingOverride: undefined })}
                  >
                    {selectedSlot.paddingOverride !== undefined ? `${selectedSlot.paddingOverride} px (reset)` : 'Domyślny'}
                  </button>
                </div>
                <input
                  id="slider-slot-pad"
                  type="range"
                  min={0}
                  max={48}
                  step={2}
                  value={selectedSlot.paddingOverride ?? (selectedSlot.polaroid ? 24 : 0)}
                  oninput={(e) =>
                    handleUpdateSlot(selectedSlot!.id, {
                      paddingOverride: Number((e.currentTarget as HTMLInputElement).value),
                    })}
                />
              </div>

              <div class="field-group">
                <span class="field-label">Filtr tylko dla tego zdjęcia</span>
                <div class="filter-chips">
                  <button
                    type="button"
                    class={['tab-pill', selectedSlot.photoFilterOverride === undefined ? 'tab-pill--active' : ''].join(' ')}
                    onclick={() => handleUpdateSlot(selectedSlot!.id, { photoFilterOverride: undefined })}
                  >
                    Jak kolaż
                  </button>
                  {#each PHOTO_FILTERS as f (f.id)}
                    <button
                      type="button"
                      class={['tab-pill', selectedSlot.photoFilterOverride === f.id ? 'tab-pill--active' : ''].join(' ')}
                      onclick={() => handleUpdateSlot(selectedSlot!.id, { photoFilterOverride: f.id })}
                    >
                      {f.label}
                    </button>
                  {/each}
                </div>
              </div>
            </section>
          {:else}
            <section class="panel-section">
              <p class="empty-hint" style="margin-top: 0;">
                Kliknij dowolną ramkę na płótnie, żeby ustawić dla niej własne proporcje, margines, zaokrąglenie rogów lub filtr — bez zmiany reszty kolażu.
              </p>
            </section>
          {/if}
        {:else}
        <section class="panel-section">
          <div class="section-head">
            <h2>Rozmiar na Instagrama</h2>
          </div>

          <div class="format-list">
            {#each FORMAT_LIST as fmt (fmt.id)}
              <button
                type="button"
                class={['format-item', fmt.id === formatId ? 'format-item--active' : ''].join(' ')}
                onclick={() => handleChangeFormat(fmt.id)}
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
                  class={['swatch', !style.bgGradientId && style.background.toLowerCase() === s.color.toLowerCase() ? 'swatch--active' : ''].join(' ')}
                  style="background-color: {s.color};"
                  onclick={() => (style = { ...style, background: s.color, bgGradientId: undefined })}
                ></button>
              {/each}
              <label class="swatch swatch--picker" title="Własny kolor">
                <input
                  type="color"
                  value={style.background}
                  oninput={(e) =>
                    (style = {
                      ...style,
                      background: (e.currentTarget as HTMLInputElement).value,
                      bgGradientId: undefined,
                    })}
                />
              </label>
            </div>
          </div>

          <div class="field-group">
            <span class="field-label">Gradienty</span>
            <div class="swatches">
              {#each BG_GRADIENTS as grad (grad.id)}
                <button
                  type="button"
                  title={grad.label}
                  aria-label={grad.label}
                  class={['swatch', style.bgGradientId === grad.id ? 'swatch--active' : ''].join(' ')}
                  style="background: {grad.css};"
                  onclick={() =>
                    (style = {
                      ...style,
                      bgGradientId: style.bgGradientId === grad.id ? undefined : grad.id,
                    })}
                ></button>
              {/each}
            </div>
          </div>

          <label class="toggle-row" style="margin-bottom: 12px;">
            <input type="checkbox" bind:checked={style.paperTexture} />
            <span>Delikatna faktura papieru</span>
          </label>

          <div class="field-group">
            <span class="field-label">Klimat zdjęć (filtr)</span>
            <div class="filter-chips">
              {#each PHOTO_FILTERS as f (f.id)}
                <button
                  type="button"
                  class={['tab-pill', (style.photoFilter ?? 'none') === f.id ? 'tab-pill--active' : ''].join(' ')}
                  onclick={() => (style = { ...style, photoFilter: f.id })}
                >
                  {f.label}
                </button>
              {/each}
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
        {/if}
      {:else if rightTab === 'text'}
        <section class="panel-section">
          <button type="button" class="btn btn--primary btn--full btn--sm" onclick={handleAddText}>
            <Plus size={15} />
            <span>Dodaj napis na slajd #{activeTileIndex + 1}</span>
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
              Kliknij „Dodaj napis” lub wybierz gotowy szablon z zakładki <strong>Z napisem</strong>.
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
  {/if}

  {#if pendingConfirm}
    <ConfirmActionModal
      title={pendingConfirm.title}
      description={pendingConfirm.description}
      confirmLabel={pendingConfirm.confirmLabel}
      secondaryLabel={pendingConfirm.secondaryLabel}
      danger={pendingConfirm.danger}
      onConfirm={pendingConfirm.onConfirm}
      onSecondary={pendingConfirm.onSecondary}
      onCancel={() => (pendingConfirm = null)}
    />
  {/if}

  {#if saveModal}
    <SaveTemplateModal
      title={saveModal.mode === 'rename' ? 'Zmień nazwę szablonu' : 'Zapisz jako własny szablon'}
      submitLabel={saveModal.mode === 'rename' ? 'Zapisz nazwę' : 'Zapisz szablon'}
      initialName={saveModal.initialName}
      summary={saveModal.summary}
      onSave={handleConfirmSaveModal}
      onCancel={() => (saveModal = null)}
    />
  {/if}

  {#if toast}
    <div class="toast" role="status" aria-live="polite">
      {toast}
    </div>
  {/if}
</div>
