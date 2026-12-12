# AGENTS.md

Windows-only Tauri v2 app: Rust backend + React 19/TypeScript frontend. Replaces the native Windows taskbar (dock) and adds a notch/island UI. Bun is the package manager. CI runs on `windows-latest`.

## Commands

Run from the repo root unless noted. Bun 1.4.0, Rust stable.

- `bun install` — deps (CI uses `bun install --frozen-lockfile`; never create a root `package-lock.json`)
- `bun run tauri dev` — full dev loop. Vite is on strict port 1420; do not start `bun run dev` separately
- `bun run build` — `tsc && vite build`; this is the frontend typecheck. `strict` + `noUnusedLocals`/`noUnusedParameters` fail the build. There is no root lint or frontend test script
- `cargo check --locked` and `cargo clippy --locked --all-targets` in `src-tauri` — CI's Rust gates
- `cargo test --locked` in `src-tauri` — pure-function unit tests. Runs fast on Windows but CI does **not** run it, so run it yourself
- `bun run bump <x.y.z>` — bumps `package.json`, `tauri.conf.json`, `Cargo.toml`, `Cargo.lock` together
- `bun run release <x.y.z>` — bump + commit + tag + push, must be on `main`. The release workflow fails unless all four version files match the tag. Before/after releasing, follow `RELEASE_CHECKLIST.md` (updater manifest verification, N‑1 install smoke test)
- `website/` is a separate static site: use `npm install` / `npm run dev` there. Root scripts and CI do not build it

## Architecture

- Four webview windows, each a separate Vite/HTML entry: `main` = notch (`index.html` → `src/main.tsx` → `src/App.tsx`), `dock` (`dock.html` → `src/Dock.tsx`), `overlay` (`overlay.html` → `src/Overlay.tsx`), `settings` (`settings.html` → `src/Settings.tsx`). Adding or renaming a window means editing `src-tauri/tauri.conf.json`, `vite.config.ts` inputs, the HTML file, and `src-tauri/capabilities/default.json`
- Rust entrypoint is `src-tauri/src/main.rs`; `lib.rs` is an empty stub. Every `#[tauri::command]` must be registered in the `generate_handler!` list in `main.rs`
- `commands.rs` = IPC surface; `services.rs` = long-lived Win32 hooks/workers (keyboard hook, thumbnail capture, audio visualizer, AppBar registration); `utils.rs` = settings cache and file IO; `state.rs`/`types.rs` = shared statics/types
- Backend→frontend events use `app.emit`: `settings-changed`, `settings-external-changed`, `media-update`, `volume-change`, `brightness-change`, `dock-overlap`, `notch-overlap`, `windows-changed`, `update-available`, `auto-update-status`. Listen via `@tauri-apps/api/event`

## Settings

- Stored in `%APPDATA%/bloom/settings.json` as a flat object of `bloom-`-prefixed keys; all values are strings (`"true"`/`"false"` for booleans). `SETTINGS.md` documents every key
- UI write path: set `localStorage`, then `invoke("save_setting")` → backend caches it and emits `settings-changed`. External file edits are watched and emitted as `settings-external-changed`
- `src/hooks/useSettingsSync.ts` is the single sync hook for both events and normalizes string booleans/numbers
- The CSP in `tauri.conf.json` allow-lists network origins (weather APIs only); add new origins there. New Tauri plugins also need permissions in `capabilities/default.json`

## Gotchas

- The app hides the native Windows taskbar and registers AppBars while running. Any new exit/restart path must restore the taskbar and unregister AppBars, like the tray menu in `main.rs` does. A marker file restores it after a crash
- The `windows` crate is pinned to 0.61 with an explicit feature list in `Cargo.toml`; add features there when using new Win32 APIs
- Commits follow conventional commits (`feat:`, `fix:`); release notes are generated from them and commits touching only `website/*`, `.github/*`, or `*.md` are filtered out

