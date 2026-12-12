import { useState, useEffect, useLayoutEffect, useMemo, useRef, memo, useCallback } from "react";
import { motion, AnimatePresence, Reorder } from "framer-motion";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
	Bluetooth,
	BluetoothConnected,
	BluetoothOff,
	Wifi,
	WifiOff,
	Battery,
	BatteryCharging,
	SlidersHorizontal,
	Monitor,
	Clock,
	X,
	Plus,
	Bell,
	BellOff,
	ChevronUp,
	ChevronDown,
	ChevronLeft,
	ChevronRight,
	Grid2X2,
	Download,
	FileText,
	Music,
	Film,
	Moon,
	RotateCw,
	Power
} from "lucide-react";
import "./Dock.css";
import { initTheme } from "./theme";
import { useSettingsSync } from "./hooks/useSettingsSync";
import { reloadIfMirrorWasStale } from "./hooks/settingsMirror";
import { mergeTrayApps, selectDockTrayApps, checkAppFocused, type AppInfo, type TrayApp } from "./dockApps";
import { removeCustomFolder, type DockExtra } from "./dockExtras";
import { BluetoothPanel } from "./components/BluetoothPanel";
import { WifiPanel } from "./components/WifiPanel";
import { PowerPresetsPopover } from "./components/PowerPresetsPopover";
import { ControlCenterPopover } from "./components/ControlCenterPopover";
import { DockSystrayView } from "./components/DockSystrayView";

// Host processes (Edge/Chrome/Brave/ApplicationFrameHost) run every PWA/UWP
// window, so their window title must be part of their identity — otherwise two
// PWAs running under the same browser collapse into a single dock item.
const HOST_PROCESSES = [
	"msedge.exe",
	"chrome.exe",
	"brave.exe",
	"applicationframehost.exe",
	"chrome_proxy.exe",
	"msedge_proxy.exe"
];
export function isBrowserHost(path: string) {
	const p = path.toLowerCase();
	return HOST_PROCESSES.some((host) => p.includes(host));
}

// Stable identity for a dock item.
export function appIdentity(p: string, executable?: string, name?: string, profileId?: string) {
	if (!p) return "";
	const normalized = p.toLowerCase().replace(/\\/g, "/");
	// Shell application ids (AUMIDs) and bare names are unique on their own.
	if (!normalized.includes("/")) return normalized;
	if (name && isBrowserHost(normalized)) {
		if (profileId) {
			return `${normalized}:${name.toLowerCase()}:${profileId.toLowerCase()}`;
		}
		return `${normalized}:${name.toLowerCase()}`;
	}
	if (executable) return `${normalized}:${executable.toLowerCase()}`;
	return normalized;
}

const itemKey = (app: AppInfo) =>
	appIdentity(app.path, app.executable, app.name, app.profile_id || app.profile_name || undefined);

// WinEvent notifications can arrive for windows that do not change the dock.
// Keep the existing array when its visible content is identical so Framer
// Motion does not restart dock layout work on every notification.
function sameRunningApps(left: AppInfo[], right: AppInfo[]): boolean {
	return (
		left.length === right.length &&
		left.every((app, index) => {
			const next = right[index];
			return (
				app.name === next.name &&
				app.path === next.path &&
				app.icon === next.icon &&
				app.is_running === next.is_running &&
				app.is_background === next.is_background &&
				app.hwnd === next.hwnd &&
				app.executable === next.executable &&
				app.profile_name === next.profile_name &&
				app.profile_icon === next.profile_icon &&
				app.profile_id === next.profile_id &&
				(app.tray_ids?.join("\0") ?? "") === (next.tray_ids?.join("\0") ?? "") &&
				JSON.stringify(app.all_hwnds ?? []) === JSON.stringify(next.all_hwnds ?? [])
			);
		})
	);
}

// Fuzzy identity: a running window and its installed/pinned entry often carry
// different paths (exe vs .lnk vs AUMID), so exact keys miss and the same app
// looks pinnable twice. Mirrors the dock list's own pinned↔running matching.
export function isSameApp(a: AppInfo, b: AppInfo): boolean {
	if (!a.path || !b.path) return false;
	if (itemKey(a) === itemKey(b)) return true;
	// Browser hosts run many apps under one exe — only the full identity
	// (which folds in the window/AUMID name) can match those.
	if (isBrowserHost(a.path) || isBrowserHost(b.path)) return false;
	const aId = isIdentifier(a.path);
	const bId = isIdentifier(b.path);
	// Two opaque shell ids match only exactly (checked above).
	if (aId && bId) return false;
	if (aId !== bId) {
		// One side is a shell id (AUMID), the other a file path. AUMIDs embed
		// the product name (ZedIndustries.Zed, com.squirrel.Figma.Figma), so
		// match on overlapping display names plus id/stem cross-containment.
		// This is the common shape: installed entries come from the AppsFolder
		// scan (AUMID) while pinned entries are exe/.lnk paths.
		const fileSide = aId ? b : a;
		const idLower = (aId ? a : b).path.toLowerCase();
		const na = a.name.toLowerCase();
		const nb = b.name.toLowerCase();
		if (na !== nb && !na.includes(nb) && !nb.includes(na)) return false;
		const stem = (fileSide.executable?.toLowerCase() || fileOf(fileSide.path)).replace(
			/\.(exe|lnk)$/,
			""
		);
		if (stem.length >= 3 && idLower.includes(stem)) return true;
		if (
			(idLower.startsWith("chrome.") || idLower.startsWith("msedge.") || idLower.startsWith("brave.")) &&
			HOST_PROCESSES.some((h) => (fileSide.executable?.toLowerCase() || fileSide.path.toLowerCase()).includes(h.replace(".exe", "")))
		) {
			return true;
		}
		return false;
	}
	if (appIdentity(a.path) === appIdentity(b.path)) return true;
	const normExe = (s: string) => (s.endsWith(".exe") ? s : `${s}.exe`);
	const aExe = a.executable?.toLowerCase() || fileOf(a.path);
	const bExe = b.executable?.toLowerCase() || fileOf(b.path);
	if (!aExe || !bExe) return false;
	return normExe(aExe) === normExe(bExe);
}

const fileOf = (p: string) =>
	(p.split("/").pop()?.split("\\").pop()?.toLowerCase() || "").replace(/\.lnk$/, "");

// Shell application ids (AUMIDs) identify one specific app; two different PWAs
// running in the same browser must never be matched by their shared exe name.
const isIdentifier = (p: string) => !p.includes("/") && !p.includes("\\");

// Resolve the configured start-button icon to a public asset, or to the data
// URI of a user-uploaded icon (stored with a "custom:" prefix).
function resolveStartIcon(startIcon: string): string {
	if (startIcon === "bloom-colorful") return "/bloom-colorful.png";
	if (startIcon === "bloom-golden") return "/bloom-golden.png";
	if (startIcon === "bloom-biscuit") return "/bloom-biscuit.png";
	if (startIcon === "windows") return "/windows-11.png";
	if (startIcon.startsWith("custom:")) return startIcon.slice("custom:".length);
	return "/bloom.png";
}

// Stable module-level constants so object references never change between renders,
// preventing Framer Motion from re-triggering animations on every re-render.
const ITEM_ENTRY_TRANSITION = {
	type: "spring" as const,
	stiffness: 420,
	damping: 28,
	mass: 0.75
};
const ITEM_INITIAL = { opacity: 0.4, scale: 0.6 };
const ITEM_ANIMATE = { opacity: 1, scale: 1 };
const ITEM_EXIT = { opacity: 0, scale: 0.6, transition: { duration: 0.16 } };

const FOCUS_SPRING_TRANSITION = {
	type: "spring" as const,
	stiffness: 420,
	damping: 30,
	mass: 0.75
};


const POPOVER_MORPH_TRANSITION = {
	duration: 0.45,
	ease: [0.32, 0.72, 0, 1] as const
};

const POPOVER_MORPH_EXIT = {
	duration: 0.2,
	ease: [0.32, 0.72, 0, 1] as const
};

function DockEarTop() {
	return (
		<motion.span
			className="dock-morph-ear dock-morph-ear--top"
			initial={{ opacity: 0, scale: 0 }}
			animate={{ opacity: 1, scale: 1 }}
			exit={{ opacity: 0, scale: 0, transition: POPOVER_MORPH_EXIT }}
			transition={POPOVER_MORPH_TRANSITION}
			style={{ originX: 0, originY: 1 }}
			aria-hidden="true"
		/>
	);
}

function DockEarBottom() {
	return (
		<motion.span
			className="dock-morph-ear dock-morph-ear--bottom"
			initial={{ opacity: 0, scale: 0 }}
			animate={{ opacity: 1, scale: 1 }}
			exit={{ opacity: 0, scale: 0, transition: POPOVER_MORPH_EXIT }}
			transition={POPOVER_MORPH_TRANSITION}
			style={{ originX: 0, originY: 0 }}
			aria-hidden="true"
		/>
	);
}

