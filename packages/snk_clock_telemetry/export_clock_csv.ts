// GroundClock Telemetry Sink — Direct CSV Export & Crisp 1Hz Quartz Tick Audio
import type { ChronoLap } from '@pkgs/pkg_chronograph_core/manage_chronograph';
import { format_duration_ns } from '@pkgs/src_time_source/read_time_source';

let audioCtx: AudioContext | null = null;

export function play_quartz_tick(accent = false): void {
  try {
    if (!audioCtx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      audioCtx = new Ctor();
    }
    if (audioCtx.state === 'suspended') void audioCtx.resume();
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(accent ? 2200 : 1480, t);
    gain.gain.setValueAtTime(accent ? 0.09 : 0.045, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.024);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + 0.026);
  } catch {}
}

export function export_clock_csv(laps: ChronoLap[]): void {
  const rows = ['Lap,Total_Formatted,Total_ns,Split_Formatted,Split_ns,Wall_Timestamp,Clock_Source'];
  for (const lap of laps) {
    const t = format_duration_ns(lap.totalNs);
    const s = format_duration_ns(lap.splitNs);
    rows.push(`${lap.index},${t.full},${lap.totalNs.toString()},${s.full},${lap.splitNs.toString()},"${lap.wallIsoNs}",${lap.sourceMode}`);
  }
  const blob = new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `groundclock_laps_${Date.now()}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