## Master Orchestration & Modular Development Workflow

- For any feature, bugfix, UI change, refactor, or Slint migration task in Bloom, act as the **Master Orchestrator** automatically (auto-run via `.agents/rules/bloom-orchestrator.md` with `trigger: always_on`) following `.agents/skills/bloom-orchestrator/SKILL.md`.
- **Mandatory pre-read:** Always read `docs/code-inventory.md` (and `docs/slint-migration-plan.md` for migration tasks) and `docs/work-log.md` before exploring, planning, or editing code.
- **Mandatory plan date & sequence:** Every work plan (both FULL plan artifacts and LITE chat plans) must include the **Date (`YYYY-MM-DD`)** and **Plan Sequence Number (`#NNN`, continuing from `docs/work-log.md`)**, plus ordered numbered steps.
- **Mandatory completion logging:** After every completed task (LITE or FULL), always record what was done and the concrete items completed in `docs/work-log.md` (in addition to `docs/YYYY-MM-DD-NNN-<slug>.md` for FULL and `docs/modules/<Modul>/MODULE.md`). Update `docs/code-inventory.md` when files, commands, or events change significantly.
- Pick and announce a tier first (user may override): **LITE** (small single-layer bugfix/UI/feature, ≤3 files, no IPC/event/window/`bloom-*` setting/Win32 hook/AppBar/dependency change, not REFACTOR) uses a short chat plan, targeted `bloom-qa`, and `docs/work-log.md` + `MODULE.md` Change Log entries by the Orchestrator. **FULL** (everything else) uses Fase 1–4, a plan artifact, small sequential modular phases (`Fase A`, `Fase B`, ...; target 1–4 files per phase), and a work/debugging doc `docs/YYYY-MM-DD-NNN-<slug>.md`.
- Keep code modular and follow best practices: keep `src-tauri/src/commands.rs` thin and put domain/Win32 logic in cohesive `src-tauri/src/<domain>.rs` modules with unit tests; separate Frontend UI/state/helpers into `src/components/`, `src/hooks/`, `src/settings/`, and `src/utils/` with strict TS, `useSettingsSync.ts`, and `unlisten()` cleanup.
- Separate specialist subagents (load definitions on demand from `.agents/skills/bloom-orchestrator/references/subagent-definitions.md`): `bloom-explorer` (read-only, FULL), `bloom-rust` (Rust/Tauri/Win32), `bloom-frontend` (React/TS/CSS/HTML), `bloom-qa` (independent PASS/FAIL, never edits files), `bloom-docs` (FULL, post-PASS: `docs/work-log.md`, `docs/modules/<Modul>/MODULE.md`, `SETTINGS.md`, and work doc finalization).

## Git Checkpoint Commits (Fallback & Debugging)

- **Always make small checkpoint commits on verified work:** After every verified small phase (`Fase A`, `Fase B`, ...), verified QA `PASS` fix (`Fase 3B`), final docs sync (`Fase 4`), or verified LITE step/pass (`bun run build`, `cargo check --locked`, `cargo clippy --locked --all-targets`, `cargo test --locked`, `git diff --check` as applicable), immediately create a scoped conventional `git commit` (`<type>(<modul>): [<Fase>] <ringkasan>`) as a fallback restore point.
- **Staging discipline:** Inspect `git status --short` first and stage only files belonging to the active task/phase (`git add <file>...`, never `git add -A`). Never commit unverified code, unrelated dirty files, `Bloom.msix`, `msix-staging/`, or `devcert.pfx`.
- **Single commit owner:** In orchestrated flows, only the **Orchestrator** runs `git commit` after verifying the gate; specialist subagents never commit independently.
- **Fallback on error:** If a later change introduces an error or regression, inspect `git diff <checkpoint>..HEAD` and recover cleanly via `git restore <file>` (or `git checkout <checkpoint> -- <file>`) instead of stacking speculative fixes or running destructive `git reset --hard`.
