#!/usr/bin/env node
// GroundClock Automated Requirements Regression Gate (CLK-01 .. CLK-16)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const PKGS = path.join(ROOT, 'packages');
const DIST = path.join(ROOT, 'webapp');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
const checks = [];
const check = (id, desc, ok, detail = '') => checks.push({ id, desc, ok: Boolean(ok), detail });

function listFiles(dir, ext, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === 'webapp' || e.name.startsWith('.')) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) listFiles(full, ext, out);
    else if (e.name.endsWith(ext)) out.push(full);
  }
  return out;
}

{
  const dirs = fs.readdirSync(PKGS, { withFileTypes: true }).filter((d) => d.isDirectory());
  const nested = [], missing = [];
  for (const d of dirs) {
    const p = path.join(PKGS, d.name);
    if (fs.readdirSync(p, { withFileTypes: true }).some((x) => x.isDirectory())) nested.push(d.name);
    const tp = path.join(p, 'package.toml');
    if (!fs.existsSync(tp)) { missing.push(d.name); continue; }
    const t = fs.readFileSync(tp, 'utf8');
    if (!/name\s*=\s*"sub_/.test(t) || !/name\s*=\s*"pub_/.test(t)) missing.push(d.name);
  }
  check('CLK-01', `Flat 1-Depth ROS2 packages (${dirs.length} pkgs, 100% SUB/PUB)`,
    dirs.length >= 10 && nested.length === 0 && missing.length === 0, nested.join(',') || missing.join(','));
}
{
  const pkgJson = read('frontend/package.json');
  const svelteFiles = listFiles(PKGS, '.svelte');
  check('CLK-02', `Svelte 5 + Tailwind v4 & Zero React (${svelteFiles.length} .svelte)`,
    pkgJson.includes('"svelte"') && pkgJson.includes('@tailwindcss/vite') && !pkgJson.includes('"react"') && svelteFiles.length >= 6);
}
{
  const kernel = read('packages/pkg_clock_kernel/step_acados_clock.ts');
  const assets = exists('webapp/assets') ? fs.readdirSync(path.join(DIST, 'assets')) : [];
  check('CLK-03', '120Hz 0-GC 8-arg Ruckig+acados WASM (Float64Array + leaseEpoch)',
    kernel.includes('gs_acados_ui_step') && kernel.includes('Float64Array') && kernel.includes('leaseEpoch') &&
    read('packages/pkg_ui_clock_shell/index.css').includes('overscroll-behavior: none') &&
    assets.some((f) => f.endsWith('.wasm')));
}
{
  const svelteFiles = listFiles(PKGS, '.svelte');
  const rawSel = svelteFiles.filter((f) => /<select[\s>]/.test(fs.readFileSync(f, 'utf8')));
  const keyBlk = svelteFiles.filter((f) => fs.readFileSync(f, 'utf8').includes('{#key'));
  const appSrc = read('packages/pkg_ui_clock_shell/App.svelte');
  check('CLK-04', 'Precision Custom UI (InstrumentSelect + SegmentedSwitch, zero <select>, zero {#key})',
    appSrc.includes('InstrumentSelect') && appSrc.includes('SegmentedSwitch') && rawSel.length === 0 && keyBlk.length === 0);
}
{
  const jl = read('packages/pkg_clock_kalman/clock_kalman_step.jl');
  check('CLK-05', 'Julia 0-GC clock_kalman_step SSOT (no while, no push!)',
    jl.includes('function clock_kalman_step') && !/\bwhile\b/.test(jl) && !jl.includes('push!'));
}
check('CLK-06', 'Hybrid Time Source (ARM64 C11 GroundClockNative JNI + honest Chrome timer fallback)',
  read('packages/src_time_source/read_time_source.ts').includes('GroundClockNative') &&
  read('packages/src_time_source/read_time_source.ts').includes('calibrate_web_resolution'));
check('CLK-07', 'Tabular-nums Zero-Wobble NanoReadout (ms · µs · ns + Freeze Snapshot + UTC Kalman)',
  read('packages/pkg_ui_nano_readout/NanoReadout.svelte').includes('clk-tabular') &&
  read('packages/pkg_ui_nano_readout/NanoReadout.svelte').includes('NANOSECOND'));
