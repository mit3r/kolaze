<script lang="ts">
  import {
    ArrowLeft,
    ArrowRight,
    FileDown,
    FileUp,
    Layers,
    Pencil,
    Printer,
    RotateCcw,
    Sparkles,
    Trash2,
  } from '@lucide/svelte'
  import TemplateThumb from './TemplateThumb.svelte'
  import {
    buildMultiTileTemplate,
    CAROUSEL_PATTERNS,
    COLLAGE_TEMPLATES,
  } from '../data/templates'
  import type {
    CarouselPatternId,
    CollageTemplate,
    FormatId,
    ProjectDraft,
    TemplateCategory,
  } from '../types'

  interface Props {
    customTemplates: CollageTemplate[]
    activeTemplateId?: string | null
    hasDraft?: boolean
    draft?: ProjectDraft | null
    canReturnToEditor?: boolean
    onSelectTemplate: (tpl: CollageTemplate) => void
    onOpenPrintA4: () => void
    onContinueDraft?: () => void
    onDiscardDraft?: () => void
    onReturnToEditor?: () => void
    onRenameCustomTemplate: (tpl: CollageTemplate) => void
    onDeleteCustomTemplate: (tpl: CollageTemplate) => void
    onExportCustomTemplates: () => void
    onImportCustomTemplates: () => void
  }

  let {
    customTemplates,
    activeTemplateId = null,
    hasDraft = false,
    draft = null,
    canReturnToEditor = false,
    onSelectTemplate,
    onOpenPrintA4,
    onContinueDraft,
    onDiscardDraft,
    onReturnToEditor,
    onRenameCustomTemplate,
    onDeleteCustomTemplate,
    onExportCustomTemplates,
    onImportCustomTemplates,
  }: Props = $props()

  const CATEGORIES: { id: TemplateCategory; label: string }[] = [
    { id: 'all', label: 'Wszystkie' },
    { id: 'story', label: 'Story (10–20)' },
    { id: 'carousel', label: 'Karuzela' },
    { id: 'text', label: 'Z napisem' },
    { id: 'editorial', label: 'Magazyn' },
    { id: 'single', label: 'Pojedyncze' },
  ]

  const QUICK_SLIDE_PRESETS = [1, 4, 6, 10, 15, 20] as const

  type CountFilter = 'all' | '1' | '2-3' | '4+' | '10-tiles'
  const COUNT_FILTERS: { id: CountFilter; label: string }[] = [
    { id: 'all', label: 'Dowolna ilość' },
    { id: '1', label: '1 zdj.' },
    { id: '2-3', label: '2–3 zdj.' },
    { id: '4+', label: '4+ zdj.' },
    { id: '10-tiles', label: '10+ sl.' },
  ]

  let category = $state<TemplateCategory>('all')
  let countFilter = $state<CountFilter>('all')
  let genTiles = $state<number>(6)
  let genPattern = $state<CarouselPatternId>('scrapbook')
  let genFormat = $state<FormatId>('ig-story')
  let genCustomSlots = $state<boolean>(false)
  let genSlotCount = $state<number>(18)

  const genSupportsCustomSlots = $derived(genPattern !== 'blank' && genPattern !== 'panorama')
  const genAvgPerTile = $derived((genSlotCount / Math.max(1, genTiles)).toFixed(1).replace('.', ','))

  const filteredTemplates = $derived(
    COLLAGE_TEMPLATES.filter((t) => {
      if (category !== 'all' && t.category !== category) return false
      if (countFilter === '1') return t.slots.length === 1 && t.tilesX === 1
      if (countFilter === '2-3') return t.slots.length >= 2 && t.slots.length <= 3 && t.tilesX === 1
      if (countFilter === '4+') return t.slots.length >= 4 && t.tilesX === 1
      if (countFilter === '10-tiles') return t.tilesX >= 10
      return true
    }),
  )

  function normalizeGenTiles() {
    if (!Number.isFinite(genTiles) || genTiles < 1) genTiles = 1
    if (genTiles > 20) genTiles = 20
    genTiles = Math.round(genTiles)
  }

  function handleCreateGenerated() {
    const desiredSlots = genCustomSlots && genSupportsCustomSlots ? genSlotCount : undefined
    const generated = buildMultiTileTemplate(genTiles, genPattern, genFormat, desiredSlots)
    onSelectTemplate(generated)
  }

  function formatSavedAt(iso?: string): string {
    if (!iso) return ''
    try {
      const d = new Date(iso)
      return d.toLocaleString('pl-PL', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    } catch {
      return ''
    }
  }
</script>

<div class="picker-shell">
  <header class="picker-topbar">
    <div class="topbar__brand">
      <div class="brand-mark" aria-hidden="true">
        <Layers size={18} />
      </div>
      <div class="brand-copy">
        <h1 class="brand-title">Kolażownia</h1>
        <p class="brand-subtitle">Kolaże na Instagrama i polaroidy do druku A4</p>
      </div>
    </div>

    <nav class="module-switcher" aria-label="Wybierz moduł">
      <button type="button" class="module-switcher__btn module-switcher__btn--active">
        <Layers size={15} />
        <span>Kolaże</span>
      </button>
      <button type="button" class="module-switcher__btn" onclick={onOpenPrintA4}>
        <Printer size={15} />
        <span>Wydruki</span>
      </button>
    </nav>

    <div class="picker-topbar__actions">
      {#if canReturnToEditor && onReturnToEditor}
        <button type="button" class="btn btn--secondary btn--sm" onclick={onReturnToEditor}>
          <ArrowLeft size={15} />
          <span>Wróć do edytora</span>
        </button>
      {/if}
    </div>
  </header>

  <main class="picker-content">
    <div class="picker-inner">
      {#if hasDraft && draft && onContinueDraft}
        <section class="picker-resume-card">
          <div class="picker-resume-card__info">
            <span class="badge-accent">Ostatni projekt</span>
            <h2>{draft.template.name}</h2>
            <p>
              {draft.template.tilesX} {draft.template.tilesX === 1 ? 'slajd' : 'slajdów'} ·
              {draft.template.slots.length} ramek
              {#if draft.savedAt}
                · zapisano {formatSavedAt(draft.savedAt)}
              {/if}
            </p>
          </div>
          <div class="picker-resume-card__actions">
            {#if onDiscardDraft}
              <button type="button" class="btn btn--secondary btn--sm" onclick={onDiscardDraft}>
                <RotateCcw size={14} />
                <span>Usuń szkic</span>
              </button>
            {/if}
            <button type="button" class="btn btn--primary btn--sm" onclick={onContinueDraft}>
              <span>Kontynuuj</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </section>
      {/if}

      <!-- KREATOR SERII (3 NATURALNE KROKI) -->
      <section class="picker-section picker-generator">
        <div class="picker-section__head">
          <div>
            <h2>Kreator serii (1–20 slajdów)</h2>
            <p>Ustaw trzy proste kroki — możesz też wygenerować losowy Scrapbook z polaroidów.</p>
          </div>
          <span class="badge-accent">{genTiles} {genTiles === 1 ? 'slajd' : genTiles < 5 ? 'slajdy' : 'slajdów'}</span>
        </div>

        <div class="creator-steps">
          <!-- KROK 1: ILE I JAKI FORMAT -->
          <div class="creator-step">
            <div class="creator-step__head">
              <span class="step-num">1</span>
              <span>Slajdy i format</span>
            </div>

            <div class="gen-slots-stepper">
              <button
                type="button"
                class="stepper-btn"
                onclick={() => (genTiles = Math.max(1, genTiles - 1))}
                aria-label="Mniej slajdów"
              >
                −
              </button>
              <input
                type="number"
                min={1}
                max={20}
                class="stepper-input"
                bind:value={genTiles}
                onblur={normalizeGenTiles}
                aria-label="Liczba slajdów"
              />
              <button
                type="button"
                class="stepper-btn"
                onclick={() => (genTiles = Math.min(20, genTiles + 1))}
                aria-label="Więcej slajdów"
              >
                +
              </button>
              <span class="picker-stepper-label">sl.</span>
            </div>

            <div class="picker-quick-chips">
              {#each QUICK_SLIDE_PRESETS as count (count)}
                <button
                  type="button"
                  class={['tile-count-pill tile-count-pill--chip', genTiles === count ? 'tile-count-pill--active' : ''].join(' ')}
                  onclick={() => (genTiles = count)}
                >
                  {count}
                </button>
              {/each}
            </div>

            <div class="creator-format-pills">
              {#each [
                ['ig-story', 'Story 9:16'],
                ['ig-4-5', 'Post 4:5'],
                ['ig-3-4', 'Pion 3:4'],
                ['ig-1-1', 'Kwadrat'],
              ] as [fid, label] (fid)}
                <button
                  type="button"
                  class={['tab-pill', genFormat === fid ? 'tab-pill--active' : ''].join(' ')}
                  onclick={() => (genFormat = fid as FormatId)}
                >
                  {label}
                </button>
              {/each}
            </div>
          </div>

          <!-- KROK 2: STYL -->
          <div class="creator-step">
            <div class="creator-step__head">
              <span class="step-num">2</span>
              <span>Wybierz styl układu</span>
            </div>

            <div class="creator-pattern-grid">
              {#each CAROUSEL_PATTERNS as pat (pat.id)}
                <button
                  type="button"
                  class={['pattern-tile', genPattern === pat.id ? 'pattern-tile--active' : ''].join(' ')}
                  onclick={() => (genPattern = pat.id)}
                >
                  {pat.label}
                </button>
              {/each}
            </div>
          </div>

          <!-- KROK 3: ZDJĘCIA I START -->
          <div class="creator-step creator-step--cta">
            <div class="creator-step__head">
              <span class="step-num">3</span>
              <span>Liczba zdjęć</span>
            </div>

            {#if genSupportsCustomSlots}
              <div class="gen-slots-toggle creator-full-toggle">
                <button
                  type="button"
                  class={!genCustomSlots ? 'active' : ''}
                  onclick={() => (genCustomSlots = false)}
                >
                  Dobierz auto
                </button>
                <button
                  type="button"
                  class={genCustomSlots ? 'active' : ''}
                  onclick={() => {
                    if (!genCustomSlots) genSlotCount = Math.max(genTiles, genSlotCount)
                    genCustomSlots = true
                  }}
                >
                  Własna liczba
                </button>
              </div>

              {#if genCustomSlots}
                <div class="gen-slots-stepper">
                  <button
                    type="button"
                    class="stepper-btn"
                    onclick={() => (genSlotCount = Math.max(1, genSlotCount - 1))}
                    aria-label="Mniej miejsc"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    class="stepper-input"
                    bind:value={genSlotCount}
                    aria-label="Liczba miejsc na zdjęcia"
                  />
                  <button
                    type="button"
                    class="stepper-btn"
                    onclick={() => (genSlotCount = Math.min(200, genSlotCount + 1))}
                    aria-label="Więcej miejsc"
                  >
                    +
                  </button>
                  <span class="gen-slots-avg">~{genAvgPerTile}/sl.</span>
                </div>
              {:else}
                <p class="creator-auto-note">
                  {#if genPattern === 'scrapbook'}
                    Ok. <strong>{Math.max(3, Math.round(genTiles * 2.6))}</strong> losowych polaroidów przecinających slajdy.
                  {:else}
                    Optymalny rozkład kadrów dopasowany do {genTiles} sl.
                  {/if}
                </p>
              {/if}
            {:else}
              <p class="creator-auto-note">
                {#if genPattern === 'panorama'}
                  Jedno szerokie zdjęcie płynnie podzielone na {genTiles} sl.
                {:else}
                  Puste płótno gotowe na własne ramki i bloki slajdów.
                {/if}
              </p>
            {/if}

            <button type="button" class="btn btn--primary btn--full" onclick={handleCreateGenerated}>
              <Sparkles size={15} />
              <span>
                {#if genCustomSlots && genSupportsCustomSlots}
                  Stwórz ({genTiles} sl. · {genSlotCount} zdj.)
                {:else}
                  Stwórz układ
                {/if}
              </span>
            </button>
          </div>
        </div>
      </section>

      <!-- MOJE SZABLONY -->
      <section class="picker-section">
        <div class="picker-section__head">
          <div>
            <h2>Moje szablony</h2>
            <p>Twoje zapisane układy — gotowe do ponownego użycia w każdej chwili.</p>
          </div>
          <div class="picker-custom-io">
            <button type="button" class="btn btn--secondary btn--xs" onclick={onImportCustomTemplates}>
              <FileUp size={13} />
              <span>Importuj JSON</span>
            </button>
            <button
              type="button"
              class="btn btn--secondary btn--xs"
              onclick={onExportCustomTemplates}
              disabled={customTemplates.length === 0}
            >
              <FileDown size={13} />
              <span>Eksportuj JSON</span>
            </button>
          </div>
        </div>

        {#if customTemplates.length > 0}
          <div class="picker-grid">
            {#each customTemplates as tpl (tpl.id)}
              <div class="custom-tpl-wrap">
                <button
                  type="button"
                  class={['picker-card', tpl.id === activeTemplateId ? 'picker-card--active' : ''].join(' ')}
                  onclick={() => onSelectTemplate(tpl)}
                  title={tpl.description}
                >
                  <div class="picker-card__thumb">
                    <TemplateThumb template={tpl} active={tpl.id === activeTemplateId} />
                  </div>
                  <div class="picker-card__meta">
                    <span class="picker-card__name">{tpl.name}</span>
                    <span class="picker-card__info">
                      {tpl.slots.length} {tpl.slots.length === 1 ? 'ramka' : tpl.slots.length < 5 ? 'ramki' : 'ramek'}{tpl.tilesX > 1 ? ` · ${tpl.tilesX} sl.` : ''}
                    </span>
                  </div>
                </button>
                <div class="custom-tpl-actions">
                  <button
                    type="button"
                    class="custom-tpl-btn"
                    onclick={() => onRenameCustomTemplate(tpl)}
                    title="Zmień nazwę"
                    aria-label="Zmień nazwę {tpl.name}"
                  >
                    <Pencil size={12} />
                  </button>
                  <button
                    type="button"
                    class="custom-tpl-btn custom-tpl-btn--danger"
                    onclick={() => onDeleteCustomTemplate(tpl)}
                    title="Usuń szablon"
                    aria-label="Usuń {tpl.name}"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            {/each}
          </div>
        {:else}
          <div class="picker-empty-custom">
            Nie masz jeszcze zapisanych szablonów. Podczas edycji kliknij <strong>„Zapisz układ”</strong> w górnym pasku, aby zachować swój układ tutaj.
          </div>
        {/if}
      </section>

      <!-- GOTOWE SZABLONY -->
      <section class="picker-section">
        <div class="picker-section__head">
          <div>
            <h2>Gotowe szablony</h2>
            <p>Wybierz punkt wyjścia — w edytorze możesz dowolnie dodawać ramki, bloki slajdów i napisy.</p>
          </div>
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

        <div class="count-filter-row" role="tablist" aria-label="Filtr po liczbie zdjęć">
          {#each COUNT_FILTERS as cf (cf.id)}
            <button
              type="button"
              role="tab"
              aria-selected={countFilter === cf.id}
              class={['count-pill', countFilter === cf.id ? 'count-pill--active' : ''].join(' ')}
              onclick={() => (countFilter = cf.id)}
            >
              {cf.label}
            </button>
          {/each}
        </div>

        <div class="picker-grid">
          {#each filteredTemplates as tpl (tpl.id)}
            <button
              type="button"
              class={['picker-card picker-card--visual', tpl.id === activeTemplateId ? 'picker-card--active' : ''].join(' ')}
              onclick={() => onSelectTemplate(tpl)}
              title={`${tpl.name} — ${tpl.description}`}
              aria-label={`${tpl.name} (${tpl.slots.length} zdjęć${tpl.tilesX > 1 ? `, ${tpl.tilesX} slajdów` : ''})`}
            >
              <div class="picker-card__thumb picker-card__thumb--large">
                <TemplateThumb template={tpl} active={tpl.id === activeTemplateId} large={true} />
              </div>
              <div class="picker-card__hover-meta">
                <span class="picker-card__name">{tpl.name}</span>
                <span class="picker-card__info">
                  {tpl.slots.length} zdj.{tpl.tilesX > 1 ? ` · ${tpl.tilesX} sl.` : ''}
                </span>
              </div>
            </button>
          {/each}
        </div>
      </section>
    </div>
  </main>
</div>
