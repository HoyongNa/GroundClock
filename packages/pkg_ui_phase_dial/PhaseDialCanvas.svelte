<script lang="ts">
  // 120Hz 0-GC Swiss Concentric Phase Chronometer Dial & Frame Jitter Oscilloscope
  import { onMount } from 'svelte';
  import { get_jitter_samples } from '@pkgs/pkg_chronograph_core/manage_chronograph';
  import type { TimeSample } from '@pkgs/src_time_source/read_time_source';

  interface Props {
    mode: 'clock' | 'scope';
    dark: boolean;
    sample: TimeSample;
    avgHz: number;
    jitterUs: number;
    maxUs: number;
  }

  let { mode, dark, sample, avgHz, jitterUs, maxUs }: Props = $props();
  let canvasEl: HTMLCanvasElement | null = $state(null);

  // Pre-allocated 128-sample scratch buffer (0-GC hotpath!)
  const SCOPE_BUF = new Float64Array(128);

  $effect(() => {
    const cv = canvasEl;
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = cv.clientWidth || 320;
    const h = cv.clientHeight || 180;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const ink = dark ? '#f8fafc' : '#0f172a';
    const muted = dark ? '#475569' : '#cbd5e1';
    const grid = dark ? '#1e293b' : '#ebe7dd';
    const accent = dark ? '#fb923c' : '#ea580c';
    const ok = dark ? '#34d399' : '#059669';

    if (mode === 'clock') {
      const cx = w * 0.5;
      const cy = h * 0.5;
      const r = Math.min(w, h) * 0.42;

      // Outer 60-second precision vernier ring
      for (let i = 0; i < 60; i++) {
        const ang = (i / 60) * Math.PI * 2 - Math.PI / 2;
        const major = i % 5 === 0;
        const r1 = r;
        const r2 = r - (major ? 10 : 5);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
        ctx.lineTo(cx + Math.cos(ang) * r2, cy + Math.sin(ang) * r2);
        ctx.strokeStyle = major ? ink : muted;
        ctx.lineWidth = major ? 1.8 : 1;
        ctx.stroke();
      }

      const secFloat = ((sample.wallEpochMs % 60_000) + sample.subMsNs / 1_000_000) / 1000;
      const msFloat = ((sample.wallEpochMs % 1000) + sample.subMsNs / 1_000_000) / 1000;
      const usFloat = (sample.subMsNs % 1_000_000) / 1_000_000;

      // Sub-second millisecond sweep arc (middle ring)
      const rMs = r * 0.74;
      ctx.beginPath();
      ctx.arc(cx, cy, rMs, 0, Math.PI * 2);
      ctx.strokeStyle = grid;
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, rMs, -Math.PI / 2, -Math.PI / 2 + msFloat * Math.PI * 2);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Microsecond/Nanosecond inner phase marker
      const rUs = r * 0.52;
      const usAng = usFloat * Math.PI * 2 - Math.PI / 2;
      ctx.beginPath();
      ctx.arc(cx, cy, rUs, 0, Math.PI * 2);
      ctx.strokeStyle = grid;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx + Math.cos(usAng) * rUs, cy + Math.sin(usAng) * rUs, 4, 0, Math.PI * 2);
      ctx.fillStyle = ok;
      ctx.fill();

      // Smooth 120Hz sweep second needle
      const secAng = (secFloat / 60) * Math.PI * 2 - Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(secAng) * 14, cy - Math.sin(secAng) * 14);
      ctx.lineTo(cx + Math.cos(secAng) * (r - 12), cy + Math.sin(secAng) * (r - 12));
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, 3.8, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();
    } else {
      // Frame Jitter Oscilloscope (128-sample ring vs 8,333 µs 120Hz reference)
      const padL = 42;
      const padR = 12;
      const padT = 16;
      const padB = 22;
      const plotW = Math.max(40, w - padL - padR);
      const plotH = Math.max(40, h - padT - padB);
      const maxScaleUs = 20000;

      // Horizontal reference lines (8.33ms = 120Hz, 16.67ms = 60Hz)
      for (const refUs of [8333, 16667]) {
        const y = padT + plotH * (1 - refUs / maxScaleUs);
        ctx.beginPath();
        ctx.setLineDash([4, 4]);
        ctx.moveTo(padL, y);
        ctx.lineTo(padL + plotW, y);
        ctx.strokeStyle = refUs === 8333 ? ok : muted;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = refUs === 8333 ? ok : muted;
        ctx.font = '700 10px JetBrains Mono, monospace';
        ctx.fillText(refUs === 8333 ? '120Hz' : '60Hz', 4, y + 3);
      }

      const n = get_jitter_samples(SCOPE_BUF);
      if (n > 1) {
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const x = padL + (i / (n - 1)) * plotW;
          const clamped = Math.min(maxScaleUs, Math.max(0, SCOPE_BUF[i]));
          const y = padT + plotH * (1 - clamped / maxScaleUs);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  });

  onMount(() => {
    return () => {};
  });
</script>

<section class="clk-card flex flex-1 min-h-0 flex-col p-3.5">
  <div class="mb-1.5 flex items-center justify-between text-[11px] font-bold">
    <span class="text-[var(--clk-ink)]">
      {mode === 'clock' ? 'CONCENTRIC PHASE DIAL (60s · ms · µs)' : 'FRAME JITTER OSCILLOSCOPE (128-SAMPLE RING)'}
    </span>
    <span class="clk-tabular text-[var(--clk-muted)]">
      {avgHz.toFixed(1)}Hz · σ {jitterUs.toFixed(0)}µs · Peak {(maxUs / 1000).toFixed(2)}ms
    </span>
  </div>
  <div class="relative flex-1 min-h-[140px] w-full">
    <canvas bind:this={canvasEl} class="h-full w-full block"></canvas>
  </div>
  {#if mode === 'scope'}
    <div class="clk-tabular mt-2 grid grid-cols-3 gap-2 border-t border-[var(--clk-border-soft)] pt-2 text-[11px]">
      <div>
        <div class="text-[9.5px] font-bold text-[var(--clk-muted)]">CLOCK SOURCE</div>
        <div class="font-extrabold text-[var(--clk-ink)]">{sample.sourceMode === 'native_c11' ? 'C11 MONO_RAW' : 'WEB PERF.NOW'}</div>
      </div>
      <div>
        <div class="text-[9.5px] font-bold text-[var(--clk-muted)]">HW RESOLUTION</div>
        <div class="font-extrabold text-[var(--clk-accent)]">
          {sample.hwResolutionNs < 1000 ? `${sample.hwResolutionNs.toFixed(1)} ns` : `${(sample.hwResolutionNs / 1000).toFixed(1)} µs`}
        </div>
      </div>
      <div>
        <div class="text-[9.5px] font-bold text-[var(--clk-muted)]">CNTVCT / CORE</div>
        <div class="truncate font-extrabold text-[var(--clk-ink)]">
          {sample.cpuPinnedCore >= 0 ? `CPU#${sample.cpuPinnedCore} ${sample.adpfActive ? 'ADPF' : ''}` : 'BROWSER'}
        </div>
      </div>
    </div>
  {/if}
</section>
