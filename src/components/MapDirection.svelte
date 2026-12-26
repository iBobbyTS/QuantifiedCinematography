<script lang="ts">
  import { sides, sideKeys, type regionDirections } from '../regions'
  let {
    directions,
    select,
  }: {
    directions: ReturnType<typeof regionDirections>
    select: (key: string) => void
  } = $props()
</script>

<div class="directions" role="group" aria-label="分布图显示测点">
  <span>显示测点</span>
  <div>
    {#each sides as label, i}
      <button
        type="button"
        aria-pressed={directions.current === i}
        disabled={!directions.enabled[i]}
        onclick={() => select(sideKeys[i])}
      >
        {label}
      </button>
    {/each}
  </div>
</div>

<style>
  .directions {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    margin-top: 16px;
    color: var(--muted);
    font-size: 13px;
  }
  .directions div {
    display: flex;
    gap: 2px;
    padding: 3px;
    border: 1px solid var(--line);
    border-radius: 9px;
    background: var(--bg);
  }
  button {
    min-width: 36px;
    height: 30px;
    padding: 0 8px;
    border-radius: 6px;
  }
  button[aria-pressed='true'] {
    background: var(--fg);
    color: var(--bg);
    font-weight: 600;
  }
  button:disabled {
    opacity: 0.4;
    cursor: default;
  }
</style>