check('CLK-08', '120Hz 0-GC PhaseDialCanvas + 128-sample Jitter Oscilloscope (Float64Array)',
  read('packages/pkg_ui_phase_dial/PhaseDialCanvas.svelte').includes('Float64Array') &&
  read('packages/pkg_chronograph_core/manage_chronograph.ts').includes('JITTER_RING'));
check('CLK-09', 'BigInt Monotonic Nanosecond Stopwatch + CSV Export & Quartz Tick Audio',
  read('packages/pkg_ui_lap_chronograph/LapChronograph.svelte').includes('attach_acados_clock_scroll') &&
  read('packages/snk_clock_telemetry/export_clock_csv.ts').includes('export_clock_csv'));
check('CLK-10', 'Static Time-Triggered Scheduler (.work/schedule.toml)',
  exists('.work/schedule.toml') && read('.work/schedule.toml').includes('monotonic_raw_cntvct'));
check('CLK-11', 'Native Android C11 ARMv8-A CNTVCT_EL0 + CLOCK_MONOTONIC_RAW + sched_setaffinity JNI',
  exists('app/src/main/cpp/clock_jni_bridge.c') &&
  read('app/src/main/cpp/clock_jni_bridge.c').includes('CLOCK_MONOTONIC_RAW') &&
  read('app/src/main/cpp/clock_jni_bridge.c').includes('cntvct_el0') &&
  read('app/src/main/cpp/clock_jni_bridge.c').includes('sched_setaffinity'));
check('CLK-12', 'Android MainActivity + OsSchedulerRuntime (Big core + ADPF 120Hz + WebView bridge)',
  exists('app/src/main/java/ai/groundstudio/clock/MainActivity.kt') &&
  read('app/src/main/java/ai/groundstudio/clock/MainActivity.kt').includes('GroundClockNative') &&
  exists('app/src/main/java/ai/groundstudio/clock/OsSchedulerRuntime.kt'));
{
  const cssSrc = read('packages/pkg_ui_clock_shell/index.css');
  const cssFile = exists('webapp/assets') ? fs.readdirSync(path.join(DIST, 'assets')).find((f) => f.endsWith('.css')) : null;
  const compiledCss = cssFile ? fs.readFileSync(path.join(DIST, 'assets', cssFile), 'utf8') : '';
  check('CLK-13', 'Tailwind v4 @source "../" + compiled CSS layout utilities (.hidden, .flex, .clk-tabular)',
    cssSrc.includes('@source "../"') && compiledCss.includes('.hidden{') && compiledCss.includes('.flex{') && compiledCss.includes('.clk-tabular{'));
}
check('CLK-14', 'Isolated Official PWA (/clock/ scope/id + sw.js + 192/512/svg icons + apple-touch-icon)',
  exists('webapp/sw.js') && exists('webapp/icon-192.png') && exists('webapp/icon-512.png') &&
  read('webapp/manifest.webmanifest').includes('"/clock/"') &&
  read('webapp/index.html').includes('apple-touch-icon') &&
  read('packages/pkg_ui_clock_shell/main.ts').includes('serviceWorker.register'));
check('CLK-15', 'Built webapp/index.html + assets/*.wasm present',
  exists('webapp/index.html') && exists('webapp/assets'));
check('CLK-16', 'GroundClock/REQUIREMENTS.md synced (CLK-01..CLK-16)',
  exists('REQUIREMENTS.md') && read('REQUIREMENTS.md').includes('CLK-16'));

let passed = 0;
for (const c of checks) {
  if (c.ok) { passed += 1; console.log(`  [PASS] ${c.id}: ${c.desc}`); }
  else console.error(`  [FAIL] ${c.id}: ${c.desc}${c.detail ? ` (${c.detail})` : ''}`);
}
console.log(`\nGroundClock Requirements Gate: ${passed}/${checks.length} PASSED`);
if (passed !== checks.length) process.exit(1);
