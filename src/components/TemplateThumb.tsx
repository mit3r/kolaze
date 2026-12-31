import { INSTAGRAM_FORMATS } from '../data/formats'
import type { CollageTemplate } from '../types'

interface TemplateThumbProps {
  template: CollageTemplate
  active?: boolean
}

export function TemplateThumb({ template, active = false }: TemplateThumbProps) {
  const fmt = INSTAGRAM_FORMATS[template.defaultFormatId]
  const totalRatio = (fmt.width * template.tilesX) / fmt.height

  // Dopasuj miniaturkę do boxu 100 x 56
  const maxW = 92
  const maxH = 54
  let w = maxW
  let h = w / totalRatio
  if (h > maxH) {
    h = maxH
    w = h * totalRatio
  }

  const startX = (100 - w) / 2
  const startY = (60 - h) / 2
  const sortedSlots = [...template.slots].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0))

  return (
    <svg
      viewBox="0 0 100 60"
      className="w-full h-14 block"
      aria-hidden="true"
    >
      <rect
        x={startX}
        y={startY}
        width={w}
        height={h}
        rx={2}
        fill={template.defaults?.background ?? '#FFFFFF'}
        stroke={active ? '#C26148' : '#D5CEC3'}
        strokeWidth={active ? 1.5 : 1}
      />

      {sortedSlots.map((slot) => {
        const sx = startX + slot.x * w
        const sy = startY + slot.y * h
        const sw = slot.w * w
        const sh = slot.h * h
        const cx = sx + sw / 2
        const cy = sy + sh / 2
        const pad = slot.noGap ? 0 : 1.1
        const rx = slot.polaroid ? 1 : Math.min(2, (template.defaults?.radius ?? 0) > 0 ? 1.5 : 0.4)

        return (
          <g
            key={slot.id}
            transform={slot.rotation ? `rotate(${slot.rotation} ${cx} ${cy})` : undefined}
          >
            {slot.polaroid && (
              <rect
                x={sx}
                y={sy}
                width={sw}
                height={sh}
                rx={0.8}
                fill="#FFFFFF"
                stroke="#CBC3B8"
                strokeWidth={0.5}
              />
            )}
            <rect
              x={sx + (slot.polaroid ? 1.2 : pad)}
              y={sy + (slot.polaroid ? 1.2 : pad)}
              width={Math.max(2, sw - (slot.polaroid ? 2.4 : pad * 2))}
              height={Math.max(2, sh - (slot.polaroid ? 3.8 : pad * 2))}
              rx={rx}
              fill={active ? '#DF9E8B' : '#CBC3B8'}
              stroke={active ? '#C26148' : '#B5ACA0'}
              strokeWidth={0.5}
            />
          </g>
        )
      })}

      {/* Linie podziału kafelków karuzeli */}
      {template.tilesX > 1 &&
        Array.from({ length: template.tilesX - 1 }).map((_, idx) => {
          const lineX = startX + ((idx + 1) / template.tilesX) * w
          return (
            <line
              key={idx}
              x1={lineX}
              y1={startY}
              x2={lineX}
              y2={startY + h}
              stroke="#C26148"
              strokeWidth={0.9}
              strokeDasharray="2 1.5"
              opacity={0.85}
            />
          )
        })}
    </svg>
  )
}
