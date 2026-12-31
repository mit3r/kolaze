<script lang="ts">
  import { INSTAGRAM_FORMATS } from '../data/formats'
  import type { CollageTemplate } from '../types'

  interface Props {
    template: CollageTemplate
    active?: boolean
    large?: boolean
  }

  let { template, active = false, large = false }: Props = $props()

  const fmt = $derived(INSTAGRAM_FORMATS[template.defaultFormatId])
  // Dla bardzo szerokich serii (10-20 kafelków) pokaż w miniaturce reprezentatywny wycinek max 6 kafelków
  const visibleTiles = $derived(Math.min(template.tilesX, 6))
  const totalRatio = $derived((fmt.width * visibleTiles) / fmt.height)

  const dims = $derived.by(() => {
    const maxW = 92
    const maxH = 54
    let w = maxW
    let h = w / totalRatio
    if (h > maxH) {
      h = maxH
      w = h * totalRatio
    }
    return {
      w,
      h,
      startX: (100 - w) / 2,
      startY: (60 - h) / 2,
    }
  })

  const cropFraction = $derived(visibleTiles / template.tilesX)

  const slotShapes = $derived.by(() => {
    const sorted = [...template.slots]
      .filter((s) => s.x < cropFraction + 0.01)
      .sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0))

    return sorted.map((slot) => {
      const normX = slot.x / cropFraction
      const normW = Math.min(slot.w / cropFraction, Math.max(0.01, 1 - normX))
      const sx = dims.startX + normX * dims.w
      const sy = dims.startY + slot.y * dims.h
      const sw = normW * dims.w
      const sh = slot.h * dims.h
      const pad = slot.noGap ? 0 : 1
      return {
        id: slot.id,
        sx,
        sy,
        sw,
        sh,
        cx: sx + sw / 2,
        cy: sy + sh / 2,
        rotation: slot.rotation ?? 0,
        polaroid: Boolean(slot.polaroid),
        innerX: sx + (slot.polaroid ? 1.1 : pad),
        innerY: sy + (slot.polaroid ? 1.1 : pad),
        innerW: Math.max(1.5, sw - (slot.polaroid ? 2.2 : pad * 2)),
        innerH: Math.max(1.5, sh - (slot.polaroid ? 3.2 : pad * 2)),
        rx: slot.polaroid ? 0.8 : (template.defaults?.radius ?? 0) > 0 ? 1.5 : 0.4,
      }
    })
  })

  const seamXs = $derived(
    visibleTiles > 1
      ? Array.from({ length: visibleTiles - 1 }, (_, idx) => dims.startX + ((idx + 1) / visibleTiles) * dims.w)
      : [],
  )
</script>

<svg viewBox="0 0 100 60" class={['thumb-svg', large ? 'thumb-svg--large' : ''].filter(Boolean).join(' ')} aria-hidden="true">
  <rect
    x={dims.startX}
    y={dims.startY}
    width={dims.w}
    height={dims.h}
    rx={2}
    fill={template.defaults?.background ?? '#FFFFFF'}
    stroke={active ? '#C26148' : '#D5CEC3'}
    stroke-width={active ? 1.5 : 1}
  />

  {#each slotShapes as s (s.id)}
    <g transform={s.rotation ? `rotate(${s.rotation} ${s.cx} ${s.cy})` : undefined}>
      {#if s.polaroid}
        <rect
          x={s.sx}
          y={s.sy}
          width={s.sw}
          height={s.sh}
          rx={0.8}
          fill="#FFFFFF"
          stroke="#CBC3B8"
          stroke-width={0.5}
        />
      {/if}
      <rect
        x={s.innerX}
        y={s.innerY}
        width={s.innerW}
        height={s.innerH}
        rx={s.rx}
        fill={active ? '#DF9E8B' : '#CBC3B8'}
        stroke={active ? '#C26148' : '#B5ACA0'}
        stroke-width={0.45}
      />
    </g>
  {/each}

  {#if template.texts && template.texts.length > 0}
    {#each template.texts as t (t.id)}
      {#if t.x < cropFraction}
        <rect
          x={dims.startX + (t.x / cropFraction) * dims.w - 7}
          y={dims.startY + t.y * dims.h - 1.5}
          width={14}
          height={3}
          rx={1.5}
          fill={active ? '#B85B43' : '#6E655B'}
          opacity={0.85}
        />
      {/if}
    {/each}
  {/if}

  {#each seamXs as lineX (lineX)}
    <line
      x1={lineX}
      y1={dims.startY}
      x2={lineX}
      y2={dims.startY + dims.h}
      stroke="#C26148"
      stroke-width={0.85}
      stroke-dasharray="2 1.5"
      opacity={0.85}
    />
  {/each}

  {#if template.tilesX > visibleTiles}
    <rect x={dims.startX + dims.w - 18} y={dims.startY + dims.h - 10} width={17} height={9} rx={3} fill="#221E1A" opacity={0.82} />
    <text
      x={dims.startX + dims.w - 9.5}
      y={dims.startY + dims.h - 3.3}
      fill="#FFFFFF"
      font-size="6.2"
      font-weight="700"
      text-anchor="middle"
    >
      ×{template.tilesX}
    </text>
  {/if}
</svg>

<style>
  .thumb-svg {
    width: 100%;
    height: 56px;
    display: block;
  }

  .thumb-svg--large {
    height: auto;
    aspect-ratio: 100 / 60;
  }
</style>
