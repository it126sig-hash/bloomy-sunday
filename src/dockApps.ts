export interface AppInfo {
	name: string;
	path: string;
	icon: string | null;
	is_running: boolean;
	is_pinned?: boolean;
	hwnd?: number;
	executable?: string;
	all_hwnds?: [number, string][];
	tray_ids?: string[];
	is_background?: boolean;
	profile_icon?: string | null;
	profile_name?: string | null;
	profile_id?: string | null;
}

export interface TrayApp {
	name: string;
	path: string;
	tray_ids: string[];
	window_handles: number[];
}

const trayPath = (app: TrayApp) => app.path.toLowerCase().replace(/\\/g, "/");

const ownsVisibleWindow = (window: AppInfo, tray: TrayApp) =>
	(window.all_hwnds ?? (window.hwnd ? [[window.hwnd, window.name]] : [])).some(([hwnd]) =>
		tray.window_handles.includes(hwnd as number)
	);

// An unpinned notification icon becomes a dock item only after its app has
// appeared with a window. Pinned apps are eligible immediately at startup.
// Forget observed apps when their tray icon exits, so a later tray-only launch
// does not inherit a previous session's dock slot.
export function selectDockTrayApps(
	windows: AppInfo[],
	tray: TrayApp[],
	previouslyOpened: Set<string>,
	isPinned: (app: TrayApp) => boolean
): { visible: TrayApp[]; observed: Set<string> } {
	const observed = new Set<string>();
	for (const app of tray) {
		const path = trayPath(app);
		if (previouslyOpened.has(path) || windows.some((window) => ownsVisibleWindow(window, app))) {
			observed.add(path);
		}
	}
	return {
		visible: tray.filter((app) => observed.has(trayPath(app)) || isPinned(app)),
		observed
	};
}

// Associate through actual owner windows, including AUMID/PWA entries whose
// launch path differs from their executable. Never attach a tray to a different
// app just because it has the same display name or executable basename.
export function mergeTrayApps(windows: AppInfo[], tray: TrayApp[]): AppInfo[] {
	const result = windows.map((app) => ({
		...app,
		is_background: false,
		tray_ids: undefined as string[] | undefined
	}));
	for (const app of tray) {
		const owners = result.filter((item) => ownsVisibleWindow(item, app));
		if (owners.length) {
			// A browser tray can own several unrelated PWAs. Keep the running
			// items distinct and don't give any one PWA the browser's tray menu.
			if (owners.length === 1) owners[0].tray_ids = app.tray_ids;
			continue;
		}
		result.push({
			name: app.name,
			path: app.path,
			icon: null,
			is_running: true,
			is_background: true,
			all_hwnds: [],
			tray_ids: app.tray_ids,
			executable: app.path.split(/[\\/]/).pop()
		});
	}
	return result;
}

const fileOf = (p: string) =>
	(p.split("/").pop()?.split("\\").pop()?.toLowerCase() || "").replace(/\.lnk$/, "");

export function checkAppFocused(app: AppInfo, activeAppName: string): boolean {
	if (!app.is_running) return false;
	if (
		!activeAppName ||
		activeAppName === "Desktop" ||
		activeAppName === "Program Manager" ||
		activeAppName.toLowerCase() === "bloom" ||
		activeAppName.toLowerCase() === "bloom dock"
	) {
		return false;
	}

	const fg = activeAppName.trim().toLowerCase();
	const name = app.name.trim().toLowerCase();

	// 1. Direct name match
	if (name === fg) return true;

	// File Explorer aliases
	if (
		(fg === "file explorer" || fg === "windows explorer") &&
		(name === "file explorer" ||
			name === "windows explorer" ||
			app.path.toLowerCase().includes("explorer.exe"))
	) {
		return true;
	}

	// 2. Window title match in all_hwnds
	if (app.all_hwnds && app.all_hwnds.length > 0) {
		for (const [_, title] of app.all_hwnds) {
			const t = title.trim().toLowerCase();
			if (t === fg || t.includes(fg) || fg.includes(t)) {
				return true;
			}
		}
	}

	// 3. Executable match
	if (app.executable) {
		const exeStem = app.executable.toLowerCase().replace(/\.exe$/, "");
		if (exeStem === fg || fg.includes(exeStem) || exeStem.includes(fg)) {
			return true;
		}
	}

	// 4. Filename of app path
	const pathStem = fileOf(app.path).toLowerCase();
	if (pathStem && (pathStem === fg || fg.includes(pathStem))) {
		return true;
	}

	// 5. Containment
	if (name.length >= 3 && (fg.includes(name) || name.includes(fg))) {
		return true;
	}

	return false;
}
