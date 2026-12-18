// GroundClock Precision Time Source
// Auto-binds Android C11 ARMv8-A CNTVCT_EL0 + CLOCK_MONOTONIC_RAW JNI bridge when running inside GroundClock APK,
// or falls back honestly to Chrome performance.now() with measured browser tick granularity!

export interface HardwareClockBridge {
  readHardwareSnapshotJson(): string;
}

export interface TimeSample {
  sourceMode: 'native_c11' | 'web_perf';
  sourceLabel: string;
  wallEpochMs: number;     // Integer epoch ms
  subMsNs: number;         // 0 .. 999_999 nanoseconds within current ms
  monoNs: bigint;          // Monotonic nanosecond counter (true hardware ns on APK!)
  hwResolutionNs: number;  // True measured clock resolution in ns
  cntfrqHz: number;        // ARMv8-A CNTFRQ_EL0 frequency (0 on web)
  cntvct: string;          // Raw ARMv8-A CNTVCT_EL0 tick count string
  cpuPinnedCore: number;   // Big core index on APK (-1 on web)
  adpfActive: boolean;
}

interface NativeSnapshotJson {
  wallSec: number;
  wallNsec: number;
  monoRawNs: string;
  resNs: number;
  cntvct: string;
  cntfrqHz: number;
  tickNs: number;
  pinnedCore: number;
  adpfActive: boolean;
}

const NS_PER_MS = 1_000_000;
let webOriginEpochMs = Date.now();
let webOriginPerfMs = performance.now();
let measuredWebResNs = 5_000;

// Measure real browser timer quantization once on boot (0-GC loop)
export function calibrate_web_resolution(): number {
  let minDiff = Infinity;
  let prev = performance.now();
  for (let i = 0; i < 400; i++) {
    const cur = performance.now();
    const d = cur - prev;
    if (d > 0 && d < minDiff) minDiff = d;
    prev = cur;
  }
  if (Number.isFinite(minDiff) && minDiff > 0) {
    measuredWebResNs = Math.max(100, Math.round(minDiff * NS_PER_MS));
  }
  return measuredWebResNs;
}

export function resync_web_anchor(): void {
  webOriginEpochMs = Date.now();
  webOriginPerfMs = performance.now();
}

function getNativeBridge(): HardwareClockBridge | null {
  if (typeof window === 'undefined') return null;
  const b = (window as unknown as { GroundClockNative?: HardwareClockBridge }).GroundClockNative;
  return b && typeof b.readHardwareSnapshotJson === 'function' ? b : null;
}

export function read_time_source(kalmanOffsetMs = 0): TimeSample {
  const bridge = getNativeBridge();
  if (bridge) {
    try {
      const raw = JSON.parse(bridge.readHardwareSnapshotJson()) as NativeSnapshotJson;
      const totalSubSecNs = Math.max(0, Math.min(999_999_999, raw.wallNsec));
      const msPart = Math.floor(totalSubSecNs / NS_PER_MS);
      const subMsNs = totalSubSecNs % NS_PER_MS;
      const wallEpochMs = raw.wallSec * 1000 + msPart + Math.round(kalmanOffsetMs);
      const tickLabel = raw.tickNs > 0 ? `~${raw.tickNs.toFixed(1)}ns` : `${raw.resNs}ns`;
      return {
        sourceMode: 'native_c11',
        sourceLabel: `ARM64 C11 HW (${tickLabel})`,
        wallEpochMs,
        subMsNs,
        monoNs: BigInt(raw.monoRawNs || '0'),
        hwResolutionNs: raw.tickNs > 0 ? raw.tickNs : Math.max(1, raw.resNs),
        cntfrqHz: raw.cntfrqHz || 0,
        cntvct: raw.cntvct || '0',
        cpuPinnedCore: raw.pinnedCore ?? -1,
        adpfActive: Boolean(raw.adpfActive),
      };
    } catch {}
  }

  const perfNow = performance.now();
  const elapsedMs = perfNow - webOriginPerfMs;
  const exactEpochMs = webOriginEpochMs + elapsedMs + kalmanOffsetMs;
  const floorMs = Math.floor(exactEpochMs);
  const fracMs = Math.max(0, exactEpochMs - floorMs);
  const subMsNs = Math.min(999_999, Math.floor(fracMs * NS_PER_MS));
  const monoNs = BigInt(Math.max(0, Math.round(perfNow * NS_PER_MS)));
  const resUs = (measuredWebResNs / 1000).toFixed(measuredWebResNs < 10_000 ? 1 : 0);

  return {
    sourceMode: 'web_perf',
    sourceLabel: `Chrome Timer (±${resUs}µs 실측)`,
    wallEpochMs: floorMs,
    subMsNs,
    monoNs,
    hwResolutionNs: measuredWebResNs,
    cntfrqHz: 0,
    cntvct: 'WEB',
    cpuPinnedCore: -1,
    adpfActive: false,
  };
}

export interface FormattedClockParts {
  dateStr: string;
  hh: string;
  mm: string;
  ss: string;
  mmm: string;
  uuu: string;
  nnn: string;
  fullIsoNs: string;
}

const pad2 = (n: number) => (n < 10 ? `0${n}` : `${n}`);
const pad3 = (n: number) => (n < 10 ? `00${n}` : n < 100 ? `0${n}` : `${n}`);

export function format_nano_parts(epochMs: number, subMsNs: number, tzOffsetMin: number): FormattedClockParts {
  const shifted = new Date(epochMs + tzOffsetMin * 60_000);
  const y = shifted.getUTCFullYear();
  const mo = pad2(shifted.getUTCMonth() + 1);
  const da = pad2(shifted.getUTCDate());
  const hh = pad2(shifted.getUTCHours());
  const mm = pad2(shifted.getUTCMinutes());
  const ss = pad2(shifted.getUTCSeconds());
  const mmm = pad3(shifted.getUTCMilliseconds());
  const uuu = pad3(Math.floor(subMsNs / 1000));
  const nnn = pad3(subMsNs % 1000);
  return {
    dateStr: `${y}-${mo}-${da}`,
    hh,
    mm,
    ss,
    mmm,
    uuu,
    nnn,
    fullIsoNs: `${y}-${mo}-${da} ${hh}:${mm}:${ss}.${mmm}.${uuu}.${nnn}`,
  };
}

export function format_duration_ns(totalNs: bigint): { main: string; mmm: string; uuu: string; nnn: string; full: string } {
  const clamped = totalNs < 0n ? 0n : totalNs;
  const nsRem = Number(clamped % 1_000_000_000n);
  const totalSec = Number(clamped / 1_000_000_000n);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const mmm = pad3(Math.floor(nsRem / 1_000_000));
  const uuu = pad3(Math.floor((nsRem % 1_000_000) / 1000));
  const nnn = pad3(nsRem % 1000);
  const main = `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
  return { main, mmm, uuu, nnn, full: `${main}.${mmm}.${uuu}.${nnn}` };
}
