import type { CollageSlot, CollageTemplate, ProjectDraft, TextItem } from '../types'

const CUSTOM_TEMPLATES_KEY = 'kolazownia:custom-templates:v1'
const DRAFT_KEY = 'kolazownia:project-draft:v1'
const UI_PREFS_KEY = 'kolazownia:ui-prefs:v1'

export interface UiPrefs {
  leftPanelCollapsed: boolean
}

function safeCloneSlots(slots: CollageSlot[]): CollageSlot[] {
  return slots.map((s) => ({ ...s }))
}

function safeCloneTexts(texts: TextItem[] | undefined): TextItem[] | undefined {
  return texts ? texts.map((t) => ({ ...t })) : undefined
}

export function cloneTemplate(tpl: CollageTemplate): CollageTemplate {
  return {
    ...tpl,
    slots: safeCloneSlots(tpl.slots),
    texts: safeCloneTexts(tpl.texts),
    defaults: tpl.defaults ? { ...tpl.defaults } : undefined,
  }
}

export function loadCustomTemplates(): CollageTemplate[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(CUSTOM_TEMPLATES_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (item): item is CollageTemplate =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        typeof item.tilesX === 'number' &&
        Array.isArray(item.slots),
    )
  } catch {
    return []
  }
}

export function saveCustomTemplates(templates: CollageTemplate[]): boolean {
  if (typeof window === 'undefined') return false
  try {
    window.localStorage.setItem(CUSTOM_TEMPLATES_KEY, JSON.stringify(templates))
    return true
  } catch {
    return false
  }
}

export function loadProjectDraft(): ProjectDraft | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<ProjectDraft>
    if (
      parsed.version !== 1 ||
      !parsed.template ||
      typeof parsed.template.tilesX !== 'number' ||
      !Array.isArray(parsed.template.slots)
    ) {
      return null
    }
    return parsed as ProjectDraft
  } catch {
    return null
  }
}

export function saveProjectDraft(draft: ProjectDraft): boolean {
  if (typeof window === 'undefined') return false
  try {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
    return true
  } catch {
    return false
  }
}

export function clearProjectDraft(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(DRAFT_KEY)
  } catch {
    // ignore storage errors
  }
}

export function loadUiPrefs(): UiPrefs {
  if (typeof window === 'undefined') return { leftPanelCollapsed: false }
  try {
    const raw = window.localStorage.getItem(UI_PREFS_KEY)
    if (!raw) return { leftPanelCollapsed: false }
    const parsed = JSON.parse(raw) as Partial<UiPrefs>
    return {
      leftPanelCollapsed: Boolean(parsed.leftPanelCollapsed),
    }
  } catch {
    return { leftPanelCollapsed: false }
  }
}

export function saveUiPrefs(prefs: UiPrefs): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(UI_PREFS_KEY, JSON.stringify(prefs))
  } catch {
    // ignore storage errors
  }
}

export function exportTemplatesToJson(templates: CollageTemplate[]): void {
  const payload = {
    app: 'Kolazownia',
    version: 1,
    exportedAt: new Date().toISOString(),
    templates,
  }
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `kolazownia-moje-szablony-${new Date().toISOString().slice(0, 10)}.json`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

export async function importTemplatesFromJsonFile(file: File): Promise<CollageTemplate[]> {
  const text = await file.text()
  const parsed = JSON.parse(text) as { templates?: unknown } | unknown[]
  const list = Array.isArray(parsed)
    ? parsed
    : Array.isArray((parsed as { templates?: unknown }).templates)
      ? ((parsed as { templates: unknown[] }).templates)
      : []

  const valid = list.filter(
    (item): item is CollageTemplate =>
      Boolean(item) &&
      typeof item === 'object' &&
      typeof (item as CollageTemplate).name === 'string' &&
      typeof (item as CollageTemplate).tilesX === 'number' &&
      Array.isArray((item as CollageTemplate).slots),
  )

  return valid.map((tpl, idx) => ({
    ...cloneTemplate(tpl),
    id: `custom-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    isCustom: true,
    savedAt: tpl.savedAt ?? new Date().toISOString(),
  }))
}
