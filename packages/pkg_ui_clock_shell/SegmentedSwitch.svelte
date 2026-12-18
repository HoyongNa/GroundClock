<script lang="ts">
  // 1. IN: Tactile hardware segmented rocker switch props
  export interface SegmentItem {
    value: string;
    label: string;
  }

  let {
    items,
    value,
    ariaLabel = '',
    onChange,
  }: {
    items: SegmentItem[];
    value: string;
    ariaLabel?: string;
    onChange: (val: string) => void;
  } = $props();
</script>

<!-- 2-3. CORE + OUT: Recessed Anodized Track + Crisp Machined Keycap Rocker -->
<div class="gs-inst-seg inline-flex shrink-0 items-center" role="radiogroup" aria-label={ariaLabel}>
  {#each items as it (it.value)}
    {@const active = it.value === value}
    <button
      type="button"
      role="radio"
      aria-checked={active}
      class={`gs-inst-seg-btn ${active ? 'is-active' : ''}`}
      onpointerdown={(e) => {
        if (e.button > 0) return;
        e.preventDefault();
        if (!active) onChange(it.value);
      }}
      onkeydown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !active) {
          e.preventDefault();
          onChange(it.value);
        }
      }}
    >
      {it.label}
    </button>
  {/each}
</div>
