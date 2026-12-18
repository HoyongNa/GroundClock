<script lang="ts">
  // Local-coordinate InstrumentSelect (works seamlessly in physical landscape, 90deg-rotated landscape, and portrait!)
  export interface InstrumentOption {
    value: string;
    label: string;
    group?: string;
    meta?: string;
  }

  let {
    options,
    value = '',
    placeholder = '선택',
    actionMode = false,
    variant = 'default',
    align = 'left',
    ariaLabel = '',
    className = '',
    onChange,
  }: {
    options: InstrumentOption[];
    value?: string;
    placeholder?: string;
    actionMode?: boolean;
    variant?: 'primary' | 'default' | 'compact';
    align?: 'left' | 'right';
    ariaLabel?: string;
    className?: string;
    onChange: (val: string) => void;
  } = $props();

  let open = $state(false);

  let selectedOpt = $derived(actionMode ? null : options.find((o) => o.value === value) || null);
  let displayLabel = $derived(actionMode ? placeholder : (selectedOpt?.label || placeholder));
  let hasActiveDot = $derived(!actionMode && Boolean(value));

  let grouped = $derived.by(() => {
    const out: Array<{ group: string; items: InstrumentOption[] }> = [];
    for (const o of options) {
      const g = o.group || '';
      const last = out[out.length - 1];
      if (last && last.group === g) last.items.push(o);
      else out.push({ group: g, items: [o] });
    }
    return out;
  });

  function pick(val: string) {
    open = false;
    onChange(val);
  }
</script>

<svelte:window onkeydown={(e) => { if (open && e.key === 'Escape') open = false; }} />

<div class={`relative inline-flex min-w-0 ${className}`}>
  <button
    type="button"
    aria-label={ariaLabel || placeholder}
    aria-expanded={open}
    class={`gs-inst-select-btn ${variant} ${open ? 'is-open' : ''}`}
    onpointerdown={(e) => {
      if (e.button > 0) return;
      e.preventDefault();
      e.stopPropagation();
      open = !open;
    }}
    onkeydown={(e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open = !open;
      }
    }}
  >
    {#if hasActiveDot && variant === 'primary'}
      <span class="gs-inst-led braun shrink-0"></span>
    {/if}
    <span class="min-w-0 flex-1 truncate text-left">{displayLabel}</span>
    <svg class={`h-3 w-3 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180 text-slate-900' : ''}`} viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
      <path d="M2.5 4.5 L6 8 L9.5 4.5" />
    </svg>
  </button>

  {#if open}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <div class="fixed inset-0 z-[1100] bg-transparent" onpointerdown={() => { open = false; }}></div>
    <div
      class={`gs-inst-popover absolute top-[calc(100%+4px)] z-[1101] min-w-[240px] max-w-[320px] max-h-[240px] overflow-y-auto overscroll-none ${align === 'right' ? 'right-0' : 'left-0'}`}
      role="listbox"
    >
      {#each grouped as sec (sec.group)}
        {#if sec.group}
          <div class="border-b border-slate-100 bg-slate-50/90 px-2.5 py-1 font-mono text-[9.5px] font-black tracking-[0.08em] text-slate-400 uppercase">{sec.group}</div>
        {/if}
        {#each sec.items as opt (opt.value)}
          {@const active = !actionMode && opt.value === value}
          <button
            type="button"
            role="option"
            aria-selected={active}
            class={`gs-inst-pop-item ${active ? 'is-active' : ''}`}
            onclick={() => pick(opt.value)}
          >
            <span class={`h-1.5 w-1.5 shrink-0 rounded-full ${active ? 'bg-orange-600' : 'bg-transparent'}`}></span>
            <span class="min-w-0 flex-1 truncate">{opt.label}</span>
            {#if opt.meta}<span class="shrink-0 font-mono text-[10px] font-bold text-slate-400">{opt.meta}</span>{/if}
          </button>
        {/each}
      {/each}
    </div>
  {/if}
</div>
