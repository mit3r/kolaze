import type {
  CarouselPatternId,
  CollageSlot,
  CollageTemplate,
  FormatId,
  TextItem,
} from '../types'

function getTileAspect(formatId: FormatId): number {
  if (formatId === 'ig-story') return 9 / 16
  if (formatId === 'ig-3-4') return 3 / 4
  if (formatId === 'ig-4-5') return 4 / 5
  if (formatId === 'ig-wide') return 1.91
  return 1
}

/**
 * Wymusza klasyczne proporcje Polaroida (5:6, czyli wysokość = 1.2 × szerokość w pikselach)
 * na podstawie bieżącego formatu i liczby slajdów, utrzymując środek ramki w tym samym miejscu.
 */
export function fitSlotToPolaroidRatio(
  slot: CollageSlot,
  tilesX: number,
  formatId: FormatId,
): CollageSlot {
  if (!slot.polaroid) return slot
  const POLAROID_H_PER_W = 1.2
  const worldW = tilesX * getTileAspect(formatId)
  const cx = slot.x + slot.w / 2
  const cy = slot.y + slot.h / 2

  let w = slot.w
  let h = w * worldW * POLAROID_H_PER_W

  const maxH = 0.92
  const maxW = 0.94
  if (h > maxH) {
    h = maxH
    w = h / (worldW * POLAROID_H_PER_W)
  }
  if (w > maxW) {
    w = maxW
    h = w * worldW * POLAROID_H_PER_W
  }

  return {
    ...slot,
    w,
    h,
    x: Math.max(0.005, Math.min(1 - w - 0.005, cx - w / 2)),
    y: Math.max(0.02, Math.min(1 - h - 0.02, cy - h / 2)),
    lockAspect: true,
    noGap: true,
  }
}

const gridSlots = (cols: number, rows: number, prefix = 's'): CollageSlot[] => {
  const slots: CollageSlot[] = []
  const w = 1 / cols
  const h = 1 / rows
  let i = 1
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      slots.push({
        id: `${prefix}-${i++}`,
        x: c * w,
        y: r * h,
        w,
        h,
      })
    }
  }
  return slots
}

/**
 * Oblicza estetyczny podział `count` zdjęć na jednym kafelku (slajdzie).
 * Dla pionowych formatów (np. Story 9:16) preferuje mniej kolumn i więcej wierszy.
 */
function pickTileGrid(count: number, formatId: FormatId): { cols: number; rows: number } {
  const isTall = formatId === 'ig-story' || formatId === 'ig-4-5' || formatId === 'ig-3-4'
  if (count <= 1) return { cols: 1, rows: 1 }
  if (count === 2) return { cols: 1, rows: 2 }
  if (count === 3) return isTall ? { cols: 1, rows: 3 } : { cols: 2, rows: 2 }
  if (count === 4) return { cols: 2, rows: 2 }
  if (count === 5) return isTall ? { cols: 2, rows: 3 } : { cols: 3, rows: 2 }
  if (count === 6) return isTall ? { cols: 2, rows: 3 } : { cols: 3, rows: 2 }
  if (count === 7) return isTall ? { cols: 2, rows: 4 } : { cols: 3, rows: 3 }
  if (count === 8) return isTall ? { cols: 2, rows: 4 } : { cols: 4, rows: 2 }
  if (count === 9) return { cols: 3, rows: 3 }
  const cols = isTall ? Math.ceil(Math.sqrt(count * 0.72)) : Math.ceil(Math.sqrt(count * 1.15))
  const rows = Math.ceil(count / cols)
  return { cols, rows }
}

function buildSlotsForTile(
  tileIndex: number,
  tW: number,
  count: number,
  patternId: CarouselPatternId,
  formatId: FormatId,
  nextId: () => string,
): CollageSlot[] {
  if (count <= 0) return []
  const base = tileIndex * tW
  const result: CollageSlot[] = []

  if (count === 1) {
    if (patternId === 'polaroid-spaced' || patternId === 'polaroid-overlap') {
      const tilt = tileIndex % 2 === 0 ? -1.8 : 1.6
      const yOffset = tileIndex % 2 === 0 ? 0.13 : 0.17
      const h = formatId === 'ig-story' ? 0.66 : 0.74
      result.push({
        id: nextId(),
        x: base + tW * 0.1,
        y: yOffset,
        w: tW * 0.8,
        h,
        rotation: patternId === 'polaroid-overlap' ? tilt * 1.6 : tilt,
        polaroid: true,
        noGap: true,
        zIndex: 1,
      })
    } else {
      result.push({
        id: nextId(),
        x: base + tW * 0.06,
        y: 0.06,
        w: tW * 0.88,
        h: 0.88,
      })
    }
    return result
  }

  const isPolaroid =
    patternId === 'polaroid-spaced' || patternId === 'polaroid-overlap' || patternId === 'scrapbook'
  const isOverlap = patternId === 'polaroid-overlap' || patternId === 'scrapbook'

  if (isPolaroid) {
    const { cols, rows } = pickTileGrid(count, formatId)
    const padX = isOverlap ? 0.05 : 0.07
    const padY = isOverlap ? 0.04 : 0.05
    const availW = 1 - padX * 2
    const availH = 1 - padY * 2
    const gapX = isOverlap ? 0.01 : Math.min(0.05, 0.1 / cols)
    const gapY = isOverlap ? -0.025 : Math.min(0.035, 0.09 / rows)
    const cellH = (availH - gapY * (rows - 1)) / rows

    let placed = 0
    for (let r = 0; r < rows && placed < count; r++) {
      const remaining = count - placed
      const itemsInRow = r === rows - 1 ? remaining : Math.min(cols, remaining)
      const cellW = (availW - gapX * (itemsInRow - 1)) / itemsInRow
      for (let c = 0; c < itemsInRow; c++) {
        const tiltBase = ((tileIndex + r + c) % 2 === 0 ? -1 : 1) * (isOverlap ? 3.2 : 1.6)
        const jitterX = isOverlap ? ((placed % 2 === 0 ? -1 : 1) * 0.018) : 0
        const jitterY = isOverlap ? ((c % 2 === 0 ? -1 : 1) * 0.012) : 0
        result.push({
          id: nextId(),
          x: Math.max(0.005, base + tW * Math.max(0.02, Math.min(0.98 - cellW, padX + c * (cellW + gapX) + jitterX))),
          y: Math.max(0.015, Math.min(0.985 - cellH, padY + r * (cellH + gapY) + jitterY)),
          w: tW * cellW,
          h: cellH,
          rotation: tiltBase,
          polaroid: true,
          noGap: true,
          zIndex: isOverlap ? (placed % 4) + 1 : 1,
        })
        placed++
      }
    }
    return result
  }

  // Klasyczny i magazynowy: zbalansowana siatka bez pustych dziur w ostatnim wierszu
  if (count === 3 && formatId === 'ig-story' && tileIndex % 2 === 1) {
    // Rytmiczna wariacja: 1 większe u góry + 2 mniejsze na dole
    result.push({ id: nextId(), x: base + tW * 0.06, y: 0.05, w: tW * 0.88, h: 0.56 })
    result.push({ id: nextId(), x: base + tW * 0.06, y: 0.61, w: tW * 0.44, h: 0.34 })
    result.push({ id: nextId(), x: base + tW * 0.5, y: 0.61, w: tW * 0.44, h: 0.34 })
    return result
  }

  const { cols, rows } = pickTileGrid(count, formatId)
  const padX = 0.06
  const padY = 0.05
  const availW = 1 - padX * 2
  const availH = 1 - padY * 2
  const cellH = availH / rows

  let placed = 0
  for (let r = 0; r < rows && placed < count; r++) {
    const remaining = count - placed
    const itemsInRow = r === rows - 1 ? remaining : Math.min(cols, remaining)
    const cellW = availW / itemsInRow
    for (let c = 0; c < itemsInRow; c++) {
      result.push({
        id: nextId(),
        x: base + tW * (padX + c * cellW),
        y: padY + r * cellH,
        w: tW * cellW,
        h: cellH,
      })
      placed++
    }
  }

  return result
}

