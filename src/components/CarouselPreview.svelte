<script lang="ts">
  import { Download } from '@lucide/svelte'
  import type {
    CanvasStyle,
    CollageTemplate,
    FormatSpec,
    PhotoAsset,
    SlotTransform,
  } from '../types'
  import { renderCollageToCanvas } from '../utils/canvasRenderer'

  interface Props {
    template: CollageTemplate
    format: FormatSpec
    style: CanvasStyle
    photos: Record<string, PhotoAsset>
    slotTransforms: Record<string, SlotTransform>
    onDownloadTile: (tileIndex: number) => void
  }

  let {
    template,
    format,
    style,
    photos,
    slotTransforms,
    onDownloadTile,
  }: Props = $props()

  let tileUrls = $state<string[]>([])

  $effect(() => {
    const _tpl = template
    const _fmt = format
    const _style = style
    const _photos = photos
    const _transforms = slotTransforms

    if (_tpl.tilesX <= 1) {
      tileUrls = []
      return
    }

    const timer = window.setTimeout(() => {
      try {
        const previewStyle: CanvasStyle = { ..._style, exportScale: 1 }
        const master = renderCollageToCanvas(_tpl, _fmt, previewStyle, _transforms, _photos)
        const thumbW = 240
        const thumbH = Math.round((_fmt.height / _fmt.width) * thumbW)
        const urls: string[] = []

        const tileCanvas = document.createElement('canvas')
        tileCanvas.width = thumbW
        tileCanvas.height = thumbH
        const ctx = tileCanvas.getContext('2d')
        if (!ctx) return

        for (let i = 0; i < _tpl.tilesX; i++) {
          ctx.clearRect(0, 0, thumbW, thumbH)
          ctx.drawImage(
            master,
            i * _fmt.width,
            0,
            _fmt.width,
            _fmt.height,
            0,
            0,
            thumbW,
            thumbH,
          )
          urls.push(tileCanvas.toDataURL('image/jpeg', 0.85))
        }
        tileUrls = urls
      } catch {
        tileUrls = []
      }
    }, 100)

    return () => window.clearTimeout(timer)
  })
</script>

{#if template.tilesX > 1}
  <div class="carousel-preview">
    <div class="carousel-preview__header">
      <span>Podgląd kafelków na Instagrama ({template.tilesX} × {format.width}×{format.height} px)</span>
      <span class="carousel-preview__hint">Linie cięcia znikają przy pobieraniu</span>
    </div>
    <div class="carousel-preview__strip">
      {#each Array(template.tilesX) as _, i (i)}
        <div class="carousel-tile-card">
          <div class="carousel-tile-card__frame">
            {#if tileUrls[i]}
              <img src={tileUrls[i]} alt="Podgląd kafelka {i + 1}" />
            {:else}
              <div class="carousel-tile-card__loading"></div>
            {/if}
            <span class="carousel-tile-card__badge">{i + 1}</span>
          </div>
          <button
            type="button"
            class="carousel-tile-card__btn"
            onclick={() => onDownloadTile(i)}
            title="Pobierz kafelek {i + 1}"
          >
            <Download size={13} />
            <span>Slajd {i + 1}</span>
          </button>
        </div>
      {/each}
    </div>
  </div>
{/if}
