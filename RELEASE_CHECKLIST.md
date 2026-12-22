# Release checklist

Bloom ships auto-updates to every install, so a bad release reaches users
silently. Run this checklist for every release, every time.

## 1. Before tagging (on `main`)

- [ ] CI green on `main` (Build, CodeQL) and `bun run build` passes locally.
- [ ] In `src-tauri`: `cargo check --locked`, `cargo clippy --locked --all-targets`, `cargo test --locked`.
- [ ] Run `bun run tauri dev` and exercise what the release touches. Always cover:
  - [ ] notch modes (fixed / smart / peek) and hover expansion
  - [ ] dock modes, pinned apps, Start menu
  - [ ] volume/brightness overlays and per-app mixer
  - [ ] Settings → About: "Check for Updates" reaches the network without erroring
  - [ ] tray → Quit restores the native taskbar (and no crash flag is left behind)
- [ ] Updater channel health: `bun scripts/verify-updater.mjs v<current>` passes.
      This fetches `latest.json` and every installer the way the app does, within
      the app's own `CHECK_TIMEOUT_SECS` budget (`src-tauri/src/updater.rs`). If it
      fails on the release machine, users on similar networks cannot update —
      fix the manifest/network path before tagging.
- [ ] Any network/timeout change was tested against a degraded connection, not
      just a fast one. Update paths must tolerate slow GitHub routes (SYN retries
      alone can take ~21 s).

## 2. Tag and publish

- [ ] `bun run release x.y.z` (must be on `main`).
- [ ] Watch the Release workflow to completion; do not walk away from a red run.

## 3. After the workflow

- [ ] `bun scripts/verify-updater.mjs vX.Y.Z` passes.
- [ ] **N‑1 install smoke test**: on a machine still running the previous
      version, click Settings → About → Check for Updates. It must find the new
      version. Auto-install waits ~24 h by design (`MIN_AUTO_INSTALL_AGE_SECS`),
      but the badge/label must appear immediately.
- [ ] Fresh install: download `bloom_X.Y.Z_x64-setup.exe`, install, confirm it
      launches and About shows the new version.
- [ ] Quit from the tray on the fresh install; confirm the taskbar returns.
- [ ] If users must be told something (workarounds, known issues), publish
      `website/public/announcements.json` and pin a GitHub issue with direct
      installer links.

## 4. If something is broken

- [ ] Rollback lever: edit the GitHub release and mark it **pre-release**.
      `releases/latest` then points at the previous stable release and update
      checks fall back to it.
- [ ] The 24 h age gate before auto-install gives a window to pull a bad
      release before it rolls out widely.
- [ ] Reach users on 3.9.1+ via `website/public/announcements.json`; reaching
      older builds requires a pinned issue / website notice, because a broken
      updater is exactly what they cannot use.

## Slint migration installer pilot

### Desktop candidate preparation (#048)

Evidence for `codex/048-ethra-desktop` on 2026-12-22 is scoped to each tested commit.

- [CI passed](https://github.com/it126sig-hash/bloomy-sunday/actions/runs/51017835498) at `9876796`.
- [Unsigned installer smoke passed](https://github.com/it126sig-hash/bloomy-sunday/actions/runs/51018252564) at `6056aa3` on a hosted Windows runner. Fresh install, same-version reinstall and uninstall passed. Downloaded installer SHA-256 was `D6264DC452F2917239ECDE528E399572A9294E1CC811BB8D5EEE4790441B4980`.
- [CodeQL failed](https://github.com/it126sig-hash/bloomy-sunday/actions/runs/51012527916) because code scanning was disabled. The Rust analysis was cancelled. Enable scanning with repository approval and repeat the checks.
- Publication is outside the current authorization. Signed production delivery, interactive shell checks and live N−1 upgrade evidence remain outstanding. Retain both desktop paths and leave `website/` intact.

- [ ] Use the Rust workspace version (currently `0.1.0`). For an approved version
      change only, run `./scripts/set-ethra-version.ps1 -Version x.y.z` with a
      numeric version. Review Cargo.toml and Cargo.lock together. The GitHub
      release `v0.5.0` alone does not establish a previous Slint installation.
- [ ] Run `cargo build --release --locked -p ethra-app -p ethra-overlay`.
      Packaging validates both Cargo artifacts against the workspace version.
      Keep the website and its independent frontend dependencies intact.

The manual workflow defaults to an unsigned pilot without notification identity
or a configured update channel. No secrets are required. To exercise signed
candidates, select `signed_candidate` with the following repository configuration.

| Scope | Name | Value |
| --- | --- | --- |
| Variable | `ETHRA_UPDATE_BASE_URL` | HTTPS directory without credentials, query or fragment |
| Variable | `ETHRA_UPDATE_PUBLIC_KEY` | Base64 Ed25519 public key, 32 bytes before encoding |
| Secret | `ETHRA_SIGNING_PFX`, `ETHRA_SIGNING_PASSWORD` | Base64 notification identity certificate bundle and password |
| Secret | `ETHRA_UPDATE_SIGNING_KEY` | Base64 matching 32-byte signing seed, only for the signer step |

The two variables are compiled into the desktop update client. Signing the
notification identity and update metadata does not sign the installer executable.
The workflow runs `cargo build --locked -p ethra-updater --bin ethra-update`
before `./target/debug/ethra-update.exe sign artifacts`. Verify a downloaded
signed candidate with `./target/debug/ethra-update.exe verify artifacts` using
the trusted public key environment variable. With both variables available,
`./target/debug/ethra-update.exe verify-channel` checks an existing live channel.
These commands do not publish releases.

Run `./build-installer.ps1` from the repository root in PowerShell to build Ethra
and Overlay, sign the notification identity package using a matching certificate
in the current user's Personal store, and write the installer and checksum to
`artifacts/`. Set `ETHRA_SIGNING_THUMBPRINT` to select a specific certificate.

The manual **Slint installer** workflow creates a temporary Actions artifact;
it does not publish a stable release or replace the Tauri release workflow.

- [ ] Run `.github/workflows/slint-installer.yml`; check workspace, Clippy,
      tests, release build and NSIS packaging all pass.
- [ ] Record a successful hosted Windows smoke run. The guarded script
      `scripts/test-slint-installer.ps1` checks SHA-256, fresh installation,
      same-version reinstall, file hashes, registry entries, shortcut and uninstall.
      Never run this script on a developer machine.
- [ ] Download the installer and SHA-256 artifact. Verify the checksum and
      install. Open Ethra from Start, exercise Dock, Notch, and Overlay, then
      open Settings and choose Quit Ethra from the tray. Confirm the shell
      processes stop and uninstall removes the Start shortcut and registry entry.
- [ ] Record the actual shipped Slint version, signed channel verification and
      a distinct installed N−1 build discovering and applying N in Settings.
      Confirm restart, preserved data and taskbar restoration. Save both version
      numbers, run links and test results. Same-version reinstall cannot satisfy this gate.
- [ ] Keep the Tauri release path until a Slint installer has shipped and the
      N-1 install/upgrade gate above passes. Only then remove React/Tauri files.
