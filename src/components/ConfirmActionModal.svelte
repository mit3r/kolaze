<script lang="ts">
  import { AlertTriangle, BookmarkPlus, X } from '@lucide/svelte'

  interface Props {
    title: string
    description: string
    confirmLabel: string
    secondaryLabel?: string
    danger?: boolean
    onConfirm: () => void
    onSecondary?: () => void
    onCancel: () => void
  }

  let {
    title,
    description,
    confirmLabel,
    secondaryLabel,
    danger = false,
    onConfirm,
    onSecondary,
    onCancel,
  }: Props = $props()
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="modal-backdrop" onclick={onCancel}>
  <div
    class="modal-card"
    role="dialog"
    aria-modal="true"
    aria-labelledby="confirm-modal-title"
    tabindex="-1"
    onclick={(e) => e.stopPropagation()}
  >
    <div class="modal-head">
      <div class="modal-title-wrap">
        <div class={['modal-icon', danger ? 'modal-icon--danger' : ''].filter(Boolean).join(' ')}>
          <AlertTriangle size={18} />
        </div>
        <h3 id="confirm-modal-title">{title}</h3>
      </div>
      <button type="button" class="icon-btn" onclick={onCancel} aria-label="Zamknij">
        <X size={16} />
      </button>
    </div>

    <p class="modal-desc">{description}</p>

    <div class="modal-actions">
      <button type="button" class="btn btn--secondary btn--sm" onclick={onCancel}>
        Anuluj
      </button>
      {#if secondaryLabel && onSecondary}
        <button type="button" class="btn btn--soft-accent btn--sm" onclick={onSecondary}>
          <BookmarkPlus size={14} />
          <span>{secondaryLabel}</span>
        </button>
      {/if}
      <button
        type="button"
        class={['btn btn--sm', danger ? 'btn--danger' : 'btn--primary'].join(' ')}
        onclick={onConfirm}
      >
        {confirmLabel}
      </button>
    </div>
  </div>
</div>
