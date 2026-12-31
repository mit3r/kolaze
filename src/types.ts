export type FormatId = 'ig-4-5' | 'ig-3-4' | 'ig-1-1' | 'ig-story' | 'ig-wide'

export interface FormatSpec {
  id: FormatId
  label: string
  shortLabel: string
  ratioLabel: string
  width: number
  height: number
  note: string
}

export type TemplateCategory = 'all' | 'single' | 'carousel' | 'editorial'

export interface CollageSlot {
  id: string
  /** Normalized 0..1 coordinates across the full collage canvas */
  x: number
  y: number
  w: number
  h: number
  /** Optional rotation in degrees for scrapbook / polaroid layouts */
  rotation?: number
  /** Draw order for overlapping layouts */
  zIndex?: number
  /** If true, renders a white polaroid-style frame around this photo */
  polaroid?: boolean
  /** Disable inner gap inset for intentional overlapping frames */
  noGap?: boolean
}

export interface CollageTemplate {
  id: string
  name: string
  category: Exclude<TemplateCategory, 'all'>
  /** Number of horizontal Instagram slides/tiles (1 for standard post, 2-5 for carousel) */
  tilesX: number
  defaultFormatId: FormatId
  description: string
  slots: CollageSlot[]
  defaults?: {
    background?: string
    margin?: number
    gap?: number
    radius?: number
  }
}

export interface PhotoAsset {
  id: string
  name: string
  url: string
  width: number
  height: number
  image: HTMLImageElement
}

export interface SlotTransform {
  photoId: string
  /** Normalized offset within the available overflow (-1..1) */
  panX: number
  panY: number
  /** Zoom factor >= 1 */
  zoom: number
  /** Rotation in degrees (e.g. 0, 90, 180, 270) */
  rotation: number
  flipH: boolean
}

export interface CanvasStyle {
  background: string
  /** Outer margin in px at 1080px reference tile width */
  margin: number
  /** Gap between slots in px at 1080px reference tile width */
  gap: number
  /** Corner radius in px at 1080px reference tile width */
  radius: number
  /** Show carousel tile boundaries in editor preview only */
  showSeams: boolean
  outputFormat: 'png' | 'jpeg'
  jpegQuality: number
  /** 1 = native IG 1080px width per tile, 2 = 2160px hi-res */
  exportScale: 1 | 2
}

export interface ComputedRect {
  x: number
  y: number
  w: number
  h: number
}
