<script lang="ts">
  import { onMount } from 'svelte';
  import type { ChronoLap } from '@pkgs/pkg_chronograph_core/manage_chronograph';
  import { format_duration_ns } from '@pkgs/src_time_source/read_time_source';
  import { attach_acados_clock_scroll } from '@pkgs/pkg_clock_kernel/step_acados_clock';

  interface Props {
    running: boolean;
    elapsedNs: bigint;
    laps: ChronoLap[];
    onToggleRun: () => void;
    onLap: () => void;
    onReset: () => void;
    onExportCsv: () => void;
  }

  let { running, elapsedNs, laps, onToggleRun, onLap, onReset, onExportCsv }: Props = $props();
  let listEl: HTMLDivElement | null = $state(null);
  let dur = $derived(format_duration_ns(elapsedNs));

  onMount(() => {
    if (!listEl) return;
    return attach_acados_clock_scroll(listEl);
  });
</script>

<section class="clk-card flex flex-1 min-h-0 flex-col gap-3 p-4">
  <div class="flex flex-col items-center">
    <div class="text-[10.5px] font-bold tracking-widest text-[var(--clk-muted)]">MONOTONIC NANOSECOND CHRONOGRAPH</div>
    <div class="clk-tabular mt-1 flex items-baseline gap-1 text-[var(--clk-ink)]">
      <span style="font-size:clamp(34px, 9.5vw, 62px);font-weight:800;line-height:1.05;">{dur.main}</span>
      <span class="text-[clamp(18px,4.5vw,28px)] font-bold">.{dur.mmm}</span>
      <span class="text-[clamp(15px,3.8vw,22px)] font-bold opacity-75">.{dur.uuu}</span>
      <span class="text-[clamp(15px,3.8vw,22px)] font-extrabold text-[var(--clk-accent)]">.{dur.nnn}</span>
    </div>

    <div class="mt-3 flex flex-wrap items-center justify-center gap-2">
      <button type="button" class="clk-key !h-10 !px-5 !text-[13.5px] {running ? 'accent' : 'obsidian'}" onclick={onToggleRun}>
        {running ? '정지 (STOP)' : '시작 (START)'}
      </button>
      <button type="button" class="clk-key !h-10 !px-4 !text-[13px]" disabled={!running && elapsedNs === 0n} onclick={onLap}>
        랩 캡처 (LAP)
      </button>
      <button type="button" class="clk-key !h-10 !px-4 !text-[13px]" disabled={elapsedNs === 0n && laps.length === 0} onclick={onReset}>
        초기화
      </button>
      {#if laps.length > 0}
        <button type="button" class="clk-key !h-10 !px-3 !text-[12px]" onclick={onExportCsv}>CSV</button>
      {/if}
    </div>
  </div>

  <!-- 120Hz Ruckig+acados Scrollable Lap Log -->
  <div bind:this={listEl} class="flex-1 min-h-0 overflow-y-auto overscroll-none border-t border-[var(--clk-border-soft)] pt-2">
    {#if laps.length === 0}
      <div class="py-8 text-center text-[12px] font-semibold text-[var(--clk-muted)]">
        START 후 LAP을 누르면 하드웨어 나노초 구간(Δns)이 기록됩니다.
      </div>
    {:else}
      <div class="flex flex-col gap-1.5">
        {#each laps as lap (lap.index)}
          {@const tot = format_duration_ns(lap.totalNs)}
          {@const spl = format_duration_ns(lap.splitNs)}
          <div class="clk-tabular flex items-center justify-between gap-2 rounded-lg border border-[var(--clk-border-soft)] bg-[var(--clk-sub-bg)] px-3 py-2 text-[12px]">
            <span class="font-extrabold text-[var(--clk-accent)]">#{String(lap.index).padStart(2, '0')}</span>
            <span class="font-bold text-[var(--clk-ink)]">{tot.full}</span>
            <span class="text-[11px] font-semibold text-[var(--clk-muted)]">+{spl.full}</span>
          </div>
        {/each}
      </div>
    {/if}
  </div>
</section>
