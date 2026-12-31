<script lang="ts">
  import type { TileLayoutPreset } from '../types'

  interface Props {
    preset: TileLayoutPreset
  }

  let { preset }: Props = $props()

  const sorted = $derived([...preset.slots].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0)))
</script>

<svg viewBox="0 0 40 52" class="tile-layout-svg" aria-hidden="true">
  <rect
    x="2"
    y="2"
    width="36"
    height="48"
    rx="3"
    fill="#FAF7F2"
    stroke="#D4CABD"
    stroke-width="1"
  />
  {#if sorted.length === 0}
    <line x1="12" y1="18" x2="28" y2="34" stroke="#B5ACA0" stroke-width="1.2" stroke-dasharray="2 2" />
    <line x1="28" y1="18" x2="12" y2="34" stroke="#B5ACA0" stroke-width="1.2" stroke-dasharray="2 2" />
  {:else}
    {#each sorted as slot, i (i)}
      {@const sx = 3 + slot.x * 34}
      {@const sy = 3 + slot.y * 46}
      {@const sw = Math.max(2, slot.w * 34)}
      {@const sh = Math.max(2, slot.h * 46)}
      {@const cx = sx + sw / 2}
      {@const cy = sy + sh / 2}
      <g transform={slot.rotation ? `rotate(${slot.rotation} ${cx} ${cy})` : undefined}>
        {#if slot.polaroid}
          <rect
            x={sx}
            y={sy}
            width={sw}
            height={sh}
            rx="1"
            fill="#FFFFFF"
            stroke="#C7BEB2"
            stroke-width="0.6"
          />
          <rect
            x={sx + 1.2}
            y={sy + 1.2}
            width={Math.max(1.5, sw - 2.4)}
            height={Math.max(1.5, sh - 3.6)}
            rx="0.6"
            fill="#C9BFB2"
          />
        {:else}
          <rect
            x={sx}
            y={sy}
            width={sw}
            height={sh}
            rx="1.4"
            fill="#C9BFB2"
            stroke="#B1A698"
            stroke-width="0.5"
          />
        {/if}
      </g>
    {/each}
  {/if}
</svg>

<style>
  .tile-layout-svg {
    width: 34px;
    height: 44px;
    display: block;
    flex-shrink: 0;
  }
</style>
