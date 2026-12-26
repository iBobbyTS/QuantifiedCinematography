<script lang="ts">
  import { onMount, type Snippet } from 'svelte'
  import X from '@lucide/svelte/icons/x'
  let {
    label,
    children,
    close,
    wide = false,
  }: { label: string; children: Snippet; close: () => void; wide?: boolean } = $props()
  let dialog: HTMLDialogElement
  onMount(() => {
    const el = dialog
    el.showModal()
    el.querySelector<HTMLElement>('[data-focus]')?.focus()
    return () => el.close()
  })
</script>

<dialog
  bind:this={dialog}
  class={wide ? 'modal wide' : 'modal'}
  aria-label={label}
  oncancel={close}
  onpointerdown={(e) => {
    if (e.target === e.currentTarget) close()
  }}
>
  <div class="modal-body">
    <div class="modal-title">
      <h2>{label}</h2>
      <button type="button" class="icon" aria-label="关闭" onclick={close}><X /></button>
    </div>
    {@render children()}
  </div>
</dialog>
