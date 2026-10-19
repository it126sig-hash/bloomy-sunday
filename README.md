<div align="center">

<img 
  src="https://github.com/user-attachments/assets/962887ec-636b-4e0f-90eb-0862c0feefca" 
  width="72"
/>

# Bloomy Sunday

<p>
  <strong>A customized Windows desktop shell — Forked from Bloom v3.10</strong>
</p>

[![Release](https://img.shields.io/github/v/release/it126sig-hash/bloomy-sunday?label=version&color=blue)](https://github.com/it126sig-hash/bloomy-sunday/releases)
[![Fork of Bloom v3.10](https://img.shields.io/badge/fork%20of-Bloom%20v3.10-informational)](https://github.com/SehajveerSingh2005/bloom)
[![License: GPL-3.0](https://img.shields.io/badge/License-GPL--3.0-green.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-lightgrey.svg)](https://microsoft.com/windows)

<br/>

<img width="1920" height="1080" alt="Bloomy Sunday Hero" src="https://github.com/user-attachments/assets/22041f25-a69e-457d-80d9-7dfbfbed2d29" />

</div>

---

> [!NOTE]
> **Fork Notice**: **Bloomy Sunday** is an independent, heavily customized fork of [Bloom v3.10](https://github.com/SehajveerSingh2005/bloom) created by [Sehajveer Singh (@sehaz)](https://github.com/SehajveerSingh2005).
> While the original Bloom focuses on replacing the Windows taskbar with a fluid dock and dynamic island, **Bloomy Sunday** extends the desktop experience into a comprehensive Linux-rice inspired aesthetic (Caelestia & Camellia shell), featuring a unified solid topbar, dock start launcher, virtual desktop switching, drop shelf, and notification center.

---

## ✨ What Makes Bloomy Sunday Different?

Bloomy Sunday builds upon the fluid physics foundation of Bloom v3.10 while introducing exclusive enhancements and redesigns:

- 🏛️ **Unified Solid Topbar**: Zero-seam popovers, strict centering, reversed control layout, and dedicated `Win+A` quick trigger.
- 🌌 **Caelestia & Camellia Shell Aesthetics**: Seamless desktop rice with customizable screen corners, screen border insets, and cohesive panel styling.
- 🗂️ **Virtual Desktop Integration**: Live monitoring and seamless switching across Windows virtual desktops.
- 🚀 **Integrated Dock Start Launcher**: Quick application search and launcher right from your dock.
- 📥 **Notch Shelf & Notification Center**: An expanding island with drag-and-drop file shelf storage and centralized notification feed.
- 🔋 **Dock Battery & Tray App Viewer**: Built-in battery indicators and instant access to system tray icons directly within the dock.
- 🎚️ **Edge Scroll Controls**: Adjust system volume and brightness by scrolling along screen edges without opening menus.
- ⚡ **Low Overhead Performance**: Highly optimized Rust backend with event-driven sleeps, throttled thumbnail refreshing, and zero background audio visualizer wakeups when idle.

---

## 🪟 Core Highlights

### The Island & Notification Center

<p align="center">
  <img width="430" height="70" alt="Bloomy Sunday Island" src="https://github.com/user-attachments/assets/0d723558-9df4-4214-b20e-4a1f97eb1f22" />
</p>

An adaptive island at the top of your screen that expands to match your workflow:

* **Music Visualizer** — Real-time 5-band spectrum analyzer powered by low-latency WASAPI with spring physics.
* **Notification Center & Shelf** — Keep clipboard items, dropped files, and notifications organized right at the top.
* **Command Center** — Immediate toggles for WiFi, Bluetooth, Do Not Disturb, volume, and brightness.
* **Status & Calendar** — Weather summary, system battery stats, and a Pomodoro timer integrated into the month view.

---

### The Dock & Launcher

<p align="center">
  <img width="576" height="102" alt="Bloomy Sunday Dock" src="https://github.com/user-attachments/assets/96229f0e-1246-4baf-b8ad-3e8f77142a12" />
</p>

A modernized dock replacing the native Windows taskbar:

* **Start Launcher** — Search and launch apps with a single click.
* **Live Previews** — Hover to inspect window thumbnails with smooth transitions.
* **System Tray Access** — Bring background tray applications into view cleanly.
* **Fluid Drag-and-Drop** — Rearrange pinned applications and dock extras naturally.

---

## ⚙️ Architecture & Under The Hood

* **Rust Backend**: Low-level Win32 integration via COM and Windows shell APIs.
* **Tauri v2 + React 19 + TypeScript**: Hardware-accelerated Webview windows rendered with Mica effect support.
* **Framer Motion**: Physical spring simulations for all interactive UI transitions.
* **Smart Sleep Engine**: Background monitors suspend when hidden or inactive, preserving battery and CPU cycles.

---

## 🛡️ Antivirus / Microsoft Defender

Some users may see a Microsoft Defender SmartScreen prompt when installing unsigned community builds.

The base engine and source code are open and safe. If SmartScreen appears, click **More info** &rarr; **Run anyway**. You can also build directly from source for complete transparency.

---

## 🚀 Getting Started

### Download Release

Get the latest binary release from the [Releases page](https://github.com/it126sig-hash/bloomy-sunday/releases).

### Building From Source

Prerequisites:
* [Rust](https://rustup.rs/) (stable toolchain)
* [Bun](https://bun.sh/) (v1.4+)
* Windows 10/11 build environment (Visual Studio C++ build tools)

```bash
# Clone the repository
git clone https://github.com/it126sig-hash/bloomy-sunday.git
cd bloomy-sunday

# Install dependencies
bun install

# Start development build
bun run tauri dev
```

To build a production executable:

```bash
bun run build
bun tauri build
```

---

## 📜 Credits & License

* **Original Creator**: Bloom was created by [Sehajveer Singh (@sehaz)](https://github.com/SehajveerSingh2005) under [GPLv3](https://github.com/SehajveerSingh2005/bloom). We are grateful for their incredible foundational work!
* **Fork Maintainer**: [it126sig-hash](https://github.com/it126sig-hash)
* **License**: Released under the terms of the [GNU General Public License v3.0](LICENSE).
