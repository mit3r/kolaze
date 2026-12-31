import type { CollageSlot, CollageTemplate } from '../types'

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
 * Biblioteka szablonów kolaży.
 * Każde pole (slot) używa współrzędnych znormalizowanych 0..1 względem CAŁEGO płótna.
 * Dla karuzel wielokafelkowych (tilesX > 1) zdjęcia mogą płynnie przechodzić przez granice kafelków.
 *
 * Aby dodać własne propozycje kolaży z folderu `propozycje-kolazy/`, wystarczy dopisać nowy obiekt poniżej.
 */
export const COLLAGE_TEMPLATES: CollageTemplate[] = [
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
  // MAGAZYN / KREATYWNE (editorial, polaroid, klisza)
  // =========================================================================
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
    id: 'quad-polaroid',
    name: 'Polaroidy (4)',
    category: 'editorial',
    tilesX: 1,
    defaultFormatId: 'ig-4-5',
    description: 'Cztery lekko pochylone odbitki z białą ramką polaroida.',
    slots: [
      { id: 's-1', x: 0.04, y: 0.05, w: 0.47, h: 0.46, rotation: -5, zIndex: 1, polaroid: true, noGap: true },
      { id: 's-2', x: 0.49, y: 0.06, w: 0.46, h: 0.44, rotation: 4, zIndex: 2, polaroid: true, noGap: true },
      { id: 's-3', x: 0.06, y: 0.48, w: 0.46, h: 0.46, rotation: 3, zIndex: 3, polaroid: true, noGap: true },
      { id: 's-4', x: 0.48, y: 0.49, w: 0.47, h: 0.45, rotation: -4, zIndex: 4, polaroid: true, noGap: true },
    ],
    defaults: { margin: 24, gap: 0, radius: 4, background: '#EFEAE2' },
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
  // KARUZELA NA INSTAGRAMA (tilesX: 2–5, automatycznie dzielona na kafelki!)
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
    id: 'carousel-3-scrapbook',
    name: 'Scrapbook · 3 kafelki',
    category: 'carousel',
    tilesX: 3,
    defaultFormatId: 'ig-4-5',
    description: '5 polaroidów i zdjęć przechodzących między 3 kafelkami IG.',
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
