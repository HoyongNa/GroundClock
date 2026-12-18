// GroundClock Pre-Allocated 256-Slot Fixed-Size Nanosecond Chronograph Ring Buffer (0-GC)

export interface ChronoLap {
  index: number;
  totalNs: bigint;
  splitNs: bigint;
  wallIsoNs: string;
  sourceMode: 'native_c11' | 'web_perf';
}

export const MAX_LAP_SLOTS = 256;
// Pre-allocated 128-slot frame jitter ring (microseconds per frame)
export const JITTER_RING = new Float64Array(128);
let jitterHead = 0;
let jitterCount = 0;

export function push_frame_dt_us(dtUs: number): { avgHz: number; jitterUs: number; maxUs: number } {
  JITTER_RING[jitterHead] = dtUs;
  jitterHead = (jitterHead + 1) & 127;
  if (jitterCount < 128) jitterCount += 1;

  let sum = 0;
  let maxUs = 0;
  for (let i = 0; i < jitterCount; i++) {
    const v = JITTER_RING[i];
    sum += v;
    if (v > maxUs) maxUs = v;
  }
  const mean = jitterCount > 0 ? sum / jitterCount : 8333;
  let varSum = 0;
  for (let i = 0; i < jitterCount; i++) {
    const d = JITTER_RING[i] - mean;
    varSum += d * d;
  }
  const jitterUs = jitterCount > 1 ? Math.sqrt(varSum / jitterCount) : 0;
  const avgHz = mean > 0 ? 1_000_000 / mean : 60;
  return { avgHz, jitterUs, maxUs };
}

export function get_jitter_samples(out: Float64Array): number {
  const n = Math.min(out.length, jitterCount);
  const start = (jitterHead - n + 128) & 127;
  for (let i = 0; i < n; i++) {
    out[i] = JITTER_RING[(start + i) & 127];
  }
  return n;
}
