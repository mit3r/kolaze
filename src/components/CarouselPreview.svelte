<script lang="ts">
  import { Download } from '@lucide/svelte'
  import type {
    CanvasStyle,
    CollageTemplate,
    FormatSpec,
    PhotoAsset,
    SlotTransform,
    TextItem,
  } from '../types'
  import { renderTileThumbnailDataUrl } from '../utils/canvasRenderer'

  interface Props {
    template: CollageTemplate
    format: FormatSpec
    style: CanvasStyle
    photos: Record<string, PhotoAsset>
    slotTransforms: Record<string, SlotTransform>
    texts: TextItem[]
    onDownloadTile: (tileIndex: number) => void
    onJumpToTile?: (tileIndex: number) => void
  }

  let {
    template,
    format,
    style,
    photos,
    slotTransforms,
    texts,
    onDownloadTile,
    onJumpToTile,
  }: Props = $props()

  let tileUrls = $state<string[]>([])

  $effect(() => {
    const _tpl = template
    const _fmt = format
    const _style = style
    const _photos = photos
    const _transforms = slotTransforms
    const _texts = texts

    if (_tpl.tilesX <= 1) {
      tileUrls = []
      return
    }

    // Mniejsze miniaturki przy 10–20 kafelkach dla super płynnego działania
    const thumbW = _tpl.tilesX >= 10 ? 110 : 160
    const delay = _tpl.tilesX >= 10 ? 180 : 100

    const timer = window.setTimeout(() => {
      try {
        const urls: string[] = []
        for (let i = 0; i < _tpl.tilesX; i++) {
          urls.push(
            renderTileThumbnailDataUrl(
              _tpl,
              _fmt,
              _style,
              _transforms,
              _photos,
              _texts,
              i,
              thumbW,
            ),
          )
        }
        tileUrls = urls
      } catch {
        tileUrls = []
      }
    }, delay)

    return () => window.clearTimeout(timer)
  })
</script>

{#if template.tilesX > 1}
  <div class="carousel-preview">
    <div class="carousel-preview__header">
      <span>Podgląd kafelków ({template.tilesX} × {format.width}×{format.height} px)</span>
      <span class="carousel-preview__hint">
        {#if template.tilesX > 4}
          Kliknij slajd, aby przewinąć edytor
        {:else}
          Linie cięcia znikają przy pobieraniu
        {/if}
      </span>
    </div>
    <div class="carousel-preview__strip">
      {#each Array(template.tilesX) as _, i (i)}
        <div class="carousel-tile-card">
          <button
            type="button"
            class="carousel-tile-card__frame"
            onclick={() => onJumpToTile?.(i)}
            title="Przejdź do kafelka {i + 1}"
          >
            {#if tileUrls[i]}
              <img src={tileUrls[i]} alt="Podgląd kafelka {i + 1}" />
            {:else}
              <div class="carousel-tile-card__loading"></div>
            {/if}
            <span class="carousel-tile-card__badge">{i + 1}</span>
          </button>
          <button
            type="button"
            class="carousel-tile-card__btn"
            onclick={() => onDownloadTile(i)}
            title="Pobierz kafelek {i + 1}"
          >
            <Download size={12} />
            <span>#{i + 1}</span>
          </button>
        </div>
      {/each}
    </div>
  </div>
{/if}
