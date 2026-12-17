import { useEffect, useState, useCallback, useRef } from "react";
import { listen } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { getVersion } from "@tauri-apps/api/app";
import type { UpdateCheckResult } from "./updater";
import "./App.css";
import { initTheme } from "./theme";
import { useWeather } from "./hooks/useWeather";
import { useSettingsSync } from "./hooks/useSettingsSync";
import { useTrailingThrottle } from "./hooks/useTrailingThrottle";
import { useAnnouncement } from "./hooks/useAnnouncement";
import { reloadIfMirrorWasStale } from "./hooks/settingsMirror";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import { startDrag } from "@crabnebula/tauri-plugin-drag";
import {
	CaelestiaTopPanel,
	type SystemNotification,
	type WindowsToastNotification,
	type ShelfItem,
	type ShelfPreview,
	type MediaInfo
} from "./components/CaelestiaTopPanel";

const SHELF_MAX_ITEMS = 10;
const WINDOWS_NOTIFICATION_HISTORY_KEY = "bloom-windows-notification-history";
const WINDOWS_NOTIFICATION_UNREAD_KEY = "bloom-windows-notification-unread";
const WINDOWS_NOTIFICATION_HISTORY_LIMIT = 100;

async function migrateLegacyNotchStorage(
	settings: Record<string, unknown>,
	windowLabel: string
): Promise<Record<string, unknown>> {
	if (windowLabel !== "main") return settings;
	const migrated = { ...settings };

	const copyIfMissing = async (settingKey: string, storageKey: string, jsonArray = false) => {
		if (migrated[settingKey] !== undefined && migrated[settingKey] !== null) return;
		let value: string | null;
		try {
			value = localStorage.getItem(storageKey);
		} catch {
			return;
		}
		if (value === null) return;
		if (jsonArray) {
			try {
				if (!Array.isArray(JSON.parse(value))) return;
			} catch {
				return;
			}
		}
		try {
			await invoke("save_setting", { key: settingKey, value });
			migrated[settingKey] = value;
		} catch (error) {
			console.warn(`Could not migrate legacy notch storage for ${settingKey}`, error);
		}
	};

	await copyIfMissing("bloom-notch-todos", "bloom-notch-todos", true);
	await copyIfMissing("bloom-shelf-persist", "bloom-shelf-persist");
	if (String(migrated["bloom-shelf-persist"] ?? "false") === "true") {
		await copyIfMissing("bloom-notch-shelf-items", "bloom-shelf-items", true);
	}
	return migrated;
}

function mergeWindowsNotifications(
	current: WindowsToastNotification[],
	incoming: WindowsToastNotification[]
): WindowsToastNotification[] {
	const byId = new Map(current.map((notification) => [notification.id, notification]));
	for (const notification of incoming) {
		byId.set(notification.id, { ...byId.get(notification.id), ...notification });
	}
	return Array.from(byId.values())
		.sort((left, right) => right.timestamp - left.timestamp)
		.slice(0, WINDOWS_NOTIFICATION_HISTORY_LIMIT);
}

