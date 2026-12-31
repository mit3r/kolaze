<script lang="ts">
  import { INSTAGRAM_FORMATS } from '../data/formats'
  import type { CollageTemplate } from '../types'

  interface Props {
    template: CollageTemplate
    active?: boolean
  }

  let { template, active = false }: Props = $props()

  const fmt = $derived(INSTAGRAM_FORMATS[template.defaultFormatId])
  const totalRatio = $derived((fmt.width * template.tilesX) / fmt.height)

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

  const sortedSlots = $derived(
    [...template.slots].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0)),
  )
</script>

<svg viewBox="0 0 100 60" class="thumb-svg" aria-hidden="true">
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

  {#each sortedSlots as slot (slot.id)}
    {@const sx = dims.startX + slot.x * dims.w}
    {@const sy = dims.startY + slot.y * dims.h}
    {@const sw = slot.w * dims.w}
    {@const sh = slot.h * dims.h}
    {@const cx = sx + sw / 2}
    {@const cy = sy + sh / 2}
    {@const pad = slot.noGap ? 0 : 1.1}
    {@const rx = slot.polaroid ? 1 : (template.defaults?.radius ?? 0) > 0 ? 1.5 : 0.4}
    <g transform={slot.rotation ? `rotate(${slot.rotation} ${cx} ${cy})` : undefined}>
      {#if slot.polaroid}
        <rect
          x={sx}
          y={sy}
          width={sw}
          height={sh}
          rx={0.8}
          fill="#FFFFFF"
          stroke="#CBC3B8"
          stroke-width={0.5}
        />
      {/if}
      <rect
        x={sx + (slot.polaroid ? 1.2 : pad)}
        y={sy + (slot.polaroid ? 1.2 : pad)}
        width={Math.max(2, sw - (slot.polaroid ? 2.4 : pad * 2))}
        height={Math.max(2, sh - (slot.polaroid ? 3.8 : pad * 2))}
        {rx}
        fill={active ? '#DF9E8B' : '#CBC3B8'}
        stroke={active ? '#C26148' : '#B5ACA0'}
        stroke-width={0.5}
      />
    </g>
  {/each}

  {#if template.tilesX > 1}
    {#each Array(template.tilesX - 1) as _, idx (idx)}
      {@const lineX = dims.startX + ((idx + 1) / template.tilesX) * dims.w}
      <line
        x1={lineX}
        y1={dims.startY}
        x2={lineX}
        y2={dims.startY + dims.h}
        stroke="#C26148"
        stroke-width={0.9}
        stroke-dasharray="2 1.5"
        opacity={0.85}
      />
    {/each}
  {/if}
</svg>

<style>
  .thumb-svg {
    width: 100%;
    height: 56px;
    display: block;
  }
</style>