const Dock = memo(function Dock() {
	useEffect(() => {
		return initTheme();
	}, []);

	const [pinnedApps, setPinnedApps] = useState<AppInfo[]>([]);
	const [activeApps, setActiveApps] = useState<AppInfo[]>([]);
	const iconsRef = useRef<Record<string, string>>({});
	const [, setIconsTick] = useState(0);
	const [dockMode, setDockMode] = useState(() => {
		const raw = localStorage.getItem("bloom-dock-mode") || "smart";
		if (raw === "auto-hide") return "smart";
		return raw;
	});
	const [dockPosition, setDockPosition] = useState(
		() => {
			const position = localStorage.getItem("bloom-dock-position");
			return position === "right" || position === "top" || position === "bottom" ? position : "left";
		}
	);
	const [dockEnabled, setDockEnabled] = useState(
		() => localStorage.getItem("bloom-dock-enabled") !== "false"
	);
	const [dockPreviewEnabled, setDockPreviewEnabled] = useState(
		() => localStorage.getItem("bloom-dock-preview-enabled") !== "false"
	);
	const [dockSeparatorEnabled, setDockSeparatorEnabled] = useState(
		() => localStorage.getItem("bloom-dock-separator-enabled") !== "false"
	);
	const [startIcon, setStartIcon] = useState(
		() => localStorage.getItem("bloom-start-icon") || "default"
	);
	const [dockExtrasPosition, setDockExtrasPosition] = useState(
		() => localStorage.getItem("bloom-dock-extras-position") || "off"
	);
	const [dockExtras, setDockExtras] = useState<DockExtra[]>([]);
	const [dockExtrasRevision, setDockExtrasRevision] = useState(0);
	const [_isMaximized, setIsMaximized] = useState(false);
	const [previewData, setPreviewData] = useState<{
		id: string;
		previews: { hwnd: number; title: string; image: string }[];
	} | null>(null);
	const [isDockHovered, setIsDockHovered] = useState(false);
	const [isEdgeHovered, setIsEdgeHovered] = useState(false);
	const [isOverlapped, setIsOverlapped] = useState(false);
	const [isVisible, setIsVisible] = useState(true);
	const [showAddPopup, setShowAddPopup] = useState(false);
	const [nativeMenuOpen, setNativeMenuOpen] = useState(false);
	const [contextMenu, setContextMenu] = useState<{
		x: number;
		y: number;
		app: AppInfo | null;
		extra?: DockExtra | null;
	} | null>(null);
	const [activeSubmenu, setActiveSubmenu] = useState<string | null>(null);
	const submenuCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
	const [activeOrder, setActiveOrder] = useState<string[]>([]);
	const observedTrayPathsRef = useRef(new Set<string>());
	const [isDragging, setIsDragging] = useState(false);
	const [hoveredApp, setHoveredApp] = useState<string | null>(null);
	const [pressedApp, setPressedApp] = useState<string | null>(null);
	const [isReady, setIsReady] = useState(false);
	const [_isExpanded, setIsExpanded] = useState(false);
	const [startupAnimating, setStartupAnimating] = useState(false);
	const [customIcons, setCustomIcons] = useState<Record<string, string>>({});
	const [toast, setToast] = useState<string | null>(null);
	const iconPickerTargetRef = useRef<string | null>(null);
	const toastTimerRef = useRef<any>(null);
	const dockRef = useRef<HTMLDivElement>(null);
	const pinnedItemsRef = useRef<AppInfo[]>([]);
	const handleAppClickRef = useRef<(app: AppInfo) => void>(() => {});
	const [scale, setScale] = useState(() =>
		parseFloat(localStorage.getItem("bloom-scale") || "1.0")
	);
	const [_viewportHeight, setViewportHeight] = useState(() => window.innerHeight);
	const [cornersEnabled, setCornersEnabled] = useState(
		() => localStorage.getItem("bloom-corners-enabled") !== "false"
	);
	const [cornerSize, setCornerSize] = useState(
		() => parseInt(localStorage.getItem("bloom-corner-size") || "26", 10)
	);
	const [dockShadowEnabled, setDockShadowEnabled] = useState(
		() => localStorage.getItem("bloom-dock-shadow-enabled") !== "false"
	);
	const [dockShadowIntensity, setDockShadowIntensity] = useState(() => {
		const val = localStorage.getItem("bloom-dock-shadow-intensity");
		return val !== null ? parseFloat(val) : 0.5;
	});
	const [dockShadowSpread, setDockShadowSpread] = useState(() => {
		const val = localStorage.getItem("bloom-dock-shadow-spread");
		return val !== null ? parseInt(val, 10) : 0;
	});

	// ── Caelestia Shell Sidebar State ──
	const [activeAppName, setActiveAppName] = useState<string>("Desktop");
	const [foregroundHwnd, setForegroundHwnd] = useState<number>(0);
	const pinnedBrowserBindingsRef = useRef<Map<string, string>>(new Map());
	type PopoutType =
		| "bluetooth"
		| "wifi"
		| "battery"
		| "control_center"
		| "clock"
		| "systray"
		| null;
	const [activePopout, setActivePopout] = useState<PopoutType>(null);
	const [btEnabled, setBtEnabled] = useState(true);
	const [btConnected, setBtConnected] = useState(false);
	const [wifiStatus, setWifiStatus] = useState<{
		enabled: boolean;
		connected: boolean;
		ssid?: string;
		ip?: string;
		vpn?: string;
	}>({
		enabled: true,
		connected: false,
		ssid: undefined
	});
	const [batteryLevel, setBatteryLevel] = useState<number>(100);
	const [isCharging, setIsCharging] = useState<boolean>(false);
	const [clockTime, setClockTime] = useState(() => {
		const now = new Date();
		return {
			hour: String(now.getHours()).padStart(2, "0"),
			min: String(now.getMinutes()).padStart(2, "0"),
			sec: String(now.getSeconds()).padStart(2, "0")
		};
	});
	const [dndActive, setDndActive] = useState(false);
	const trayPopoverRef = useRef<HTMLDivElement>(null);
	const trayContentRef = useRef<HTMLDivElement>(null);
	const prevTrayHeightRef = useRef<number | null>(null);
	const trayAnimRef = useRef<Animation | null>(null);
	const isTrayMenuOpenRef = useRef(false);
	const appsScrollRef = useRef<HTMLDivElement>(null);
	const [canScrollUp, setCanScrollUp] = useState(false);
	const [canScrollDown, setCanScrollDown] = useState(false);
	const [hoveredAppPopover, setHoveredAppPopover] = useState<{
		app: AppInfo;
		key: string;
		mode: "windows" | "workspaces";
		top: number;
		originY: number;
		anchorY?: number;
	} | null>(null);
	const [virtualDesktops, setVirtualDesktops] = useState<{
		id: number;
		name: string;
		is_active?: boolean;
	}[]>([]);
	const appHoverTimerRef = useRef<any>(null);
	const appPopoverRef = useRef<HTMLDivElement>(null);
	const appContentRef = useRef<HTMLDivElement>(null);
	const appPopoverAnimRef = useRef<Animation | null>(null);
	const prevAppHeightRef = useRef<number | null>(null);
	const sidebarContainerRef = useRef<HTMLDivElement>(null);
	const [startMenuOpen, setStartMenuOpen] = useState(false);
	const startMenuRef = useRef<HTMLDivElement>(null);

	// Fetch active foreground app name and hwnd
	const updateActiveApp = useCallback(async () => {
		try {
			const info = await invoke<{ name: string; hwnd: number }>("get_foreground_window_info");
			if (info && info.name) {
				setActiveAppName(info.name);
				setForegroundHwnd(info.hwnd || 0);
				return;
			}
		} catch {}
		try {
			const windows = await invoke<AppInfo[]>("get_active_windows");
			if (windows && windows.length > 0 && windows[0].name) {
				setActiveAppName(windows[0].name);
				setForegroundHwnd(windows[0].hwnd || 0);
			} else {
				setActiveAppName("Desktop");
				setForegroundHwnd(0);
			}
		} catch {}
	}, []);

	useEffect(() => {
		void updateActiveApp();
		const unlisten = listen("windows-changed", () => void updateActiveApp());
		const interval = setInterval(updateActiveApp, 400);
		return () => {
			clearInterval(interval);
			unlisten.then((f) => f());
		};
	}, [updateActiveApp]);

	// Wi-Fi status
	const fetchWifi = useCallback(async () => {
		try {
			const status = await invoke<{
				enabled: boolean;
				connected: boolean;
				ssid?: string;
				ip?: string;
				vpn?: string;
			}>("get_wifi_status");
			setWifiStatus(status);
		} catch {}
	}, []);

	useEffect(() => {
		void fetchWifi();
		const unlisten = listen("wifi-changed", () => void fetchWifi());
		const interval = setInterval(fetchWifi, 5000);
		return () => {
			clearInterval(interval);
			unlisten.then((f) => f());
		};
	}, [fetchWifi]);

	// Bluetooth state
	const fetchBluetooth = useCallback(async () => {
		try {
			const enabled = await invoke<boolean>("get_bluetooth_state");
			setBtEnabled(enabled);
			if (enabled) {
				const devices = await invoke<{ connected: boolean }[]>("bluetooth_list_devices");
				setBtConnected(devices.some((d) => d.connected));
			} else {
				setBtConnected(false);
			}
		} catch {
			setBtConnected(false);
		}
	}, []);

	useEffect(() => {
		void fetchBluetooth();
		const unlisten = listen("bluetooth-changed", () => void fetchBluetooth());
		const interval = setInterval(fetchBluetooth, 5000);
		return () => {
			clearInterval(interval);
			unlisten.then((f) => f());
		};
	}, [fetchBluetooth]);

	// Battery status
	useEffect(() => {
		let cleanup: (() => void) | null = null;
		if ("getBattery" in navigator) {
			(navigator as any)
				.getBattery()
				.then((b: any) => {
					const update = () => {
						setBatteryLevel(Math.round(b.level * 100));
						setIsCharging(b.charging);
					};
					update();
					b.addEventListener("levelchange", update);
					b.addEventListener("chargingchange", update);
					cleanup = () => {
						b.removeEventListener("levelchange", update);
						b.removeEventListener("chargingchange", update);
					};
				})
				.catch(() => {});
		}
		return () => cleanup?.();
	}, []);

	// Clock timer
	useEffect(() => {
		const update = () => {
			const now = new Date();
			setClockTime({
				hour: String(now.getHours()).padStart(2, "0"),
				min: String(now.getMinutes()).padStart(2, "0"),
				sec: String(now.getSeconds()).padStart(2, "0")
			});
		};
		const interval = setInterval(update, 1000);
		return () => clearInterval(interval);
	}, []);

	// Close popout when clicking outside or when window loses focus
	useEffect(() => {
		if (!activePopout) return;
		const handlePointerDown = (e: MouseEvent) => {
			const target = e.target as Node;
			if (trayPopoverRef.current && trayPopoverRef.current.contains(target)) {
				return;
			}
			const sidebarBottom = document.querySelector(".sidebar-bottom");
			if (sidebarBottom && sidebarBottom.contains(target)) {
				return;
			}
			setActivePopout(null);
		};
		const handleBlur = () => {
			if (isTrayMenuOpenRef.current) return;
			setActivePopout(null);
		};
		document.addEventListener("pointerdown", handlePointerDown, true);
		window.addEventListener("blur", handleBlur);
		return () => {
			document.removeEventListener("pointerdown", handlePointerDown, true);
			window.removeEventListener("blur", handleBlur);
		};
	}, [activePopout]);

	useEffect(() => {
		let unlisten: (() => void) | undefined;
		listen("dock-outside-click", () => {
			if (activePopout) setActivePopout(null);
			if (hoveredAppPopover) setHoveredAppPopover(null);
			if (startMenuOpen) setStartMenuOpen(false);
			if (contextMenu) setContextMenu(null);
			if (showAddPopup) setShowAddPopup(false);
		}).then((un) => {
			unlisten = un;
		});
		return () => {
			unlisten?.();
		};
	}, [activePopout, hoveredAppPopover, startMenuOpen, contextMenu, showAddPopup]);

	// Smooth morph animation for systray popover when active content or size changes
	useLayoutEffect(() => {
		if (!activePopout) {
			trayAnimRef.current?.cancel();
			trayAnimRef.current = null;
			prevTrayHeightRef.current = null;
			dockRef.current?.style.removeProperty("--c-sidebar-border-bottom");
			return;
		}

		const popover = trayPopoverRef.current;
		const content = trayContentRef.current;
		if (!popover || !content) return;

		const updateHeight = () => {
			const borders = popover.offsetHeight - popover.clientHeight;
			const natural = content.offsetHeight + borders;
			if (natural <= 0) return;

			const earSize = 20;
			const borderBottom = 16 + natural + earSize;
			dockRef.current?.style.setProperty("--c-sidebar-border-bottom", `${borderBottom}px`);

			const prev = prevTrayHeightRef.current;
			if (prev !== null && Math.abs(natural - prev) > 2) {
				trayAnimRef.current?.cancel();
				const currentH = popover.getBoundingClientRect().height || prev;
				popover.style.height = `${natural}px`;
				trayAnimRef.current = popover.animate(
					[{ height: `${currentH}px` }, { height: `${natural}px` }],
					{
						duration: 400,
						easing: "cubic-bezier(0.32, 0.72, 0, 1)"
					}
				);
				trayAnimRef.current.onfinish = () => {
					trayAnimRef.current = null;
				};
			} else if (prev === null) {
				popover.style.height = `${natural}px`;
			}
			prevTrayHeightRef.current = natural;
		};

		updateHeight();

		const ro = new ResizeObserver(() => {
			updateHeight();
		});
		ro.observe(content);

		return () => {
			ro.disconnect();
			dockRef.current?.style.removeProperty("--c-sidebar-border-bottom");
		};
	}, [activePopout]);

	// Smooth morph animation for app hover popover when content or size changes, and dock border gap sync
	useLayoutEffect(() => {
		if (!hoveredAppPopover) {
			appPopoverAnimRef.current?.cancel();
			appPopoverAnimRef.current = null;
			prevAppHeightRef.current = null;
			dockRef.current?.style.removeProperty("--c-sidebar-border-top-end");
			dockRef.current?.style.removeProperty("--c-sidebar-border-bottom-start");
			return;
		}

		const popover = appPopoverRef.current;
		const content = appContentRef.current;
		if (!popover || !content) return;

		const updateAppPopoverDimensions = () => {
			const borders = popover.offsetHeight - popover.clientHeight;
			const natural = content.offsetHeight + borders;
			if (natural <= 0) return;

			const earSize = 20;
			const anchorY = hoveredAppPopover.anchorY;
			const maxTop = Math.max(16, window.innerHeight - natural - 16);
			const popTop =
				hoveredAppPopover.mode === "workspaces" && anchorY !== undefined
					? Math.max(16, Math.min(maxTop, anchorY - natural / 2))
					: hoveredAppPopover.top;
			const originY = Math.max(0, Math.min(1, ((anchorY ?? popTop + natural / 2) - popTop) / natural));
			if (hoveredAppPopover.mode === "workspaces" && anchorY !== undefined) {
				setHoveredAppPopover((current) => {
					if (!current || current.key !== hoveredAppPopover.key) return current;
					if (Math.abs(current.top - popTop) < 0.5 && Math.abs(current.originY - originY) < 0.005) {
						return current;
					}
					return { ...current, top: popTop, originY };
				});
			}
			const gapTop = Math.max(0, popTop - earSize);
			const gapBottom = popTop + natural + earSize;

			dockRef.current?.style.setProperty("--c-sidebar-border-top-end", `calc(100% - ${gapTop}px)`);
			dockRef.current?.style.setProperty("--c-sidebar-border-bottom-start", `${gapBottom}px`);

			const prev = prevAppHeightRef.current;
			if (prev !== null && Math.abs(natural - prev) > 2) {
				appPopoverAnimRef.current?.cancel();
				const currentH = popover.getBoundingClientRect().height || prev;
				popover.style.height = `${natural}px`;
				appPopoverAnimRef.current = popover.animate(
					[{ height: `${currentH}px` }, { height: `${natural}px` }],
					{
						duration: 400,
						easing: "cubic-bezier(0.32, 0.72, 0, 1)"
					}
				);
				appPopoverAnimRef.current.onfinish = () => {
					appPopoverAnimRef.current = null;
				};
			} else if (prev === null) {
				popover.style.height = `${natural}px`;
			}
			prevAppHeightRef.current = natural;
		};

		updateAppPopoverDimensions();

		const ro = new ResizeObserver(() => {
			updateAppPopoverDimensions();
		});
		ro.observe(content);

		return () => {
			ro.disconnect();
		};
	}, [hoveredAppPopover?.key, hoveredAppPopover?.top, hoveredAppPopover?.anchorY]);

	// Close start menu when clicking outside, window blur, or Escape
	useEffect(() => {
		if (!startMenuOpen) return;
		const handlePointerDown = (e: MouseEvent) => {
			const target = e.target as Node;
			if (startMenuRef.current && startMenuRef.current.contains(target)) {
				return;
			}
			const launcherBtn = document.querySelector(".sidebar-launcher-btn");
			if (launcherBtn && launcherBtn.contains(target)) {
				return;
			}
			setStartMenuOpen(false);
		};
		const handleBlur = () => setStartMenuOpen(false);
		const handleKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape") setStartMenuOpen(false);
		};
		document.addEventListener("pointerdown", handlePointerDown, true);
		window.addEventListener("blur", handleBlur);
		window.addEventListener("keydown", handleKeyDown);
		return () => {
			document.removeEventListener("pointerdown", handlePointerDown, true);
			window.removeEventListener("blur", handleBlur);
			window.removeEventListener("keydown", handleKeyDown);
		};
	}, [startMenuOpen]);

	const togglePopout = (type: PopoutType, e: React.MouseEvent) => {
		e.stopPropagation();
		setHoveredAppPopover(null);
		setStartMenuOpen(false);
		setActivePopout((prev) => (prev === type ? null : type));
	};

	const checkAppsScroll = useCallback(() => {
		const el = appsScrollRef.current;
		if (!el) return;
		setCanScrollUp(el.scrollTop > 2);
		setCanScrollDown(el.scrollTop + el.clientHeight < el.scrollHeight - 2);
	}, []);

	const scrollApps = (delta: number) => {
		appsScrollRef.current?.scrollBy({ top: delta, behavior: "smooth" });
	};

	const handleAppMouseEnter = (app: AppInfo, e: React.MouseEvent<HTMLElement>) => {
		if (contextMenu || activePopout || startMenuOpen) return;
		if (appHoverTimerRef.current) clearTimeout(appHoverTimerRef.current);
		setHoveredApp(itemKey(app));
		if (
			!app.is_running ||
			app.path === "start" ||
			app.name.toLowerCase() === "start" ||
			app.path.toLowerCase().includes("startmenuexperiencehost") ||
			app.executable?.toLowerCase().includes("startmenuexperiencehost")
		) {
			setHoveredAppPopover(null);
			return;
		}
		const targetEl = e.currentTarget;
		const delay = hoveredAppPopover ? 80 : 250;
		appHoverTimerRef.current = setTimeout(() => {
			const rect = targetEl.getBoundingClientRect();
			const iconCenterY = rect.top + rect.height / 2;
			const rawHwndsCount = app.all_hwnds?.length || (app.hwnd ? 1 : 0);
			const estimatedHeight = rawHwndsCount === 0 ? 120 : 60 + rawHwndsCount * 96;
			const popHeight = prevAppHeightRef.current || estimatedHeight;
			const minTop = 16;
			const maxTop = Math.max(minTop, window.innerHeight - popHeight - 16);
			const targetTop = Math.max(minTop, Math.min(maxTop, iconCenterY - popHeight / 2));
			const originY = Math.max(0, Math.min(1, (iconCenterY - targetTop) / Math.max(1, popHeight)));
			setHoveredAppPopover({
				app,
				key: itemKey(app),
				mode: "windows",
				top: targetTop,
				originY
			});
		}, delay);
	};

	const openWorkspacePopover = (target: HTMLElement, toggle = false) => {
		if (contextMenu || activePopout || startMenuOpen) return;
		if (appHoverTimerRef.current) clearTimeout(appHoverTimerRef.current);
		if (toggle && hoveredAppPopover?.mode === "workspaces") {
			setHoveredAppPopover(null);
			return;
		}
		const rect = target.getBoundingClientRect();
		const iconCenterY = rect.top + rect.height / 2;
		const popHeight = Math.min(window.innerHeight - 32, 220 + virtualDesktops.length * 44);
		const targetTop = Math.max(16, Math.min(window.innerHeight - popHeight - 16, iconCenterY - popHeight / 2));
		const originY = Math.max(0, Math.min(1, (iconCenterY - targetTop) / Math.max(1, popHeight)));
		const app = dockItems.find((item) => itemKey(item) === focusedAppKey) ?? {
			name: activeAppName,
			path: "",
			icon: null,
			is_running: true
		};
		setHoveredAppPopover({
			app,
			key: itemKey(app),
			mode: "workspaces",
			top: targetTop,
			originY,
			anchorY: iconCenterY
		});
	};

	const handleWorkspaceNameMouseEnter = (e: React.MouseEvent<HTMLElement>) => {
		if (appHoverTimerRef.current) clearTimeout(appHoverTimerRef.current);
		const target = e.currentTarget;
		appHoverTimerRef.current = setTimeout(() => openWorkspacePopover(target), hoveredAppPopover ? 80 : 250);
	};

	const handleSwitchDockWorkspace = (target: number) => {
		const active = virtualDesktops.find((desktop) => desktop.is_active);
		const diff = target - (active?.id ?? 0);
		if (!diff) return;
		invoke("switch_virtual_desktop", { direction: diff }).catch(() => {});
		setVirtualDesktops((current) => current.map((desktop) => ({ ...desktop, is_active: desktop.id === target })));
	};

	useEffect(() => {
		if (hoveredAppPopover?.mode !== "workspaces") return;
		let cancelled = false;
		const loadDesktops = async () => {
			try {
				const desktops = await invoke<{ id: number; name: string; is_active?: boolean }[]>("get_virtual_desktops");
				if (!cancelled && Array.isArray(desktops)) setVirtualDesktops(desktops);
			} catch {
				if (!cancelled) setVirtualDesktops([]);
			}
		};
		void loadDesktops();
		const interval = window.setInterval(loadDesktops, 2000);
		return () => {
			cancelled = true;
			window.clearInterval(interval);
		};
	}, [hoveredAppPopover?.mode]);

	const scheduleHideAppPopover = () => {
		if (appHoverTimerRef.current) clearTimeout(appHoverTimerRef.current);
		appHoverTimerRef.current = setTimeout(() => {
			if (!isPreviewHoveredRef.current) {
				setHoveredAppPopover(null);
				setHoveredApp(null);
				setPressedApp(null);
				invoke("unpeek_window", { source: "dock" }).catch(() => {});
			}
		}, 180);
	};

	useEffect(() => {
		if (!hoveredAppPopover) {
			invoke("unpeek_window", { source: "dock" }).catch(() => {});
			isPreviewHoveredRef.current = false;
			hoveredAppRef.current = null;
			setHoveredApp(null);
			setPreviewData(null);
		}
	}, [hoveredAppPopover]);

	useEffect(() => {
		const onResize = () => {
			setViewportHeight(window.innerHeight);
		};
		window.addEventListener("resize", onResize);
		return () => window.removeEventListener("resize", onResize);
	}, []);

	const isCurrentlyHovered = isDockHovered || isEdgeHovered;
	const [interactionState, setInteractionState] = useState<"active" | "grace" | "none">("none");
	const isAnyInteraction =
		isCurrentlyHovered ||
		!!contextMenu ||
		showAddPopup ||
		nativeMenuOpen ||
		!!hoveredAppPopover ||
		!!activePopout ||
		!!previewData;

	const previewTimerRef = useRef<any>(null);
	const isPreviewHoveredRef = useRef(false);
	const hoveredAppRef = useRef<string | null>(null);

	useEffect(() => {
		if (isAnyInteraction) {
			setInteractionState("active");
		} else if (interactionState !== "none") {
			setInteractionState("grace");
			const timer = setTimeout(() => setInteractionState("none"), 800);
			return () => clearTimeout(timer);
		}
	}, [isAnyInteraction]);

	const isHidden =
		!startupAnimating &&
		((dockMode === "smart" && isOverlapped && interactionState === "none") ||
			(dockMode === "peek" && interactionState === "none"));

	useEffect(() => {
		let cleared = false;

		const checkVisibility = async (): Promise<boolean> => {
			try {
				const { getCurrentWebviewWindow } = await import("@tauri-apps/api/webviewWindow");
				const visible = await getCurrentWebviewWindow().isVisible();
				if (visible) {
					setStartupAnimating(true);
					setIsReady(true);
					setTimeout(() => setIsExpanded(true), 350);
					setTimeout(() => setStartupAnimating(false), 1500);
					return true;
				}
			} catch (_) {}
			return false;
		};

		// Keep polling until visible — no time cap, since the dock can be
		// enabled at runtime from settings after any delay.
		const interval = setInterval(async () => {
			if (cleared) return;
			if (await checkVisibility()) {
				clearInterval(interval);
				cleared = true;
			}
		}, 200);

		// Also attempt immediately
		checkVisibility().then((ok) => {
			if (ok) {
				clearInterval(interval);
				cleared = true;
			}
		});

		return () => {
			clearInterval(interval);
			cleared = true;
		};
	}, []);

	useEffect(() => {
		const updateRect = () => {
			if (dockRef.current) {
				const rect = dockRef.current.getBoundingClientRect();
				invoke("update_dock_rect", {
					rect: {
						x: Math.round(rect.x),
						y: Math.round(rect.y),
						width: Math.round(rect.width),
						height: Math.round(rect.height)
					}
				}).catch(() => {});
			}
		};

		updateRect();
		window.addEventListener("resize", updateRect);
		const observer = new ResizeObserver(updateRect);
		if (dockRef.current) observer.observe(dockRef.current);

		return () => {
			window.removeEventListener("resize", updateRect);
			observer.disconnect();
		};
	}, [
		pinnedApps,
		activeApps,
		isHidden,
		scale
	]);

	useEffect(() => {
		const init = async () => {
			const settings: any = await invoke("load_settings").catch(() => ({}));
			if (await reloadIfMirrorWasStale(settings)) return;
			const getVal = (key: string, fallback: string | null = null) => {
				const val = settings[key];
				if (val !== undefined && val !== null) return String(val);
				const local = localStorage.getItem(key);
				if (local !== null) return local;
				return fallback;
			};

			const dMode = getVal("bloom-dock-mode", "smart");
			if (dMode) {
				const mapped = dMode === "auto-hide" ? "smart" : dMode;
				setDockMode(mapped);
			}
			const position = getVal("bloom-dock-position", "left");
			setDockPosition(position === "right" || position === "top" || position === "bottom" ? position : "left");

			const preview = getVal("bloom-dock-preview-enabled", "true");
			setDockPreviewEnabled(preview === "true");

			const separator = getVal("bloom-dock-separator-enabled", "true");
			setDockSeparatorEnabled(separator === "true");

			const startIconVal = getVal("bloom-start-icon", "default") || "default";
			setStartIcon(startIconVal);

			const extrasPosition = getVal("bloom-dock-extras-position", "off");
			if (extrasPosition) setDockExtrasPosition(extrasPosition);

			const scaleVal = getVal("bloom-scale");
			if (scaleVal !== null) setScale(parseFloat(scaleVal));

			const cornersVal = getVal("bloom-corners-enabled", "false");
			setCornersEnabled(cornersVal !== "false");

			const cornerSizeVal = getVal("bloom-corner-size", "26");
			if (cornerSizeVal !== null) setCornerSize(parseInt(cornerSizeVal, 10) || 26);

			const shadowEnabledVal = getVal("bloom-dock-shadow-enabled", "true");
			setDockShadowEnabled(shadowEnabledVal !== "false");
			const shadowIntensityVal = getVal("bloom-dock-shadow-intensity", "0.5");
			if (shadowIntensityVal !== null) setDockShadowIntensity(parseFloat(shadowIntensityVal) || 0.5);
			const shadowSpreadVal = getVal("bloom-dock-shadow-spread", "0");
			if (shadowSpreadVal !== null) setDockShadowSpread(parseInt(shadowSpreadVal, 10) || 0);

			const pinned = await invoke<AppInfo[]>("load_pinned_apps");
			setPinnedApps(pinned.map((a) => ({ ...a, is_pinned: true })));
			pinned.forEach((app) => fetchIcon(app.path));

			// Warm the installed-apps cache in the background so the add-app
			// popup opens with data ready instead of waiting on the scan.
			invoke<AppInfo[]>("get_installed_apps").catch(() => {});

			// Load custom icons
			try {
				const icons = await invoke<Record<string, string>>("get_custom_icons");
				setCustomIcons(icons);
			} catch (_) {}
		};
		init();

		// The installed-apps scan finishes after the first load; pins saved under
		// their executable's name then get their Start menu name.
		const unlistenInstalledApps = listen("installed-apps-updated", async () => {
			try {
				const refreshed = await invoke<AppInfo[]>("load_pinned_apps");
				const names = new Map(refreshed.map((a) => [a.path, a.name]));
				setPinnedApps((prev) => {
					const next = prev.map((a) => ({ ...a, name: names.get(a.path) ?? a.name }));
					if (!next.some((a, i) => a.name !== prev[i].name)) return prev;
					// Pins are otherwise saved only when they change; keep the names.
					queueMicrotask(() => {
						invoke("save_pinned_apps", { apps: next }).catch(console.error);
					});
					return next;
				});
			} catch (_) {}
		});

		const unlistenOverlap = listen<boolean>("dock-overlap", (event) => {
			setIsOverlapped(event.payload);
		});

		const unlistenEdgeHover = listen<boolean>("dock-edge-hover", (event) => {
			setIsEdgeHovered(event.payload);
		});

		const unlistenVisibility = listen<boolean>("visibility-change", (event) => {
			setIsVisible(event.payload);
		});

		const unlistenMaximized = listen<boolean>("dock-maximized", (event) => {
			setIsMaximized(event.payload);
		});

		return () => {
			unlistenOverlap.then((f) => f());
			unlistenInstalledApps.then((f) => f());
			unlistenEdgeHover.then((f) => f());
			unlistenVisibility.then((f) => f());
			unlistenMaximized.then((f) => f());
		};
	}, []);

	useSettingsSync({
		"bloom-dock-mode": setDockMode,
		"bloom-dock-position": (value: any) =>
			setDockPosition(value === "right" || value === "top" || value === "bottom" ? value : "left"),
		"bloom-dock-enabled": (val: any) => setDockEnabled(val !== "false" && val !== false),
		"bloom-dock-preview-enabled": setDockPreviewEnabled,
		"bloom-dock-separator-enabled": setDockSeparatorEnabled,
		"bloom-start-icon": setStartIcon,
		"bloom-scale": setScale,
		"bloom-dock-extras-position": setDockExtrasPosition,
		"bloom-dock-extras-drives": () => setDockExtrasRevision((r) => r + 1),
		"bloom-dock-extras-recycle-bin": () => setDockExtrasRevision((r) => r + 1),
		"bloom-dock-extras-folders": () => setDockExtrasRevision((r) => r + 1),
		"bloom-dock-extras-custom-folders": () => setDockExtrasRevision((r) => r + 1),
		"bloom-corners-enabled": (val: any) => setCornersEnabled(val !== "false" && val !== false),
		"bloom-corner-size": (val: any) => setCornerSize(parseInt(String(val), 10) || 26),
		"bloom-dock-shadow-enabled": (val: any) => setDockShadowEnabled(val !== "false" && val !== false),
		"bloom-dock-shadow-intensity": (val: any) => setDockShadowIntensity(parseFloat(String(val)) || 0.5),
		"bloom-dock-shadow-spread": (val: any) => setDockShadowSpread(parseInt(String(val), 10) || 0)
	});

	useEffect(() => {
		if (dockExtrasPosition === "off") {
			setDockExtras([]);
			return;
		}
		let stopped = false;
		let loadSeq = 0;
		const load = async () => {
			const seq = ++loadSeq;
			try {
				const extras = await invoke<DockExtra[]>("get_dock_extras");
				// A slow load must never overwrite a newer one that already landed.
				if (!stopped && seq === loadSeq) setDockExtras(extras);
			} catch (e) {
				console.error("Failed to load dock extras:", e);
			}
		};
		load();

		// Drives can be plugged in or removed at any time; converge like the
		// window list does instead of trusting a one-shot fetch.
		const interval = setInterval(load, 10000);
		return () => {
			stopped = true;
			clearInterval(interval);
		};
	}, [dockExtrasPosition, dockExtrasRevision]);

	useEffect(() => {
		let pollSeq = 0;
		let stopped = false;

		const poll = async () => {
			if (isDragging) return;
			const seq = ++pollSeq;
			let windows: AppInfo[];
			let tray: TrayApp[];
			try {
				[windows, tray] = await Promise.all([
					invoke<AppInfo[]>("get_active_windows"),
					invoke<TrayApp[]>("get_tray_apps").catch(() => [])
				]);
			} catch (error) {
				console.error("Failed to refresh dock apps:", error);
				return;
			}
			// Ignore responses that arrive out of order: an older poll must never
			// overwrite a newer state, which would resurrect closed apps.
			if (stopped || seq !== pollSeq) return;
			const selected = selectDockTrayApps(windows, tray, observedTrayPathsRef.current, (app) =>
				pinnedApps.some((pinned) =>
					isSameApp(pinned, {
						name: app.name,
						path: app.path,
						icon: null,
						is_running: true,
						executable: fileOf(app.path)
					})
				)
			);
			observedTrayPathsRef.current = selected.observed;
			const running = mergeTrayApps(windows, selected.visible);
			setActiveApps((prev) => (sameRunningApps(prev, running) ? prev : running));

			setActiveOrder((prev) => {
				const newPaths = running.map((r) => itemKey(r));
				const existingPaths = prev.filter((p) => newPaths.includes(p));
				const addedPaths = newPaths.filter((p) => !prev.includes(p));
				const next = [...existingPaths, ...addedPaths];
				return next.length === prev.length && next.every((path, i) => path === prev[i])
					? prev
					: next;
			});

			running.forEach((app) => fetchIcon(app.path, app.name, app.hwnd));
		};

		poll();

		const unlistenWindowChange = listen("windows-changed", () => {
			poll();
		});

		// Safety net: even if a window event is missed, converge on the real state
		const interval = setInterval(poll, 10000);

		return () => {
			stopped = true;
			clearInterval(interval);
			unlistenWindowChange.then((f) => f());
		};
	}, [isDragging, pinnedApps]);

	const fetchIcon = async (path: string, name?: string, hwnd?: number, retryCount = 0) => {
		const isHost = isBrowserHost(path);
		const cacheKey =
			isHost && name ? `${path}:${name.toLowerCase()}` : hwnd ? `${path}-${hwnd}` : path;

		if (iconsRef.current[cacheKey]) return;
		try {
			const icon = await invoke<string | null>("get_app_icon", {
				path,
				name: name || null,
				hwnd: hwnd || null
			});
			if (icon) {
				iconsRef.current[cacheKey] = icon;
				if (!isHost) iconsRef.current[path] = icon;
				setIconsTick((t) => t + 1);
			} else if (retryCount < 3 && !hwnd) {
				setTimeout(() => fetchIcon(path, name, undefined, retryCount + 1), 3000 * (retryCount + 1));
			}
		} catch (e) {
			console.error(`Failed to fetch icon for ${path}:`, e);
			if (retryCount < 3 && !hwnd) {
				setTimeout(() => fetchIcon(path, name, undefined, retryCount + 1), 3000 * (retryCount + 1));
			}
		}
	};

	const handleClearIconCache = async () => {
		try {
			await invoke("clear_icon_cache");
			iconsRef.current = {};
			setIconsTick((t) => t + 1);
			pinnedApps.forEach((app) => fetchIcon(app.path));
		} catch (e) {
			console.error("Failed to clear icon cache:", e);
		}
	};

	const handleIconFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0];
		const target = iconPickerTargetRef.current;
		if (!file || !target) return;

		const reader = new FileReader();
		reader.onload = async () => {
			const dataUri = reader.result as string;
			try {
				const newIcon = await invoke<string>("set_custom_icon", {
					cacheKey: target,
					iconData: dataUri
				});
				setCustomIcons((prev) => ({ ...prev, [target]: newIcon }));
			} catch (err) {
				const msg = typeof err === "string" ? err : "Failed to set icon";
				if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
				setToast(msg);
				toastTimerRef.current = setTimeout(() => setToast(null), 4000);
			}
		};
		reader.readAsDataURL(file);
		e.target.value = "";
	};

	const handleRemoveCustomIcon = async (app: AppInfo) => {
		try {
			await invoke("remove_custom_icon", { path: app.path, name: app.name || null });
			const isHost = isBrowserHost(app.path);
			const ck =
				isHost && app.name
					? `${app.path}:${app.name.toLowerCase()}`
					: app.hwnd
						? `${app.path}-${app.hwnd}`
						: app.path;
			setCustomIcons((prev) => {
				const next = { ...prev };
				delete next[ck];
				delete next[app.path];
				return next;
			});
			// Invalidate only this app's cached icon and re-fetch only this app
			delete iconsRef.current[ck];
			delete iconsRef.current[app.path];
			if (app.hwnd) delete iconsRef.current[`${app.path}-${app.hwnd}`];
			setIconsTick((t) => t + 1);
			fetchIcon(app.path, app.name, app.hwnd);
		} catch (err) {
			console.error("Failed to remove custom icon:", err);
		}
	};

	const handleClosePreview = async (e: React.MouseEvent, hwnd: number) => {
		e.stopPropagation();
		try {
			await invoke("close_window", { hwnd });
			setPreviewData((prev) => {
				if (!prev) return null;
				const remaining = prev.previews.filter((p) => p.hwnd !== hwnd);
				if (remaining.length === 0) {
					setHoveredApp(null);
					return null;
				}
				return { ...prev, previews: remaining };
			});
		} catch (err) {
			console.error("Failed to close window:", err);
		}
	};

	const handleAppClick = async (app: AppInfo) => {
		try {
			if (app.path === "start") {
				setHoveredAppPopover(null);
				closeMenu();
				setActivePopout(null);
				setStartMenuOpen((prev) => !prev);
			} else {
				// Immediate optimistic focus update for fluid morphing
				if (checkAppFocused(app, activeAppName)) {
					setActiveAppName("Desktop");
				} else {
					setActiveAppName(app.name);
				}

				if (app.is_background && app.tray_ids?.length === 1) {
					await invoke("activate_tray_icon", { trayId: app.tray_ids[0] });
				} else if (app.all_hwnds && app.all_hwnds.length > 1) {
					// Several windows: bring the most recent forward, then cycle.
					await invoke("focus_app_windows", { hwnds: app.all_hwnds.map(([hwnd]) => hwnd) });
				} else if (app.hwnd) {
					await invoke("focus_window", { hwnd: app.hwnd });
				} else if (app.profile_id) {
					await invoke("launch_new_instance", {
						appPath: app.path,
						appName: app.name,
						profileId: app.profile_id
					});
				} else {
					await invoke("open_app", { appName: app.path });
				}
			}
		} catch (e) {
			console.error(`Failed to interact with ${app.name}:`, e);
			showActionError(e);
		}
	};

	const handleOpenFolder = async (folder: string, fallbackPath: string) => {
		setStartMenuOpen(false);
		try {
			await invoke("open_shell_folder", { folder });
		} catch {
			await invoke("open_dock_extra", { kind: "folder", path: fallbackPath }).catch(
				showActionError
			);
		}
	};

	const handlePowerAction = async (action: "sleep" | "poweroff" | "restart") => {
		setStartMenuOpen(false);
		try {
			await invoke("system_power_action", { action });
		} catch (e) {
			showActionError(e);
		}
	};

	const handleNewInstance = async (app: AppInfo) => {
		if (!app || app.path === "start") return;
		try {
			await invoke("launch_new_instance", {
				appPath: app.path,
				appName: app.name,
				profileId: app.profile_id || null
			});
		} catch (e) {
			console.error(`Failed to launch a new instance of ${app.name}:`, e);
		}
	};

	// Middle-click opens a new instance, matching the native taskbar. The
	// mousedown preventDefault suppresses Chromium's autoscroll cursor.
	const handleMiddleClick = (e: React.MouseEvent, app: AppInfo) => {
		if (e.button !== 1) return;
		e.preventDefault();
		e.stopPropagation();
		handleNewInstance(app);
	};

	const togglePin = async (app: AppInfo) => {
		let newPinned;
		if (app.is_pinned) {
			newPinned = pinnedApps.filter((a) => itemKey(a) !== itemKey(app));
		} else {
			// Fuzzy guard: the same app pinned via another entry shape (running
			// window vs installed shortcut) must never create a duplicate.
			if (pinnedApps.some((a) => isSameApp(a, app))) return;
			newPinned = [...pinnedApps, { ...app, is_pinned: true, is_running: false, hwnd: undefined }];
			fetchIcon(app.path, app.name);
		}
		setPinnedApps(newPinned);
		await invoke("save_pinned_apps", { apps: newPinned });
		closeMenu();
	};

	const menuRef = useRef<HTMLDivElement>(null);
	const popupRef = useRef<HTMLDivElement>(null);

	const showActionError = (error: unknown) => {
		if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
		setToast(typeof error === "string" ? error : "Could not complete this action.");
		toastTimerRef.current = setTimeout(() => setToast(null), 5000);
	};

	const openTrayMenu = async (trayId: string) => {
		setNativeMenuOpen(true);
		closeMenu();
		setPreviewData(null);
		try {
			await invoke("show_tray_context_menu", { trayId });
		} catch (error) {
			showActionError(error);
		} finally {
			setNativeMenuOpen(false);
		}
	};

	const handleContextMenu = (e: React.MouseEvent, app: AppInfo | null) => {
		e.stopPropagation();
		e.preventDefault();
		if (appHoverTimerRef.current) clearTimeout(appHoverTimerRef.current);
		setHoveredAppPopover(null);
		setStartMenuOpen(false);
		setHoveredApp(null);
		setPressedApp(null);
		setContextMenu({ x: e.clientX, y: e.clientY, app });
	};

	const handleExtraClick = (extra: DockExtra) => {
		invoke("open_dock_extra", { kind: extra.kind, path: extra.path }).catch(showActionError);
	};

	const handleExtraContextMenu = (e: React.MouseEvent, extra: DockExtra) => {
		e.stopPropagation();
		e.preventDefault();
		if (appHoverTimerRef.current) clearTimeout(appHoverTimerRef.current);
		setHoveredAppPopover(null);
		setStartMenuOpen(false);
		setHoveredApp(null);
		setPressedApp(null);
		setContextMenu({ x: e.clientX, y: e.clientY, app: null, extra });
	};

	const ejectExtra = (extra: DockExtra) => {
		closeMenu();
		invoke("eject_dock_extra", { path: extra.path }).catch(showActionError);
	};

	const removeExtraFromDock = (extra: DockExtra) => {
		const next = removeCustomFolder(
			localStorage.getItem("bloom-dock-extras-custom-folders"),
			extra.path
		);
		localStorage.setItem("bloom-dock-extras-custom-folders", next);
		invoke("save_setting", {
			key: "bloom-dock-extras-custom-folders",
			value: next
		}).catch(console.error);
		closeMenu();
	};

	// Measured before paint: context menu opens to the right of the sidebar
	// and centers vertically around the click position, clamped inside viewport.
	const [menuPos, setMenuPos] = useState<{ left: number; top: number } | null>(null);
	useLayoutEffect(() => {
		if (!contextMenu || !menuRef.current) {
			setMenuPos(null);
			return;
		}
		const margin = 8;
		const r = menuRef.current.getBoundingClientRect();
		const left = 46;
		const targetY = contextMenu.y - r.height / 2;
		const top = Math.max(margin, Math.min(window.innerHeight - r.height - margin, targetY));
		setMenuPos({
			left,
			top
		});
	}, [contextMenu, scale]);

	const handleSubmenuEnter = (name: string) => {
		if (submenuCloseTimer.current) {
			clearTimeout(submenuCloseTimer.current);
			submenuCloseTimer.current = null;
		}
		setActiveSubmenu(name);
	};

	const handleSubmenuLeave = () => {
		if (submenuCloseTimer.current) {
			clearTimeout(submenuCloseTimer.current);
		}
		submenuCloseTimer.current = setTimeout(() => {
			setActiveSubmenu(null);
			submenuCloseTimer.current = null;
		}, 280);
	};

	const closeMenu = () => {
		if (submenuCloseTimer.current) {
			clearTimeout(submenuCloseTimer.current);
			submenuCloseTimer.current = null;
		}
		setContextMenu(null);
		setActiveSubmenu(null);
		invoke("set_menu_open", { open: false, rect: null }).catch(() => {});
	};

	useEffect(() => {
		if (!contextMenu) return;
		const handleKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape") closeMenu();
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [contextMenu]);

	const closePopup = () => {
		setShowAddPopup(false);
		invoke("set_menu_open", { open: false, rect: null }).catch(() => {});
	};

	useEffect(() => {
		let open = false;
		let rect = null;

		if (activePopout) {
			const sidebarW = dockRef.current?.offsetWidth || 48;
			const popHeight = trayPopoverRef.current?.offsetHeight || 520;
			rect = {
				x: Math.max(0, sidebarW - 6),
				y: Math.max(0, window.innerHeight - popHeight - 24),
				width: 360,
				height: popHeight + 32
			};
			open = true;
		} else if (hoveredAppPopover) {
			const sidebarW = dockRef.current?.offsetWidth || 48;
			const popHeight = appPopoverRef.current?.offsetHeight || 380;
			const top = hoveredAppPopover.top !== undefined ? hoveredAppPopover.top : 100;
			rect = {
				x: Math.max(0, sidebarW - 6),
				y: Math.max(0, top - 20),
				width: 320,
				height: popHeight + 40
			};
			open = true;
		} else if (startMenuOpen) {
			const sidebarW = dockRef.current?.offsetWidth || 48;
			const popHeight = startMenuRef.current?.offsetHeight || 340;
			const top = startMenuRef.current ? Math.round(startMenuRef.current.getBoundingClientRect().y) : 0;
			rect = {
				x: Math.max(0, sidebarW - 6),
				y: Math.max(0, top - 15),
				width: 260,
				height: popHeight + 30
			};
			open = true;
		} else if (contextMenu && menuRef.current) {
			const r = menuRef.current.getBoundingClientRect();
			let minX = r.x;
			let minY = r.y;
			let maxX = r.right;
			let maxY = r.bottom;

			if (activeSubmenu) {
				const subEl = menuRef.current.querySelector(".submenu") as HTMLElement | null;
				if (subEl) {
					const subR = subEl.getBoundingClientRect();
					minX = Math.min(minX, subR.x);
					minY = Math.min(minY, subR.y);
					maxX = Math.max(maxX, subR.right);
					maxY = Math.max(maxY, subR.bottom);
				} else {
					maxX += 170;
				}
			}

			rect = {
				x: Math.max(0, Math.round(minX) - 10),
				y: Math.max(0, Math.round(minY) - 10),
				width: Math.round(maxX - minX) + 20,
				height: Math.round(maxY - minY) + 20
			};
			open = true;
		} else if (showAddPopup && popupRef.current) {
			const r = popupRef.current.getBoundingClientRect();
			rect = {
				x: Math.max(0, Math.round(r.x) - 10),
				y: Math.max(0, Math.round(r.y) - 10),
				width: Math.round(r.width) + 20,
				height: Math.round(r.height) + 20
			};
			open = true;
		}

		invoke("set_menu_open", { open, rect }).catch(() => {});
	}, [
		contextMenu,
		menuPos,
		showAddPopup,
		pinnedApps,
		activeApps,
		activeSubmenu,
		scale,
		startMenuOpen,
		activePopout,
		hoveredAppPopover
	]);

	const dockItems = useMemo(() => {
		const runningMap = new Map();
		activeApps.forEach((a) => {
			const id = itemKey(a);
			if (!runningMap.has(id)) runningMap.set(id, a);
		});

		const matchedRunningKeys = new Set<string>();

		const findRunningApp = (p: AppInfo) => {
			// 0. If this is a pinned browser host without a specific profile,
			// maintain a stable binding affinity to one running profile so the pinned icon
			// doesn't flip back and forth between profiles on every poll/render.
			if (isBrowserHost(p.path) && !p.profile_id) {
				const pinKey = appIdentity(p.path);
				const boundKey = pinnedBrowserBindingsRef.current.get(pinKey);
				if (boundKey) {
					const stillRunning = runningMap.get(boundKey);
					if (stillRunning && !matchedRunningKeys.has(boundKey)) {
						matchedRunningKeys.add(boundKey);
						return stillRunning;
					}
					pinnedBrowserBindingsRef.current.delete(pinKey);
				}

				// Find candidates: running apps that belong to this browser host
				const candidates = activeApps.filter(
					(a) =>
						!matchedRunningKeys.has(itemKey(a)) &&
						isBrowserHost(a.path) &&
						(a.path.toLowerCase() === p.path.toLowerCase() ||
							(p.executable && a.executable?.toLowerCase() === p.executable.toLowerCase()) ||
							(p.name && a.name.toLowerCase().includes(p.name.toLowerCase())))
				);

				if (candidates.length > 0) {
					// Prefer "Default" profile if running, else the oldest in activeOrder, else the first candidate
					const defaultCand = candidates.find(
						(a) => a.profile_id?.toLowerCase() === "default"
					);
					const chosen =
						defaultCand ||
						activeOrder
							.map((id) => runningMap.get(id))
							.find((a) => a && candidates.some((c) => itemKey(c) === itemKey(a))) ||
						candidates[0];

					if (chosen) {
						const key = itemKey(chosen);
						matchedRunningKeys.add(key);
						pinnedBrowserBindingsRef.current.set(pinKey, key);
						return chosen;
					}
				}
			}

			// If pinned with an explicit profile_id:
			if (p.profile_id && isBrowserHost(p.path)) {
				const profMatch = activeApps.find(
					(a) =>
						!matchedRunningKeys.has(itemKey(a)) &&
						isBrowserHost(a.path) &&
						a.profile_id?.toLowerCase() === p.profile_id?.toLowerCase()
				);
				if (profMatch) {
					matchedRunningKeys.add(itemKey(profMatch));
					return profMatch;
				}
			}

			// 1. Try exact match by identity
			const id = itemKey(p);
			let running = runningMap.get(id);
			if (running && !matchedRunningKeys.has(itemKey(running))) {
				matchedRunningKeys.add(itemKey(running));
				return running;
			}

			// 2. Try match by path (without executable)
			const pathId = appIdentity(p.path);
			running = runningMap.get(pathId);
			if (running && !matchedRunningKeys.has(itemKey(running))) {
				matchedRunningKeys.add(itemKey(running));
				return running;
			}

			// 3. Try fallback match by executable name if defined
			if (p.executable) {
				const targetExe = p.executable.toLowerCase();
				const isHost = HOST_PROCESSES.some(
					(host) => targetExe.includes(host) || p.path.toLowerCase().includes(host)
				);
				const found = activeApps.find((a) => {
					if (matchedRunningKeys.has(itemKey(a))) return false;
					if (isIdentifier(a.path)) return false;
					if (a.executable?.toLowerCase() !== targetExe) return false;
					if (isHost) {
						// For browser hosts, names must match so PWAs don't get lumped with the browser
						const aName = a.name.toLowerCase().trim();
						const pName = p.name.toLowerCase().trim();
						return aName === pName || aName.includes(pName) || pName.includes(aName);
					}
					return true;
				});
				if (found) {
					matchedRunningKeys.add(itemKey(found));
					return found;
				}
			}

			// 4. Try fallback match by path's file name (e.g., if path is "msedge" and running app's executable is "msedge.exe")
			const pinFilename = p.path.split("/").pop()?.split("\\").pop()?.toLowerCase() || "";
			if (pinFilename) {
				const isHost = HOST_PROCESSES.some(
					(host) => pinFilename.includes(host) || p.path.toLowerCase().includes(host)
				);
				const found = activeApps.find((a) => {
					if (matchedRunningKeys.has(itemKey(a))) return false;
					if (isIdentifier(a.path)) return false;
					const runExe =
						a.executable?.toLowerCase() ||
						a.path.split("/").pop()?.split("\\").pop()?.toLowerCase() ||
						"";
					const matchesExe =
						runExe === pinFilename ||
						runExe === `${pinFilename}.exe` ||
						`${runExe}.exe` === pinFilename;
					if (!matchesExe) return false;
					if (isHost) {
						const aName = a.name.toLowerCase().trim();
						const pName = p.name.toLowerCase().trim();
						return aName === pName || aName.includes(pName) || pName.includes(aName);
					}
					return true;
				});
				if (found) {
					matchedRunningKeys.add(itemKey(found));
					return found;
				}
			}

			// A pinned shell id and a visible window can have different paths
			// (for example com.sehaz.bloom and bloom.exe). Match both visible
			// and background apps so the window cannot become a second dock item.
			const equivalent = activeApps.find(
				(app) => !matchedRunningKeys.has(itemKey(app)) && isSameApp(p, app)
			);
			if (equivalent) {
				matchedRunningKeys.add(itemKey(equivalent));
				return equivalent;
			}
			return undefined;
		};

		const pinned: AppInfo[] = [
			{
				name: "Start",
				path: "start",
				icon: null,
				is_running: false,
				is_pinned: true,
				hwnd: undefined,
				all_hwnds: undefined,
				executable: undefined
			},
			...pinnedApps.map((p) => {
				const running = findRunningApp(p);
				return {
					...p,
					is_running: !!running,
					hwnd: running?.hwnd,
					all_hwnds: running?.all_hwnds,
					tray_ids: running?.tray_ids,
					is_background: running?.is_background,
					profile_icon: running?.profile_icon ?? p.profile_icon,
					profile_name: running?.profile_name ?? p.profile_name,
					profile_id: running?.profile_id ?? p.profile_id
				};
			})
		];

		const unpinned = activeOrder
			.map((id) => activeApps.find((a) => itemKey(a) === id))
			.filter(
				(a): a is AppInfo =>
					!!a &&
					!matchedRunningKeys.has(itemKey(a)) &&
					a.path !== "start" &&
					a.name.toLowerCase() !== "start" &&
					!a.path.toLowerCase().includes("startmenuexperiencehost") &&
					!a.executable?.toLowerCase().includes("startmenuexperiencehost")
			);

		return [...pinned, ...unpinned];
	}, [pinnedApps, activeApps, activeOrder]);

	const startItem = useMemo(
		() => dockItems.find((i) => i.path === "start") as AppInfo,
		[dockItems]
	);
	const pinnedItems = useMemo(
		() => dockItems.filter((i) => i.path !== "start" && i.is_pinned),
		[dockItems]
	);
	const unpinnedItems = useMemo(() => dockItems.filter((i) => !i.is_pinned), [dockItems]);

	const focusedAppKey = useMemo(() => {
		if (
			!activeAppName ||
			activeAppName === "Desktop" ||
			activeAppName === "Program Manager" ||
			activeAppName.toLowerCase() === "bloom" ||
			activeAppName.toLowerCase() === "bloom dock"
		) {
			return null;
		}

		if (foregroundHwnd) {
			const matchedByHwnd = dockItems.find(
				(item) =>
					item.path !== "start" &&
					(item.hwnd === foregroundHwnd ||
						item.all_hwnds?.some(([h]) => h === foregroundHwnd))
			);
			if (matchedByHwnd) {
				return itemKey(matchedByHwnd);
			}
		}

		const matched = dockItems.find(
			(item) => item.path !== "start" && checkAppFocused(item, activeAppName)
		);
		return matched ? itemKey(matched) : null;
	}, [dockItems, activeAppName, foregroundHwnd]);

	useEffect(() => {
		checkAppsScroll();
		const el = appsScrollRef.current;
		if (!el) return;
		const ro = new ResizeObserver(checkAppsScroll);
		ro.observe(el);
		return () => ro.disconnect();
	}, [pinnedItems, unpinnedItems, checkAppsScroll]);

	// Latest state for the Win+Number listener, which subscribes only once.
	useEffect(() => {
		pinnedItemsRef.current = pinnedItems;
		handleAppClickRef.current = handleAppClick;
	});

	useEffect(() => {
		// The backend claims Win+1-9 while the native taskbar is hidden and reports
		// which pinned slot was pressed; behaviour matches a click on that icon.
		const unlisten = listen<number>("dock-win-number", (event) => {
			const app = pinnedItemsRef.current[event.payload];
			if (app) handleAppClickRef.current(app);
		});
		return () => {
			unlisten.then((f) => f());
		};
	}, []);

	// Items are keyed by identity, not path: web apps running in the same
	// browser share one executable path.
	const handleReorder = (newKeys: string[]) => {
		const oldKeys = pinnedApps.map(itemKey);
		if (JSON.stringify(newKeys) !== JSON.stringify(oldKeys)) {
			const reordered = newKeys
				.map((key) => pinnedApps.find((p) => itemKey(p) === key))
				.filter((p): p is AppInfo => !!p);
			setPinnedApps(reordered);
		}
	};

	const handleDragEnd = () => {
		setIsDragging(false);
		setPressedApp(null);
		invoke("save_pinned_apps", { apps: pinnedApps }).catch(console.error);
	};

	useEffect(() => {
		// Only report true dock-window hover, not the edge-hover from Rust,
		// to avoid a feedback loop that keeps the dock open.
		invoke("set_dock_hovered", { hovered: isDockHovered }).catch(() => {});
	}, [isDockHovered]);

	useEffect(() => {
		const handleBlur = () => {
			closeMenu();
			closePopup();
		};
		window.addEventListener("blur", handleBlur);
		return () => window.removeEventListener("blur", handleBlur);
	}, []);

	useEffect(() => {
		if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
		hoveredAppRef.current = hoveredApp;

		if (!hoveredApp) {
			if (!hoveredAppPopover && !isPreviewHoveredRef.current) {
				const timer = setTimeout(() => {
					if (!hoveredAppRef.current && !hoveredAppPopover && !isPreviewHoveredRef.current) {
						setPreviewData(null);
					}
				}, 150);
				return () => clearTimeout(timer);
			}
			return;
		}

		if (hoveredApp && !isDragging) {
			const app = dockItems.find((a) => itemKey(a) === hoveredApp);
			if (app && app.is_running && !app.is_background) {
				const hwndsToCapture = app.all_hwnds || (app.hwnd ? [[app.hwnd, app.name]] : []);

				previewTimerRef.current = setTimeout(async () => {
					try {
						const results = await Promise.all(
							hwndsToCapture.map(async ([hwnd, title]) => {
								try {
									const res = await invoke<[string, number] | null>("capture_window_thumbnail", {
										hwnd,
										maxWidth: 320,
										maxHeight: 200
									});
									if (res) {
										const [image, lastFocused] = res;
										return { hwnd, title, image, lastFocused };
									}
								} catch {}
								return null;
							})
						);

						const captured = results
							.filter(
								(r): r is { hwnd: number; title: string; image: string; lastFocused: number } =>
									r !== null
							)
							.sort((a, b) => b.lastFocused - a.lastFocused)
							.map(({ hwnd, title, image }) => ({ hwnd, title, image }));

						const currentHovered = hoveredAppRef.current;
						if (captured.length > 0 && currentHovered === itemKey(app)) {
							setPreviewData({ id: itemKey(app), previews: captured });
						} else if (currentHovered === itemKey(app)) {
							setPreviewData(null);
						}
					} catch (e) {
						console.error("Failed to capture thumbnails:", e);
						setPreviewData(null);
					}
				}, 300);
			} else {
				setPreviewData(null);
			}
		}

		return () => {
			if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
		};
	}, [hoveredApp, isDragging, dockItems]);

	const iconVariants = {
		idle: { scale: 1, x: 0 },
		hover: {
			scale: 1.15,
			x: 0,
			transition: { type: "spring" as const, stiffness: 450, damping: 22 }
		},
		drag: { scale: 1.12, x: 0, opacity: 0.85 },
		tap: {
			scale: 0.92,
			transition: { type: "spring" as const, stiffness: 500, damping: 25 }
		}
	};

	const renderExtra = (extra: DockExtra) => (
		<motion.div
			key={extra.id}
			layout
			initial={{ opacity: 0.4, scale: 0.6 }}
			animate={{ opacity: 1, scale: 1 }}
			exit={{ opacity: 0, scale: 0.6, transition: { duration: 0.16 } }}
			transition={{ type: "spring", stiffness: 420, damping: 28 }}
			className="dock-icon-wrapper sidebar-mini-app-wrap"
			onContextMenu={(e) => handleExtraContextMenu(e, extra)}
			onMouseEnter={() => setHoveredApp(extra.id)}
			onMouseLeave={() => {
				setHoveredApp(null);
				setPressedApp(null);
			}}
			onMouseDown={(e) => {
				if (e.button === 1) e.preventDefault();
			}}
			onClick={(e) => {
				e.stopPropagation();
				handleExtraClick(extra);
			}}
		>
			{hoveredApp === extra.id && <div className="tooltip">{extra.name}</div>}
			<motion.div
				className="dock-icon sidebar-mini-icon"
				variants={iconVariants}
				animate={pressedApp === extra.id ? "tap" : hoveredApp === extra.id ? "hover" : "idle"}
				onPointerDown={() => setPressedApp(extra.id)}
				onPointerUp={() => setPressedApp(null)}
				onPointerCancel={() => setPressedApp(null)}
			>
				{extra.icon ? (
					<img src={extra.icon} alt={extra.name} draggable={false} />
				) : (
					<div className="fallback-icon">{extra.name[0]}</div>
				)}
			</motion.div>
		</motion.div>
	);

	if (!dockEnabled) return null;

	return (
		<div
			className={`dock-container dock-position-${dockPosition} ${isDragging ? "dragging" : ""}`}
			onClick={closeMenu}
			ref={sidebarContainerRef}
		>
			<motion.aside
				ref={dockRef}
				className={`caelestia-sidebar ${activePopout ? "has-tray-popout" : ""} ${hoveredAppPopover ? "has-app-popout" : ""}`}
				style={{
					"--c-corner-size": `${cornersEnabled ? cornerSize : 0}px`,
					boxShadow: dockShadowEnabled
						? `10px 0 32px ${dockShadowSpread}px rgba(0, 0, 0, ${(dockShadowIntensity * 0.7).toFixed(3)})`
						: "none"
				} as React.CSSProperties}
				onMouseEnter={() => setIsDockHovered(true)}
				onMouseLeave={() => {
					setIsDockHovered(false);
					setHoveredApp(null);
					setPressedApp(null);
				}}
				onContextMenu={(e) => handleContextMenu(e, null)}
				initial={{
					x: dockPosition === "left" ? -60 : dockPosition === "right" ? 60 : 0,
					y: dockPosition === "top" ? -60 : dockPosition === "bottom" ? 60 : 0,
					opacity: 0
				}}
				animate={{
					x: dockPosition === "left"
						? (!isReady ? -60 : isVisible ? (isHidden ? -44 : 0) : -60)
						: dockPosition === "right"
							? (!isReady ? 60 : isVisible ? (isHidden ? 44 : 0) : 60)
							: 0,
					y: dockPosition === "top"
						? (!isReady ? -60 : isVisible ? (isHidden ? -44 : 0) : -60)
						: dockPosition === "bottom"
							? (!isReady ? 60 : isVisible ? (isHidden ? 44 : 0) : 60)
							: 0,
					opacity: isVisible ? 1 : 0
				}}
				transition={{
					x: { type: "spring", stiffness: 420, damping: 32, mass: 0.8 },
					y: { type: "spring", stiffness: 420, damping: 32, mass: 0.8 },
					opacity: { duration: 0.2 }
				}}
			>
				{/* Dock Right Border Segments (reacts smoothly to systray & app hover popovers) */}
				<div className="dock-border-segment dock-border-top" aria-hidden="true" />
				<div className="dock-border-segment dock-border-bottom" aria-hidden="true" />

				{/* 1. TOP GROUP: Start Launcher & Active Apps Dock */}
				<div className="sidebar-group sidebar-top">
					{/* Start Launcher button */}
					{startItem && (
						<div
							className={`sidebar-launcher-btn ${startMenuOpen ? "active" : ""}`}
							title="Application Launcher"
							onClick={(e) => {
								e.stopPropagation();
								setHoveredAppPopover(null);
								closeMenu();
								setActivePopout(null);
								setStartMenuOpen((prev) => !prev);
							}}
							onContextMenu={async (e) => {
								e.preventDefault();
								e.stopPropagation();
								setStartMenuOpen(false);
								closeMenu();
								setActivePopout(null);
								try {
									await invoke("open_app", { appName: "start" });
								} catch (err) {
									console.error("Failed to open start menu:", err);
								}
							}}
							onMouseEnter={() => {
								if (appHoverTimerRef.current) clearTimeout(appHoverTimerRef.current);
								setHoveredApp(itemKey(startItem));
								setHoveredAppPopover(null);
							}}
							onMouseLeave={() => {
								setHoveredApp(null);
								setPressedApp(null);
							}}
						>
							<img
								src={resolveStartIcon(startIcon)}
								alt="Start"
								className="sidebar-launcher-img"
								draggable={false}
							/>
						</div>
					)}

					{/* Active Apps Container (Small Dock) with scroll if many */}
					<div className="sidebar-apps-container">
						{canScrollUp && (
							<button
								type="button"
								className="sidebar-scroll-arrow top"
								onClick={(e) => {
									e.stopPropagation();
									scrollApps(-60);
								}}
								title="Scroll up"
							>
								<ChevronUp size={12} />
							</button>
						)}
						<div className="sidebar-apps-scroll" ref={appsScrollRef} onScroll={checkAppsScroll}>
							<Reorder.Group
								as="div"
								axis={dockPosition === "top" || dockPosition === "bottom" ? "x" : "y"}
								values={pinnedItems.map(itemKey)}
								onReorder={handleReorder}
								className="sidebar-reorder-group"
							>
								{pinnedItems.map((app) => {
									const isFocused = focusedAppKey === itemKey(app);
									return (
									<Reorder.Item
										as="div"
										key={itemKey(app)}
										value={itemKey(app)}
										className="sidebar-reorder-item"
										style={{ position: "relative" }}
										onDragStart={() => {
											setIsDragging(true);
											setHoveredApp(null);
											setPressedApp(null);
										}}
										onDragEnd={handleDragEnd}
										onContextMenu={(e) => handleContextMenu(e, app)}
										onMouseDown={(e) => {
											if (e.button === 1) e.preventDefault();
										}}
										onAuxClick={(e) => handleMiddleClick(e, app)}
										onClick={(e) => {
											e.stopPropagation();
											if (!isDragging) handleAppClick(app);
										}}
									>
										<motion.div
											className="dock-icon-wrapper sidebar-mini-app-wrap"
											initial={ITEM_INITIAL}
											animate={ITEM_ANIMATE}
											exit={ITEM_EXIT}
											transition={ITEM_ENTRY_TRANSITION}
											onMouseEnter={(e) => handleAppMouseEnter(app, e)}
											onMouseLeave={() => {
												scheduleHideAppPopover();
												if (!isPreviewHoveredRef.current && !hoveredAppPopover) {
													setHoveredApp(null);
													setPressedApp(null);
												}
											}}
										>
											{/* Morphing focused background tile */}
											{isFocused && (
												<motion.div
													layoutId="dock-focused-bg"
													className="sidebar-app-focused-bg"
													transition={FOCUS_SPRING_TRANSITION}
												/>
											)}
											<AnimatePresence>
												{dockPreviewEnabled &&
													previewData &&
													previewData.id === itemKey(app) &&
													hoveredApp === itemKey(app) && (
														<motion.div
															className={`preview-tooltip ${previewData.previews.length > 1 ? "multi" : ""}`}
															initial={{ opacity: 0, x: -10, scale: 0.95 }}
															animate={{ opacity: 1, x: 0, scale: 1 }}
															exit={{ opacity: 0, scale: 0.95 }}
															transition={{ duration: 0.15 }}
															onMouseEnter={() => {
																isPreviewHoveredRef.current = true;
															}}
															onMouseLeave={() => {
																isPreviewHoveredRef.current = false;
																setHoveredApp(null);
																setPressedApp(null);
															}}
														>
															<div className="preview-items">
																{previewData.previews.map((prev, idx) => (
																	<div
																		key={prev.hwnd}
																		className="preview-item"
																		onClick={() => invoke("focus_window", { hwnd: prev.hwnd })}
																	>
																		<img src={prev.image} alt={`Preview ${idx}`} />
																		<div className="preview-label">{prev.title || app.name}</div>
																		<button
																			className="preview-close-btn"
																			onClick={(e) => handleClosePreview(e, prev.hwnd)}
																			title="Close Window"
																		>
																			<svg
																				width="10"
																				height="10"
																				viewBox="0 0 24 24"
																				fill="none"
																				stroke="currentColor"
																				strokeWidth="3"
																				strokeLinecap="round"
																			>
																				<line x1="18" y1="6" x2="6" y2="18"></line>
																				<line x1="6" y1="6" x2="18" y2="18"></line>
																			</svg>
																		</button>
																	</div>
																))}
															</div>
														</motion.div>
													)}
											</AnimatePresence>

											{(!dockPreviewEnabled ||
												(dockPreviewEnabled && hoveredApp === itemKey(app) && !previewData)) && (
												<div className="tooltip">
													{app.profile_name ? `${app.name} (${app.profile_name})` : app.name}
												</div>
											)}

											<motion.div
												className="dock-icon sidebar-mini-icon"
												variants={iconVariants}
												animate={
													pressedApp === itemKey(app)
														? "tap"
														: isDragging && !app.is_pinned
															? "idle"
															: hoveredApp === itemKey(app) && !isDragging
																? "hover"
																: "idle"
												}
												whileDrag="drag"
												onPointerDown={() => setPressedApp(itemKey(app))}
												onPointerUp={() => setPressedApp(null)}
												onPointerCancel={() => setPressedApp(null)}
											>
												{(() => {
													const isHost = isBrowserHost(app.path);
													const cacheKey = isHost
														? `${app.path}:${app.name.toLowerCase()}`
														: app.hwnd
															? `${app.path}-${app.hwnd}`
															: app.path;
													const allowPathFallback = !isHost || !app.is_running;
													const icon =
														customIcons[cacheKey] ||
														(allowPathFallback && customIcons[app.path]) ||
														iconsRef.current[cacheKey] ||
														(allowPathFallback && iconsRef.current[app.path]) ||
														app.icon;

													const isBloomOrSettings =
														app.name.toLowerCase() === "settings" ||
														app.name.toLowerCase() === "bloom" ||
														app.path.toLowerCase().includes("bloom.exe");

													return (
														<>
															{icon ? (
																<img
																	src={icon}
																	alt={app.name}
																	className={isBloomOrSettings ? "bloom-icon-img" : ""}
																	draggable={false}
																/>
															) : (
																<div className="fallback-icon">{app.name[0]}</div>
															)}
															{app.profile_icon && (
																<img
																	src={app.profile_icon}
																	alt={app.profile_name || "Profile"}
																	title={app.profile_name || undefined}
																	className="dock-profile-badge"
																	draggable={false}
																/>
															)}
														</>
													);
												})()}
											</motion.div>
											{app.is_running && (
												<>
													{isFocused ? (
														<motion.div
															layoutId="dock-focused-indicator"
															className="sidebar-app-indicator focused"
															transition={FOCUS_SPRING_TRANSITION}
															title="Active (focused)"
														/>
													) : (
														<motion.div
															key={`unfocused-${itemKey(app)}`}
															initial={{ scale: 0, opacity: 0 }}
															animate={{ scale: 1, opacity: 1 }}
															exit={{ scale: 0, opacity: 0 }}
															transition={{ duration: 0.18 }}
															className={`sidebar-app-indicator unfocused ${app.is_background ? "background" : ""}`}
															title={app.is_background ? "Running in background" : "Open"}
														>
															{(app.all_hwnds?.length ?? 1) > 1 && (
																<div className="sidebar-app-indicator-subdot" />
															)}
														</motion.div>
													)}
												</>
											)}
										</motion.div>
									</Reorder.Item>
								);
							})}
							</Reorder.Group>

							{dockSeparatorEnabled && unpinnedItems.length > 0 && pinnedItems.length > 0 && (
								<motion.div layout className="dock-app-divider" role="separator" />
							)}

							{/* Unpinned running apps */}
							{unpinnedItems.map((app) => {
								const isFocused = focusedAppKey === itemKey(app);
								return (
								<motion.div
									key={itemKey(app)}
									layout
									initial={{ opacity: 0.4, scale: 0.6, y: -4 }}
									animate={{
										opacity: 1,
										scale: 1,
										y: 0,
										transition: {
											type: "spring",
											stiffness: 420,
											damping: 26,
											mass: 0.7
										}
									}}
									exit={{
										opacity: 0,
										scale: 0.6,
										y: 4,
										transition: { duration: 0.16 }
									}}
									transition={{
										layout: { type: "spring", stiffness: 420, damping: 28 }
									}}
									className="dock-icon-wrapper sidebar-mini-app-wrap"
									onContextMenu={(e) => handleContextMenu(e, app)}
									onMouseEnter={(e) => handleAppMouseEnter(app, e)}
									onMouseLeave={() => {
										scheduleHideAppPopover();
										if (!isPreviewHoveredRef.current && !hoveredAppPopover) {
											setHoveredApp(null);
											setPressedApp(null);
										}
									}}
									onMouseDown={(e) => {
										if (e.button === 1) e.preventDefault();
									}}
									onAuxClick={(e) => handleMiddleClick(e, app)}
									onClick={(e) => {
										e.stopPropagation();
										handleAppClick(app);
									}}
								>
									{/* Morphing focused background tile */}
									{isFocused && (
										<motion.div
											layoutId="dock-focused-bg"
											className="sidebar-app-focused-bg"
											transition={FOCUS_SPRING_TRANSITION}
										/>
									)}
									<AnimatePresence>
										{dockPreviewEnabled &&
											previewData &&
											previewData.id === itemKey(app) &&
											hoveredApp === itemKey(app) && (
												<motion.div
													className={`preview-tooltip ${previewData.previews.length > 1 ? "multi" : ""}`}
													initial={{ opacity: 0, x: -10, scale: 0.95 }}
													animate={{ opacity: 1, x: 0, scale: 1 }}
													exit={{ opacity: 0, scale: 0.95 }}
													transition={{ duration: 0.15 }}
													onMouseEnter={() => {
														isPreviewHoveredRef.current = true;
													}}
													onMouseLeave={() => {
														isPreviewHoveredRef.current = false;
														setHoveredApp(null);
														setPressedApp(null);
													}}
												>
													<div className="preview-items">
														{previewData.previews.map((prev, idx) => (
															<div
																key={prev.hwnd}
																className="preview-item"
																onClick={() => invoke("focus_window", { hwnd: prev.hwnd })}
															>
																<img src={prev.image} alt={`Preview ${idx}`} />
																<div className="preview-label">{prev.title || app.name}</div>
																<button
																	className="preview-close-btn"
																	onClick={(e) => handleClosePreview(e, prev.hwnd)}
																	title="Close Window"
																>
																	<svg
																		width="10"
																		height="10"
																		viewBox="0 0 24 24"
																		fill="none"
																		stroke="currentColor"
																		strokeWidth="3"
																		strokeLinecap="round"
																	>
																		<line x1="18" y1="6" x2="6" y2="18"></line>
																		<line x1="6" y1="6" x2="18" y2="18"></line>
																	</svg>
																</button>
															</div>
														))}
													</div>
												</motion.div>
											)}
									</AnimatePresence>

									{(!dockPreviewEnabled ||
										(dockPreviewEnabled && hoveredApp === itemKey(app) && !previewData)) && (
										<div className="tooltip">
											{app.profile_name ? `${app.name} (${app.profile_name})` : app.name}
										</div>
									)}

									<motion.div
										className="dock-icon sidebar-mini-icon"
										variants={iconVariants}
										animate={
											pressedApp === itemKey(app)
												? "tap"
												: hoveredApp === itemKey(app) && !isDragging
													? "hover"
													: "idle"
										}
										onPointerDown={() => setPressedApp(itemKey(app))}
										onPointerUp={() => setPressedApp(null)}
										onPointerCancel={() => setPressedApp(null)}
									>
										{(() => {
											const isHost = isBrowserHost(app.path);
											const cacheKey = isHost
												? `${app.path}:${app.name.toLowerCase()}`
												: app.hwnd
													? `${app.path}-${app.hwnd}`
													: app.path;
											const allowPathFallback = !isHost || !app.is_running;
											const icon =
												customIcons[cacheKey] ||
												(allowPathFallback && customIcons[app.path]) ||
												iconsRef.current[cacheKey] ||
												(allowPathFallback && iconsRef.current[app.path]) ||
												app.icon;

											const isBloomOrSettings =
												app.name.toLowerCase() === "settings" ||
												app.name.toLowerCase() === "bloom" ||
												app.path.toLowerCase().includes("bloom.exe");

											return (
												<>
													{icon ? (
														<img
															src={icon}
															alt={app.name}
															className={isBloomOrSettings ? "bloom-icon-img" : ""}
															draggable={false}
														/>
													) : (
														<div className="fallback-icon">{app.name[0]}</div>
													)}
													{app.profile_icon && (
														<img
															src={app.profile_icon}
															alt={app.profile_name || "Profile"}
															title={app.profile_name || undefined}
															className="dock-profile-badge"
															draggable={false}
														/>
													)}
												</>
											);
										})()}
									</motion.div>
									{app.is_running && (
										<>
											{isFocused ? (
												<motion.div
													layoutId="dock-focused-indicator"
													className="sidebar-app-indicator focused"
													transition={FOCUS_SPRING_TRANSITION}
													title="Active (focused)"
												/>
											) : (
												<motion.div
													key={`unfocused-${itemKey(app)}`}
													initial={{ scale: 0, opacity: 0 }}
													animate={{ scale: 1, opacity: 1 }}
													exit={{ scale: 0, opacity: 0 }}
													transition={{ duration: 0.18 }}
													className={`sidebar-app-indicator unfocused ${app.is_background ? "background" : ""}`}
													title={app.is_background ? "Running in background" : "Open"}
												>
													{(app.all_hwnds?.length ?? 1) > 1 && (
														<div className="sidebar-app-indicator-subdot" />
													)}
												</motion.div>
											)}
										</>
									)}
								</motion.div>
							);
						})}
							{dockExtras.length > 0 && dockExtras.map((extra) => renderExtra(extra))}
						</div>
						{canScrollDown && (
							<button
								type="button"
								className="sidebar-scroll-arrow bottom"
								onClick={(e) => {
									e.stopPropagation();
									scrollApps(60);
								}}
								title="Scroll down"
							>
								<ChevronDown size={12} />
							</button>
						)}
					</div>
				</div>

				{/* 2. MIDDLE: Vertical Active App Name */}
				<div className="sidebar-middle">
					<div
						className={`window-title-vertical ${hoveredAppPopover?.mode === "workspaces" ? "workspace-open" : ""}`}
						title={`${activeAppName} • Workspaces`}
						role="button"
						tabIndex={0}
						onMouseEnter={handleWorkspaceNameMouseEnter}
						onMouseLeave={scheduleHideAppPopover}
						onKeyDown={(e) => {
							if (e.key === "Enter" || e.key === " ") {
								e.preventDefault();
								openWorkspacePopover(e.currentTarget, true);
							}
						}}
						onClick={(e) => {
							e.stopPropagation();
							openWorkspacePopover(e.currentTarget, true);
						}}
					>
						<Monitor size={11} className="window-title-icon" />
						<span className="window-title-text">{activeAppName}</span>
					</div>
				</div>

				{/* 3. BOTTOM GROUP: Systray Toggle, Container (BT, Wifi, Bat, CC), Sidebar Clock, & Bell */}
				<div className="sidebar-group sidebar-bottom">
					{/* System Tray Toggle Arrow (outside container, above container) */}
					<button
						type="button"
						className={`sys-btn systray-toggle-btn ${activePopout === "systray" ? "active" : ""}`}
						onClick={(e) => togglePopout("systray", e)}
						onContextMenu={async (e) => {
							e.preventDefault();
							e.stopPropagation();
							setActivePopout(null);
							await invoke("open_system_tray");
						}}
						title="System Tray (Left-click: Tray Popover, Right-click: Windows Native Tray)"
					>
						{activePopout === "systray" ? (
							<ChevronRight size={16} style={{ color: "var(--c-accent)" }} />
						) : (
							<ChevronLeft size={16} />
						)}
					</button>

					{/* Container: Bluetooth, Wi-Fi, Battery, Control Center */}
					<div className="sys-pill">
						{/* Bluetooth */}
						<button
							type="button"
							className={`sys-btn ${activePopout === "bluetooth" ? "active" : ""} ${btEnabled ? "sys-status-active" : ""} ${btConnected ? "sys-status-connected" : ""}`}
							onClick={(e) => togglePopout("bluetooth", e)}
							title={`Bluetooth: ${!btEnabled ? "Off" : btConnected ? "Connected" : "On"}`}
						>
							{!btEnabled ? (
								<BluetoothOff size={14} style={{ opacity: 0.4 }} />
							) : btConnected ? (
								<BluetoothConnected size={14} style={{ color: "var(--c-accent)" }} />
							) : (
								<Bluetooth size={14} style={{ color: "var(--c-accent)" }} />
							)}
						</button>

						{/* Network / Wifi */}
						<button
							type="button"
							className={`sys-btn ${activePopout === "wifi" ? "active" : ""} ${wifiStatus.connected ? "sys-status-connected" : ""}`}
							onClick={(e) => togglePopout("wifi", e)}
							title={`Wi-Fi: ${
								!wifiStatus.enabled
									? "Off"
									: wifiStatus.connected
										? `${wifiStatus.ssid || "Connected"}${wifiStatus.ip ? ` (${wifiStatus.ip})` : ""}${wifiStatus.vpn ? ` [VPN: ${wifiStatus.vpn}]` : ""}`
										: "Disconnected"
							}`}
						>
							{!wifiStatus.enabled ? (
								<WifiOff size={14} style={{ opacity: 0.4 }} />
							) : wifiStatus.connected ? (
								<Wifi size={14} style={{ color: "var(--c-accent)" }} />
							) : (
								<WifiOff size={14} style={{ opacity: 0.4 }} />
							)}
						</button>

						{/* Battery */}
						<button
							type="button"
							className={`sys-btn sys-btn-battery ${activePopout === "battery" ? "active" : ""}`}
							onClick={(e) => togglePopout("battery", e)}
							title={`Battery: ${batteryLevel}% ${isCharging ? "(Charging)" : ""}`}
						>
							{isCharging ? (
								<BatteryCharging size={13} style={{ color: "var(--c-accent)" }} />
							) : (
								<Battery
									size={13}
									style={{ color: batteryLevel <= 20 ? "#ff453a" : "inherit" }}
								/>
							)}
							<span className="sys-battery-pct">{batteryLevel}%</span>
						</button>

						{/* Control Center */}
						<button
							type="button"
							className={`sys-btn ${activePopout === "control_center" ? "active" : ""}`}
							onClick={(e) => togglePopout("control_center", e)}
							onContextMenu={async (e) => {
								e.preventDefault();
								e.stopPropagation();
								setActivePopout(null);
								await invoke("open_quick_settings");
							}}
							title="Control Center (Left-click: Bloom CC, Right-click: Win+A)"
						>
							<SlidersHorizontal size={14} />
						</button>
					</div>

					{/* Sidebar Clock (moved near bell icon) */}
					<div
						className={`sidebar-clock ${activePopout === "clock" ? "active" : ""}`}
						onClick={(e) => togglePopout("clock", e)}
						title="Clock & Time"
					>
						<span className="clock-hour">{clockTime.hour}</span>
						<span className="clock-dots" style={{ color: "var(--c-accent)" }}>•••</span>
						<span className="clock-min">{clockTime.min}</span>
					</div>

					{/* Notification Center (Bell) - outside container at the very bottom */}
					<button
						type="button"
						className="sys-btn sidebar-bell-btn"
						onClick={async () => {
							await invoke("open_notification_center");
						}}
						title="Notification Center (Win+N)"
					>
						<Bell size={14} />
					</button>
				</div>
			</motion.aside>

			{/* Attached Sidebar Popouts */}
			<AnimatePresence>
				{activePopout && (
					<motion.div
						ref={trayPopoverRef}
						className="unified-notch-popover tray-notch-popover"
						initial={{
							opacity: 0,
							scaleX: 0.1,
							scaleY: 0.15,
							bottom: 16
						}}
						animate={{
							opacity: 1,
							scaleX: 1,
							scaleY: 1,
							bottom: 16
						}}
						exit={{
							opacity: 0,
							scaleX: 0.1,
							scaleY: 0.15,
							bottom: 16,
							transition: POPOVER_MORPH_EXIT
						}}
						style={{ originX: 0, originY: 1 }}
						transition={POPOVER_MORPH_TRANSITION}
						onClick={(e) => e.stopPropagation()}
					>
						{/* Liquid Notch Ears (curving into the left sidebar) */}
						<DockEarTop />
						<DockEarBottom />

						<div className="popover-morph-clip">
							<motion.div
								ref={trayContentRef}
								className="popover-morph-content"
								initial={{ opacity: 0 }}
								animate={{ opacity: 1 }}
								exit={{ opacity: 0, transition: { duration: 0.08 } }}
								transition={{ duration: 0.18, delay: 0.26 }}
							>
							{/* Popover Mini Switcher Header */}
							<div className="popover-mini-header">
							<div className="popover-subtabs">
								<button
									type="button"
									className={`popover-subtab-btn ${activePopout === "bluetooth" ? "active" : ""}`}
									onClick={(e) => togglePopout("bluetooth", e)}
									title="Bluetooth"
								>
									<Bluetooth size={14} />
								</button>
								<button
									type="button"
									className={`popover-subtab-btn ${activePopout === "wifi" ? "active" : ""}`}
									onClick={(e) => togglePopout("wifi", e)}
									title="Wi-Fi"
								>
									<Wifi size={14} />
								</button>
								<button
									type="button"
									className={`popover-subtab-btn ${activePopout === "battery" ? "active" : ""}`}
									onClick={(e) => togglePopout("battery", e)}
									title="Power & Battery"
								>
									<Battery size={14} />
								</button>
								<button
									type="button"
									className={`popover-subtab-btn ${activePopout === "control_center" ? "active" : ""}`}
									onClick={(e) => togglePopout("control_center", e)}
									title="Control Center"
								>
									<SlidersHorizontal size={14} />
								</button>
								<button
									type="button"
									className={`popover-subtab-btn ${activePopout === "systray" ? "active" : ""}`}
									onClick={(e) => togglePopout("systray", e)}
									onContextMenu={async (e) => {
										e.preventDefault();
										e.stopPropagation();
										setActivePopout(null);
										await invoke("open_system_tray");
									}}
									title="System Tray (Left-click: Popover, Right-click: Windows Native Tray)"
								>
									<Grid2X2 size={14} />
								</button>
								<button
									type="button"
									className={`popover-subtab-btn ${activePopout === "clock" ? "active" : ""}`}
									onClick={(e) => togglePopout("clock", e)}
									title="Clock & Time"
								>
									<Clock size={14} />
								</button>
							</div>
							<button
								type="button"
								className="popover-close-btn"
								onClick={() => setActivePopout(null)}
								title="Close"
							>
								<X size={14} />
							</button>
						</div>

						{/* Popover Content */}
						<div className="tray-popover-content">
							<AnimatePresence mode="wait" initial={false}>
								<motion.div
									key={activePopout}
									initial={{ opacity: 0, y: 6, filter: "blur(3px)" }}
									animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
									exit={{ opacity: 0, y: -4, filter: "blur(2px)", transition: { duration: 0.1, ease: "easeOut" } }}
									transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
								>
									{activePopout === "bluetooth" && (
										<BluetoothPanel
											enabled={btEnabled}
											onToggle={async () => {
												try {
													const next = !btEnabled;
													await invoke("set_bluetooth_state", { enabled: next });
													setBtEnabled(next);
													void fetchBluetooth();
												} catch (e) {
													console.error("Failed to toggle bluetooth:", e);
												}
											}}
											onBack={() => setActivePopout(null)}
											onPinChange={() => {}}
										/>
									)}
									{activePopout === "wifi" && (
										<WifiPanel
											enabled={wifiStatus.enabled}
											onToggle={async () => {
												try {
													const next = !wifiStatus.enabled;
													await invoke("set_wifi_state", { enabled: next });
													setWifiStatus((prev) => ({ ...prev, enabled: next }));
													void fetchWifi();
												} catch (e) {
													console.error("Failed to toggle wifi:", e);
												}
											}}
											onBack={() => setActivePopout(null)}
											onPinChange={() => {}}
										/>
									)}
									{activePopout === "battery" && (
										<PowerPresetsPopover
											isOpen={true}
											onClose={() => setActivePopout(null)}
											batteryLevel={batteryLevel}
											isCharging={isCharging}
										/>
									)}
									{activePopout === "control_center" && (
										<ControlCenterPopover
											isOpen={true}
											onClose={() => setActivePopout(null)}
											onOpenWifi={() => setActivePopout("wifi")}
										/>
									)}
									{activePopout === "clock" && (
										<div className="clock-view-container">
											<div className="clock-view-header">
												<div>
													<div className="clock-time-big">
														{clockTime.hour}:{clockTime.min}:{clockTime.sec}
													</div>
													<div className="clock-date-text">
														{new Date().toLocaleDateString(undefined, {
															weekday: "long",
															day: "numeric",
															month: "long"
														})}
													</div>
												</div>
												<button
													type="button"
													className="clock-sync-pill"
													onClick={() => {
														const now = new Date();
														setClockTime({
															hour: String(now.getHours()).padStart(2, "0"),
															min: String(now.getMinutes()).padStart(2, "0"),
															sec: String(now.getSeconds()).padStart(2, "0")
														});
													}}
												>
													Sync Live
												</button>
											</div>
											<div className="dnd-card" onClick={() => setDndActive((prev) => !prev)}>
												<div className="dnd-left">
													<BellOff
														size={14}
														style={{ color: dndActive ? "var(--c-accent)" : "rgba(255,255,255,0.4)" }}
													/>
													<span>Do Not Disturb</span>
												</div>
												<span className={`dnd-status-tag ${dndActive ? "active" : ""}`}>
													{dndActive ? "Active" : "Off"}
												</span>
											</div>
										</div>
									)}
									{activePopout === "systray" && (
										<DockSystrayView
											onClose={() => setActivePopout(null)}
											onContextMenuOpen={(open) => {
												isTrayMenuOpenRef.current = open;
											}}
										/>
									)}
								</motion.div>
							</AnimatePresence>
						</div>
							</motion.div>
						</div>
					</motion.div>
				)}
			</AnimatePresence>

			{/* Start Menu Popover */}
			<AnimatePresence>
				{startMenuOpen && (
					<motion.div
						ref={startMenuRef}
						className="unified-notch-popover start-menu-notch-popover"
						initial={{
							opacity: 0,
							scaleX: 0.1,
							scaleY: 0.15,
							top: 20
						}}
						animate={{
							opacity: 1,
							scaleX: 1,
							scaleY: 1,
							top: 20
						}}
						exit={{
							opacity: 0,
							scaleX: 0.1,
							scaleY: 0.15,
							top: 20,
							transition: POPOVER_MORPH_EXIT
						}}
						style={{ originX: 0, originY: 0 }}
						transition={POPOVER_MORPH_TRANSITION}
						onClick={(e) => e.stopPropagation()}
					>
						<DockEarTop />
						<DockEarBottom />

						<motion.div
							className="popover-morph-content"
							initial={{ opacity: 0 }}
							animate={{ opacity: 1 }}
							exit={{ opacity: 0, transition: { duration: 0.08 } }}
							transition={{ duration: 0.18, delay: 0.26 }}
						>
							<div className="start-menu-section-label">Folders</div>
							<button
								type="button"
								className="start-menu-item"
								onClick={() => handleOpenFolder("thispc", "shell:MyComputerFolder")}
							>
								<Monitor size={15} />
								<span>This PC</span>
							</button>
							<button
								type="button"
								className="start-menu-item"
								onClick={() => handleOpenFolder("downloads", "shell:Downloads")}
							>
								<Download size={15} />
								<span>Downloads</span>
							</button>
							<button
								type="button"
								className="start-menu-item"
								onClick={() => handleOpenFolder("documents", "shell:Personal")}
							>
								<FileText size={15} />
								<span>Documents</span>
							</button>
							<button
								type="button"
								className="start-menu-item"
								onClick={() => handleOpenFolder("music", "shell:My Music")}
							>
								<Music size={15} />
								<span>Music</span>
							</button>
							<button
								type="button"
								className="start-menu-item"
								onClick={() => handleOpenFolder("videos", "shell:My Video")}
							>
								<Film size={15} />
								<span>Videos</span>
							</button>

							<div className="start-menu-divider" />

							<div className="start-menu-section-label">Power</div>
							<button
								type="button"
								className="start-menu-item"
								onClick={() => handlePowerAction("sleep")}
							>
								<Moon size={15} />
								<span>Sleep</span>
							</button>
							<button
								type="button"
								className="start-menu-item"
								onClick={() => handlePowerAction("restart")}
							>
								<RotateCw size={15} />
								<span>Restart</span>
							</button>
							<button
								type="button"
								className="start-menu-item power-off"
								onClick={() => handlePowerAction("poweroff")}
							>
								<Power size={15} />
								<span>Power Off</span>
							</button>
						</motion.div>
					</motion.div>
				)}
			</AnimatePresence>

			{/* App Window Thumbnail Popover (Hover Active App) */}
			<AnimatePresence>
				{hoveredAppPopover && (() => {
					const liveApp =
						dockItems.find((a) => itemKey(a) === hoveredAppPopover.key) ??
						hoveredAppPopover.app;

					const rawHwnds: [number, string][] =
						liveApp.all_hwnds && liveApp.all_hwnds.length > 0
							? liveApp.all_hwnds
							: liveApp.hwnd
								? [[liveApp.hwnd, liveApp.name]]
								: [];

					const seenHwnds = new Set<number>();
					const hwndsList: [number, string][] = [];
					for (const [h, t] of rawHwnds) {
						if (h && !seenHwnds.has(h)) {
							seenHwnds.add(h);
							hwndsList.push([h, t]);
						}
					}

					const count = hoveredAppPopover.mode === "workspaces" ? virtualDesktops.length : hwndsList.length;

					const previewMap = new Map(
						(previewData && previewData.id === itemKey(liveApp)
							? previewData.previews
							: []
						).map((p) => [p.hwnd, p])
					);

					const displayName = liveApp.profile_name ? `${liveApp.name} (${liveApp.profile_name})` : liveApp.name;
					const popoverHeader = (
						<div className="app-hover-header">
							<div className="app-hover-info">
								<span className="app-hover-dot" />
								<span className="app-hover-name" title={displayName}>{displayName}</span>
								<span className="app-hover-count">{count}</span>
							</div>
							{hoveredAppPopover.mode === "windows" && <button
								type="button"
								className="app-hover-new-btn"
								onClick={() => {
									handleNewInstance(liveApp);
									setHoveredAppPopover(null);
								}}
								title="New Window"
							>
								<Plus size={12} />
								<span>New</span>
							</button>}
						</div>
					);

					return (
						<motion.div
							ref={appPopoverRef}
							key="app-hover-popover"
							className="unified-notch-popover app-hover-notch-popover"
							initial={{
								opacity: 0,
								scaleX: 0.1,
								scaleY: 0.15,
								top: hoveredAppPopover.top
							}}
							animate={{
								opacity: 1,
								scaleX: 1,
								scaleY: 1,
								top: hoveredAppPopover.top
							}}
							exit={{
								opacity: 0,
								scaleX: 0.1,
								scaleY: 0.15,
								top: hoveredAppPopover.top,
								transition: POPOVER_MORPH_EXIT
							}}
							style={{ originX: 0, originY: hoveredAppPopover.originY }}
							transition={POPOVER_MORPH_TRANSITION}
							onMouseEnter={() => {
								isPreviewHoveredRef.current = true;
								if (appHoverTimerRef.current) clearTimeout(appHoverTimerRef.current);
							}}
							onMouseLeave={() => {
								isPreviewHoveredRef.current = false;
								scheduleHideAppPopover();
							}}
							onClick={(e) => e.stopPropagation()}
						>
							{/* Liquid Notch Ears (curving into the left sidebar) */}
							<DockEarTop />
							<DockEarBottom />

							<div className="popover-morph-clip">
								<motion.div
									ref={appContentRef}
									className="popover-morph-content"
									initial={{ opacity: 0 }}
									animate={{ opacity: 1 }}
									exit={{ opacity: 0, transition: { duration: 0.08 } }}
									transition={{ duration: 0.18, delay: 0.26 }}
								>
									{popoverHeader}
									<div className="app-hover-tiles-col">
										{hoveredAppPopover.mode === "workspaces" ? (
											virtualDesktops.length === 0 ? (
												<div className="thumb-placeholder-empty" style={{ height: 60, borderRadius: 8 }}>
													No workspaces available
												</div>
											) : (
												virtualDesktops.map((desktop) => (
													<button
														type="button"
														key={desktop.id}
														className={`thumb-tile-vertical workspace-tile ${desktop.is_active ? "active" : ""}`}
														onClick={() => handleSwitchDockWorkspace(desktop.id)}
													>
														<span className="app-hover-dot" />
														<span>{desktop.name}</span>
														{desktop.is_active && <span className="workspace-active-label">Current</span>}
													</button>
												))
											)
										) : count === 0 ? (
											<div
												className="thumb-placeholder-empty"
												style={{ height: 60, borderRadius: 8 }}
											>
												No active windows
											</div>
										) : (
											hwndsList.map(([h, t], idx) => {
												const prev = previewMap.get(h);
												const displayTitle = prev?.title || t || liveApp.name;
												const image = prev?.image || "";
												return (
													<div
														key={h}
														className="thumb-tile-vertical"
														onClick={async () => {
															await invoke("unpeek_window", { source: "dock" }).catch(() => {});
															await invoke("focus_window", { hwnd: h });
															setActiveAppName(displayTitle || liveApp.name);
															setHoveredAppPopover(null);
														}}
														onMouseEnter={async () => {
															isPreviewHoveredRef.current = true;
															if (appHoverTimerRef.current) clearTimeout(appHoverTimerRef.current);
															await invoke("peek_window", { hwnd: h, source: "dock" }).catch(() => {});
														}}
														onMouseLeave={async () => {
															await invoke("unpeek_window", { source: "dock" }).catch(() => {});
														}}
													>
														{/* Window Mini Titlebar */}
														<div className="thumb-titlebar">
															<div className="thumb-title-left">
																<span
																	className="thumb-accent-dot"
																	style={{
																		backgroundColor: "var(--c-accent)",
																		boxShadow: "0 0 6px var(--c-accent)"
																	}}
																/>
																<span className="thumb-title-text" title={displayTitle}>
																	{displayTitle}
																</span>
															</div>
															<button
																type="button"
																className="thumb-close-btn"
																onClick={async (e) => {
																	e.stopPropagation();
																	await invoke("unpeek_window", { source: "dock" }).catch(() => {});
																	handleClosePreview(e, h);
																}}
																title="Close Window"
															>
																<X size={11} />
															</button>
														</div>

														{/* Live Window Thumbnail Preview Canvas */}
														<div className="thumb-preview-canvas">
															{image ? (
																<img src={image} alt={displayTitle || `Window ${idx + 1}`} />
															) : (
																<div className="thumb-mock-editor">
																	<div className="thumb-mock-topbar">
																		<div className="thumb-mock-lights">
																			<span className="light-red" />
																			<span className="light-yellow" />
																			<span className="light-green" />
																		</div>
																		<span className="thumb-mock-file">
																			{displayTitle.includes("—")
																				? displayTitle.split("—").pop()?.trim()
																				: displayTitle.includes("-")
																					? displayTitle.split("-").pop()?.trim()
																					: "window"}
																		</span>
																	</div>
																	<div className="thumb-mock-code">
																		<div className="code-line line-1">
																			<span className="code-token token-pink" style={{ width: "24px" }} />
																			<span className="code-token token-cyan" style={{ width: "65px" }} />
																		</div>
																		<div className="code-line line-2">
																			<span className="code-token token-green" style={{ width: "50px" }} />
																			<span className="code-token token-purple" style={{ width: "32px" }} />
																		</div>
																		<div className="code-line line-3">
																			<span className="code-token token-cyan" style={{ width: "70px" }} />
																			<span className="code-token token-pink" style={{ width: "28px" }} />
																		</div>
																	</div>
																	<div className="thumb-mock-bottom-bar" />
																</div>
															)}
															<div className="thumb-switch-overlay">
																<span className="thumb-switch-badge">Switch</span>
															</div>
														</div>

														{/* Window Footer Info */}
														<div className="thumb-footer-info">
															{(() => {
																if (displayTitle.includes("—")) {
																	const parts = displayTitle.split("—");
																	return parts[0].trim() || `HWND #${h}`;
																}
																if (displayTitle.includes("-")) {
																	const parts = displayTitle.split("-");
																	return parts[0].trim() || `HWND #${h}`;
																}
																return `HWND #${h} • ${liveApp.name}`;
															})()}
														</div>
													</div>
												);
											})
										)}
									</div>
								</motion.div>
							</div>
						</motion.div>
					);
				})()}
			</AnimatePresence>

			{contextMenu && (
				<div
					ref={menuRef}
					className="context-menu"
					style={{
						left: (menuPos?.left ?? 46) / scale,
						top: (menuPos?.top ?? contextMenu.y) / scale,
						visibility: menuPos ? "visible" : "hidden",
						zoom: scale
					}}
					onClick={(e) => e.stopPropagation()}
					onMouseDown={(e) => e.stopPropagation()}
					onPointerDown={(e) => e.stopPropagation()}
					onContextMenu={(e) => {
						e.stopPropagation();
						e.preventDefault();
					}}
				>
					{!contextMenu.extra && (!contextMenu.app || contextMenu.app.path === "start") && (
						<div
							style={{
								maxHeight: Math.max(64, window.innerHeight / scale - 200),
								overflowY: "auto"
							}}
						>
							{(contextMenu.app
								? [
										["installed-apps", "Installed Apps"],
										["power-options", "Power Options"],
										["device-manager", "Device Manager"],
										["network-connections", "Network Connections"],
										["disk-management", "Disk Management"],
										["computer-management", "Computer Management"],
										["task-manager", "Task Manager"],
										["settings", "Settings"]
									]
								: [
										["task-manager", "Task Manager"],
										["taskbar-settings", "Taskbar Settings"]
									]
							).map(([action, label]) => (
								<div
									key={action}
									className="menu-item"
									onClick={() => {
										closeMenu();
										invoke("open_system_action", { action }).catch(showActionError);
									}}
								>
									{label}
								</div>
							))}
							<div className="menu-divider" />
						</div>
					)}
					{contextMenu.extra ? (
						<>
							<div
								className="menu-item"
								onClick={() => {
									const extra = contextMenu.extra!;
									closeMenu();
									handleExtraClick(extra);
								}}
							>
								Open
							</div>
							{contextMenu.extra.kind === "drive" && contextMenu.extra.removable && (
								<div className="menu-item" onClick={() => ejectExtra(contextMenu.extra!)}>
									Eject
								</div>
							)}
							{contextMenu.extra.kind === "custom" && (
								<>
									<div className="menu-divider" />
									<div
										className="menu-item quit"
										onClick={() => removeExtraFromDock(contextMenu.extra!)}
									>
										Remove from Dock
									</div>
								</>
							)}
						</>
					) : contextMenu.app ? (
						<>
							{!contextMenu.app.is_running && (
								<div
									className="menu-item"
									onClick={() => {
										handleAppClick(contextMenu.app!);
										closeMenu();
									}}
								>
									Open
								</div>
							)}
							<div className="menu-item" onClick={() => togglePin(contextMenu.app!)}>
								{contextMenu.app.is_pinned ? "Unpin from Dock" : "Pin to Dock"}
							</div>
							{contextMenu.app.is_pinned && contextMenu.app.path !== "start" && (
								<>
									<div className="menu-divider" />
									<div
										className="menu-item"
										onClick={() => {
											const isHost = isBrowserHost(contextMenu.app!.path);
											const ck = isHost
												? `${contextMenu.app!.path}:${contextMenu.app!.name.toLowerCase()}`
												: contextMenu.app!.path;
											iconPickerTargetRef.current = ck;
											closeMenu();
											setTimeout(() => {
												document.getElementById("icon-file-input")?.click();
											}, 50);
										}}
									>
										Change Icon...
									</div>
									{(() => {
										const isHost = isBrowserHost(contextMenu.app!.path);
										const ck = isHost
											? `${contextMenu.app!.path}:${contextMenu.app!.name.toLowerCase()}`
											: contextMenu.app!.path;
										return customIcons[ck] ? (
											<div
												className="menu-item"
												onClick={() => {
													handleRemoveCustomIcon(contextMenu.app!);
													closeMenu();
												}}
											>
												Reset Icon
											</div>
										) : null;
									})()}
								</>
							)}
							<div className="menu-divider" />
							<div
								className="menu-item"
								onClick={() => {
									setShowAddPopup(true);
									closeMenu();
								}}
							>
								Add App to Dock...
							</div>
							<div
								className={`menu-item has-submenu ${activeSubmenu === "bloom" ? "open" : ""}`}
								onMouseEnter={() => handleSubmenuEnter("bloom")}
								onMouseLeave={handleSubmenuLeave}
							>
								Bloom Options
								<span className="submenu-arrow">▶</span>
								<div
									className="submenu"
									onMouseEnter={() => handleSubmenuEnter("bloom")}
									onMouseLeave={handleSubmenuLeave}
								>
									<div
										className="menu-item"
										onClick={() => {
											invoke("open_settings_window");
											closeMenu();
										}}
									>
										Open Settings
									</div>
									<div className="menu-item" onClick={() => invoke("restart_bloom")}>
										Restart Bloom
									</div>
									<div
										className="menu-item"
										onClick={() => {
											handleClearIconCache();
											closeMenu();
										}}
									>
										Clear Icon Cache
									</div>
									<div className="menu-divider" />
									<div className="menu-item quit" onClick={() => invoke("quit_bloom")}>
										Quit Bloom
									</div>
								</div>
							</div>
							{(() => {
								// App actions sit together just above Close, like the taskbar's
								// jump list: the app's tray menus, then a new instance.
								const app = contextMenu.app!;
								const canOpenNew = app.is_running && app.path !== "start";
								if (!app.tray_ids?.length && !canOpenNew) return null;
								return (
									<>
										<div className="menu-divider" />
										{app.tray_ids?.map((id, index, ids) => (
											<div key={id} className="menu-item" onClick={() => void openTrayMenu(id)}>
												{ids.length > 1 ? `Tray menu ${index + 1}` : "App tray menu"}
											</div>
										))}
										{canOpenNew && (
											<div
												className="menu-item"
												onClick={() => {
													handleNewInstance(app);
													closeMenu();
												}}
											>
												Open New Instance
											</div>
										)}
									</>
								);
							})()}
							{contextMenu.app.is_running && !contextMenu.app.is_background && (
								<>
									{contextMenu.app.path === "start" && !contextMenu.app.tray_ids?.length && (
										<div className="menu-divider" />
									)}
									<div
										className="menu-item quit"
										onClick={async () => {
											// Close every window of the item, like the taskbar's
											// "Close all windows", not just the first one.
											const app = contextMenu.app;
											const hwnds =
												app?.all_hwnds?.map(([hwnd]) => hwnd) ?? (app?.hwnd ? [app.hwnd] : []);
											await Promise.all(hwnds.map((hwnd) => invoke("force_close_window", { hwnd })));
											closeMenu();
										}}
									>
										Close{" "}
										{contextMenu.app.all_hwnds && contextMenu.app.all_hwnds.length > 1
											? "all windows"
											: "window"}
									</div>
								</>
							)}
						</>
					) : (
						<>
							<div
								className="menu-item"
								onClick={() => {
									setShowAddPopup(true);
									closeMenu();
								}}
							>
								Add App to Dock...
							</div>
							<div
								className={`menu-item has-submenu ${activeSubmenu === "bloom" ? "open" : ""}`}
								onMouseEnter={() => handleSubmenuEnter("bloom")}
								onMouseLeave={handleSubmenuLeave}
							>
								Bloom Options
								<span className="submenu-arrow">▶</span>
								<div
									className="submenu"
									onMouseEnter={() => handleSubmenuEnter("bloom")}
									onMouseLeave={handleSubmenuLeave}
								>
									<div
										className="menu-item"
										onClick={() => {
											invoke("open_settings_window");
											closeMenu();
										}}
									>
										Open Settings
									</div>
									<div className="menu-item" onClick={() => invoke("restart_bloom")}>
										Restart Bloom
									</div>
									<div
										className="menu-item"
										onClick={() => {
											handleClearIconCache();
											closeMenu();
										}}
									>
										Clear Icon Cache
									</div>
									<div className="menu-divider" />
									<div className="menu-item quit" onClick={() => invoke("quit_bloom")}>
										Quit Bloom
									</div>
								</div>
							</div>
						</>
					)}
				</div>
			)}

			<input
				id="icon-file-input"
				type="file"
				accept=".png,.ico,.jpg,.jpeg,.svg,.bmp"
				style={{ display: "none" }}
				onChange={handleIconFileSelect}
			/>

			<AnimatePresence>
				{showAddPopup && (
					<AddAppPopup
						containerRef={popupRef}
						onClose={closePopup}
						onAdd={(app: AppInfo) => {
							togglePin(app);
							closePopup();
						}}
						scale={scale}
						runningApps={activeApps}
						pinned={pinnedApps}
					/>
				)}
			</AnimatePresence>

			<AnimatePresence>
				{toast && (
					<motion.div
						className="dock-toast"
						initial={{ opacity: 0, y: 10 }}
						animate={{ opacity: 1, y: 0 }}
						exit={{ opacity: 0, y: 10 }}
						transition={{ duration: 0.2 }}
						style={{ zoom: scale }}
					>
						{toast}
					</motion.div>
				)}
			</AnimatePresence>
		</div>
	);
});

