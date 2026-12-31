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

export type TemplateCategory = 'all' | 'single' | 'carousel' | 'story' | 'editorial' | 'text'

export type CarouselPatternId =
  | 'editorial'
  | 'polaroid-spaced'
  | 'polaroid-overlap'
  | 'scrapbook'
  | 'story-mix'
  | 'panorama'
  | 'blank'

export type PhotoFilterId = 'none' | 'warm-analog' | 'bw' | 'faded' | 'vivid' | 'cool'

export type EditorMode = 'photos' | 'edit' | 'overview'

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
  /** Lock aspect ratio while resizing in Edit mode */
  lockAspect?: boolean
  /** Optional handwritten caption rendered in the bottom border of a polaroid */
  caption?: string
  /** Optional font family override for the polaroid caption */
  captionFont?: string
  /** Optional per-slot style overrides (fall back to global CanvasStyle when undefined) */
  radiusOverride?: number
  paddingOverride?: number
  photoFilterOverride?: PhotoFilterId
}

export interface TextItem {
  id: string
  text: string
  /** Normalized 0..1 coordinates across the full collage canvas */
  x: number
  y: number
  fontFamily: string
  /** Font size in px at 1080px reference tile width */
  fontSize: number
  color: string
  rotation: number
  align: 'left' | 'center' | 'right'
  /** Optional subtle rounded background pill behind text */
  bgColor?: string
}

export interface CollageTemplate {
  id: string
  name: string
  category: Exclude<TemplateCategory, 'all'>
  /** Number of horizontal Instagram slides/tiles (1 for standard post, 2-20 for carousel/story) */
  tilesX: number
  defaultFormatId: FormatId
  description: string
  slots: CollageSlot[]
  /** Optional pre-designed editable captions */
  texts?: TextItem[]
  /** Marks templates generated dynamically by the multi-tile builder */
  isDynamic?: boolean
  /** Marks templates saved by the user in localStorage */
  isCustom?: boolean
  /** ISO date when a custom template was saved */
  savedAt?: string
  patternId?: CarouselPatternId
  defaults?: {
    background?: string
    margin?: number
    gap?: number
    radius?: number
  }
}

export interface TileLayoutPreset {
  id: string
  name: string
  description: string
  /** Normalized 0..1 coordinates inside a SINGLE slide/tile */
  slots: Array<{
    x: number
    y: number
    w: number
    h: number
    rotation?: number
    zIndex?: number
    polaroid?: boolean
    noGap?: boolean
  }>
}

export interface ProjectDraft {
  version: 1
  savedAt: string
  template: CollageTemplate
  formatId: FormatId
  texts: TextItem[]
  style: Pick<
    CanvasStyle,
    'background' | 'bgGradientId' | 'paperTexture' | 'photoFilter' | 'margin' | 'gap' | 'radius' | 'showSeams'
  >
}

export interface HistorySnapshot {
  template: CollageTemplate
  formatId: FormatId
  slotTransforms: Record<string, SlotTransform>
  texts: TextItem[]
  style: CanvasStyle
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
  /** Optional gradient preset id (overrides solid background when set) */
  bgGradientId?: string
  /** Optional subtle paper grain texture overlay */
  paperTexture?: boolean
  /** Global photo filter preset */
  photoFilter?: PhotoFilterId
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

export interface FontOption {
  id: string
  label: string
  family: string
  sample: string
}