function buildScrapbookSlots(
  tilesX: number,
  totalSlots: number,
  formatId: FormatId,
  nextId: () => string,
): CollageSlot[] {
  const result: CollageSlot[] = []
  const tW = 1 / tilesX
  const seedBase = Date.now() ^ Math.floor(Math.random() * 0xffffffff)
  let seed = seedBase >>> 0 || 1337
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }

  // Dla pionowych Story polaroidy są nieco węższe proporcjonalnie do wysokości,
  // dzięki czemu mają naturalny kształt klasycznej odbitki
  const isTall = formatId === 'ig-story' || formatId === 'ig-3-4' || formatId === 'ig-4-5'
  const tileAspect = getTileAspect(formatId)
  const worldW = tilesX * tileAspect

  const wMin = tilesX === 1 ? 0.44 : isTall ? 0.52 : 0.36
  const wMax = tilesX === 1 ? 0.62 : isTall ? 0.7 : 0.5

  interface PlacedBox {
    x: number // normalized 0..1 of full canvas
    y: number
    w: number
    h: number
    cxWorld: number
    cyWorld: number
    rotation: number
  }

  const placed: PlacedBox[] = []

  const overlapArea = (a: PlacedBox, b: PlacedBox): number => {
    const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x))
    const iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
    return ix * iy
  }

  const scoreCandidate = (cand: PlacedBox): number => {
    if (placed.length === 0) return 100
    let minDist = Infinity
    let maxOverlapRatio = 0
    let totalOverlapRatio = 0

    for (const p of placed) {
      const dx = cand.cxWorld - p.cxWorld
      const dy = cand.cyWorld - p.cyWorld
      const d = Math.hypot(dx, dy)
      if (d < minDist) minDist = d

      const ov = overlapArea(cand, p)
      if (ov > 0) {
        const minArea = Math.min(cand.w * cand.h, p.w * p.h)
        const ratio = minArea > 0 ? ov / minArea : 0
        if (ratio > maxOverlapRatio) maxOverlapRatio = ratio
        totalOverlapRatio += ratio
      }
    }

    // Mocno karzemy zbytnie przykrycie innego polaroida (powyżej ~28%),
    // ale lekkie, estetyczne zachodzenie krawędzi (5–22%) jest jak najbardziej OK!
    const heavyOverlapPenalty = maxOverlapRatio > 0.28 ? (maxOverlapRatio - 0.28) * 6.5 : 0
    const crowdPenalty = totalOverlapRatio * 0.45
    return minDist - heavyOverlapPenalty - crowdPenalty
  }

  const makeBox = (cxNorm: number, cyNorm: number): PlacedBox => {
    // Dokładne klasyczne proporcje Polaroida (3.5×4.2" = 5:6, wysokość = 1.2 × szerokość)
    const slotTileW = wMin + rand() * (wMax - wMin)
    const w = Math.min(0.92, slotTileW * tW)
    const polaroidRatio = 1.2
    const rawH = w * worldW * polaroidRatio
    const h = Math.max(0.24, Math.min(0.62, rawH))
    const finalW = h === rawH ? w : (h / (worldW * polaroidRatio))
    const x = Math.max(0.006, Math.min(1 - finalW - 0.006, cxNorm - finalW / 2))
    const y = Math.max(0.025, Math.min(1 - h - 0.025, cyNorm - h / 2))
    const sign = rand() < 0.5 ? -1 : 1
    const rotation = Math.round(sign * (2.5 + rand() * 7.5) * 2) / 2
    return {
      x,
      y,
      w: finalW,
      h,
      cxWorld: (x + finalW / 2) * worldW,
      cyWorld: y + h / 2,
      rotation,
    }
  }

  // 1) Najpierw po jednym polaroidzie przecinającym KAŻDĄ granicę slajdów (z naprzemiennymi wysokościami Y),
  // żeby przejścia między slajdami zawsze były ciekawe i nigdy nie skupiały się w jednym pasie.
  const seamTargets: number[] = []
  if (tilesX >= 2) {
    for (let s = 1; s < tilesX; s++) seamTargets.push(s)
  }
  const usedForSeams = Math.min(totalSlots, seamTargets.length)
  for (let i = 0; i < usedForSeams; i++) {
    const seam = seamTargets[i]
    const cxTile = seam + (rand() - 0.5) * 0.18
    const targetY = i % 3 === 0 ? 0.28 : i % 3 === 1 ? 0.72 : 0.5
    const cy = Math.max(0.2, Math.min(0.8, targetY + (rand() - 0.5) * 0.1))
    placed.push(makeBox(cxTile * tW, cy))
  }

  // 2) Pozostałe polaroidy rozkładamy algorytmem best-candidate (Poisson-like):
  // z 28 losowych kandydatów wybieramy ten o najlepszej odległości i umiarkowanym nakładaniu.
  const CANDIDATES = 28
  for (let i = usedForSeams; i < totalSlots; i++) {
    let best: PlacedBox | null = null
    let bestScore = -Infinity

    for (let c = 0; c < CANDIDATES; c++) {
      // Mieszamy pełny losowy rozkład z delikatną zachętą do równomiernego pokrycia osi X
      const stratify = c < 10
      const baseTile = stratify
        ? (((i - usedForSeams + rand()) / Math.max(1, totalSlots - usedForSeams)) * tilesX)
        : rand() * tilesX
      const cxNorm = Math.max(0.04, Math.min(0.96, baseTile * tW))
      const cyNorm = 0.18 + rand() * 0.64
      const cand = makeBox(cxNorm, cyNorm)
      const score = scoreCandidate(cand)
      if (score > bestScore) {
        bestScore = score
        best = cand
      }
    }

    if (best) placed.push(best)
  }

  // 3) Sortujemy finalne polaroidy od lewej do prawej (oś X, przy remisie po Y)
  placed.sort((a, b) => {
    const ax = a.x + a.w / 2
    const bx = b.x + b.w / 2
    if (Math.abs(ax - bx) > 0.015) return ax - bx
    return a.y + a.h / 2 - (b.y + b.h / 2)
  })

  // Tworzymy docelowe sloty z subtelnym, naprzemiennym zIndex (ładne przeplatanie warstw)
  placed.forEach((box, idx) => {
    result.push({
      id: nextId(),
      x: box.x,
      y: box.y,
      w: box.w,
      h: box.h,
      rotation: box.rotation,
      polaroid: true,
      noGap: true,
      lockAspect: true,
      zIndex: (idx % 3) + 1 + (idx % 2 === 0 ? 1 : 0),
    })
  })

  return result
}

