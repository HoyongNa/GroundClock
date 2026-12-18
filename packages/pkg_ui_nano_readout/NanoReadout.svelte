<script lang="ts">
  import type { FormattedClockParts, TimeSample } from '@pkgs/src_time_source/read_time_source';
  import type { ClockKalmanState } from '@pkgs/pkg_clock_kalman/step_clock_kalman';

  interface Props {
    parts: FormattedClockParts;
    sample: TimeSample;
    kalman: ClockKalmanState;
    tzLabel: string;
    fps: number;
    frozen: FormattedClockParts | null;
    onFreezeToggle: () => void;
    onSyncNow: () => void;
    onCopySnapshot: () => void;
  }

  let { parts, sample, kalman, tzLabel, fps, frozen, onFreezeToggle, onSyncNow, onCopySnapshot }: Props = $props();
  let viewParts = $derived(frozen ?? parts);
</script>

<section class="clk-card flex flex-col gap-3 p-4 sm:p-5">
  <!-- Top Instrument Status Bar -->
  <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
    <div class="flex items-center gap-2">
      <span class="inline-flex items-center gap-1.5 rounded-full border border-[var(--clk-border)] bg-[var(--clk-sub-bg)] px-2.5 py-0.5 text-[var(--clk-ink)]">
        <span class="h-1.5 w-1.5 rounded-full {sample.sourceMode === 'native_c11' ? 'bg-emerald-500' : 'bg-orange-500'}"></span>
        <span class="clk-tabular">{sample.sourceLabel}</span>
      </span>
      <span class="clk-tabular text-[var(--clk-muted)]">{viewParts.dateStr} · {tzLabel}</span>
    </div>
    <div class="flex items-center gap-1.5">
      <span class="clk-tabular rounded border border-[var(--clk-border-soft)] bg-[var(--clk-sub-bg)] px-2 py-0.5 text-[10.5px] text-[var(--clk-muted)]">
        {fps.toFixed(0)} Hz
      </span>
      <button type="button" class="clk-key !h-6 !px-2 !text-[11px]" onclick={onSyncNow}>
        {kalman.syncStatus === 'syncing' ? '보정중...' : kalman.samples > 0 ? `UTC ${kalman.offsetMs >= 0 ? '+' : ''}${kalman.offsetMs.toFixed(1)}ms` : 'NTP 보정'}
      </button>
    </div>
  </div>

  <!-- Giant Fixed-Width Tabular Swiss Readout (Zero Horizontal Wobble at 120Hz!) -->
  <div class="flex flex-col items-center py-1">
    <div class="clk-tabular flex items-baseline justify-center tracking-tight text-[var(--clk-ink)]" style="font-size:clamp(42px, 11.5vw, 84px);font-weight:800;line-height:1.02;">
      <span>{viewParts.hh}</span>
      <span class="mx-0.5 opacity-35">:</span>
      <span>{viewParts.mm}</span>
      <span class="mx-0.5 opacity-35">:</span>
      <span>{viewParts.ss}</span>
    </div>

    <!-- Sub-Second Precision Triad: ms | µs | ns -->
    <div class="mt-3 grid w-full max-w-[460px] grid-cols-3 gap-2">
      <div class="flex flex-col items-center rounded-xl border border-[var(--clk-border)] bg-[var(--clk-sub-bg)] py-2 px-2">
        <span class="text-[10px] font-bold tracking-widest text-[var(--clk-muted)]">MILLISECOND</span>
        <span class="clk-tabular mt-0.5 text-[clamp(22px,5.6vw,34px)] font-extrabold text-[var(--clk-ink)]">.{viewParts.mmm}</span>
        <span class="clk-tabular text-[10px] font-semibold text-[var(--clk-muted)]">10⁻³ s</span>
      </div>
      <div class="flex flex-col items-center rounded-xl border border-[var(--clk-border)] bg-[var(--clk-sub-bg)] py-2 px-2">
        <span class="text-[10px] font-bold tracking-widest text-[var(--clk-muted)]">MICROSECOND</span>
        <span class="clk-tabular mt-0.5 text-[clamp(22px,5.6vw,34px)] font-extrabold text-[var(--clk-ink)]">{viewParts.uuu}</span>
        <span class="clk-tabular text-[10px] font-semibold text-[var(--clk-muted)]">10⁻⁶ s</span>
      </div>
      <div class="flex flex-col items-center rounded-xl border-2 border-[var(--clk-accent)] bg-[var(--clk-card)] py-2 px-2 shadow-sm">
        <span class="text-[10px] font-extrabold tracking-widest text-[var(--clk-accent)]">NANOSECOND</span>
        <span class="clk-tabular mt-0.5 text-[clamp(22px,5.6vw,34px)] font-extrabold text-[var(--clk-accent)]">{viewParts.nnn}</span>
        <span class="clk-tabular text-[10px] font-bold text-[var(--clk-accent)]">
          {sample.sourceMode === 'native_c11' ? 'HW 10⁻⁹ s' : 'EST 10⁻⁹ s'}
        </span>
      </div>
    </div>
  </div>

  <!-- Hardware Capture / Freeze & Honest Telemetry Strip -->
  <div class="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--clk-border-soft)] pt-2.5">
    <div class="clk-tabular flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[var(--clk-muted)]">
      <span>Δσ ±{kalman.samples > 0 ? kalman.sigmaMs.toFixed(1) : '--'}ms</span>
      <span>·</span>
      <span>Drift {kalman.driftPpm >= 0 ? '+' : ''}{kalman.driftPpm.toFixed(1)}ppm</span>
      {#if sample.cntfrqHz > 0}
        <span>·</span>
        <span class="text-emerald-600">{(sample.cntfrqHz / 1_000_000).toFixed(2)}MHz CNTVCT</span>
      {/if}
    </div>
    <div class="flex items-center gap-1.5">
      <button type="button" class="clk-key {frozen ? 'accent' : 'obsidian'}" onclick={onFreezeToggle}>
        {frozen ? '재개 (LIVE)' : '스냅샷 고정 (ns)'}
      </button>
      <button type="button" class="clk-key" onclick={onCopySnapshot}>복사</button>
    </div>
  </div>
</section>
