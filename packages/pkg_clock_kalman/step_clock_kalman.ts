// GroundClock 2-State [offset_ms, drift_ppm] Kalman Filter (mirrors clock_kalman_step.jl)
// Pre-allocated 0-GC Float64Array state vector

export interface ClockKalmanState {
  offsetMs: number;
  driftPpm: number;
  sigmaMs: number;
  lastRttMs: number;
  samples: number;
  syncStatus: 'idle' | 'syncing' | 'locked' | 'offline';
}

// [offsetMs, driftPpm, p00, p01, p11, lastSyncSec]
const KSTATE = new Float64Array([0, 0, 2500, 0, 25, 0]);
let sampleCount = 0;
let lastRttMs = 0;

export function step_clock_kalman(measOffsetMs: number, rttMs: number, nowSec: number): ClockKalmanState {
  const prevSec = KSTATE[5];
  const dtSec = prevSec > 0 ? Math.max(0.5, Math.min(300, nowSec - prevSec)) : 1.0;

  let offsetMs = KSTATE[0];
  let driftPpm = KSTATE[1];
  let p00 = KSTATE[2];
  let p01 = KSTATE[3];
  let p11 = KSTATE[4];

  if (sampleCount === 0) {
    offsetMs = measOffsetMs;
    p00 = Math.max(1.0, (rttMs * 0.5) * (rttMs * 0.5));
  } else {
    const dtScale = 1e-3 * dtSec;
    const predOff = offsetMs + driftPpm * dtScale;
    const np00 = p00 + 2 * dtScale * p01 + dtScale * dtScale * p11 + 0.04 * dtSec;
    const np01 = p01 + dtScale * p11;
    const np11 = p11 + 0.002 * dtSec;

    const rVar = Math.max(0.25, (rttMs * 0.5) * (rttMs * 0.5));
    const innov = measOffsetMs - predOff;
    const sInv = 1 / (np00 + rVar);
    const k0 = np00 * sInv;
    const k1 = np01 * sInv;

    offsetMs = predOff + k0 * innov;
    driftPpm = Math.max(-250, Math.min(250, driftPpm + k1 * innov));
    p00 = (1 - k0) * np00;
    p01 = (1 - k0) * np01;
    p11 = Math.max(1e-6, np11 - k1 * np01);
  }

  KSTATE[0] = offsetMs;
  KSTATE[1] = driftPpm;
  KSTATE[2] = p00;
  KSTATE[3] = p01;
  KSTATE[4] = p11;
  KSTATE[5] = nowSec;
  sampleCount += 1;
  lastRttMs = rttMs;

  return {
    offsetMs,
    driftPpm,
    sigmaMs: Math.sqrt(Math.max(0, p00)),
    lastRttMs,
    samples: sampleCount,
    syncStatus: 'locked',
  };
}

export async function probe_network_time_offset(): Promise<{ offsetMs: number; rttMs: number } | null> {
  // Fast HTTPS Date-header / JSON RTT probe (uses WorldTimeAPI / Cloudflare trace fallback)
  const urls = [
    'https://timeapi.io/api/time/current/zone?timeZone=UTC',
    'https://worldtimeapi.org/api/timezone/Etc/UTC',
  ];
  for (const url of urls) {
    try {
      const t0 = performance.now();
      const resp = await fetch(url, { cache: 'no-store' });
      const t1 = performance.now();
      if (!resp.ok) continue;
      const rttMs = Math.max(1, t1 - t0);
      const data = await resp.json() as { dateTime?: string; utc_datetime?: string };
      const iso = data.utc_datetime || (data.dateTime ? `${data.dateTime}Z` : '');
      if (!iso) continue;
      const serverMs = Date.parse(iso);
      if (!Number.isFinite(serverMs)) continue;
      const localMidMs = Date.now() - rttMs * 0.5;
      return { offsetMs: serverMs - localMidMs, rttMs };
    } catch {}
  }
  return null;
}