function App() {
	useEffect(() => {
		return initTheme();
	}, []);

	const [time, setTime] = useState("");
	const [dateStr, setDateStr] = useState("");
	const [notchHoverExpand, setNotchHoverExpand] = useState(
		() => localStorage.getItem("bloom-notch-hover-expand") !== "false"
	);
	const [notchTriggerIndicator, setNotchTriggerIndicator] = useState(
		() => localStorage.getItem("bloom-notch-trigger-indicator") !== "false"
	);
	const [notchTriggerWidth, setNotchTriggerWidth] = useState<number>(() => {
		const val = localStorage.getItem("bloom-notch-trigger-indicator-width");
		return val !== null ? parseInt(val, 10) : 120;
	});
	const [notchTriggerHeight, setNotchTriggerHeight] = useState<number>(() => {
		const val = localStorage.getItem("bloom-notch-trigger-indicator-height");
		return val !== null ? parseInt(val, 10) : 3;
	});
	const [notchRememberTab, setNotchRememberTab] = useState(
		() => localStorage.getItem("bloom-notch-remember-tab") !== "false"
	);
	const [notchDefaultTab, setNotchDefaultTab] = useState<number>(() => {
		const val = localStorage.getItem("bloom-notch-default-tab");
		const parsed = val ? parseInt(val, 10) : 0;
		return isNaN(parsed) ? 0 : Math.min(parsed === 3 ? 2 : parsed, 2);
	});
	const [caelestiaTab, setCaelestiaTab] = useState<number>(() => {
		const remember = localStorage.getItem("bloom-notch-remember-tab") !== "false";
		if (remember) {
			const last = localStorage.getItem("bloom-notch-last-tab");
			const parsed = last ? parseInt(last, 10) : 0;
			return isNaN(parsed) ? 0 : Math.min(parsed === 3 ? 2 : parsed, 2);
		}
		const def = localStorage.getItem("bloom-notch-default-tab");
		const parsedDef = def ? parseInt(def, 10) : 0;
		return isNaN(parsedDef) ? 0 : Math.min(parsedDef === 3 ? 2 : parsedDef, 2);
	});

	const handleCaelestiaTabChange = useCallback(
		(tab: number) => {
			setCaelestiaTab(tab);
			if (notchRememberTab) {
				localStorage.setItem("bloom-notch-last-tab", String(tab));
			}
		},
		[notchRememberTab]
	);
	const [isHovered, setIsHovered] = useState(false);
	const [isPinned, setIsPinned] = useState(false);
	const [isContentActive, setIsContentActive] = useState(false);
	const isPinnedRef = useRef(isPinned);
	isPinnedRef.current = isPinned;
	const isContentActiveRef = useRef(isContentActive);
	isContentActiveRef.current = isContentActive;
	const isOpen = isPinned || isContentActive;
	const caelestiaTabRef = useRef(caelestiaTab);
	caelestiaTabRef.current = caelestiaTab;
	const selectedShelfIdsRef = useRef<Set<string>>(new Set());
	const [isReady, setIsReady] = useState(false);
	const [scale, setScale] = useState(() =>
		parseFloat(localStorage.getItem("bloom-scale") || "1.0")
	);
	const [timeFormat24h, setTimeFormat24h] = useState(
		() => localStorage.getItem("bloom-time-format-24h") === "true"
	);

	const [batteryLevel, setBatteryLevel] = useState(100);
	const [isCharging, setIsCharging] = useState(false);
	const [hasBattery, setHasBattery] = useState(true);
	const [lowBatteryThreshold, setLowBatteryThreshold] = useState(() =>
		parseInt(localStorage.getItem("bloom-low-battery-threshold") || "20")
	);
	const prevChargingRef = useRef<boolean | null>(null);
	const lowBatteryPulseShownRef = useRef<boolean>(false);

	const [eventPeek, setEventPeek] = useState(false);
	const eventPeekTimeoutRef = useRef<any>(null);
	const triggerEventPeek = useCallback((duration = 3000) => {
		setEventPeek(true);
		if (eventPeekTimeoutRef.current) clearTimeout(eventPeekTimeoutRef.current);
		eventPeekTimeoutRef.current = setTimeout(() => setEventPeek(false), duration);
	}, []);

	const [notchMode, setNotchMode] = useState(() => {
		const raw = localStorage.getItem("bloom-notch-mode") || "fixed";
		if (raw === "auto-hide") return "smart";
		return raw;
	});
	const [notchPosition, setNotchPosition] = useState<"top" | "bottom">(
		() => (localStorage.getItem("bloom-notch-position") === "bottom" ? "bottom" : "top")
	);
	const [notchShadowEnabled, setNotchShadowEnabled] = useState(
		() => localStorage.getItem("bloom-notch-shadow-enabled") !== "false"
	);
	const [notchShadowIntensity, setNotchShadowIntensity] = useState(() => {
		const val = localStorage.getItem("bloom-notch-shadow-intensity");
		return val !== null ? parseFloat(val) : 0.5;
	});
	const [notchShadowSpread, setNotchShadowSpread] = useState(() => {
		const val = localStorage.getItem("bloom-notch-shadow-spread");
		return val !== null ? parseInt(val, 10) : 0;
	});

	// Notification System for Caelestia Notch
	const [activeNotification, setActiveNotification] = useState<SystemNotification | null>(null);
	const activeNotifTimerRef = useRef<any>(null);
	const [windowsNotifications, setWindowsNotifications] = useState<WindowsToastNotification[]>(() => {
		try {
			const stored = localStorage.getItem(WINDOWS_NOTIFICATION_HISTORY_KEY);
			const parsed: unknown = stored ? JSON.parse(stored) : [];
			return Array.isArray(parsed) ? parsed as WindowsToastNotification[] : [];
		} catch {
			return [];
		}
	});
	const [unreadWindowsNotificationIds, setUnreadWindowsNotificationIds] = useState<string[]>(() => {
		try {
			const stored = localStorage.getItem(WINDOWS_NOTIFICATION_UNREAD_KEY);
			if (stored !== null) {
				const parsed: unknown = JSON.parse(stored);
				return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
			}
			return windowsNotifications.filter((notification) => notification.active).map((notification) => notification.id);
		} catch {
			return [];
		}
	});
	const [windowsNotificationAccess, setWindowsNotificationAccess] = useState("unknown");
	const [windowsNotificationBaselineLoaded, setWindowsNotificationBaselineLoaded] = useState(false);
	const toastQueueRef = useRef<SystemNotification[]>([]);
	const showingToastRef = useRef(false);
	const advanceToastRef = useRef<() => void>(() => {});
	const seenWindowsNotificationIdsRef = useRef(new Set(windowsNotifications.map((notification) => notification.id)));
	const dismissedNotificationIdsRef = useRef(new Set<string>());

	useEffect(() => {
		try {
			localStorage.setItem(WINDOWS_NOTIFICATION_HISTORY_KEY, JSON.stringify(windowsNotifications));
		} catch {
			// Keep the live notification UI usable if local storage is unavailable.
		}
	}, [windowsNotifications]);

	useEffect(() => {
		try {
			localStorage.setItem(WINDOWS_NOTIFICATION_UNREAD_KEY, JSON.stringify(unreadWindowsNotificationIds));
		} catch {
			// Keep unread state in memory if local storage is unavailable.
		}
	}, [unreadWindowsNotificationIds]);

	const showNextWindowsToast = useCallback(() => {
		const next = toastQueueRef.current.shift();
		if (!next) {
			showingToastRef.current = false;
			return;
		}
		showingToastRef.current = true;
		setActiveNotification(next);
		if (activeNotifTimerRef.current) clearTimeout(activeNotifTimerRef.current);
		activeNotifTimerRef.current = setTimeout(() => {
			setActiveNotification((current) => current?.id === next.id ? null : current);
			advanceToastRef.current();
		}, 4500);
	}, []);
	advanceToastRef.current = showNextWindowsToast;

	const addNotification = useCallback(
		(type: SystemNotification["type"], title: string, message: string) => {
			const notif: SystemNotification = {
				id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
				type,
				title,
				message,
				timestamp: Date.now()
			};
			toastQueueRef.current.push(notif);
			if (notchMode === "peek") triggerEventPeek(5000);
			if (!showingToastRef.current) advanceToastRef.current();
		},
		[notchMode, triggerEventPeek]
	);

	const requestWindowsNotificationAccess = useCallback(async () => {
		setWindowsNotificationAccess("requesting");
		try {
			const status = await invoke<string>("request_windows_notification_access");
			setWindowsNotificationAccess(status);
			if (status === "allowed") {
				const active = await invoke<WindowsToastNotification[]>("get_windows_notifications");
				active.forEach((notification) => seenWindowsNotificationIdsRef.current.add(notification.id));
				setWindowsNotifications((current) => mergeWindowsNotifications(current, active));
				setWindowsNotificationBaselineLoaded(true);
			}
		} catch {
			setWindowsNotificationAccess("unavailable");
		}
	}, []);

	const openWindowsNotificationCenter = useCallback(() => {
		setUnreadWindowsNotificationIds([]);
		invoke("open_notification_center").catch(() => {});
	}, []);

	const openWindowsNotificationApp = useCallback((appId: string) => {
		invoke("open_windows_notification_app", { appId }).catch(() => {});
	}, []);

	const dismissWindowsNotification = useCallback((id: string) => {
		const target = windowsNotifications.find((n) => n.id === id);
		if (target) {
			invoke("remove_windows_notification", { windowsId: target.windows_id }).catch(() => {});
		}
		dismissedNotificationIdsRef.current.add(id);
		setWindowsNotifications((current) =>
			current.map((notification) => (notification.id === id ? { ...notification, active: false } : notification))
		);
		setUnreadWindowsNotificationIds((current) => current.filter((notificationId) => notificationId !== id));
	}, [windowsNotifications]);

	const clearAllNotifications = useCallback(() => {
		invoke("clear_windows_notifications").catch(() => {});
		windowsNotifications.forEach((n) => dismissedNotificationIdsRef.current.add(n.id));
		setWindowsNotifications((current) => current.map((notification) => ({ ...notification, active: false })));
		setUnreadWindowsNotificationIds([]);
		setActiveNotification(null);
		if (activeNotifTimerRef.current) clearTimeout(activeNotifTimerRef.current);
	}, [windowsNotifications]);

	const receiveWindowsNotification = useCallback((notification: WindowsToastNotification) => {
		if (seenWindowsNotificationIdsRef.current.has(notification.id)) return;
		seenWindowsNotificationIdsRef.current.add(notification.id);
		setUnreadWindowsNotificationIds((current) => current.includes(notification.id) ? current : [...current, notification.id]);
		setWindowsNotifications((current) => mergeWindowsNotifications(current, [notification]));
		const title = (notification.title || "").trim() || notification.app_name || "Notification";
		const message = (notification.body || "").trim() || (notification.title ? notification.app_name : "New notification");
		toastQueueRef.current.push({
			id: notification.id,
			type: "toast",
			title,
			message,
			timestamp: notification.timestamp,
			appId: notification.app_id
		});
		triggerEventPeek(5000);
		if (!showingToastRef.current) advanceToastRef.current();
	}, [triggerEventPeek]);

	useEffect(() => {
		if (isReady && hasBattery && prevChargingRef.current !== null && prevChargingRef.current !== isCharging) {
			if (notchMode === "peek") triggerEventPeek(4000);

			if (isCharging) {
				addNotification("charging", "Power Connected", `Battery is charging (${batteryLevel}%)`);
			} else {
				addNotification("battery", "Power Disconnected", `Running on battery (${batteryLevel}%)`);
			}
		}
		prevChargingRef.current = isCharging;
	}, [isCharging, isReady, hasBattery, notchMode, triggerEventPeek, batteryLevel, addNotification]);

	useEffect(() => {
		// Trigger notification when dropping below threshold while discharging
		if (
			isReady &&
			hasBattery &&
			batteryLevel <= lowBatteryThreshold &&
			!isCharging &&
			!lowBatteryPulseShownRef.current
		) {
			if (notchMode === "peek") triggerEventPeek(5000);
			lowBatteryPulseShownRef.current = true;
			addNotification(
				"battery",
				"Low Battery Warning",
				`${batteryLevel}% remaining. Connect your charger.`
			);
		}

		// Reset the "shown" state if battery is charged or threshold is lowered
		if (isCharging || batteryLevel > lowBatteryThreshold) {
			lowBatteryPulseShownRef.current = false;
		}
	}, [batteryLevel, isCharging, hasBattery, lowBatteryThreshold, isReady, notchMode, triggerEventPeek, addNotification]);

	// Media state
	const [isPlaying, setIsPlaying] = useState(false);
	const [mediaInfo, setMediaInfo] = useState<MediaInfo>({
		title: "",
		artist: "",
		is_playing: false,
		has_media: false
	});
	const [albumArtUrl, setAlbumArtUrl] = useState<string | null>(null);
	const [volume, setVolume] = useState(0.5);
	const [isMuted, setIsMuted] = useState(false);
	// Sliders show 0 while muted, matching the overlay HUD.
	const displayVolume = isMuted ? 0 : volume;
	const [currentBrightness, setCurrentBrightness] = useState(50);

	// System metrics for status
	const [cpuUsage, setCpuUsage] = useState(0);
	const [ramUsage, setRamUsage] = useState(0);

	const [windowLabel, setWindowLabel] = useState<string>("");
	useEffect(() => {
		setWindowLabel(getCurrentWebviewWindow().label);
	}, []);

	// Update notifications
	useEffect(() => {
		if (windowLabel !== "main") return;

		let unlisten: (() => void) | undefined;
		let disposed = false;

		listen<UpdateCheckResult>("update-available", (event) => {
			if (!event.payload.available) return;
			if (notchMode === "peek") triggerEventPeek(6000);
			addNotification(
				"update",
				"Update Available",
				event.payload.version ? `Version ${event.payload.version} is ready` : "A new version of Bloom is available"
			);
		}).then((fn) => {
			if (disposed) fn();
			else unlisten = fn;
		});

		return () => {
			disposed = true;
			unlisten?.();
		};
	}, [windowLabel, notchMode, triggerEventPeek, addNotification]);

	useEffect(() => {
		if (windowLabel !== "main") return;

		let disposed = false;
		let unlistenAdded: (() => void) | undefined;
		let unlistenRemoved: (() => void) | undefined;
		const initializeNotifications = async () => {
			try {
				const stopAdded = await listen<WindowsToastNotification>("windows-notification-added", (event) => {
					dismissedNotificationIdsRef.current.delete(event.payload.id);
					receiveWindowsNotification(event.payload);
				});
				const stopRemoved = await listen<number>("windows-notification-removed", (event) => {
					setWindowsNotifications((current) => current.map((notification) =>
						notification.windows_id === event.payload ? { ...notification, active: false } : notification
					));
				});
				if (disposed) {
					stopAdded();
					stopRemoved();
					return;
				}
				unlistenAdded = stopAdded;
				unlistenRemoved = stopRemoved;
				const status = await invoke<string>("windows_notification_access_status");
				if (disposed) return;
				setWindowsNotificationAccess(status);
				if (status === "allowed") {
					const active = await invoke<WindowsToastNotification[]>("get_windows_notifications");
					if (disposed) return;
					const unread = active.filter((notification) => !seenWindowsNotificationIdsRef.current.has(notification.id)).map((notification) => notification.id);
					setUnreadWindowsNotificationIds((current) => Array.from(new Set([...current, ...unread])));
					active.forEach((notification) => seenWindowsNotificationIdsRef.current.add(notification.id));
					setWindowsNotifications((current) => mergeWindowsNotifications(current, active));
					setWindowsNotificationBaselineLoaded(true);
				} else if (status === "not_requested") {
					void requestWindowsNotificationAccess();
				}
			} catch {
				if (!disposed) setWindowsNotificationAccess("unavailable");
			}
		};
		void initializeNotifications();
		return () => {
			disposed = true;
			unlistenAdded?.();
			unlistenRemoved?.();
		};
	}, [windowLabel, receiveWindowsNotification]);

	useEffect(() => {
		if (windowLabel !== "main" || windowsNotificationAccess !== "allowed" || !windowsNotificationBaselineLoaded) {
			return;
		}

		let disposed = false;
		let pollInFlight = false;
		const syncActiveNotifications = async () => {
			if (pollInFlight || disposed) return;
			pollInFlight = true;
			try {
				const active = await invoke<WindowsToastNotification[]>("get_windows_notifications");
				if (disposed) return;
				const validActive = active.filter((notification) => !dismissedNotificationIdsRef.current.has(notification.id));
				const activeIds = new Set(validActive.map((notification) => notification.id));
				setWindowsNotifications((current) => mergeWindowsNotifications(
					current.map((notification) =>
						notification.active && !activeIds.has(notification.id)
							? { ...notification, active: false }
							: notification
					),
					validActive
				));
				validActive.forEach((notification) => {
					if (!seenWindowsNotificationIdsRef.current.has(notification.id)) {
						receiveWindowsNotification(notification);
					}
				});
			} catch {
				// Keep the event listener active if this snapshot fails temporarily.
			} finally {
				pollInFlight = false;
			}
		};

		// NotificationChanged is not consistently delivered for every app's toast.
		// Poll the active Action Center list as a fallback to the event path.
		const pollTimer = window.setInterval(() => void syncActiveNotifications(), 3000);
		return () => {
			disposed = true;
			window.clearInterval(pollTimer);
		};
	}, [windowLabel, windowsNotificationAccess, windowsNotificationBaselineLoaded, receiveWindowsNotification]);

	// Remote announcement shown via notification card
	const { announcement } = useAnnouncement();
	const announcementShownRef = useRef<string | null>(null);
	useEffect(() => {
		if (!announcement || announcementShownRef.current === announcement.id) return;
		announcementShownRef.current = announcement.id;
		if (notchMode === "peek") triggerEventPeek(6000);
		addNotification("system", announcement.title, announcement.body);
	}, [announcement, notchMode, triggerEventPeek, addNotification]);

	const [isVisible, setIsVisible] = useState(true);
	const [startupAnimating, setStartupAnimating] = useState(false);

	const [dockMode, setDockMode] = useState(() => {
		const raw = localStorage.getItem("bloom-dock-mode") || "smart";
		if (raw === "auto-hide") return "smart";
		return raw;
	});
	const [dockEnabled, setDockEnabled] = useState(
		() => localStorage.getItem("bloom-dock-enabled") !== "false"
	);
	const [isNotchHovered, setIsNotchHovered] = useState(false);

	const [isEdgeHovered, setIsEdgeHovered] = useState(false);
	const [isOverlapped, setIsOverlapped] = useState(false);
	const [interactionState, setInteractionState] = useState<"active" | "grace" | "none">("none");
	const [systemSettingsReady, setSystemSettingsReady] = useState(false);
	const [waitForStartupSplash, setWaitForStartupSplash] = useState(false);
	const initialSystemSyncDone = useRef(false);
	const splashDone = useRef(false);
	const systemSyncQueue = useRef<Promise<void>>(Promise.resolve());
	const appliedDock = useRef<{ enabled: boolean; mode: string } | null>(null);
	const appliedNotchMode = useRef<string | null>(null);

	const isAnyInteraction = isHovered || isNotchHovered || isEdgeHovered;
	const isHidden =
		!startupAnimating &&
		!isOpen &&
		!activeNotification &&
		((notchMode === "smart" && isOverlapped && interactionState === "none") ||
			(notchMode === "peek" && interactionState === "none" && !eventPeek));

	useEffect(() => {
		if (isAnyInteraction) {
			setInteractionState("active");
		} else if (interactionState !== "none") {
			setInteractionState("grace");
			const timer = setTimeout(() => setInteractionState("none"), 800);
			return () => clearTimeout(timer);
		}
	}, [isAnyInteraction]);

	useEffect(() => {
		if (windowLabel === "main") {
			invoke("set_notch_hovered", { hovered: isNotchHovered }).catch(() => {});
		}
	}, [isNotchHovered, windowLabel]);

	// Tell the backend whether the notch is actually on screen so a hidden
	// notch (smart/peek mode) stays click-through instead of swallowing clicks
	// in its footprint.
	useEffect(() => {
		if (windowLabel === "main") {
			invoke("set_notch_visible", { visible: isVisible && !isHidden }).catch(() => {});
		}
	}, [isVisible, isHidden, windowLabel]);

	useEffect(() => {
		const updateRect = () => {
			if (windowLabel === "main") {
				const isExpanded = isOpen || (isNotchHovered && notchHoverExpand);
				invoke("set_notch_open", { open: isOpen }).catch(() => {});
				if (isExpanded) {
					const panelWidth = 460;
					const panelHeight = 230;
					const x = Math.round(((window.innerWidth || 1920) - panelWidth) / 2);
					invoke("update_notch_rect", {
						rect: {
							x: Math.max(0, x),
							y: 0,
							width: panelWidth,
							height: panelHeight
						}
					}).catch(() => {});
				} else {
					const handleWidth = activeNotification ? 460 : Math.max(360, notchTriggerWidth);
					const handleHeight = activeNotification ? 54 : 36;
					const x = Math.round(((window.innerWidth || 1920) - handleWidth) / 2);
					invoke("update_notch_rect", {
						rect: {
							x: Math.max(0, x),
							y: 0,
							width: handleWidth,
							height: handleHeight
						}
					}).catch(() => {});
				}
			}
		};

		updateRect();
		window.addEventListener("resize", updateRect);

		return () => {
			window.removeEventListener("resize", updateRect);
		};
	}, [isOpen, windowLabel, activeNotification, isNotchHovered, notchHoverExpand, notchTriggerWidth]);

	useEffect(() => {
		if (!windowLabel) return;

		// Only animate the main top-bar
		if (windowLabel !== "main") {
			setIsReady(true);
			return;
		}

		const proceedWithStartup = () => {
			const checkVisibility = async () => {
				try {
					const win = getCurrentWebviewWindow();
					const visible = await win.isVisible();
					if (visible) {
						setStartupAnimating(true);
						setIsReady(true);
						// The window is shown here; WebView2 may only create its
						// render child now, so refresh the drop targets.
						invoke("setup_shelf_drop").catch(() => {});
						setTimeout(() => setStartupAnimating(false), 1500);
						return true;
					}
				} catch (e) {}
				return false;
			};

			const interval = setInterval(async () => {
				if (await checkVisibility()) clearInterval(interval);
			}, 100);

			checkVisibility();
			return interval;
		};

		const firstRun = localStorage.getItem("bloom-first-run") === null;
		const storedVersion = localStorage.getItem("bloom-app-version");

		const waitForSplash = () => {
			let started = false;
			let interval: any;
			const unlistenSplash = listen("splash-done", () => {
				if (started) return;
				started = true;
				interval = proceedWithStartup();
				unlistenSplash.then((fn) => fn());
			});
			const safetyTimer = setTimeout(() => {
				if (started) return;
				started = true;
				interval = proceedWithStartup();
				unlistenSplash.then((fn) => fn());
			}, 6000);
			return () => {
				clearTimeout(safetyTimer);
				if (interval) clearInterval(interval);
				unlistenSplash.then((fn) => fn());
			};
		};

		if (firstRun || storedVersion === null) {
			return waitForSplash();
		}

		let interval: any;
		getVersion()
			.then((currentVersion) => {
				if (storedVersion !== currentVersion) {
					waitForSplash();
				} else {
					interval = proceedWithStartup();
				}
			})
			.catch(() => {
				interval = proceedWithStartup();
			});
		return () => {
			if (interval) clearInterval(interval);
		};
	}, [windowLabel]);

	// Weather state
	const [settingsWeatherEnabled, setSettingsWeatherEnabled] = useState(
		() => localStorage.getItem("bloom-weather-enabled") !== "false"
	);
	const [shelfPersist, setShelfPersist] = useState(
		() => localStorage.getItem("bloom-shelf-persist") === "true"
	);

	const {
		temperature,
		weatherCondition,
		cityName,
		tempUnit
	} = useWeather(settingsWeatherEnabled);

	useEffect(() => {
		if (!windowLabel) return;
		let cancelled = false;

		invoke("load_settings")
			.then(async (settings: any) => {
				if (await reloadIfMirrorWasStale(settings)) return;
				if (cancelled) return;
				const resolvedSettings = await migrateLegacyNotchStorage(settings, windowLabel);
				if (cancelled) return;
				const getVal = (key: string, fallback: string | null = null) => {
					const val = resolvedSettings[key];
					if (val !== undefined && val !== null) return String(val);
					const local = localStorage.getItem(key);
					if (local !== null) return local;
					return fallback;
				};

				setSettingsWeatherEnabled(getVal("bloom-weather-enabled", "true") !== "false");
				setShelfPersist(getVal("bloom-shelf-persist", "false") === "true");
				setTimeFormat24h(getVal("bloom-time-format-24h") === "true");

				const thresholdStr = getVal("bloom-low-battery-threshold", "20");
				if (thresholdStr) setLowBatteryThreshold(parseInt(thresholdStr as string, 10));

				const nMode = getVal("bloom-notch-mode", "fixed");
				if (nMode) {
					const mapped = nMode === "auto-hide" ? "smart" : nMode;
					setNotchMode(mapped);
				}
				const nPosition = getVal("bloom-notch-position", "top");
				setNotchPosition(nPosition === "bottom" ? "bottom" : "top");

				const shadowEnabledVal = getVal("bloom-notch-shadow-enabled", "true");
				setNotchShadowEnabled(shadowEnabledVal !== "false");
				const shadowIntensityVal = getVal("bloom-notch-shadow-intensity", "0.5");
				if (shadowIntensityVal !== null) setNotchShadowIntensity(parseFloat(shadowIntensityVal as string) || 0.5);
				const shadowSpreadVal = getVal("bloom-notch-shadow-spread", "0");
				if (shadowSpreadVal !== null) setNotchShadowSpread(parseInt(shadowSpreadVal as string, 10) || 0);

				const hoverExpandVal = getVal("bloom-notch-hover-expand", "true");
				setNotchHoverExpand(hoverExpandVal !== "false");
				const triggerIndVal = getVal("bloom-notch-trigger-indicator", "true");
				setNotchTriggerIndicator(triggerIndVal !== "false");
				const triggerWidthVal = getVal("bloom-notch-trigger-indicator-width", "120");
				setNotchTriggerWidth(parseInt(triggerWidthVal as string, 10) || 120);
				const triggerHeightVal = getVal("bloom-notch-trigger-indicator-height", "3");
				setNotchTriggerHeight(parseInt(triggerHeightVal as string, 10) || 3);
				const rememberTabVal = getVal("bloom-notch-remember-tab", "true");
				setNotchRememberTab(rememberTabVal !== "false");
				const defaultTabVal = getVal("bloom-notch-default-tab", "0");
				setNotchDefaultTab(parseInt(defaultTabVal as string, 10) || 0);

				if (windowLabel === "main") {
					const firstRun = localStorage.getItem("bloom-first-run") === null;
					if (firstRun) {
						import("@tauri-apps/plugin-autostart").then(({ enable, isEnabled }) => {
							isEnabled().then((enabled) => {
								if (!enabled) enable().catch(() => {});
							});
						});
						localStorage.setItem("bloom-first-run", "done");
					}
					const rawDockMode = getVal("bloom-dock-mode", "smart") as string;
					const dockMode = rawDockMode === "auto-hide" ? "smart" : rawDockMode;
					setDockMode(dockMode);
					setDockEnabled(getVal("bloom-dock-enabled", "true") === "true");
					const storedVersion = localStorage.getItem("bloom-app-version");
					let waitForSplash = firstRun || storedVersion === null;
					if (!waitForSplash) {
						try {
							waitForSplash = storedVersion !== (await getVersion());
						} catch {
							// Version lookup is optional; continue startup without a splash.
						}
					}
					if (cancelled) return;
					setWaitForStartupSplash(waitForSplash);
					setSystemSettingsReady(true);
				}

				const scaleVal = getVal("bloom-scale");
				if (scaleVal !== null) setScale(parseFloat(scaleVal));
			})
			.catch((error) => {
				console.error(error);
				if (!cancelled && windowLabel === "main") setSystemSettingsReady(true);
			});
		return () => {
			cancelled = true;
		};
	}, [windowLabel]);

	useEffect(() => {
		// Disable context menu globally
		const preventContext = (e: MouseEvent) => e.preventDefault();
		document.addEventListener("contextmenu", preventContext);

		const unlistenVisibility = listen<boolean>("visibility-change", (event) => {
			setIsVisible(event.payload);
		});

		const unlistenNotchOverlap = listen<boolean>("notch-overlap", (event) => {
			setIsOverlapped(event.payload);
		});

		const unlistenNotchEdgeHover = listen<boolean>("notch-edge-hover", (event) => {
			setIsEdgeHovered(event.payload);
		});

		const handleOutsideClickOrBlur = () => {
			if (shelfSelfDragRef.current) return;
			setIsHovered(false);
			setIsNotchHovered(false);
			if (!isPinnedRef.current) {
				setIsContentActive(false);
				invoke("set_notch_open", { open: false }).catch(() => {});
			}
		};

		const unlistenNotchPointerLeft = listen("notch-pointer-left", () => {
			setIsHovered(false);
			if (!isPinnedRef.current && !isContentActiveRef.current) {
				setIsNotchHovered(false);
			}
		});

		const unlistenNotchClose = listen("notch-close", () => {
			handleOutsideClickOrBlur();
		});

		const unlistenNotchTriggerClick = listen("notch-trigger-click", () => {
			setIsContentActive(true);
			getCurrentWebviewWindow().setFocus().catch(() => {});
		});

		const handleGlobalKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				if (selectedShelfIdsRef.current.size > 0) {
					setSelectedShelfIds(new Set());
					return;
				}
				setIsPinned(false);
				setIsContentActive(false);
				invoke("set_notch_open", { open: false }).catch(() => {});
				return;
			}
			if (caelestiaTabRef.current === 4) {
				if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
					e.preventDefault();
					setSelectedShelfIds(new Set(shelfItemsRef.current.map((i) => i.id)));
					return;
				}
				if ((e.key === "Delete" || e.key === "Backspace") && selectedShelfIdsRef.current.size > 0) {
					e.preventDefault();
					setShelfItems((prev) => prev.filter((i) => !selectedShelfIdsRef.current.has(i.id)));
					setSelectedShelfIds(new Set());
					return;
				}
			}
		};
		window.addEventListener("keydown", handleGlobalKeyDown, true);

		window.addEventListener("blur", handleOutsideClickOrBlur);

		return () => {
			window.removeEventListener("keydown", handleGlobalKeyDown, true);
			window.removeEventListener("blur", handleOutsideClickOrBlur);
			unlistenVisibility.then((f) => f());
			unlistenNotchOverlap.then((f) => f());
			unlistenNotchEdgeHover.then((f) => f());
			unlistenNotchPointerLeft.then((f) => f());
			unlistenNotchClose.then((f) => f());
			unlistenNotchTriggerClick.then((f) => f());
			document.removeEventListener("contextmenu", preventContext);
		};
	}, [windowLabel]);

	// Settings sync — consolidated dispatch for all settings events
	useSettingsSync(
		{
			"bloom-weather-enabled": setSettingsWeatherEnabled,
			"bloom-shelf-persist": setShelfPersist,
			"bloom-scale": setScale,
			"bloom-low-battery-threshold": setLowBatteryThreshold,
			"bloom-dock-enabled": setDockEnabled,
			"bloom-dock-mode": setDockMode,
			"bloom-notch-mode": setNotchMode,
			"bloom-notch-position": (v) => setNotchPosition(v === "bottom" ? "bottom" : "top"),
			"bloom-notch-shadow-enabled": (val: any) => setNotchShadowEnabled(val !== "false" && val !== false),
			"bloom-notch-shadow-intensity": (val: any) => setNotchShadowIntensity(parseFloat(String(val)) || 0.5),
			"bloom-notch-shadow-spread": (val: any) => setNotchShadowSpread(parseInt(String(val), 10) || 0),
			"bloom-notch-hover-expand": setNotchHoverExpand,
			"bloom-notch-trigger-indicator": (val: any) => setNotchTriggerIndicator(val !== "false" && val !== false),
			"bloom-notch-trigger-indicator-width": (val: any) => setNotchTriggerWidth(parseInt(String(val), 10) || 120),
			"bloom-notch-trigger-indicator-height": (val: any) => setNotchTriggerHeight(parseInt(String(val), 10) || 3),
			"bloom-notch-remember-tab": setNotchRememberTab,
			"bloom-notch-default-tab": (v: unknown) =>
				setNotchDefaultTab(parseInt(String(v), 10) || 0),
			"bloom-time-format-24h": setTimeFormat24h
		},
		[windowLabel]
	);

	useEffect(() => {
		if (windowLabel !== "main" || !systemSettingsReady) return;

		let cancelled = false;
		let started = false;
		let attempts = 0;
		let startTimer: number | undefined;
		let splashTimer: number | undefined;
		let retryTimer: number | undefined;
		let settleTimer: number | undefined;
		let unlistenSplash: (() => void) | undefined;

		const reconcile = () => {
			systemSyncQueue.current = systemSyncQueue.current
				.catch(() => {})
				.then(async () => {
					if (cancelled) return;
					try {
						if (dockEnabled) {
							if (!appliedDock.current?.enabled) {
								await invoke("init_dock", { mode: dockMode });
								appliedDock.current = { enabled: true, mode: dockMode };
							} else if (appliedDock.current.mode !== dockMode) {
								await invoke("change_dock_mode", { mode: dockMode });
								appliedDock.current = { enabled: true, mode: dockMode };
							}
						} else if (appliedDock.current?.enabled !== false) {
							await invoke("toggle_dock", { enable: false });
							appliedDock.current = { enabled: false, mode: dockMode };
						}
						if (cancelled) return;
						if (appliedNotchMode.current !== notchMode) {
							await invoke("change_notch_mode", { mode: notchMode });
							appliedNotchMode.current = notchMode;
						}
						if (cancelled) return;
						await invoke("sync_appbar");
						if (cancelled) return;
						const wasInitialSync = !initialSystemSyncDone.current;
						initialSystemSyncDone.current = true;
						if (wasInitialSync) {
							settleTimer = window.setTimeout(() => {
								if (!cancelled) {
									systemSyncQueue.current = systemSyncQueue.current
										.catch(() => {})
										.then(() => invoke<void>("sync_appbar"))
										.catch((error) => console.error("AppBar settle failed", error));
								}
							}, 1000);
						}
					} catch (error) {
						console.error("Window reconciliation failed", error);
						if (!cancelled && attempts++ < 1) {
							retryTimer = window.setTimeout(reconcile, 1000);
						}
					}
				});
		};

		const start = () => {
			if (cancelled || started) return;
			started = true;
			splashDone.current = true;
			if (splashTimer !== undefined) window.clearTimeout(splashTimer);
			unlistenSplash?.();
			startTimer = window.setTimeout(reconcile, initialSystemSyncDone.current ? 0 : 400);
		};

		if (waitForStartupSplash && !splashDone.current && !initialSystemSyncDone.current) {
			void listen("splash-done", start)
				.then((unlisten) => {
					if (cancelled || started) unlisten();
					else unlistenSplash = unlisten;
				})
				.catch(() => start());
			splashTimer = window.setTimeout(start, 6000);
		} else {
			start();
		}

		return () => {
			cancelled = true;
			for (const timer of [startTimer, splashTimer, retryTimer, settleTimer]) {
				if (timer !== undefined) window.clearTimeout(timer);
			}
			unlistenSplash?.();
		};
	}, [windowLabel, systemSettingsReady, waitForStartupSplash, dockEnabled, dockMode, notchMode]);

	// Shelf: files and selected text stashed in the notch via drag-and-drop.
	const [shelfItems, setShelfItems] = useState<ShelfItem[]>(() => {
		if (localStorage.getItem("bloom-shelf-persist") !== "true") return [];
		try {
			const saved = localStorage.getItem("bloom-shelf-items");
			const parsed = saved ? JSON.parse(saved) : [];
			if (!Array.isArray(parsed)) return [];
			return parsed
				.filter((i): i is ShelfItem => {
					if (typeof i?.id !== "string" || typeof i?.name !== "string") return false;
					if (i.type === "text") return typeof i.text === "string";
					return typeof i.path === "string";
				})
				.map((i) => ({ ...i, type: i.type === "text" ? "text" : "file" }));
		} catch {
			return [];
		}
	});
	useEffect(() => {
		try {
			if (shelfPersist) {
				localStorage.setItem("bloom-shelf-items", JSON.stringify(shelfItems));
			} else {
				localStorage.removeItem("bloom-shelf-items");
			}
		} catch {
			/* storage full or unavailable — shelf just won't persist */
		}
	}, [shelfItems, shelfPersist]);

	// Multi-select for shelf items
	const [selectedShelfIds, setSelectedShelfIds] = useState<Set<string>>(new Set());
	selectedShelfIdsRef.current = selectedShelfIds;
	const lastSelectedShelfIdRef = useRef<string | null>(null);

	const toggleSelectShelfItem = (id: string) => {
		setSelectedShelfIds((prev) => {
			const next = new Set(prev);
			if (next.has(id)) {
				next.delete(id);
			} else {
				next.add(id);
			}
			return next;
		});
	};

	const handleSelectShelfItem = (id: string, isShift: boolean = false) => {
		if (isShift && lastSelectedShelfIdRef.current) {
			const lastIdx = shelfItems.findIndex((i) => i.id === lastSelectedShelfIdRef.current);
			const curIdx = shelfItems.findIndex((i) => i.id === id);
			if (lastIdx !== -1 && curIdx !== -1) {
				const start = Math.min(lastIdx, curIdx);
				const end = Math.max(lastIdx, curIdx);
				const rangeIds = shelfItems.slice(start, end + 1).map((i) => i.id);
				setSelectedShelfIds((prev) => {
					const next = new Set(prev);
					for (const rId of rangeIds) next.add(rId);
					return next;
				});
				lastSelectedShelfIdRef.current = id;
				return;
			}
		}
		lastSelectedShelfIdRef.current = id;
		toggleSelectShelfItem(id);
	};

	const selectAllShelfItems = () => {
		setSelectedShelfIds(new Set(shelfItems.map((i) => i.id)));
	};

	const clearShelfSelection = () => {
		setSelectedShelfIds(new Set());
	};

	const removeShelfItem = (id: string) => {
		const next = shelfItems.filter((i) => i.id !== id);
		setShelfItems(next);
		setSelectedShelfIds((prev) => {
			if (!prev.has(id)) return prev;
			const copy = new Set(prev);
			copy.delete(id);
			return copy;
		});
	};

	const removeSelectedShelfItems = () => {
		if (selectedShelfIds.size === 0) return;
		const next = shelfItems.filter((i) => !selectedShelfIds.has(i.id));
		setShelfItems(next);
		setSelectedShelfIds(new Set());
	};

	useEffect(() => {
		if (shelfItems.length === 0) {
			if (selectedShelfIds.size > 0) setSelectedShelfIds(new Set());
			return;
		}
		setSelectedShelfIds((prev) => {
			const currentIds = new Set(shelfItems.map((i) => i.id));
			let hasStale = false;
			for (const id of prev) {
				if (!currentIds.has(id)) {
					hasStale = true;
					break;
				}
			}
			if (!hasStale) return prev;
			const next = new Set<string>();
			for (const id of prev) {
				if (currentIds.has(id)) next.add(id);
			}
			return next;
		});
	}, [shelfItems]);

	const shelfPrunedRef = useRef(false);
	useEffect(() => {
		if (shelfPrunedRef.current) return;
		shelfPrunedRef.current = true;
		const filePaths = shelfItems
			.filter((i) => i.type === "file" && i.path)
			.map((i) => i.path as string);
		if (filePaths.length === 0) return;
		invoke<string[]>("shelf_prune", { paths: filePaths })
			.then((existing) => {
				const alive = new Set(existing);
				setShelfItems((prev) => {
					const kept = prev.filter(
						(i) => i.type !== "file" || (i.path !== undefined && alive.has(i.path))
					);
					return kept.length === prev.length ? prev : kept;
				});
			})
			.catch(() => {});
	}, []); // eslint-disable-line react-hooks/exhaustive-deps

	// Previews are generated lazily per path and cached.
	const [shelfThumbs, setShelfThumbs] = useState<Record<string, ShelfPreview>>({});
	const shelfThumbPending = useRef<Set<string>>(new Set());
	const shelfItemsRef = useRef<ShelfItem[]>(shelfItems);
	shelfItemsRef.current = shelfItems;

	useEffect(() => {
		for (const item of shelfItems) {
			if (item.type !== "file" || !item.path) continue;
			const path = item.path;
			if (shelfThumbs[path] !== undefined || shelfThumbPending.current.has(path)) continue;
			shelfThumbPending.current.add(path);
			const storeThumb = (preview: ShelfPreview) =>
				setShelfThumbs((prev) => {
					if (!shelfItemsRef.current.some((i) => i.path === path)) return prev;
					return { ...prev, [path]: preview };
				});
			invoke<ShelfPreview>("shelf_thumbnail", { path })
				.then(storeThumb)
				.catch(() => storeThumb({ thumb: null, text: null, folder: false }))
				.finally(() => shelfThumbPending.current.delete(path));
		}
	}, [shelfItems, shelfThumbs]);

	useEffect(() => {
		const current = new Set(shelfItems.filter((i) => i.path).map((i) => i.path as string));
		setShelfThumbs((prev) => {
			const keys = Object.keys(prev);
			if (keys.every((k) => current.has(k))) return prev;
			const next: Record<string, ShelfPreview> = {};
			for (const k of keys) {
				if (current.has(k)) next[k] = prev[k];
			}
			return next;
		});
	}, [shelfItems]);

	const [shelfDragIcon, setShelfDragIcon] = useState<string | null>(null);
	useEffect(() => {
		invoke<string | null>("shelf_drag_icon")
			.then(setShelfDragIcon)
			.catch(() => {});
	}, []);

	const shelfPointerRef = useRef<{ id: string; x: number; y: number; dragging: boolean } | null>(
		null
	);
	const shelfSelfDropAtRef = useRef(0);
	const shelfSelfDragRef = useRef(false);

	const handleShelfPointerDown = (e: React.PointerEvent<HTMLDivElement>, item: ShelfItem) => {
		if (e.button !== 0) return;
		if (item.type !== "file" || !item.path) return;
		if ((e.target as HTMLElement).closest(".shelf-tile-remove, .caelestia-shelf-remove-btn, .caelestia-shelf-select-btn, .shelf-tile-select")) return;
		e.stopPropagation();
		e.currentTarget.setPointerCapture(e.pointerId);
		shelfPointerRef.current = { id: item.id, x: e.clientX, y: e.clientY, dragging: false };
	};

	const handleShelfPointerMove = (e: React.PointerEvent<HTMLDivElement>, item: ShelfItem) => {
		const st = shelfPointerRef.current;
		if (!st || st.id !== item.id || st.dragging) return;
		if (Math.hypot(e.clientX - st.x, e.clientY - st.y) < 6) return;
		if (!item.path) return;
		const path = item.path;
		const icon = shelfThumbs[path]?.thumb ?? shelfDragIcon;
		if (!icon) return;
		st.dragging = true;
		shelfSelfDragRef.current = true;
		const dragStartedAt = Date.now();

		const isSelected = selectedShelfIds.has(item.id);
		let pathsToDrag: string[] = [];
		if (isSelected) {
			pathsToDrag = shelfItems
				.filter((i) => selectedShelfIds.has(i.id) && i.type === "file" && i.path)
				.map((i) => i.path as string);
		}
		if (pathsToDrag.length === 0) {
			pathsToDrag = [path];
		}

		startDrag({ item: pathsToDrag, icon })
			.catch((err) => console.error("[shelf] drag out failed:", pathsToDrag, err))
			.finally(() => {
				shelfSelfDragRef.current = false;
				const droppedOnSelf = shelfSelfDropAtRef.current >= dragStartedAt;
				if (!droppedOnSelf) {
					setIsHovered(false);
					setIsNotchHovered(false);
					invoke("set_notch_hovered", { hovered: false }).catch(() => {});
				}
			});
	};

	const addShelfItems = (paths: string[]) => {
		if (paths.length === 0) return;
		const prev = shelfItemsRef.current;
		const existing = new Set(prev.filter((i) => i.path).map((i) => i.path));
		const fresh: ShelfItem[] = [];
		for (const p of paths) {
			if (existing.has(p)) continue;
			existing.add(p);
			fresh.push({
				id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
				type: "file",
				name: p.split("\\").pop()?.split("/").pop() || p,
				path: p,
				timestamp: Date.now()
			});
		}
		if (fresh.length === 0) return;

		const room = Math.max(0, SHELF_MAX_ITEMS - prev.length);
		if (room === 0) {
			addNotification("system", "Shelf", `Shelf is full (${SHELF_MAX_ITEMS}) — remove an item first`);
			return;
		}
		if (fresh.length > room) {
			addNotification("system", "Shelf", `Shelf is full — added ${room} of ${fresh.length} items`);
		}
		const added = fresh.slice(0, room);
		setShelfItems([...added, ...prev]);
	};

	const addShelfText = (text: string) => {
		const prev = shelfItemsRef.current;
		if (prev.some((i) => i.type === "text" && i.text === text)) return;
		if (prev.length >= SHELF_MAX_ITEMS) {
			addNotification("system", "Shelf", `Shelf is full (${SHELF_MAX_ITEMS}) — remove an item first`);
			return;
		}
		const item: ShelfItem = {
			id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
			type: "text",
			name: text.trim().replace(/\s+/g, " ").slice(0, 48),
			text,
			timestamp: Date.now()
		};
		setShelfItems([item, ...prev]);
	};

	const openShelfItem = (item: ShelfItem) => {
		if (item.type === "text") {
			if (!item.text) return;
			writeText(item.text)
				.then(() => addNotification("system", "Shelf", "Copied to clipboard"))
				.catch((e) => console.error("[shelf] copy failed:", e));
			return;
		}
		if (item.path) {
			const path = item.path;
			invoke("shelf_open", { path }).catch(async (e) => {
				console.error("[shelf] open failed:", path, e);
				const alive = await invoke<string[]>("shelf_prune", { paths: [path] }).catch(() => null);
				if (alive && alive.length === 0) {
					addNotification("system", "Shelf", "File no longer exists — removed from shelf");
					removeShelfItem(item.id);
				} else {
					addNotification("system", "Shelf", "Couldn't open the file");
				}
			});
		}
	};

	// Shelf drag-and-drop plumbing
	const [isDragHovering, setIsDragHovering] = useState(false);
	useEffect(() => {
		let unlisteners: (() => void)[] = [];
		let cancelled = false;

		const enter = (event: { payload: { paths?: string[]; text?: string } }) => {
			if (shelfSelfDragRef.current) return;
			console.info("[shelf] drag-enter:", event.payload.paths ?? event.payload.text);
			setIsDragHovering(true);
			setIsContentActive(true);
			handleCaelestiaTabChange(4);
		};
		const leave = () => {
			setIsDragHovering(false);
		};
		const drop = (event: { payload: { paths?: string[]; text?: string } }) => {
			setIsDragHovering(false);
			shelfSelfDropAtRef.current = Date.now();
			const paths = event.payload.paths ?? [];
			const text = event.payload.text;
			console.info("[shelf] drop:", paths.length > 0 ? paths : text);
			if (paths.length === 0 && !text) return;
			if (paths.length > 0) addShelfItems(paths);
			if (text) addShelfText(text);
			setIsContentActive(true);
			handleCaelestiaTabChange(4);
		};

		Promise.all([
			listen<{ paths?: string[]; text?: string }>("shelf-drag-enter", enter),
			listen("shelf-drag-leave", leave),
			listen<{ paths?: string[]; text?: string }>("shelf-drag-drop", drop)
		])
			.then((fns) => {
				if (cancelled) {
					fns.forEach((fn) => fn());
				} else {
					unlisteners = fns;
				}
			})
			.catch((e) => console.error("[shelf] drag-drop listener failed:", e));

		invoke("setup_shelf_drop").catch((e) => console.error("[shelf] drop target setup failed:", e));

		return () => {
			cancelled = true;
			unlisteners.forEach((fn) => fn());
		};
	}, []); // eslint-disable-line react-hooks/exhaustive-deps

	// Update time and date
	useEffect(() => {
		const updateTime = () => {
			const now = new Date();
			setTime(
				now.toLocaleTimeString([], {
					hour: "2-digit",
					minute: "2-digit",
					hour12: !timeFormat24h
				})
			);
			setDateStr(
				now.toLocaleDateString([], {
					weekday: "short",
					day: "numeric",
					month: "short"
				})
			);
		};

		updateTime();
		const interval = setInterval(updateTime, 1000);

		return () => {
			clearInterval(interval);
		};
	}, [timeFormat24h]);

	// Power & Battery Status (Native Win32 + fallback)
	useEffect(() => {
		if (windowLabel !== "main") return;

		let disposed = false;
		let unlisten: (() => void) | undefined;

		const applyPowerStatus = (status: {
			is_charging: boolean;
			has_battery: boolean;
			battery_level: number;
			ac_status: number;
		}) => {
			if (disposed) return;
			setHasBattery(status.has_battery);
			setBatteryLevel(status.battery_level);
			setIsCharging(status.is_charging);
		};

		invoke<{
			is_charging: boolean;
			has_battery: boolean;
			battery_level: number;
			ac_status: number;
		}>("get_system_power_status")
			.then(applyPowerStatus)
			.catch(() => {});

		listen<{
			is_charging: boolean;
			has_battery: boolean;
			battery_level: number;
			ac_status: number;
		}>("power-status-changed", (event) => {
			applyPowerStatus(event.payload);
		}).then((fn) => {
			if (disposed) fn();
			else unlisten = fn;
		});

		if ("getBattery" in navigator) {
			(navigator as any).getBattery().then((b: any) => {
				if (disposed) return;
				const update = () => {
					setBatteryLevel(Math.round(b.level * 100));
					setIsCharging(b.charging);
				};
				b.addEventListener("levelchange", update);
				b.addEventListener("chargingchange", update);
			}).catch(() => {});
		}

		return () => {
			disposed = true;
			unlisten?.();
		};
	}, [windowLabel]);

	// Wi-Fi Connection Monitoring
	const prevWifiConnectedRef = useRef<boolean | null>(null);
	const prevWifiSsidRef = useRef<string | null>(null);

	const checkWifiStatus = useCallback(async () => {
		try {
			const status = await invoke<{
				enabled: boolean;
				connected: boolean;
				ssid?: string;
			}>("get_wifi_status");

			if (prevWifiConnectedRef.current !== null) {
				const wasConnected = prevWifiConnectedRef.current;
				const prevSsid = prevWifiSsidRef.current;
				if (!wasConnected && status.connected) {
					addNotification(
						"wifi",
						"Wi-Fi Connected",
						status.ssid ? `Connected to ${status.ssid}` : "Connected to network"
					);
				} else if (wasConnected && !status.connected) {
					addNotification("wifi", "Wi-Fi Disconnected", "Network connection lost");
				} else if (status.connected && status.ssid && prevSsid && status.ssid !== prevSsid) {
					addNotification("wifi", "Wi-Fi Network Changed", `Connected to ${status.ssid}`);
				}
			}
			prevWifiConnectedRef.current = status.connected;
			prevWifiSsidRef.current = status.ssid ?? null;
		} catch {
			// Wi-Fi not supported or query error
		}
	}, [addNotification]);

	useEffect(() => {
		if (windowLabel !== "main") return;

		void checkWifiStatus();
		let unlisten: (() => void) | undefined;
		let disposed = false;

		listen("wifi-changed", () => void checkWifiStatus()).then((fn) => {
			if (disposed) fn();
			else unlisten = fn;
		});

		const interval = setInterval(checkWifiStatus, 5000);

		return () => {
			disposed = true;
			clearInterval(interval);
			unlisten?.();
		};
	}, [windowLabel, checkWifiStatus]);

	// Bluetooth Connection Monitoring
	const prevBtConnectedNamesRef = useRef<string[] | null>(null);

	const checkBluetoothStatus = useCallback(async () => {
		try {
			const enabled = await invoke<boolean>("get_bluetooth_state");
			if (!enabled) {
				if (prevBtConnectedNamesRef.current && prevBtConnectedNamesRef.current.length > 0) {
					prevBtConnectedNamesRef.current.forEach((name) => {
						addNotification("bluetooth", "Bluetooth Disconnected", `${name} disconnected`);
					});
				}
				prevBtConnectedNamesRef.current = [];
				return;
			}
			const devices = await invoke<{ name: string; connected: boolean }[]>("bluetooth_list_devices");
			const connectedNames = devices.filter((d) => d.connected).map((d) => d.name);

			if (prevBtConnectedNamesRef.current !== null) {
				const prev = prevBtConnectedNamesRef.current;
				const newlyConnected = connectedNames.filter((name) => !prev.includes(name));
				newlyConnected.forEach((name) => {
					addNotification("bluetooth", "Bluetooth Connected", `${name} connected`);
				});
				const newlyDisconnected = prev.filter((name) => !connectedNames.includes(name));
				newlyDisconnected.forEach((name) => {
					addNotification("bluetooth", "Bluetooth Disconnected", `${name} disconnected`);
				});
			}
			prevBtConnectedNamesRef.current = connectedNames;
		} catch {
			// Bluetooth not supported or disabled
		}
	}, [addNotification]);

	useEffect(() => {
		if (windowLabel !== "main") return;

		void checkBluetoothStatus();
		let unlisten: (() => void) | undefined;
		let disposed = false;

		listen("bluetooth-changed", () => void checkBluetoothStatus()).then((fn) => {
			if (disposed) fn();
			else unlisten = fn;
		});

		const interval = setInterval(checkBluetoothStatus, 5000);

		return () => {
			disposed = true;
			clearInterval(interval);
			unlisten?.();
		};
	}, [windowLabel, checkBluetoothStatus]);

	// USB / External Device Monitoring
	useEffect(() => {
		if (windowLabel !== "main") return;

		let unlisten: (() => void) | undefined;
		let disposed = false;

		listen<{ action: "connected" | "disconnected"; name: string; kind: string }>(
			"system-device-changed",
			(event) => {
				const { action, name } = event.payload;
				if (action === "connected") {
					addNotification("usb", "Device Connected", name);
				} else {
					addNotification("usb", "Device Disconnected", name);
				}
			}
		).then((fn) => {
			if (disposed) fn();
			else unlisten = fn;
		});

		return () => {
			disposed = true;
			unlisten?.();
		};
	}, [windowLabel, addNotification]);

	// Listen for Volume Changes
	useEffect(() => {
		const unlisten = listen<{ volume: number; is_muted: boolean }>("volume-change", (event) => {
			setVolume(event.payload.volume);
			setIsMuted(event.payload.is_muted);
		});
		return () => {
			unlisten.then((fn) => fn());
		};
	}, []);

	// Load volume/brightness state on mount
	useEffect(() => {
		invoke<{ volume: number; is_muted: boolean }>("get_volume_state")
			.then((state) => {
				setVolume(state.volume);
				setIsMuted(state.is_muted);
			})
			.catch(() => {});
		invoke<number>("get_brightness")
			.then(setCurrentBrightness)
			.catch(() => {});
	}, []);

	// Poll system metrics for status only when notch is open
	useEffect(() => {
		if (!isOpen) return;
		const fetchMetrics = () => {
			invoke<number>("get_cpu_usage")
				.then(setCpuUsage)
				.catch((e) => console.warn("CPU:", e));
			invoke<number>("get_ram_usage")
				.then(setRamUsage)
				.catch((e) => console.warn("RAM:", e));
		};
		fetchMetrics();
		const interval = setInterval(fetchMetrics, 3000);
		return () => clearInterval(interval);
	}, [isOpen]);

	// Listen for brightness changes
	useEffect(() => {
		const unlisten = listen<{ brightness: number }>("brightness-change", (event) => {
			setCurrentBrightness(event.payload.brightness);
		});
		return () => {
			unlisten.then((fn) => fn());
		};
	}, []);

	// Native Windows Media Controls
	useEffect(() => {
		const unlisten = listen<MediaInfo>("media-update", (event) => {
			const info = event.payload;
			if (!info) return;

			setMediaInfo((prev) => {
				const prevArt = prev.artwork?.[0];
				const nextArt = info.artwork?.[0];
				const artChanged = prevArt !== nextArt;

				const sourcesChanged =
					(prev.available_sources?.length || 0) !== (info.available_sources?.length || 0) ||
					(prev.available_sources || []).some((s, i) => {
						const next = info.available_sources?.[i];
						return (
							!next ||
							s.id !== next.id ||
							s.is_playing !== next.is_playing ||
							s.is_selected !== next.is_selected
						);
					});

				if (
					prev.title === info.title &&
					prev.artist === info.artist &&
					prev.is_playing === info.is_playing &&
					prev.has_media === info.has_media &&
					prev.source_id === info.source_id &&
					!artChanged &&
					!sourcesChanged
				) {
					return prev;
				}

				setIsPlaying(info.is_playing ?? false);

				if (info.artwork && info.artwork.length > 0) {
					setAlbumArtUrl(info.artwork[0]);
				} else {
					setAlbumArtUrl(null);
				}

				return info;
			});
		});

		return () => {
			unlisten.then((fn) => fn());
		};
	}, []);

	// Media controls via Tauri commands
	const togglePlayPause = useCallback(async () => {
		try {
			await invoke("media_play_pause");
			setIsPlaying((prev) => !prev);
		} catch (e) {
			console.error("Failed to toggle play/pause:", e);
		}
	}, []);

	const skipNext = useCallback(async () => {
		try {
			await invoke("media_next");
		} catch (e) {
			console.error("Failed to skip next:", e);
		}
	}, []);

	const skipPrevious = useCallback(async () => {
		try {
			await invoke("media_previous");
		} catch (e) {
			console.error("Failed to skip previous:", e);
		}
	}, []);

	const sendVolume = useTrailingThrottle((newVol: number) => {
		invoke("set_volume", { volume: newVol }).catch(() => {});
	}, 50);

	const handleVolumeChange = useCallback(
		(newVol: number) => {
			setVolume(newVol);
			setIsMuted(newVol === 0);
			sendVolume(newVol);
		},
		[sendVolume]
	);

	const sendBrightness = useTrailingThrottle((newVal: number) => {
		invoke("set_brightness", { brightness: newVal }).catch(() => {});
	}, 50);

	const handleBrightnessChange = useCallback(
		(newVal: number) => {
			setCurrentBrightness(newVal);
			sendBrightness(newVal);
		},
		[sendBrightness]
	);


	return (
		<div className="screen" style={{ overflow: "hidden", zoom: scale }}>
			<CaelestiaTopPanel
				position={notchPosition}
				isOpen={isOpen}
				isPinned={isPinned}
				onToggle={() =>
					setIsPinned((prev) => {
						const next = !prev;
						if (next) {
							getCurrentWebviewWindow().setFocus().catch(() => {});
							if (!notchRememberTab && !isContentActive) {
								setCaelestiaTab(notchDefaultTab);
							}
						}
						return next;
					})
				}
				onTogglePin={() =>
					setIsPinned((prev) => {
						const next = !prev;
						if (next) {
							getCurrentWebviewWindow().setFocus().catch(() => {});
							if (!notchRememberTab && !isContentActive) {
								setCaelestiaTab(notchDefaultTab);
							}
						}
						return next;
					})
				}
				onContentInteract={() => {
					if (!isPinned && !isContentActive) {
						if (!notchRememberTab) {
							setCaelestiaTab(notchDefaultTab);
						}
					}
					setIsContentActive(true);
					getCurrentWebviewWindow().setFocus().catch(() => {});
				}}
				onClose={() => {
					setIsPinned(false);
					setIsContentActive(false);
					invoke("set_notch_open", { open: false }).catch(() => {});
				}}
				activeTab={caelestiaTab}
				onTabChange={handleCaelestiaTabChange}
				time={time}
				dateStr={dateStr}
				mediaInfo={mediaInfo}
				isPlaying={isPlaying}
				albumArtUrl={albumArtUrl}
				onTogglePlay={togglePlayPause}
				onSkipNext={skipNext}
				onSkipPrevious={skipPrevious}
				weather={{
					temperature,
					weatherCondition,
					cityName,
					tempUnit
				}}
				cpuUsage={cpuUsage}
				ramUsage={ramUsage}
				batteryLevel={batteryLevel}
				isCharging={isCharging}
				hasBattery={hasBattery}
				lowBatteryThreshold={lowBatteryThreshold}
				onHoverChange={setIsNotchHovered}
				shelfItems={shelfItems}
				shelfThumbs={shelfThumbs}
				selectedShelfIds={selectedShelfIds}
				onSelectShelfItem={handleSelectShelfItem}
				onSelectAllShelfItems={selectAllShelfItems}
				onClearShelfSelection={clearShelfSelection}
				onRemoveSelectedShelfItems={removeSelectedShelfItems}
				onOpenShelfItem={openShelfItem}
				onRemoveShelfItem={removeShelfItem}
				onClearShelf={() => {
					setShelfItems([]);
					setSelectedShelfIds(new Set());
				}}
				onPointerDownShelf={handleShelfPointerDown}
				onPointerMoveShelf={handleShelfPointerMove}
				isDragHovering={isDragHovering}
				activeNotification={activeNotification}
				unreadNotificationCount={unreadWindowsNotificationIds.filter((id) => windowsNotifications.some((notification) => notification.id === id && notification.active)).length}
				windowsNotificationAccess={windowsNotificationAccess}
				onRequestWindowsNotificationAccess={requestWindowsNotificationAccess}
				onOpenWindowsNotificationCenter={openWindowsNotificationCenter}
				onOpenWindowsNotificationApp={openWindowsNotificationApp}
				windowsNotifications={windowsNotifications}
				onDismissWindowsNotification={dismissWindowsNotification}
				onClearAllNotifications={clearAllNotifications}
				onDismissActiveNotification={() => {
					setActiveNotification(null);
					if (activeNotifTimerRef.current) clearTimeout(activeNotifTimerRef.current);
					advanceToastRef.current();
				}}
				isHidden={isHidden}
				shadowEnabled={notchShadowEnabled}
				shadowIntensity={notchShadowIntensity}
				shadowSpread={notchShadowSpread}
				volume={displayVolume}
				onVolumeChange={handleVolumeChange}
				brightness={currentBrightness}
				onBrightnessChange={handleBrightnessChange}
				isHovered={isNotchHovered}
				hoverExpandEnabled={notchHoverExpand}
				triggerIndicatorEnabled={notchTriggerIndicator}
				triggerIndicatorWidth={notchTriggerWidth}
				triggerIndicatorHeight={notchTriggerHeight}
				isEdgeHovered={isEdgeHovered}
			/>
		</div>
	);
}

export default App;
