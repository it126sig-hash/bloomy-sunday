# Plan #017 — Notch interaction, idle indicators, media, and calendar

- **Plan date:** `2026-12-18`
- **Plan sequence:** `#017`
- **Module / surface:** `notch` / standalone Slint `ethra-app --notch`
- **Mode / tier:** `BUGFIX + UI_POLISH` / `FULL`
- **Work doc:** `docs/2026-12-18-017-notch-interaction-media-calendar.md`
- **Base commit:** `e5d659d`

## 1. Goal and reported symptoms

Adjust the top-edge Notch to match the supplied idle and expanded references. The edge-attached ends should flare outward; idle should show status indicators instead of tab icons; tab navigation should be tighter; media controls and multiple playing sessions must be usable; Calendar should open in sync with the morph, take less vertical space, and show a date agenda beside its compact month grid. Interaction must distinguish transient hover from a click-focused panel. The current 220 ms native resize plus Slint layout animation looks uneven, and Calendar content appears before its container finishes opening.

## 2. Assumptions for this implementation

1. Hover-only expansion collapses as soon as the pointer leaves the Notch. Clicking the shell or its expand control establishes a focused/open state that survives pointer leave; a click outside clears it and collapses the panel. The close control also clears focus.
2. When idle, show date/time, a notification bell with a red unread dot, a small animated media indicator while a session is playing, and a Shelf indicator only when Shelf contains items. Hide the tab row icons while idle.
3. When multiple media sessions are available, use a horizontally scrollable source selector; playback controls address the selected source. Existing `MediaSessionClient` already enumerates and selects sessions and supports playback commands.
4. Calendar becomes a compact two-column panel: month grid on the left and the selected date's holiday/agenda and existing TODO list on the right. No new persisted setting or agenda storage contract is introduced.
5. Keep the standalone Slint Notch as the runtime target; do not change the legacy Tauri/React or `website/` surfaces.

## 3. Review decisions

> [!IMPORTANT]
> Please review the interaction and layout assumptions above before implementation. In particular, this plan interprets “focus/click” as a latched open state until outside click or close, and uses existing TODO entries as the agenda list.

## 4. Blast radius and contracts

- Runtime path: `ui/windows/notch.slint` → `crates/ethra-app/src/notch.rs`; panel components are `ui/panels/media_widget.slint` and `ui/panels/calendar_panel.slint`.
- Media source flow already exists: `crates/ethra-win32/src/media.rs` produces `MediaSnapshot.available_sources`; `notch.rs` maps it to `MediaSourceEntry` and sends selection/play/pause/previous/next/seek commands through the same worker. UI clipping and source selection discoverability are the current limitations.
- No Tauri IPC command, `ShellEvent`, webview, `bloom-*` setting, dependency, or taskbar/AppBar lifecycle contract is planned to change. If implementation discovers a necessary contract change, stop and revise this plan before proceeding.
- Current geometry is 280×56 idle, 460×220 regular expanded, and 460×560 Calendar. Target geometry is a shorter Calendar panel (initial target 560×400) with a denser month grid; final dimensions will be constrained to the existing monitor/work-area positioning and content fit.

## 5. File inventory

### Rust / native host

- `crates/ethra-app/src/notch.rs` — interaction state, global outside-click observation if needed, native morph/position timing, idle source state, calendar window geometry, media callback wiring.
- `crates/ethra-win32/src/media.rs` — read-only existing multi-session enumeration/selection/playback API; change only if a concrete backend defect is found.

### Slint UI

- `ui/windows/notch.slint` — shell contour, idle indicators, compact tab header, interaction callbacks and panel transition coordination.
- `ui/panels/media_widget.slint` — visible transport controls and scrollable session selector.
- `ui/panels/calendar_panel.slint` — smaller grid and second agenda column.

No Tauri React/CSS files, event schemas, settings, or new windows are in scope.

## 6. Execution phases

| Phase | Scope (1 responsibility) | Files | Exit criteria | Checkpoint |
|---|---|---|---|---|
| A | Model hover-only versus click-focused open state; collapse a focused panel on outside click and preserve topmost/AppBar cleanup | `crates/ethra-app/src/notch.rs`, `ui/windows/notch.slint` (add a focused native helper file only if the existing hook API warrants it) | `cargo check --locked -p ethra-app`, focused interaction tests, `git diff --check` | `fix(notch): [Fase A] bedakan hover dan fokus` |
| B | Redesign idle status row and edge-attached outward contour; tighten active tab spacing; keep idle media-playing state current | `ui/windows/notch.slint`, `crates/ethra-app/src/notch.rs` | `cargo check --locked -p ethra-app`, `cargo test --locked -p ethra-app`, `cargo clippy --locked -p ethra-app --all-targets`, `git diff --check` | `feat(notch): [Fase B] rapikan shell idle dan header` |
| C | Fit transport controls and add a horizontal multi-session selector bound to selected-session playback; use a 460×360 Media panel | `ui/panels/media_widget.slint`, `ui/windows/notch.slint`, `crates/ethra-app/src/notch.rs` | `cargo check --locked -p ethra-app`, `cargo test --locked -p ethra-app`, `cargo clippy --locked -p ethra-app --all-targets`, `git diff --check` | `feat(notch): [Fase C] tampilkan kontrol dan pilihan media` |
| D | Compact Calendar to 560×400 and use a two-column month/agenda composition | `ui/panels/calendar_panel.slint`, `ui/windows/notch.slint`, `crates/ethra-app/src/notch.rs` | `cargo check --locked -p ethra-app`, `cargo test --locked -p ethra-app`, `cargo clippy --locked -p ethra-app --all-targets`, `git diff --check` | `feat(notch): [Fase D] ringkas kalender dua kolom` |
| E | Make native resize the sole geometry driver; use 220ms smoothstep and synchronize panel opacity/visibility with Calendar reveal | `crates/ethra-app/src/notch.rs`, `ui/windows/notch.slint` | `cargo check --locked -p ethra-app`, `cargo test --locked -p ethra-app`, geometry/timing tests, `cargo clippy --locked -p ethra-app --all-targets`, `git diff --check` | `fix(notch): [Fase E] sinkronkan animasi morph` |
| F1 | Independent QA: check, Clippy, tests, CodeGraph callers/contracts, diff check and manual Windows checklist | Read-only | QA `PASS`; no new Clippy warning in changed code; manual limitations clearly recorded | QA certificate |
| F2 | Update Notch module, work log, and finalize work doc | `docs/modules/notch/MODULE.md`, `docs/work-log.md`, work doc | Docs match merged checkpoints; unrelated pre-existing changes remain unstaged | `docs(notch): [Fase F2] catat polish notch #017` |

## 7. QA and manual verification

- Run `cargo check --locked -p ethra-app`, `cargo clippy --locked -p ethra-app --all-targets`, `cargo test --locked -p ethra-app`, and `git diff --check`; run workspace checks only if shared crates/contracts change.
- Independent QA audits the touched symbols and confirms no changed IPC/event/settings/window or taskbar/AppBar shutdown contract.
- Windows manual smoke with `cargo run --locked -p ethra-app -- --notch`: hover in/out without click; click shell and move away; click outside; click close; idle notification/media/Shelf indicators; tab spacing; two simultaneous media sessions and selected playback; Calendar morph, grid, holiday/agenda, TODO add/toggle/delete; top and bottom monitor modes.
- Visual interaction and media-session behavior require an actual Windows pointer/audio smoke; software tests cannot certify those runtime details.

