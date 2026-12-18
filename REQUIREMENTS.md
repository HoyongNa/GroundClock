# GroundClock 영구 요구사항 명세서 (`REQUIREMENTS.md`)

**GroundClock v1.0.0** — ARMv8-A `CNTVCT_EL0` · `CLOCK_MONOTONIC_RAW` 네이티브 C11 하드웨어 카운터 + 칼만 오프셋 추정 + 120Hz 스위스 정밀 계측기 Svelte 5 하이브리드(Chrome PWA + Android APK) 나노세컨드 시계 앱.

| ID | 요구사항 | 검증 기준 |
|---|---|---|
| **CLK-01** | Flat 1-Depth ROS2 10패키지 (`10/10 SUB/PUB`) | 중첩 디렉터리 0개, 10개 `package.toml` |
| **CLK-02** | Svelte 5 + Tailwind v4 (React 0%) | `.svelte` 6개+, `.tsx` 0개 |
| **CLK-03** | 120Hz 0-GC 8-인자 `Ruckig+acados` WASM 스크롤 | `Float64Array`, `leaseEpoch`, `overscroll-behavior: none`, `.wasm` |
| **CLK-04** | 정밀 커스텀 UI (`InstrumentSelect`, `SegmentedSwitch`) | 원시 `<select>` 0개, `{#key}` 0개 |
| **CLK-05** | Julia 0-GC 칼만 오프셋/드리프트 정본 (`clock_kalman_step.jl`) | `while` 0개, `push!` 0개 |
| **CLK-06** | 하이브리드 시간 소스 (`GroundClockNative` C11 + Chrome 실측 폴백) | 네이티브 수십 ns & 브라우저 ±µs 정직 표기 |
| **CLK-07** | 고정폭 `tabular-nums` 나노초 표시기 (`ms · µs · ns` + 스냅샷 고정) | 120Hz 좌우 흔들림 0px |
| **CLK-08** | 120Hz 0-GC 동심 위상 다이얼 & 128-샘플 지터 오실로스코프 | 선할당 `Float64Array` 링버퍼 |
| **CLK-09** | `BigInt` 모노토닉 나노초 크로노그래프 + CSV 내보내기 + 1Hz 쿼츠 틱 | 256슬롯 고정 상한 |
| **CLK-10** | 정적 시간-트리거드 스케줄 (`.work/schedule.toml`) | Big 코어 UI + Little 코어 NTP |
| **CLK-11** | Android C11 `clock_jni_bridge.c` (`CLOCK_MONOTONIC_RAW` + `CNTVCT_EL0` + `sched_setaffinity`) | 16KB ELF 정렬 ARM64/ARMv7 `.so` |
| **CLK-12** | Android `MainActivity.kt` + `OsSchedulerRuntime.kt` (ADPF 120Hz + WebView 브릿지) | Chrome WebView 위 선명한 폰트 + 하드웨어 ns 직결 |
| **CLK-13** | Tailwind v4 `@source "../";` 컴파일 CSS 검증 | `.hidden`, `.flex`, `.clk-tabular` 실존 |
| **CLK-14** | 격리된 공식 PWA (`/clock/` 스코프·`sw.js`·아이콘 192/512/SVG) | `https://hoyongna.github.io/clock/` 독립 설치 |
| **CLK-15** | 프로덕션 번들(`webapp/index.html`, `assets/*.wasm`) | `200 OK` 서빙 |
| **CLK-16** | `GroundClock/REQUIREMENTS.md` 동기화 (`CLK-01..CLK-16`) | 게이트 16/16 통과 |
