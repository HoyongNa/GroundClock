// GroundClock 120Hz 0-GC 8-Arg Ruckig + acados WASM Scroll Kernel
import wasmUrl from './gs_acados_ui.wasm?url';

interface AcadosExports {
  memory: WebAssembly.Memory;
  gs_acados_ui_init(dt: number, aMax: number, jMax: number): number;
  gs_acados_ui_set_mass(mass: number): void;
  gs_acados_ui_set_limits(vMax: number, aMax: number, jMax: number): void;
  gs_acados_ui_out_ptr(): number;
  gs_acados_ui_step(
    p0: number, v0: number, a0: number,
    targetP: number, targetV: number,
    pMin: number, pMax: number, dt: number
  ): number;
}

let exp: AcadosExports | null = null;
let outView: Float64Array | null = null;
let initPromise: Promise<boolean> | null = null;
const STATE = new Float64Array(4);
const RING_Y = new Float64Array(8);
const RING_T = new Float64Array(8);
let leaseEpoch = 0;

export async function init_acados_clock(): Promise<boolean> {
  if (exp && outView) return true;
  if (initPromise) return initPromise;
  initPromise = (async () => {
    try {
      const resp = await fetch(wasmUrl);
      const buf = await resp.arrayBuffer();
      const { instance } = await WebAssembly.instantiate(buf, {});
      const e = instance.exports as unknown as AcadosExports;
      e.gs_acados_ui_init(1 / 120, 2400, 320000);
      e.gs_acados_ui_set_mass(0.35);
      e.gs_acados_ui_set_limits(14000, 2400, 320000);
      outView = new Float64Array(e.memory.buffer, e.gs_acados_ui_out_ptr(), 12);
      exp = e;
      return true;
    } catch {
      return false;
    }
  })();
  return initPromise;
}

export function attach_acados_clock_scroll(el: HTMLElement): () => void {
  let rafId = 0;
  let lastTs = 0;
  let touching = false;
  let startY = 0;
  let startScroll = 0;
  let head = 0;
  let count = 0;
  let activeEpoch = 0;

  const stop = () => {
    leaseEpoch += 1;
    activeEpoch = leaseEpoch;
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    STATE[1] = 0;
    STATE[2] = 0;
  };

  const stepLoop = (epoch: number) => {
    if (epoch !== activeEpoch) return;
    const now = performance.now();
    const dt = lastTs > 0 ? Math.min(0.025, Math.max(0.004, (now - lastTs) / 1000)) : 1 / 120;
    lastTs = now;
    const pMax = Math.max(0, el.scrollHeight - el.clientHeight);
    const target = Math.max(0, Math.min(pMax, STATE[3]));
    if (exp && outView) {
      exp.gs_acados_ui_step(STATE[0], STATE[1], STATE[2], target, 0, 0, pMax, dt);
      STATE[0] = outView[0];
      STATE[1] = outView[1];
      STATE[2] = outView[2];
    } else {
      STATE[0] += (target - STATE[0]) * 0.25;
      STATE[1] *= 0.85;
    }
    const leadS = Math.min(0.0085, dt * 0.85);
    const rawL = Math.abs(STATE[1]) > 35 ? STATE[0] + STATE[1] * leadS + 0.5 * STATE[2] * leadS * leadS : STATE[0];
    const renderY = target >= STATE[0] ? Math.min(target, Math.max(STATE[0], rawL)) : Math.max(target, Math.min(STATE[0], rawL));
    el.scrollTop = Math.max(0, Math.min(pMax, renderY));
    if (Math.abs(target - STATE[0]) < 0.4 && Math.abs(STATE[1]) < 8) {
      el.scrollTop = target;
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(() => stepLoop(epoch));
  };

  const onStart = (ev: TouchEvent) => {
    if (ev.touches.length !== 1) return;
    stop();
    touching = true;
    startY = ev.touches[0].clientY;
    startScroll = el.scrollTop;
    head = 0;
    count = 1;
    RING_Y[0] = startY;
    RING_T[0] = (Number.isFinite(ev.timeStamp) && ev.timeStamp > 0) ? ev.timeStamp : performance.now();
  };

  const onMove = (ev: TouchEvent) => {
    if (!touching || ev.touches.length !== 1) return;
    const y = ev.touches[0].clientY;
    const now = (Number.isFinite(ev.timeStamp) && ev.timeStamp > 0) ? ev.timeStamp : performance.now();
    head = (head + 1) & 7;
    RING_Y[head] = y;
    RING_T[head] = now;
    if (count < 8) count += 1;
    const pMax = Math.max(0, el.scrollHeight - el.clientHeight);
    const next = Math.max(0, Math.min(pMax, startScroll + (startY - y)));
    el.scrollTop = next;
    STATE[0] = next;
  };

  const onEnd = () => {
    if (!touching) return;
    touching = false;
    const now = performance.now();
    let old = head;
    for (let k = 1; k < count; k++) {
      const idx = (head - k + 8) & 7;
      if (now - RING_T[idx] <= 60) old = idx;
      else break;
    }
    const dtMs = RING_T[head] - RING_T[old];
    const dy = RING_Y[old] - RING_Y[head];
    const v = dtMs > 4 ? (dy / dtMs) * 1000 : 0;
    if (Math.abs(v) < 60) return;
    const pMax = Math.max(0, el.scrollHeight - el.clientHeight);
    const stopDist = (v * Math.abs(v)) / (2 * 2400);
    STATE[0] = el.scrollTop;
    STATE[1] = v;
    STATE[2] = 0;
    STATE[3] = Math.max(0, Math.min(pMax, STATE[0] + stopDist));
    leaseEpoch += 1;
    activeEpoch = leaseEpoch;
    lastTs = 0;
    rafId = requestAnimationFrame(() => stepLoop(activeEpoch));
  };

  el.addEventListener('touchstart', onStart, { passive: true });
  el.addEventListener('touchmove', onMove, { passive: true });
  el.addEventListener('touchend', onEnd, { passive: true });
  return () => {
    stop();
    el.removeEventListener('touchstart', onStart);
    el.removeEventListener('touchmove', onMove);
    el.removeEventListener('touchend', onEnd);
  };
}
