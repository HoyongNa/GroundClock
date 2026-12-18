<script lang="ts">
  import { onMount } from 'svelte';
  import InstrumentSelect from './InstrumentSelect.svelte';
  import SegmentedSwitch from './SegmentedSwitch.svelte';
  import NanoReadout from '@pkgs/pkg_ui_nano_readout/NanoReadout.svelte';
  import PhaseDialCanvas from '@pkgs/pkg_ui_phase_dial/PhaseDialCanvas.svelte';
  import LapChronograph from '@pkgs/pkg_ui_lap_chronograph/LapChronograph.svelte';
  import {
    calibrate_web_resolution,
    format_nano_parts,
    read_time_source,
    resync_web_anchor,
    type FormattedClockParts,
    type TimeSample,
  } from '@pkgs/src_time_source/read_time_source';
  import {
    probe_network_time_offset,
    step_clock_kalman,
    type ClockKalmanState,
  } from '@pkgs/pkg_clock_kalman/step_clock_kalman';
  import {
    MAX_LAP_SLOTS,
    push_frame_dt_us,
    type ChronoLap,
  } from '@pkgs/pkg_chronograph_core/manage_chronograph';
  import { init_acados_clock } from '@pkgs/pkg_clock_kernel/step_acados_clock';
  import { export_clock_csv, play_quartz_tick } from '@pkgs/snk_clock_telemetry/export_clock_csv';

  const TIMEZONES = [
    { value: '540', label: 'KST 서울 (UTC+9)', group: '아시아' },
    { value: '0', label: 'UTC 협정세계시', group: '표준' },
    { value: '540_jp', label: 'JST 도쿄 (UTC+9)', group: '아시아' },
    { value: '-300', label: 'EST 뉴욕 (UTC-5)', group: '미주' },
    { value: '-480', label: 'PST LA (UTC-8)', group: '미주' },
    { value: '60', label: 'CET 취리히 (UTC+1)', group: '유럽' },
  ];

  const MODE_OPTIONS = [
    { value: 'clock', label: '시계' },
    { value: 'chrono', label: '스톱워치' },
    { value: 'scope', label: '오실로' },
  ];

  let viewMode = $state<'clock' | 'chrono' | 'scope'>('clock');
  let tzVal = $state<string>('540');
  let dark = $state<boolean>(false);
  let soundOn = $state<boolean>(false);
  let sample = $state<TimeSample>(read_time_source(0));
  let frozen = $state<FormattedClockParts | null>(null);
  let avgHz = $state<number>(120);
  let jitterUs = $state<number>(0);
  let maxUs = $state<number>(8333);
  let kalman = $state<ClockKalmanState>({
    offsetMs: 0,
    driftPpm: 0,
    sigmaMs: 0,
    lastRttMs: 0,
    samples: 0,
    syncStatus: 'idle',
  });

  // Monotonic Nanosecond Stopwatch state
  let chronoRunning = $state<boolean>(false);
  let chronoStartMonoNs = 0n;
  let chronoAccumNs = 0n;
  let chronoElapsedNs = $state<bigint>(0n);
  let laps = $state<ChronoLap[]>([]);
  let lastLapTotalNs = 0n;

  let toast = $state<string>('');
  let toastTimer = 0;
  let installPrompt = $state<(Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }) | null>(null);

  let tzOffsetMin = $derived(parseInt(tzVal, 10) || 0);
  let tzLabel = $derived(TIMEZONES.find((t) => t.value === tzVal)?.label.split(' ')[0] ?? 'KST');
  let clockParts = $derived(format_nano_parts(sample.wallEpochMs, sample.subMsNs, tzOffsetMin));

  $effect(() => {
    if (typeof document === 'undefined') return;
    document.body.className = dark ? 'theme-dark' : '';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#080c14' : '#faf9f5');
  });

  function showToast(msg: string) {
    toast = msg;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { toast = ''; }, 1800);
  }

  async function runKalmanSync() {
    kalman = { ...kalman, syncStatus: 'syncing' };
    resync_web_anchor();
    const res = await probe_network_time_offset();
    if (res) {
      kalman = step_clock_kalman(res.offsetMs, res.rttMs, performance.now() / 1000);
      showToast(`UTC 보정 완료 (${kalman.offsetMs >= 0 ? '+' : ''}${kalman.offsetMs.toFixed(1)}ms)`);
    } else {
      kalman = { ...kalman, syncStatus: 'offline' };
      showToast('오프라인 로컬 정밀 클럭 동작 중');
    }
  }

  function handleFreezeToggle() {
    if (frozen) {
      frozen = null;
      return;
    }
    const snap = read_time_source(kalman.offsetMs);
    frozen = format_nano_parts(snap.wallEpochMs, snap.subMsNs, tzOffsetMin);
    showToast('나노초 스냅샷 고정됨');
  }

  async function handleCopySnapshot() {
    const p = frozen ?? clockParts;
    try {
      await navigator.clipboard.writeText(`${p.fullIsoNs} ${tzLabel}`);
      showToast('타임스탬프 복사 완료');
    } catch {
      showToast(p.fullIsoNs);
    }
  }

  function handleToggleChrono() {
    const nowSample = read_time_source(kalman.offsetMs);
    if (chronoRunning) {
      chronoAccumNs += nowSample.monoNs - chronoStartMonoNs;
      chronoElapsedNs = chronoAccumNs;
      chronoRunning = false;
    } else {
      chronoStartMonoNs = nowSample.monoNs;
      chronoRunning = true;
    }
  }

  function handleChronoLap() {
    const nowSample = read_time_source(kalman.offsetMs);
    const totalNs = chronoRunning ? chronoAccumNs + (nowSample.monoNs - chronoStartMonoNs) : chronoAccumNs;
    const splitNs = totalNs - lastLapTotalNs;
    lastLapTotalNs = totalNs;
    const wall = format_nano_parts(nowSample.wallEpochMs, nowSample.subMsNs, tzOffsetMin);
    const entry: ChronoLap = {
      index: laps.length + 1,
      totalNs,
      splitNs,
      wallIsoNs: wall.fullIsoNs,
      sourceMode: nowSample.sourceMode,
    };
    laps = [entry, ...laps].slice(0, MAX_LAP_SLOTS);
    if (soundOn) play_quartz_tick(true);
  }

  function handleChronoReset() {
    chronoRunning = false;
    chronoAccumNs = 0n;
    chronoElapsedNs = 0n;
    lastLapTotalNs = 0n;
    laps = [];
  }

  async function handleInstallPwa() {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      const res = await installPrompt.userChoice;
      if (res.outcome === 'accepted') showToast('GroundClock 앱 설치 완료!');
    } catch {}
    installPrompt = null;
  }

  onMount(() => {
    calibrate_web_resolution();
    void init_acados_clock();
    void runKalmanSync();

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      installPrompt = e as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    let rafId = 0;
    let prevPerf = performance.now();
    let prevSec = -1;

    const tick = () => {
      const nowPerf = performance.now();
      const dtUs = Math.max(500, (nowPerf - prevPerf) * 1000);
      prevPerf = nowPerf;
      const stats = push_frame_dt_us(dtUs);
      avgHz = stats.avgHz;
      jitterUs = stats.jitterUs;
      maxUs = stats.maxUs;

      const s = read_time_source(kalman.offsetMs);
      sample = s;
      if (chronoRunning) {
        chronoElapsedNs = chronoAccumNs + (s.monoNs - chronoStartMonoNs);
      }

      const secNow = Math.floor(s.wallEpochMs / 1000);
      if (soundOn && prevSec >= 0 && secNow !== prevSec) {
        play_quartz_tick(secNow % 60 === 0);
      }
      prevSec = secNow;
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  });
</script>

<div class="relative flex h-full w-full flex-col overflow-hidden bg-[var(--clk-bg)] text-[var(--clk-ink)]">
  {#if toast}
    <div class="pointer-events-none fixed top-12 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900 px-3.5 py-1.5 text-[12px] font-bold text-white shadow-lg">
      {toast}
    </div>
  {/if}

  <!-- Top Swiss Precision Instrument Bar -->
  <header class="flex h-[46px] shrink-0 items-center justify-between gap-2 border-b border-[var(--clk-border)] bg-[var(--clk-card)] px-3 select-none">
    <div class="flex min-w-0 items-center gap-2">
      <span class="clk-tabular flex h-7 shrink-0 items-center gap-1 rounded-md bg-slate-900 px-2 text-[11px] font-extrabold text-white">
        <span class="h-1.5 w-1.5 rounded-full bg-orange-500"></span>
        <span>ns</span>
      </span>
      <div class="w-[155px] sm:w-[190px]">
        <InstrumentSelect options={TIMEZONES} value={tzVal} variant="primary" ariaLabel="시간대 선택" onChange={(v) => { tzVal = v; }} />
      </div>
    </div>

    <div class="flex shrink-0 items-center gap-1.5">
      {#if installPrompt}
        <button type="button" class="clk-key accent !h-8 !px-2.5" onclick={handleInstallPwa}>앱 설치</button>
      {/if}
      <button type="button" class="clk-key !h-8 !px-2.5 {soundOn ? 'obsidian' : ''}" onclick={() => { soundOn = !soundOn; }}>
        {soundOn ? '1Hz 틱 ON' : '무음'}
      </button>
      <button type="button" class="clk-key !h-8 !px-2.5" onclick={() => { dark = !dark; }}>
        {dark ? '화이트' : '다크'}
      </button>
    </div>
  </header>

  <!-- Main Single-Viewport Precision Instrument Stage (Keep-Alive class:hidden) -->
  <main class="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col gap-3 overflow-hidden p-3">
    <div class="flex shrink-0 justify-center">
      <SegmentedSwitch options={MODE_OPTIONS} value={viewMode} onChange={(v) => { viewMode = v as 'clock' | 'chrono' | 'scope'; }} />
    </div>

    <div class="flex min-h-0 flex-1 flex-col gap-3 {viewMode === 'chrono' ? 'hidden' : ''}">
      <NanoReadout
        parts={clockParts}
        {sample}
        {kalman}
        {tzLabel}
        fps={avgHz}
        {frozen}
        onFreezeToggle={handleFreezeToggle}
        onSyncNow={runKalmanSync}
        onCopySnapshot={handleCopySnapshot}
      />
      <PhaseDialCanvas
        mode={viewMode === 'scope' ? 'scope' : 'clock'}
        {dark}
        {sample}
        {avgHz}
        {jitterUs}
        {maxUs}
      />
    </div>

    <div class="flex min-h-0 flex-1 flex-col {viewMode !== 'chrono' ? 'hidden' : ''}">
      <LapChronograph
        running={chronoRunning}
        elapsedNs={chronoElapsedNs}
        {laps}
        onToggleRun={handleToggleChrono}
        onLap={handleChronoLap}
        onReset={handleChronoReset}
        onExportCsv={() => export_clock_csv(laps)}
      />
    </div>
  </main>
</div>