function AddAppPopup({
	onClose,
	onAdd,
	containerRef,
	scale,
	runningApps,
	pinned
}: {
	onClose: () => void;
	onAdd: (app: AppInfo) => void;
	containerRef: React.RefObject<HTMLDivElement | null>;
	scale: number;
	runningApps: AppInfo[];
	pinned: AppInfo[];
}) {
	const [apps, setApps] = useState<AppInfo[]>([]);
	const [search, setSearch] = useState("");
	const [debouncedSearch, setDebouncedSearch] = useState("");
	const [loading, setLoading] = useState(true);
	const [listIcons, setListIcons] = useState<Record<string, string>>({});
	const [selectedIndex, setSelectedIndex] = useState(0);
	const inputRef = useRef<HTMLInputElement>(null);
	const listRef = useRef<HTMLDivElement>(null);
	const mountedRef = useRef(false);

	useEffect(() => {
		const timer = setTimeout(() => setDebouncedSearch(search), 150);
		return () => clearTimeout(timer);
	}, [search]);

	useEffect(() => {
		inputRef.current?.focus();
	}, []);

	// Reset selection when search changes
	useEffect(() => {
		setSelectedIndex(0);
	}, [debouncedSearch]);

	// Running, unpinned apps — already in memory, so the default view is
	// instant and relevant instead of the first 20 alphabetical installs.
	// Pinned matching is fuzzy: a pinned .lnk and its running .exe are the
	// same app and must not show up as pinnable again.
	const runningSuggestions = useMemo(
		() => runningApps.filter((a) => a.path !== "start" && !pinned.some((p) => isSameApp(p, a))),
		[runningApps, pinned]
	);

	const sections = useMemo(() => {
		const s = debouncedSearch.trim().toLowerCase();
		// No query: running apps first, then the full installed list.
		// Already-pinned entries are excluded; backend filters helper junk
		// (uninstallers, help/readme entries) out of the scan itself.
		if (!s) {
			const runningIds = new Set(runningSuggestions.map((a) => itemKey(a)));
			const rest = apps
				.filter(
					(a) =>
						a.path !== "start" &&
						!pinned.some((p) => isSameApp(p, a)) &&
						!runningIds.has(itemKey(a))
				)
				.slice(0, 60);
			const out: { title: string | null; items: AppInfo[] }[] = [];
			if (runningSuggestions.length > 0) out.push({ title: "Running", items: runningSuggestions });
			if (rest.length > 0) out.push({ title: "All apps", items: rest });
			return out;
		}
		const starts: AppInfo[] = [];
		const contains: AppInfo[] = [];
		for (const a of apps) {
			// Search covers everything, including pinned — unlike the browse
			// view, which skips what's already on the dock.
			if (a.path === "start") continue;
			const n = a.name.toLowerCase();
			if (n.startsWith(s)) starts.push(a);
			else if (n.includes(s)) contains.push(a);
		}
		const byName = (x: AppInfo, y: AppInfo) => x.name.localeCompare(y.name);
		starts.sort(byName);
		contains.sort(byName);
		return [{ title: null, items: [...starts, ...contains].slice(0, 50) }];
	}, [apps, debouncedSearch, pinned, runningSuggestions]);

	// Flat selectable list; section headers are not selectable.
	const flat = useMemo(() => sections.flatMap((s) => s.items), [sections]);
	const flatIndex = useMemo(() => new Map(flat.map((a, i) => [a, i])), [flat]);

	// Keep selection in range as results narrow.
	useEffect(() => {
		setSelectedIndex((i) => Math.min(i, Math.max(0, flat.length - 1)));
	}, [flat.length]);

	// Scroll selected item into view on keyboard nav only — never on mount,
	// where it yanks the freshly-opened list and reads as jitter.
	useEffect(() => {
		if (!mountedRef.current) {
			mountedRef.current = true;
			return;
		}
		if (!listRef.current) return;
		const row = listRef.current.querySelector(
			`[data-idx="${selectedIndex}"]`
		) as HTMLElement | null;
		if (row) row.scrollIntoView({ block: "nearest" });
	}, [selectedIndex]);

	useEffect(() => {
		const load = async () => {
			try {
				const res = await invoke<AppInfo[]>("get_installed_apps");
				setApps(res.sort((a, b) => a.name.localeCompare(b.name)));
			} finally {
				setLoading(false);
			}
		};
		load();
	}, []);

	useEffect(() => {
		const handleKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				onClose();
				return;
			}
			if (e.key === "ArrowDown") {
				e.preventDefault();
				setSelectedIndex((i) => Math.min(i + 1, flat.length - 1));
			} else if (e.key === "ArrowUp") {
				e.preventDefault();
				setSelectedIndex((i) => Math.max(i - 1, 0));
			} else if (e.key === "Enter") {
				e.preventDefault();
				const target = flat[selectedIndex];
				if (!target) return;
				// Already on the dock: just dismiss, never pin twice.
				if (pinned.some((p) => isSameApp(p, target))) onClose();
				else onAdd(target);
			}
		};
		const handleMouseDown = (e: MouseEvent) => {
			const popup = containerRef.current;
			if (popup && !popup.contains(e.target as Node)) {
				onClose();
			}
		};
		const handleBlur = () => onClose();
		window.addEventListener("keydown", handleKeyDown);
		window.addEventListener("blur", handleBlur);
		document.addEventListener("mousedown", handleMouseDown, true);
		return () => {
			window.removeEventListener("keydown", handleKeyDown);
			window.removeEventListener("blur", handleBlur);
			document.removeEventListener("mousedown", handleMouseDown, true);
		};
	}, [onClose, containerRef, flat, selectedIndex, onAdd, pinned]);

	// Fetch visible icons in parallel and commit as one batch. The old
	// sequential 20ms-per-icon loop popped icons in one by one, which read as
	// the list shifting after open. Row and icon boxes are fixed-size and
	// images fade in via onLoad, so late icons never move layout.
	useEffect(() => {
		let active = true;
		const targets = flat.slice(0, 25).filter((a) => !listIcons[a.path]);
		if (targets.length === 0) return;
		Promise.all(
			targets.map(async (app) => {
				try {
					const icon = await invoke<string | null>("get_app_icon", { path: app.path });
					return [app.path, icon] as const;
				} catch (err) {
					console.error(err);
					return [app.path, null] as const;
				}
			})
		).then((pairs) => {
			if (!active) return;
			const batch: Record<string, string> = {};
			for (const [path, icon] of pairs) if (icon) batch[path] = icon;
			if (Object.keys(batch).length > 0) setListIcons((prev) => ({ ...prev, ...batch }));
		});
		return () => {
			active = false;
		};
	}, [flat, listIcons]);

	return (
		<div className="add-popup-anchor" style={{ zoom: scale }}>
			<motion.div
				ref={containerRef}
				className="add-app-popup"
				style={{ transformOrigin: "center left" }}
				initial={{ opacity: 0, scaleX: 0 }}
				animate={{ opacity: 1, scaleX: 1 }}
				exit={{ opacity: 0, scaleX: 0, transition: { duration: 0.16, ease: "easeIn" } }}
				transition={{
					opacity: { duration: 0.15 },
					scaleX: { type: "spring", stiffness: 300, damping: 28, mass: 0.9 }
				}}
				onClick={(e) => e.stopPropagation()}
			>
				<div className="popup-search-row">
					<svg
						className="popup-search-icon"
						width="14"
						height="14"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						strokeWidth="2"
						strokeLinecap="round"
						strokeLinejoin="round"
					>
						<circle cx="11" cy="11" r="8" />
						<line x1="21" y1="21" x2="16.65" y2="16.65" />
					</svg>
					<input
						ref={inputRef}
						type="text"
						className="popup-search-input"
						placeholder="Search apps..."
						value={search}
						onChange={(e) => setSearch(e.target.value)}
					/>
				</div>
				<div className="popup-apps-scroll" ref={listRef}>
					{loading ? (
						<div aria-hidden>
							{Array.from({ length: 8 }, (_, i) => (
								<div className="popup-app-row popup-skeleton-row" key={i}>
									<div className="popup-app-icon popup-skeleton-box" />
									<div className="popup-skeleton-line" />
								</div>
							))}
						</div>
					) : flat.length > 0 ? (
						sections.map((sec) => (
							<div key={sec.title ?? "all"}>
								{sec.title && <div className="popup-section-label">{sec.title}</div>}
								{sec.items.map((app) => {
									const gi = flatIndex.get(app) ?? 0;
									const icon = listIcons[app.path];
									const alreadyPinned = pinned.some((p) => isSameApp(p, app));
									return (
										<div
											key={`${app.path}::${app.name}`}
											data-idx={gi}
											className={`popup-app-row${gi === selectedIndex ? " selected" : ""}${alreadyPinned ? " is-pinned" : ""}`}
											onClick={() => (alreadyPinned ? onClose() : onAdd(app))}
											onMouseEnter={() => setSelectedIndex(gi)}
										>
											<div className="popup-app-icon">
												{icon ? (
													<img
														key={icon}
														src={icon}
														alt=""
														draggable={false}
														style={{ opacity: 0 }}
														onLoad={(e) => {
															e.currentTarget.style.opacity = "1";
														}}
													/>
												) : (
													<span className="popup-app-initial">{app.name[0]}</span>
												)}
											</div>
											<span className="popup-app-name">{app.name}</span>
											<span className="popup-app-pin">{alreadyPinned ? "✓" : "+"}</span>
										</div>
									);
								})}
							</div>
						))
					) : (
						<div className="popup-empty">
							{debouncedSearch.trim()
								? "No results"
								: "Running apps show up here — search to pin anything else"}
						</div>
					)}
				</div>
			</motion.div>
		</div>
	);
}

export default Dock;
