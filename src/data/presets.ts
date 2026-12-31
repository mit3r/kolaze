import type { PhotoFilterId } from '../types'

export interface PhotoFilterPreset {
  id: PhotoFilterId
  label: string
  css: string
}

export const PHOTO_FILTERS: PhotoFilterPreset[] = [
  { id: 'none', label: 'Naturalny', css: 'none' },
  { id: 'warm-analog', label: 'Analog', css: 'sepia(0.18) saturate(1.12) contrast(0.96) brightness(1.03)' },
  { id: 'bw', label: 'Czarno-białe', css: 'grayscale(1) contrast(1.08)' },
  { id: 'faded', label: 'Wyblakłe', css: 'contrast(0.86) brightness(1.07) saturate(0.85) sepia(0.08)' },
  { id: 'vivid', label: 'Wyraziste', css: 'contrast(1.08) saturate(1.22)' },
  { id: 'cool', label: 'Chłodne', css: 'saturate(0.92) hue-rotate(-8deg) brightness(1.02) contrast(1.02)' },
]

export function getPhotoFilterCss(id?: PhotoFilterId): string {
  if (!id || id === 'none') return 'none'
  return PHOTO_FILTERS.find((f) => f.id === id)?.css ?? 'none'
}

export interface BgGradientPreset {
  id: string
  label: string
  css: string
  from: string
  to: string
}

export const BG_GRADIENTS: BgGradientPreset[] = [
  {
    id: 'cream-sand',
    label: 'Krem → Beż',
    css: 'linear-gradient(145deg, #FAF7F2 0%, #E7DCD0 100%)',
    from: '#FAF7F2',
    to: '#E7DCD0',
  },
  {
    id: 'peach-blush',
    label: 'Brzoskwinia',
    css: 'linear-gradient(145deg, #FCEFE7 0%, #F3D5CB 100%)',
    from: '#FCEFE7',
    to: '#F3D5CB',
  },
  {
    id: 'rose-lavender',
    label: 'Róż → Lawenda',
    css: 'linear-gradient(145deg, #F8E8EC 0%, #E5E0F0 100%)',
    from: '#F8E8EC',
    to: '#E5E0F0',
  },
  {
    id: 'sage-mist',
    label: 'Szałwia → Mgła',
    css: 'linear-gradient(145deg, #EDF2EE 0%, #D4E0D8 100%)',
    from: '#EDF2EE',
    to: '#D4E0D8',
  },
  {
    id: 'dark-evening',
    label: 'Ciemny grafit',
    css: 'linear-gradient(145deg, #332E2A 0%, #171513 100%)',
    from: '#332E2A',
    to: '#171513',
  },
]

export function getBgGradientPreset(id?: string): BgGradientPreset | undefined {
  if (!id) return undefined
  return BG_GRADIENTS.find((g) => g.id === id)
}
