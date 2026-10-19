import { describe, expect, test } from "bun:test";
import { mergeTrayApps, selectDockTrayApps, checkAppFocused, type AppInfo, type TrayApp } from "../src/dockApps";
const tray: TrayApp = {
	name: "Discord",
	path: "C:\\Apps\\Discord.exe",
	tray_ids: ["42"],
	window_handles: [11, 12]
};
const windowApp: AppInfo = {
	name: "Discord",
	path: "com.squirrel.Discord.Discord",
	icon: null,
	is_running: true,
	hwnd: 11,
	all_hwnds: [[11, "Discord"]]
};
describe("dock tray lifecycle", () => {
	test("does not show every tray app when the dock starts", () => {
		const selected = selectDockTrayApps([], [tray], new Set(), () => false);
		expect(selected.visible).toEqual([]);
		expect(selected.observed.size).toBe(0);
	});
	test("shows an unpinned app only after its window was observed, then forgets it on exit", () => {
		const opened = selectDockTrayApps([windowApp], [tray], new Set(), () => false);
		expect(opened.visible).toEqual([tray]);
		const background = selectDockTrayApps([], [tray], opened.observed, () => false);
		expect(mergeTrayApps([], background.visible)[0].is_background).toBe(true);
		const exited = selectDockTrayApps([], [], background.observed, () => false);
		expect(exited.observed.size).toBe(0);
		expect(selectDockTrayApps([], [tray], exited.observed, () => false).visible).toEqual([]);
	});
	test("shows a pinned app's background dot immediately at startup", () => {
		const selected = selectDockTrayApps([], [tray], new Set(), (app) => app.path === tray.path);
		expect(mergeTrayApps([], selected.visible)[0]).toMatchObject({
			is_background: true,
			tray_ids: ["42"]
		});
		expect(selected.observed.size).toBe(0);
	});
	test("does not treat an unrelated same-name window as opening the tray app", () => {
		const other = { ...windowApp, hwnd: 99, all_hwnds: [[99, "Discord"]] as [number, string][] };
		expect(selectDockTrayApps([other], [tray], new Set(), () => false).visible).toEqual([]);
	});
	test("keeps a zero-window app running with exactly the tray identity", () => {
		const apps = mergeTrayApps([], [tray]);
		expect(apps).toHaveLength(1);
		expect(apps[0]).toMatchObject({
			is_running: true,
			is_background: true,
			all_hwnds: [],
			tray_ids: ["42"]
		});
		expect(apps[0].hwnd).toBeUndefined();
	});
	test("reconciles a shell-id window with its executable tray without a duplicate", () => {
		const apps = mergeTrayApps([windowApp], [tray]);
		expect(apps).toHaveLength(1);
		expect(apps[0]).toMatchObject({ path: windowApp.path, is_background: false, tray_ids: ["42"] });
		expect(windowApp.tray_ids).toBeUndefined();
	});
	test("returns to background and disappears after a true exit", () => {
		expect(mergeTrayApps([windowApp], [tray])[0].is_background).toBe(false);
		expect(mergeTrayApps([], [tray])[0].is_background).toBe(true);
		expect(mergeTrayApps([], [])).toEqual([]);
	});
	test("does not collapse independent PWAs or attach a shared tray to one of them", () => {
		const second = {
			...windowApp,
			name: "Other PWA",
			path: "other-id",
			hwnd: 12,
			all_hwnds: [[12, "Other"]] as [number, string][]
		};
		const apps = mergeTrayApps([windowApp, second], [tray]);
		expect(apps).toHaveLength(2);
		expect(apps.every((a) => !a.is_background && a.tray_ids === undefined)).toBe(true);
	});
	test("does not match a different process by display name", () => {
		const other = { ...windowApp, hwnd: 99, all_hwnds: [[99, "Discord"]] as [number, string][] };
		expect(mergeTrayApps([other], [tray])).toHaveLength(2);
	});
});

describe("checkAppFocused", () => {
	const runningApp: AppInfo = {
		name: "Visual Studio Code",
		path: "C:\\Users\\User\\AppData\\Local\\Programs\\Microsoft VS Code\\Code.exe",
		icon: null,
		is_running: true,
		executable: "Code.exe",
		all_hwnds: [[101, "bloom - Visual Studio Code"]]
	};

	test("returns false when app is not running", () => {
		const closedApp: AppInfo = { ...runningApp, is_running: false };
		expect(checkAppFocused(closedApp, "Visual Studio Code")).toBe(false);
	});

	test("returns false when foreground is Desktop, Program Manager, or Bloom", () => {
		expect(checkAppFocused(runningApp, "Desktop")).toBe(false);
		expect(checkAppFocused(runningApp, "Program Manager")).toBe(false);
		expect(checkAppFocused(runningApp, "Bloom")).toBe(false);
		expect(checkAppFocused(runningApp, "Bloom Dock")).toBe(false);
		expect(checkAppFocused(runningApp, "")).toBe(false);
	});

	test("matches by exact app name", () => {
		expect(checkAppFocused(runningApp, "Visual Studio Code")).toBe(true);
		expect(checkAppFocused(runningApp, "visual studio code")).toBe(true);
	});

	test("matches by window title in all_hwnds", () => {
		expect(checkAppFocused(runningApp, "bloom - Visual Studio Code")).toBe(true);
	});

	test("matches by executable stem", () => {
		expect(checkAppFocused(runningApp, "Code")).toBe(true);
	});

	test("matches by containment", () => {
		const chrome: AppInfo = {
			name: "Google Chrome",
			path: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
			icon: null,
			is_running: true,
			executable: "chrome.exe",
			all_hwnds: [[202, "YouTube - Google Chrome"]]
		};
		expect(checkAppFocused(chrome, "Google Chrome")).toBe(true);
		expect(checkAppFocused(chrome, "Chrome")).toBe(true);
		expect(checkAppFocused(chrome, "YouTube - Google Chrome")).toBe(true);
	});

	test("returns false when a different app is focused", () => {
		expect(checkAppFocused(runningApp, "Google Chrome")).toBe(false);
		expect(checkAppFocused(runningApp, "Spotify")).toBe(false);
	});
});
