import type { TileLayoutPreset } from '../types'

/**
 * Gotowe układy (bloki) dla POJEDYNCZEGO slajdu/okienka (współrzędne 0..1 w obrębie jednego slajdu).
 * Pozwalają składać własną karuzelę lub serię Story kawałek po kawałku.
 */
export const TILE_LAYOUT_PRESETS: TileLayoutPreset[] = [
  {
    id: 'single-hero',
    name: '1 duże zdjęcie',
    description: 'Pełny kadr z delikatnym marginesem',
    slots: [{ x: 0.06, y: 0.06, w: 0.88, h: 0.88 }],
  },
  {
    id: 'single-polaroid',
    name: '1 polaroid',
    description: 'Pojedyncza odbitka polaroid na środku',
    slots: [{ x: 0.1, y: 0.14, w: 0.8, h: 0.72, rotation: -1.8, polaroid: true, noGap: true, zIndex: 1 }],
  },
  {
    id: 'duo-vertical',
    name: '2 góra / dół',
    description: 'Dwa zdjęcia jedno pod drugim',
    slots: [
      { x: 0.06, y: 0.05, w: 0.88, h: 0.44 },
      { x: 0.06, y: 0.51, w: 0.88, h: 0.44 },
    ],
  },
  {
    id: 'duo-side',
    name: '2 obok siebie',
    description: 'Dwa zdjęcia w pionowym podziale',
    slots: [
      { x: 0.05, y: 0.08, w: 0.44, h: 0.84 },
      { x: 0.51, y: 0.08, w: 0.44, h: 0.84 },
    ],
  },
  {
    id: 'duo-polaroids',
    name: '2 polaroidy',
    description: 'Dwa luźno przekrzywione polaroidy',
    slots: [
      { x: 0.12, y: 0.06, w: 0.76, h: 0.41, rotation: -2.5, polaroid: true, noGap: true, zIndex: 1 },
      { x: 0.12, y: 0.52, w: 0.76, h: 0.41, rotation: 2.2, polaroid: true, noGap: true, zIndex: 2 },
    ],
  },
  {
    id: 'trio-polaroids',
    name: '3 polaroidy',
    description: 'Trzy odbitki polaroid w stylu scrapbook',
    slots: [
      { x: 0.06, y: 0.04, w: 0.56, h: 0.34, rotation: -4, polaroid: true, noGap: true, zIndex: 1 },
      { x: 0.38, y: 0.32, w: 0.56, h: 0.34, rotation: 3.5, polaroid: true, noGap: true, zIndex: 2 },
      { x: 0.08, y: 0.61, w: 0.58, h: 0.34, rotation: -2.2, polaroid: true, noGap: true, zIndex: 3 },
    ],
  },
  {
    id: 'trio-film',
    name: '3 klisza',
    description: 'Trzy równe klatki jedna pod drugą',
    slots: [
      { x: 0.07, y: 0.05, w: 0.86, h: 0.285 },
      { x: 0.07, y: 0.357, w: 0.86, h: 0.285 },
      { x: 0.07, y: 0.665, w: 0.86, h: 0.285 },
    ],
  },
  {
    id: 'trio-hero-top',
    name: 'Hero + 2 na dole',
    description: 'Jedno duże u góry i dwa mniejsze pod spodem',
    slots: [
      { x: 0.06, y: 0.05, w: 0.88, h: 0.56 },
      { x: 0.06, y: 0.63, w: 0.43, h: 0.32 },
      { x: 0.51, y: 0.63, w: 0.43, h: 0.32 },
    ],
  },
  {
    id: 'quad-grid',
    name: 'Siatka 2×2',
    description: 'Cztery równe zdjęcia na jednym slajdzie',
    slots: [
      { x: 0.06, y: 0.06, w: 0.43, h: 0.43 },
      { x: 0.51, y: 0.06, w: 0.43, h: 0.43 },
      { x: 0.06, y: 0.51, w: 0.43, h: 0.43 },
      { x: 0.51, y: 0.51, w: 0.43, h: 0.43 },
    ],
  },
  {
    id: 'quad-polaroids',
    name: '4 polaroidy',
    description: 'Cztery luźno ułożone polaroidy 2×2',
    slots: [
      { x: 0.04, y: 0.05, w: 0.44, h: 0.42, rotation: -2.2, polaroid: true, noGap: true, zIndex: 1 },
      { x: 0.52, y: 0.06, w: 0.44, h: 0.42, rotation: 2, polaroid: true, noGap: true, zIndex: 1 },
      { x: 0.05, y: 0.53, w: 0.44, h: 0.42, rotation: 1.8, polaroid: true, noGap: true, zIndex: 1 },
      { x: 0.51, y: 0.52, w: 0.44, h: 0.42, rotation: -1.9, polaroid: true, noGap: true, zIndex: 1 },
    ],
  },
  {
    id: 'empty-tile',
    name: 'Pusty slajd',
    description: 'Usuń ramki tylko z tego slajdu',
    slots: [],
  },
]
