<script lang="ts">
  import { BookmarkPlus, X } from '@lucide/svelte'

  interface Props {
    initialName: string
    summary: string
    title?: string
    submitLabel?: string
    onSave: (name: string) => void
    onCancel: () => void
  }

  let {
    initialName,
    summary,
    title = 'Zapisz jako własny szablon',
    submitLabel = 'Zapisz szablon',
    onSave,
    onCancel,
  }: Props = $props()

  let name = $state('')

  $effect(() => {
    name = initialName
  })

  function handleSubmit(e: SubmitEvent) {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    onSave(trimmed)
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="modal-backdrop" onclick={onCancel}>
  <div
    class="modal-card"
    role="dialog"
    aria-modal="true"
    aria-labelledby="save-tpl-title"
    tabindex="-1"
    onclick={(e) => e.stopPropagation()}
  >
    <form onsubmit={handleSubmit} class="modal-form">
      <div class="modal-head">
        <div class="modal-title-wrap">
          <div class="modal-icon">
            <BookmarkPlus size={18} />
          </div>
          <h3 id="save-tpl-title">{title}</h3>
        </div>
        <button type="button" class="icon-btn" onclick={onCancel} aria-label="Zamknij">
          <X size={16} />
        </button>
      </div>

      <p class="modal-desc">{summary}</p>

      <label class="modal-field">
        <span>Nazwa szablonu</span>
        <!-- svelte-ignore a11y_autofocus -->
        <input
          type="text"
          class="select-input"
          bind:value={name}
          placeholder="Np. Nasz wyjazd do Włoch"
          maxlength={60}
          autofocus
        />
      </label>

      <div class="modal-actions">
        <button type="button" class="btn btn--secondary btn--sm" onclick={onCancel}>
          Anuluj
        </button>
        <button type="submit" class="btn btn--primary btn--sm" disabled={!name.trim()}>
          {submitLabel}
        </button>
      </div>
    </form>
  </div>
</div>