/**
 * Generator dynamicznych karuzel i serii Instagram Story (od 1 do 20 kafelków).
 * Opcjonalny parametr `targetSlots` pozwala wybrać dokładną liczbę miejsc na zdjęcia
 * niezależnie od liczby kafelków (np. 20 slajdów Story i 45 lub 60 miejsc na zdjęcia).
 */
export function buildMultiTileTemplate(
  tilesX: number,
  patternId: CarouselPatternId = 'editorial',
  formatId: FormatId = tilesX >= 10 ? 'ig-story' : 'ig-4-5',
  targetSlots?: number,
): CollageTemplate {
  const clampedTiles = Math.max(1, Math.min(20, Math.round(tilesX)))
  const slots: CollageSlot[] = []
  const texts: TextItem[] = []
  const tW = 1 / clampedTiles
  let idx = 1

  const nextId = () => `dyn-${idx++}`

  if (patternId === 'blank') {
    return {
      id: `gen-${clampedTiles}-blank-${formatId}`,
      name: `Puste · ${clampedTiles} kafelków`,
      category: formatId === 'ig-story' ? 'story' : 'carousel',
      tilesX: clampedTiles,
      defaultFormatId: formatId,
      description: `Puste płótno na ${clampedTiles} slajdów — dodawaj i układaj kafelki w trybie Edycja.`,
      slots: [],
      isDynamic: true,
      patternId,
      defaults: { margin: 0, gap: 12, radius: 8, background: '#FAF7F2' },
    }
  }

  if (patternId === 'panorama') {
    slots.push({ id: nextId(), x: 0, y: 0, w: 1, h: 1, noGap: true })
    return {
      id: `gen-${clampedTiles}-panorama-${formatId}`,
      name: `Panorama · ${clampedTiles} kafelków`,
      category: formatId === 'ig-story' ? 'story' : 'carousel',
      tilesX: clampedTiles,
      defaultFormatId: formatId,
      description: `Jedno szerokie zdjęcie płynnie rozdzielone na ${clampedTiles} slajdów.`,
      slots,
      isDynamic: true,
      patternId,
      defaults: { margin: 0, gap: 0, radius: 0, background: '#FFFFFF' },
    }
  }

  // Ciągły scrapbook na obu osiach X i Y — polaroidy losowo nachodzą na siebie i przecinają krawędzie slajdów!
  if (patternId === 'scrapbook') {
    const hasCustomCount = typeof targetSlots === 'number' && Number.isFinite(targetSlots) && targetSlots > 0
    const count = hasCustomCount
      ? Math.max(1, Math.min(200, Math.round(targetSlots!)))
      : Math.max(3, Math.round(clampedTiles * 2.6))

    const scrapbookSlots = buildScrapbookSlots(clampedTiles, count, formatId, nextId)
    return {
      id: `gen-${clampedTiles}-scrapbook-${formatId}-${Date.now()}`,
      name: `Scrapbook · ${clampedTiles} sl. (${count} zdj.)`,
      category: formatId === 'ig-story' ? 'story' : 'carousel',
      tilesX: clampedTiles,
      defaultFormatId: formatId,
      description: `Ciągły scrapbook: ${count} losowo rozłożonych, nachodzących polaroidów przecinających linie slajdów.`,
      slots: scrapbookSlots,
      isDynamic: true,
      patternId,
      defaults: { margin: 0, gap: 0, radius: 4, background: '#F3ECE2' },
    }
  }

  // Jeśli użytkownik podał własną liczbę miejsc na zdjęcia, rozkładamy ją równomiernie po wszystkich slajdach
  if (typeof targetSlots === 'number' && Number.isFinite(targetSlots) && targetSlots > 0) {
    const clampedSlots = Math.max(1, Math.min(200, Math.round(targetSlots)))
    const baseCount = Math.floor(clampedSlots / clampedTiles)
    const remainder = clampedSlots % clampedTiles

    for (let i = 0; i < clampedTiles; i++) {
      const countForTile = baseCount + (i < remainder ? 1 : 0)
      slots.push(...buildSlotsForTile(i, tW, countForTile, patternId, formatId, nextId))
    }
    const normalizedSlots = slots.map((s) => fitSlotToPolaroidRatio(s, clampedTiles, formatId))

    const patternDefaults: Record<
      Exclude<CarouselPatternId, 'blank' | 'panorama'>,
      { label: string; category: 'story' | 'carousel'; defaults: CollageTemplate['defaults'] }
    > = {
      'story-mix': {
        label: 'Seria Story',
        category: 'story',
        defaults: { margin: 0, gap: 12, radius: 10, background: '#FAF7F2' },
      },
      editorial: {
        label: 'Karuzela',
        category: formatId === 'ig-story' ? 'story' : 'carousel',
        defaults: { margin: 0, gap: 12, radius: 8, background: '#FAF7F2' },
      },
      'polaroid-spaced': {
        label: 'Polaroidy luźne',
        category: formatId === 'ig-story' ? 'story' : 'carousel',
        defaults: { margin: 0, gap: 0, radius: 4, background: '#F3EDE4' },
      },
      'polaroid-overlap': {
        label: 'Polaroidy nakładane',
        category: formatId === 'ig-story' ? 'story' : 'carousel',
        defaults: { margin: 0, gap: 0, radius: 4, background: '#EFEAE2' },
      },
      scrapbook: {
        label: 'Scrapbook',
        category: formatId === 'ig-story' ? 'story' : 'carousel',
        defaults: { margin: 0, gap: 0, radius: 4, background: '#F3ECE2' },
      },
    }

    const meta = patternDefaults[patternId]
    return {
      id: `gen-${clampedTiles}-${patternId}-${formatId}-s${clampedSlots}`,
      name: `${meta.label} · ${clampedTiles} sl. (${clampedSlots} zdj.)`,
      category: meta.category,
      tilesX: clampedTiles,
      defaultFormatId: formatId,
      description: `${clampedTiles} slajdów · ${clampedSlots} miejsc na zdjęcia.`,
      slots: normalizedSlots,
      isDynamic: true,
      patternId,
      defaults: meta.defaults,
    }
  }

  if (patternId === 'polaroid-spaced') {
    // Bez nakładania: każdy kafelek ma 1 polaroid lub 2 ułożone luźno w pionie z bezpiecznym odstępem!
    for (let i = 0; i < clampedTiles; i++) {
      const base = i * tW
      const tiltA = i % 2 === 0 ? -1.8 : 1.6
      const tiltB = i % 2 === 0 ? 1.5 : -1.7

      if (i % 3 === 1 && formatId === 'ig-story') {
        // Dwa oddalone polaroidy jeden pod drugim na Story
        slots.push({
          id: nextId(),
          x: base + tW * 0.14,
          y: 0.06,
          w: tW * 0.72,
          h: 0.39,
          rotation: tiltA,
          polaroid: true,
          noGap: true,
          zIndex: 1,
        })
        slots.push({
          id: nextId(),
          x: base + tW * 0.14,
          y: 0.54,
          w: tW * 0.72,
          h: 0.39,
          rotation: tiltB,
          polaroid: true,
          noGap: true,
          zIndex: 1,
        })
      } else {
        const yOffset = i % 2 === 0 ? 0.13 : 0.17
        const h = formatId === 'ig-story' ? 0.66 : 0.74
        slots.push({
          id: nextId(),
          x: base + tW * 0.1,
          y: yOffset,
          w: tW * 0.8,
          h,
          rotation: tiltA,
          polaroid: true,
          noGap: true,
          zIndex: 1,
        })
      }
    }

    return {
      id: `gen-${clampedTiles}-polaroid-spaced-${formatId}`,
      name: `Polaroidy luźne · ${clampedTiles}`,
      category: formatId === 'ig-story' ? 'story' : 'carousel',
      tilesX: clampedTiles,
      defaultFormatId: formatId,
      description: `Luźno rozłożone polaroidy na ${clampedTiles} slajdach — bez nakładania się.`,
      slots: slots.map((s) => fitSlotToPolaroidRatio(s, clampedTiles, formatId)),
      isDynamic: true,
      patternId,
      defaults: { margin: 0, gap: 0, radius: 4, background: '#F3EDE4' },
    }
  }

  if (patternId === 'polaroid-overlap') {
    for (let i = 0; i < clampedTiles; i++) {
      const base = i * tW
      const isEven = i % 2 === 0
      slots.push({
        id: nextId(),
        x: Math.max(0.01, base + tW * (isEven ? 0.08 : -0.06)),
        y: isEven ? 0.09 : 0.24,
        w: Math.min(tW * 0.92, 0.98 - Math.max(0.01, base + tW * (isEven ? 0.08 : -0.06))),
        h: isEven ? 0.66 : 0.62,
        rotation: isEven ? -3 : 3.2,
        polaroid: true,
        noGap: true,
        zIndex: (i % 4) + 1,
      })
    }

    return {
      id: `gen-${clampedTiles}-polaroid-overlap-${formatId}`,
      name: `Scrapbook · ${clampedTiles} slajdów`,
      category: formatId === 'ig-story' ? 'story' : 'carousel',
      tilesX: clampedTiles,
      defaultFormatId: formatId,
      description: `Nakładające się polaroidy płynnie łączące ${clampedTiles} slajdów.`,
      slots: slots.map((s) => fitSlotToPolaroidRatio(s, clampedTiles, formatId)),
      isDynamic: true,
      patternId,
      defaults: { margin: 0, gap: 0, radius: 4, background: '#EFEAE2' },
    }
  }

  if (patternId === 'story-mix') {
    // Rytmiczna seria Instagram Story — idealna na 10, 15, 20 kafelków!
    for (let i = 0; i < clampedTiles; i++) {
      const base = i * tW
      const m = i % 5
      if (m === 0) {
        // Pełne zdjęcie hero
        slots.push({ id: nextId(), x: base + tW * 0.06, y: 0.06, w: tW * 0.88, h: 0.88 })
      } else if (m === 1) {
        // Góra + dół
        slots.push({ id: nextId(), x: base + tW * 0.06, y: 0.05, w: tW * 0.88, h: 0.43 })
        slots.push({ id: nextId(), x: base + tW * 0.06, y: 0.51, w: tW * 0.88, h: 0.44 })
      } else if (m === 2) {
        // Jedno zdjęcie z oddechem jak polaroid
        slots.push({
          id: nextId(),
          x: base + tW * 0.11,
          y: 0.15,
          w: tW * 0.78,
          h: 0.7,
          rotation: -1.5,
          polaroid: true,
          noGap: true,
          zIndex: 1,
        })
      } else if (m === 3) {
        // Duże u góry + 2 mniejsze na dole
        slots.push({ id: nextId(), x: base + tW * 0.06, y: 0.05, w: tW * 0.88, h: 0.56 })
        slots.push({ id: nextId(), x: base + tW * 0.06, y: 0.63, w: tW * 0.43, h: 0.32 })
        slots.push({ id: nextId(), x: base + tW * 0.51, y: 0.63, w: tW * 0.43, h: 0.32 })
      } else {
        // 3 klatki filmowe pionowo
        slots.push({ id: nextId(), x: base + tW * 0.07, y: 0.05, w: tW * 0.86, h: 0.28 })
        slots.push({ id: nextId(), x: base + tW * 0.07, y: 0.36, w: tW * 0.86, h: 0.28 })
        slots.push({ id: nextId(), x: base + tW * 0.07, y: 0.67, w: tW * 0.86, h: 0.28 })
      }
    }

    texts.push({
      id: 'txt-story-intro',
      text: 'Nasza historia',
      x: tW * 0.5,
      y: 0.84,
      fontFamily: "'Caveat', cursive",
      fontSize: 96,
      color: '#FFFFFF',
      rotation: -2,
      align: 'center',
    })

    return {
      id: `gen-${clampedTiles}-story-mix-${formatId}`,
      name: `Seria Story · ${clampedTiles} kafelków`,
      category: 'story',
      tilesX: clampedTiles,
      defaultFormatId: formatId,
      description: `Różnorodna seria ${clampedTiles} slajdów z gotowymi układami i napisem otwierającym.`,
      slots: slots.map((s) => fitSlotToPolaroidRatio(s, clampedTiles, formatId)),
      texts,
      isDynamic: true,
      patternId,
      defaults: { margin: 0, gap: 14, radius: 10, background: '#FAF7F2' },
    }
  }

  // Domyślny: 'editorial' — płynne zdjęcia przechodzące przez krawędzie kafelków
  for (let i = 0; i < clampedTiles; i++) {
    const base = i * tW
    const m = i % 3
    if (m === 0) {
      slots.push({ id: nextId(), x: base + tW * 0.06, y: 0.08, w: tW * 0.86, h: 0.84 })
    } else if (m === 1) {
      // Kadr przechodzący płynnie z kafelka i do i+1 (jeśli nie ostatni)
      const bridgeW = i < clampedTiles - 1 ? tW * 1.18 : tW * 0.88
      slots.push({ id: nextId(), x: base + tW * 0.04, y: 0.06, w: tW * 0.78, h: 0.44 })
      slots.push({ id: nextId(), x: base + tW * 0.04, y: 0.53, w: bridgeW, h: 0.41 })
    } else {
      slots.push({ id: nextId(), x: base + tW * 0.06, y: 0.08, w: tW * 0.86, h: 0.41 })
      slots.push({ id: nextId(), x: base + tW * 0.28, y: 0.53, w: tW * 0.64, h: 0.39 })
    }
  }

  return {
    id: `gen-${clampedTiles}-editorial-${formatId}`,
    name: `Karuzela · ${clampedTiles} kafelków`,
    category: formatId === 'ig-story' ? 'story' : 'carousel',
    tilesX: clampedTiles,
    defaultFormatId: formatId,
    description: `Płynny układ magazynowy na ${clampedTiles} połączonych slajdów.`,
    slots,
    isDynamic: true,
    patternId,
    defaults: { margin: 0, gap: 16, radius: 8, background: '#FAF7F2' },
  }
}

