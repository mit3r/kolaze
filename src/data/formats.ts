import type { FormatId, FormatSpec } from '../types'

/**
 * Aktualne rozmiary rekomendowane i maksymalne dla Instagrama (2026):
 * - Instagram natywnie wyświetla zdjęcia o szerokości 1080 px.
 * - 4:5 (1080×1350) to najbezpieczniejszy standard dla postów i karuzel.
 * - 3:4 (1080×1440) to maksymalna wysokość zgodna z siatką profilu IG.
 * - 1:1 (1080×1080) klasyczny kwadrat.
 * - 9:16 (1080×1920) Story / Reels.
 * - 1.91:1 (1080×566) szeroki kadr poziomy.
 */
export const INSTAGRAM_FORMATS: Record<FormatId, FormatSpec> = {
  'ig-4-5': {
    id: 'ig-4-5',
    label: 'Instagram Portret 4:5',
    shortLabel: '4:5',
    ratioLabel: '4:5',
    width: 1080,
    height: 1350,
    note: 'Standard karuzeli i postów · maks. zasięg w feedzie',
  },
  'ig-3-4': {
    id: 'ig-3-4',
    label: 'Instagram Pion 3:4',
    shortLabel: '3:4',
    ratioLabel: '3:4',
    width: 1080,
    height: 1440,
    note: 'Maksymalna wysokość · idealne do siatki profilu IG',
  },
  'ig-1-1': {
    id: 'ig-1-1',
    label: 'Instagram Kwadrat 1:1',
    shortLabel: '1:1',
    ratioLabel: '1:1',
    width: 1080,
    height: 1080,
    note: 'Klasyczny kwadratowy kadr',
  },
  'ig-story': {
    id: 'ig-story',
    label: 'Instagram Story 9:16',
    shortLabel: '9:16',
    ratioLabel: '9:16',
    width: 1080,
    height: 1920,
    note: 'Pełny ekran relacji Story / Reels',
  },
  'ig-wide': {
    id: 'ig-wide',
    label: 'Instagram Poziom 1.91:1',
    shortLabel: '1.91:1',
    ratioLabel: '1.91:1',
    width: 1080,
    height: 566,
    note: 'Szeroki kadr panoramiczny',
  },
}

export const FORMAT_LIST: FormatSpec[] = [
  INSTAGRAM_FORMATS['ig-4-5'],
  INSTAGRAM_FORMATS['ig-3-4'],
  INSTAGRAM_FORMATS['ig-1-1'],
  INSTAGRAM_FORMATS['ig-story'],
  INSTAGRAM_FORMATS['ig-wide'],
]