export const MULTI_TILE_PRESETS = [2, 3, 4, 5, 6, 8, 10, 12, 15, 20] as const

export const CAROUSEL_PATTERNS: { id: CarouselPatternId; label: string }[] = [
  { id: 'scrapbook', label: 'Scrapbook (polaroidy)' },
  { id: 'story-mix', label: 'Seria Story' },
  { id: 'editorial', label: 'Magazyn' },
  { id: 'polaroid-spaced', label: 'Polaroidy luźne' },
  { id: 'polaroid-overlap', label: 'Polaroidy nakładane' },
  { id: 'panorama', label: 'Panorama' },
  { id: 'blank', label: 'Puste (od zera)' },
]

/**
 * Biblioteka gotowych szablonów kolaży.
 * Współrzędne slotów i napisów są znormalizowane 0..1 względem CAŁEGO płótna.
 */
export const COLLAGE_TEMPLATES: CollageTemplate[] = [
  // =========================================================================
  // GOTOWE SZABLONY Z NAPISAMI (pisane czcionki!)
  // =========================================================================
  {
    id: 'text-memories-polaroid',
    name: 'Wspomnienia (napis)',
    category: 'text',
    tilesX: 1,
    defaultFormatId: 'ig-4-5',
    description: 'Dwa luźne polaroidy z ręcznym napisem na środku.',
    slots: [
      { id: 's-1', x: 0.08, y: 0.06, w: 0.43, h: 0.48, rotation: -2, polaroid: true, noGap: true, zIndex: 1 },
      { id: 's-2', x: 0.49, y: 0.36, w: 0.43, h: 0.48, rotation: 2.2, polaroid: true, noGap: true, zIndex: 1 },
    ],
    texts: [
      {
        id: 't-1',
        text: 'Nasze chwile',
        x: 0.5,
        y: 0.91,
        fontFamily: "'Caveat', cursive",
        fontSize: 108,
        color: '#6E4C3E',
        rotation: -1.5,
        align: 'center',
      },
    ],
    defaults: { margin: 18, gap: 0, radius: 4, background: '#F6F0E8' },
  },
  {
    id: 'text-summer-post',
    name: 'Lato 2026 (napis)',
    category: 'text',
    tilesX: 1,
    defaultFormatId: 'ig-4-5',
    description: 'Pełny kadr z eleganckim pisanym tytułem i datą.',
    slots: [{ id: 's-1', x: 0.06, y: 0.05, w: 0.88, h: 0.77 }],
    texts: [
      {
        id: 't-1',
        text: 'Lato 2026',
        x: 0.5,
        y: 0.89,
        fontFamily: "'Dancing Script', cursive",
        fontSize: 112,
        color: '#221E1A',
        rotation: 0,
        align: 'center',
      },
      {
        id: 't-2',
        text: 'NAJLEPSZE WSPOMNIENIA',
        x: 0.5,
        y: 0.955,
        fontFamily: "'Plus Jakarta Sans', sans-serif",
        fontSize: 28,
        color: '#8A7F73',
        rotation: 0,
        align: 'center',
      },
    ],
    defaults: { margin: 16, gap: 0, radius: 12, background: '#FFFFFF' },
  },
  {
    id: 'text-little-joys',
    name: 'Małe radości (3)',
    category: 'text',
    tilesX: 1,
    defaultFormatId: 'ig-4-5',
    description: 'Trzy zdjęcia w delikatnych ramach i tytuł na górze.',
    slots: [
      { id: 's-1', x: 0.05, y: 0.19, w: 0.44, h: 0.38 },
      { id: 's-2', x: 0.51, y: 0.19, w: 0.44, h: 0.38 },
      { id: 's-3', x: 0.05, y: 0.59, w: 0.9, h: 0.36 },
    ],
    texts: [
      {
        id: 't-1',
        text: 'Małe radości',
        x: 0.5,
        y: 0.105,
        fontFamily: "'Pacifico', cursive",
        fontSize: 82,
        color: '#B85B43',
        rotation: -1,
        align: 'center',
      },
    ],
    defaults: { margin: 18, gap: 14, radius: 14, background: '#FAF5EE' },
  },
  {
    id: 'text-day-with-us-story',
    name: 'Dzień z nami (Story)',
    category: 'text',
    tilesX: 1,
    defaultFormatId: 'ig-story',
    description: 'Gotowy szablon na Instagram Story z 3 zdjęciami i napisem.',
    slots: [
      { id: 's-1', x: 0.07, y: 0.16, w: 0.86, h: 0.25 },
      { id: 's-2', x: 0.07, y: 0.43, w: 0.86, h: 0.25 },
      { id: 's-3', x: 0.07, y: 0.7, w: 0.86, h: 0.24 },
    ],
    texts: [
      {
        id: 't-1',
        text: 'Dzień z nami',
        x: 0.5,
        y: 0.095,
        fontFamily: "'Caveat', cursive",
        fontSize: 120,
        color: '#221E1A',
        rotation: -1.5,
        align: 'center',
      },
    ],
    defaults: { margin: 16, gap: 12, radius: 12, background: '#F6E8E4' },
  },

  // =========================================================================
  // SERIE INSTAGRAM STORY (10, 15, 20 kafelków!)
  // =========================================================================
  buildMultiTileTemplate(10, 'story-mix', 'ig-story'),
  buildMultiTileTemplate(15, 'story-mix', 'ig-story'),
  buildMultiTileTemplate(20, 'story-mix', 'ig-story'),
  buildMultiTileTemplate(10, 'polaroid-spaced', 'ig-story'),

  // =========================================================================
  // POJEDYNCZE POSTY (tilesX: 1)
  // =========================================================================
  {
    id: 'single-full',
    name: 'Pojedyncze zdjęcie',
    category: 'single',
    tilesX: 1,
    defaultFormatId: 'ig-4-5',
    description: 'Klasyczny pojedynczy kadr z opcją ramki i zaokrągleń.',
    slots: [{ id: 's-1', x: 0, y: 0, w: 1, h: 1 }],
    defaults: { margin: 24, gap: 0, radius: 0, background: '#FFFFFF' },
  },
  {
    id: 'duo-split-v',
    name: 'Dwa obok siebie',
    category: 'single',
    tilesX: 1,
    defaultFormatId: 'ig-4-5',
    description: 'Symetryczny podział pionowy na dwa zdjęcia.',
    slots: gridSlots(2, 1),
    defaults: { margin: 24, gap: 18, radius: 0, background: '#FFFFFF' },
  },
  {
    id: 'duo-split-h',
    name: 'Dwa jedno pod drugim',
    category: 'single',
    tilesX: 1,
    defaultFormatId: 'ig-4-5',
    description: 'Klasyczny duet w układzie pionowym (góra / dół).',
    slots: gridSlots(1, 2),
    defaults: { margin: 24, gap: 18, radius: 0, background: '#FFFFFF' },
  },
  {
    id: 'trio-top-hero',
    name: 'Hero + 2 na dole',
    category: 'single',
    tilesX: 1,
    defaultFormatId: 'ig-4-5',
    description: 'Jedno duże zdjęcie na górze i dwa mniejsze u dołu.',
    slots: [
      { id: 's-1', x: 0, y: 0, w: 1, h: 0.6 },
      { id: 's-2', x: 0, y: 0.6, w: 0.5, h: 0.4 },
      { id: 's-3', x: 0.5, y: 0.6, w: 0.5, h: 0.4 },
    ],
    defaults: { margin: 24, gap: 18, radius: 0, background: '#FFFFFF' },
  },
  {
    id: 'trio-left-hero',
    name: 'Hero + 2 z prawej',
    category: 'single',
    tilesX: 1,
    defaultFormatId: 'ig-4-5',
    description: 'Dominujący kadr po lewej i dwa uzupełniające po prawej.',
    slots: [
      { id: 's-1', x: 0, y: 0, w: 0.58, h: 1 },
      { id: 's-2', x: 0.58, y: 0, w: 0.42, h: 0.5 },
      { id: 's-3', x: 0.58, y: 0.5, w: 0.42, h: 0.5 },
    ],
    defaults: { margin: 24, gap: 18, radius: 0, background: '#FFFFFF' },
  },
  {
    id: 'quad-grid',
    name: 'Siatka 2×2',
    category: 'single',
    tilesX: 1,
    defaultFormatId: 'ig-4-5',
    description: 'Ponadczasowy układ czterech równych zdjęć.',
    slots: gridSlots(2, 2),
    defaults: { margin: 24, gap: 16, radius: 0, background: '#FFFFFF' },
  },
  {
    id: 'quad-hero-strip',
    name: 'Duże + pasek 3',
    category: 'single',
    tilesX: 1,
    defaultFormatId: 'ig-4-5',
    description: 'Mocne zdjęcie główne i trzy detale w dolnym pasku.',
    slots: [
      { id: 's-1', x: 0, y: 0, w: 1, h: 0.66 },
      { id: 's-2', x: 0, y: 0.66, w: 1 / 3, h: 0.34 },
      { id: 's-3', x: 1 / 3, y: 0.66, w: 1 / 3, h: 0.34 },
      { id: 's-4', x: 2 / 3, y: 0.66, w: 1 / 3, h: 0.34 },
    ],
    defaults: { margin: 24, gap: 16, radius: 0, background: '#FFFFFF' },
  },
  {
    id: 'six-grid',
    name: 'Siatka 2×3',
    category: 'single',
    tilesX: 1,
    defaultFormatId: 'ig-4-5',
    description: 'Sześć równych kadrów idealnych na podsumowanie tygodnia.',
    slots: gridSlots(2, 3),
    defaults: { margin: 20, gap: 14, radius: 0, background: '#FFFFFF' },
  },
  {
    id: 'nine-grid',
    name: 'Siatka 3×3',
    category: 'single',
    tilesX: 1,
    defaultFormatId: 'ig-1-1',
    description: 'Klasyczna dziewiątka wspomnień (photo dump).',
    slots: gridSlots(3, 3),
    defaults: { margin: 18, gap: 12, radius: 0, background: '#FFFFFF' },
  },

  // =========================================================================
  // MAGAZYN / KREATYWNE (editorial, polaroidy luźne & nakładane, klisza)
  // =========================================================================
  {
    id: 'quad-polaroid-spaced',
    name: 'Polaroidy luźne (4)',
    category: 'editorial',
    tilesX: 1,
    defaultFormatId: 'ig-4-5',
    description: 'Cztery oddalone od siebie polaroidy — zero nakładania!',
    slots: [
      { id: 's-1', x: 0.04, y: 0.04, w: 0.42, h: 0.42, rotation: -1.8, zIndex: 1, polaroid: true, noGap: true },
      { id: 's-2', x: 0.54, y: 0.05, w: 0.42, h: 0.42, rotation: 1.6, zIndex: 1, polaroid: true, noGap: true },
      { id: 's-3', x: 0.05, y: 0.53, w: 0.42, h: 0.42, rotation: 1.4, zIndex: 1, polaroid: true, noGap: true },
      { id: 's-4', x: 0.53, y: 0.52, w: 0.42, h: 0.42, rotation: -1.6, zIndex: 1, polaroid: true, noGap: true },
    ],
    defaults: { margin: 22, gap: 0, radius: 4, background: '#F3EDE4' },
  },
  {
    id: 'quad-polaroid',
    name: 'Polaroidy nakładane (4)',
    category: 'editorial',
    tilesX: 1,
    defaultFormatId: 'ig-4-5',
    description: 'Cztery pochylone odbitki w stylu scrapbook.',
    slots: [
      { id: 's-1', x: 0.04, y: 0.05, w: 0.47, h: 0.46, rotation: -5, zIndex: 1, polaroid: true, noGap: true },
      { id: 's-2', x: 0.49, y: 0.06, w: 0.46, h: 0.44, rotation: 4, zIndex: 2, polaroid: true, noGap: true },
      { id: 's-3', x: 0.06, y: 0.48, w: 0.46, h: 0.46, rotation: 3, zIndex: 3, polaroid: true, noGap: true },
      { id: 's-4', x: 0.48, y: 0.49, w: 0.47, h: 0.45, rotation: -4, zIndex: 4, polaroid: true, noGap: true },
    ],
    defaults: { margin: 24, gap: 0, radius: 4, background: '#EFEAE2' },
  },
  {
    id: 'duo-editorial',
    name: 'Asymetryczny duet',
    category: 'editorial',
    tilesX: 1,
    defaultFormatId: 'ig-4-5',
    description: 'Nowoczesny układ magazynowy z oddechem po bokach.',
    slots: [
      { id: 's-1', x: 0.04, y: 0.06, w: 0.56, h: 0.66, noGap: true, zIndex: 1 },
      { id: 's-2', x: 0.48, y: 0.5, w: 0.48, h: 0.44, noGap: true, zIndex: 2 },
    ],
    defaults: { margin: 28, gap: 0, radius: 12, background: '#FAF7F2' },
  },
  {
    id: 'trio-film-strip',
    name: 'Klisza filmowa 3',
    category: 'editorial',
    tilesX: 1,
    defaultFormatId: 'ig-story',
    description: 'Trzy klatki jedna pod drugą w klimacie analogowym.',
    slots: [
      { id: 's-1', x: 0.04, y: 0.03, w: 0.92, h: 0.3 },
      { id: 's-2', x: 0.04, y: 0.35, w: 0.92, h: 0.3 },
      { id: 's-3', x: 0.04, y: 0.67, w: 0.92, h: 0.3 },
    ],
    defaults: { margin: 16, gap: 14, radius: 6, background: '#181615' },
  },
  {
    id: 'trio-diagonal',
    name: 'Schodki (3)',
    category: 'editorial',
    tilesX: 1,
    defaultFormatId: 'ig-4-5',
    description: 'Dynamiczny, kaskadowy układ trzech zachodzących zdjęć.',
    slots: [
      { id: 's-1', x: 0.02, y: 0.03, w: 0.56, h: 0.42, noGap: true, zIndex: 1 },
      { id: 's-2', x: 0.24, y: 0.31, w: 0.52, h: 0.38, noGap: true, zIndex: 2 },
      { id: 's-3', x: 0.42, y: 0.56, w: 0.56, h: 0.41, noGap: true, zIndex: 3 },
    ],
    defaults: { margin: 24, gap: 0, radius: 14, background: '#F4EEE6' },
  },
  {
    id: 'quad-bento',
    name: 'Bento 4',
    category: 'editorial',
    tilesX: 1,
    defaultFormatId: 'ig-4-5',
    description: 'Zbalansowany układ asymetryczny w stylu edytorial.',
    slots: [
      { id: 's-1', x: 0, y: 0, w: 0.56, h: 0.54 },
      { id: 's-2', x: 0.56, y: 0, w: 0.44, h: 0.36 },
      { id: 's-3', x: 0, y: 0.54, w: 0.38, h: 0.46 },
      { id: 's-4', x: 0.38, y: 0.36, w: 0.62, h: 0.64 },
    ],
    defaults: { margin: 24, gap: 16, radius: 16, background: '#FFFFFF' },
  },
  {
    id: 'five-editorial',
    name: 'Magazyn 5',
    category: 'editorial',
    tilesX: 1,
    defaultFormatId: 'ig-4-5',
    description: 'Pięć zróżnicowanych kadrów jak strona z albumu podróży.',
    slots: [
      { id: 's-1', x: 0, y: 0, w: 0.58, h: 0.58 },
      { id: 's-2', x: 0.58, y: 0, w: 0.42, h: 0.34 },
      { id: 's-3', x: 0.58, y: 0.34, w: 0.42, h: 0.24 },
      { id: 's-4', x: 0, y: 0.58, w: 0.42, h: 0.42 },
      { id: 's-5', x: 0.42, y: 0.58, w: 0.58, h: 0.42 },
    ],
    defaults: { margin: 22, gap: 14, radius: 8, background: '#FFFFFF' },
  },

  // =========================================================================
  // KARUZELA NA INSTAGRAMA (2–5 kafelków + wariant luźnych polaroidów)
  // =========================================================================
  {
    id: 'carousel-2-panorama',
    name: 'Panorama · 2 kafelki',
    category: 'carousel',
    tilesX: 2,
    defaultFormatId: 'ig-4-5',
    description: 'Jedno szerokie zdjęcie płynnie przecięte na 2 slajdy IG.',
    slots: [{ id: 's-1', x: 0, y: 0, w: 1, h: 1 }],
    defaults: { margin: 0, gap: 0, radius: 0, background: '#FFFFFF' },
  },
  {
    id: 'carousel-2-editorial',
    name: 'Duet · 2 kafelki',
    category: 'carousel',
    tilesX: 2,
    defaultFormatId: 'ig-4-5',
    description: '3 zdjęcia z głównym kadrem przechodzącym przez środek slajdów.',
    slots: [
      { id: 's-1', x: 0.04, y: 0.07, w: 0.31, h: 0.86 },
      { id: 's-2', x: 0.36, y: 0.14, w: 0.28, h: 0.72 },
      { id: 's-3', x: 0.65, y: 0.07, w: 0.31, h: 0.86 },
    ],
    defaults: { margin: 0, gap: 16, radius: 0, background: '#FAF7F2' },
  },
  {
    id: 'carousel-3-story',
    name: 'Opowieść · 3 kafelki',
    category: 'carousel',
    tilesX: 3,
    defaultFormatId: 'ig-4-5',
    description: '4 zdjęcia ułożone w płynną opowieść przez 3 slajdy karuzeli.',
    slots: [
      { id: 's-1', x: 0.02, y: 0.08, w: 0.29, h: 0.84 },
      { id: 's-2', x: 0.32, y: 0.04, w: 0.24, h: 0.56 },
      { id: 's-3', x: 0.32, y: 0.62, w: 0.35, h: 0.34 },
      { id: 's-4', x: 0.57, y: 0.08, w: 0.41, h: 0.52 },
    ],
    defaults: { margin: 0, gap: 18, radius: 10, background: '#FAF7F2' },
  },
  {
    id: 'carousel-3-polaroid-spaced',
    name: 'Polaroidy luźne · 3',
    category: 'carousel',
    tilesX: 3,
    defaultFormatId: 'ig-4-5',
    description: 'Trzy oddalone polaroidy bez nakładania się na 3 kafelkach.',
    slots: [
      { id: 's-1', x: 0.035, y: 0.12, w: 0.26, h: 0.75, rotation: -1.6, zIndex: 1, polaroid: true, noGap: true },
      { id: 's-2', x: 0.37, y: 0.15, w: 0.26, h: 0.74, rotation: 1.5, zIndex: 1, polaroid: true, noGap: true },
      { id: 's-3', x: 0.705, y: 0.11, w: 0.26, h: 0.75, rotation: -1.4, zIndex: 1, polaroid: true, noGap: true },
    ],
    defaults: { margin: 0, gap: 0, radius: 4, background: '#F3EDE4' },
  },
  {
    id: 'carousel-3-scrapbook',
    name: 'Scrapbook · 3 kafelki',
    category: 'carousel',
    tilesX: 3,
    defaultFormatId: 'ig-4-5',
    description: '5 polaroidów przechodzących między 3 kafelkami IG.',
    slots: [
      { id: 's-1', x: 0.03, y: 0.08, w: 0.23, h: 0.78, rotation: -3, zIndex: 1, polaroid: true, noGap: true },
      { id: 's-2', x: 0.23, y: 0.12, w: 0.19, h: 0.54, rotation: 4, zIndex: 3, polaroid: true, noGap: true },
      { id: 's-3', x: 0.39, y: 0.28, w: 0.22, h: 0.64, rotation: -2, zIndex: 2, polaroid: true, noGap: true },
      { id: 's-4', x: 0.58, y: 0.07, w: 0.21, h: 0.58, rotation: 3, zIndex: 4, polaroid: true, noGap: true },
      { id: 's-5', x: 0.76, y: 0.22, w: 0.21, h: 0.68, rotation: -3, zIndex: 1, polaroid: true, noGap: true },
    ],
    defaults: { margin: 0, gap: 0, radius: 4, background: '#EFEAE2' },
  },
  {
    id: 'carousel-3-mosaic',
    name: 'Mozaika · 3 kafelki',
    category: 'carousel',
    tilesX: 3,
    defaultFormatId: 'ig-4-5',
    description: '6 zdjęć rytmicznie rozłożonych na 3 połączonych slajdach.',
    slots: [
      { id: 's-1', x: 0, y: 0, w: 0.25, h: 1 },
      { id: 's-2', x: 0.25, y: 0, w: 0.25, h: 0.54 },
      { id: 's-3', x: 0.25, y: 0.54, w: 0.25, h: 0.46 },
      { id: 's-4', x: 0.5, y: 0, w: 0.22, h: 0.42 },
      { id: 's-5', x: 0.5, y: 0.42, w: 0.22, h: 0.58 },
      { id: 's-6', x: 0.72, y: 0, w: 0.28, h: 1 },
    ],
    defaults: { margin: 16, gap: 16, radius: 0, background: '#FFFFFF' },
  },
  {
    id: 'carousel-4-lookbook',
    name: 'Lookbook · 4 kafelki',
    category: 'carousel',
    tilesX: 4,
    defaultFormatId: 'ig-4-5',
    description: '6 zdjęć w rytmie magazynu modowego na 4 slajdach IG.',
    slots: [
      { id: 's-1', x: 0.015, y: 0.06, w: 0.215, h: 0.88 },
      { id: 's-2', x: 0.24, y: 0.14, w: 0.19, h: 0.72 },
      { id: 's-3', x: 0.44, y: 0.06, w: 0.14, h: 0.46 },
      { id: 's-4', x: 0.44, y: 0.54, w: 0.14, h: 0.4 },
      { id: 's-5', x: 0.59, y: 0.06, w: 0.21, h: 0.88 },
      { id: 's-6', x: 0.81, y: 0.12, w: 0.175, h: 0.76 },
    ],
    defaults: { margin: 0, gap: 16, radius: 8, background: '#FAF7F2' },
  },
  {
    id: 'carousel-5-gallery',
    name: 'Galeria · 5 kafelków',
    category: 'carousel',
    tilesX: 5,
    defaultFormatId: 'ig-4-5',
    description: 'Rozbudowana galeria 7 zdjęć na 5 płynnych slajdach.',
    slots: [
      { id: 's-1', x: 0.01, y: 0.08, w: 0.17, h: 0.84 },
      { id: 's-2', x: 0.19, y: 0.04, w: 0.14, h: 0.5 },
      { id: 's-3', x: 0.19, y: 0.56, w: 0.14, h: 0.4 },
      { id: 's-4', x: 0.34, y: 0.1, w: 0.2, h: 0.8 },
      { id: 's-5', x: 0.55, y: 0.05, w: 0.16, h: 0.56 },
      { id: 's-6', x: 0.55, y: 0.63, w: 0.26, h: 0.33 },
      { id: 's-7', x: 0.72, y: 0.05, w: 0.27, h: 0.56 },
    ],
    defaults: { margin: 0, gap: 16, radius: 6, background: '#FFFFFF' },
  },
]
