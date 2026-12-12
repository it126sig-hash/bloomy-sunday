import { useState, useMemo, useEffect, useRef, useLayoutEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { invoke } from "@tauri-apps/api/core";
import {
	Disc,
	Bell,
	Sun,
	SkipBack,
	Play,
	Pause,
	SkipForward,
	X,
	ChevronDown,
	ChevronRight,
	Inbox,
	Wifi,
	WifiOff,
	Bluetooth,
	BluetoothOff,
	BatteryCharging,
	BatteryWarning,
	Sparkles,
	Volume2,
	VolumeX,
	Usb,
	Calendar,
	Layers,
	Sliders,
	Pin,
	PinOff,
	Check
} from "lucide-react";
import { ShelfTypeIcon } from "./ShelfTypeIcon";
import { WifiPanel } from "./WifiPanel";
import { BluetoothPanel } from "./BluetoothPanel";
import { NotchCalendar } from "./NotchCalendar";
import "./CaelestiaTopPanel.css";

export interface SystemNotification {
	id: string;
	type: "wifi" | "bluetooth" | "battery" | "charging" | "update" | "system" | "toast" | "usb";
	title: string;
	message: string;
	timestamp: number;
	appId?: string;
}

export interface WindowsToastNotification {
	id: string;
	windows_id: number;
	app_id: string;
	app_name: string;
	title: string;
	body: string;
	timestamp: number;
	active: boolean;
}

export interface ShelfItem {
	id: string;
	type: "file" | "text";
	name: string;
	path?: string;
	text?: string;
	timestamp: number;
}

export interface ShelfPreview {
	thumb: string | null;
	text: string | null;
	folder: boolean;
}

export interface MediaSessionItem {
	id: string;
	app_id: string;
	app_name: string;
	title: string;
	artist: string;
	is_playing: boolean;
	is_selected: boolean;
}

export interface MediaInfo {
	title?: string;
	artist?: string;
	album?: string;
	is_playing?: boolean;
	has_media?: boolean;
	source_id?: string;
	source_name?: string;
	available_sources?: MediaSessionItem[];
	artwork?: string[];
	position_ms?: number;
	duration_ms?: number;
	seek_enabled?: boolean;
	position_updated_at?: number;
}

export interface CaelestiaTopPanelProps {
	position: "top" | "bottom";
	isOpen: boolean;
	isPinned?: boolean;
	onToggle?: () => void;
	onTogglePin?: () => void;
	onContentInteract?: () => void;
	onClose: () => void;
	activeTab: number;
	onTabChange: (tab: number) => void;
	time: string;
	dateStr?: string;
	mediaInfo: MediaInfo;
	isPlaying: boolean;
	albumArtUrl: string | null;
	onTogglePlay: () => void;
	onSkipNext: () => void;
	onSkipPrevious: () => void;
	weather: {
		temperature: number | null;
		weatherCondition: string;
		cityName?: string;
		tempUnit?: string;
	};
	cpuUsage: number;
	ramUsage: number;
	batteryLevel: number;
	isCharging?: boolean;
	hasBattery?: boolean;
	lowBatteryThreshold?: number;
	onHoverChange?: (hovered: boolean) => void;
	shelfItems?: ShelfItem[];
	shelfThumbs?: Record<string, ShelfPreview>;
	selectedShelfIds?: Set<string>;
	onSelectShelfItem?: (id: string, isShift?: boolean) => void;
	onSelectAllShelfItems?: () => void;
	onClearShelfSelection?: () => void;
	onRemoveSelectedShelfItems?: () => void;
	onOpenShelfItem?: (item: ShelfItem) => void;
	onRemoveShelfItem?: (id: string) => void;
	onClearShelf?: () => void;
	onPointerDownShelf?: (e: React.PointerEvent<HTMLDivElement>, item: ShelfItem) => void;
	onPointerMoveShelf?: (e: React.PointerEvent<HTMLDivElement>, item: ShelfItem) => void;
	isDragHovering?: boolean;
	activeNotification?: SystemNotification | null;
	onDismissActiveNotification?: () => void;
	unreadNotificationCount?: number;
	windowsNotificationAccess?: string;
	onRequestWindowsNotificationAccess?: () => void;
	onOpenWindowsNotificationCenter?: () => void;
	onOpenWindowsNotificationApp?: (appId: string) => void;
	windowsNotifications?: WindowsToastNotification[];
	onDismissWindowsNotification?: (id: string) => void;
	onClearAllNotifications?: () => void;
	isHidden?: boolean;
	shadowEnabled?: boolean;
	shadowIntensity?: number;
	shadowSpread?: number;
	volume?: number;
	onVolumeChange?: (volume: number) => void;
	brightness?: number;
	onBrightnessChange?: (brightness: number) => void;
	isHovered?: boolean;
	hoverExpandEnabled?: boolean;
	triggerIndicatorEnabled?: boolean;
	triggerIndicatorWidth?: number;
	triggerIndicatorHeight?: number;
	isEdgeHovered?: boolean;
}

export const NOTCH_TABS = [
	{ id: 0, key: "notifications", label: "Notifications" },
	{ id: 1, key: "control", label: "Control" },
	{ id: 2, key: "media", label: "Media" },
	{ id: 3, key: "calendar", label: "Calendar" },
	{ id: 4, key: "shelf", label: "Shelf" }
] as const;

function formatNotifTime(timestamp: number): string {
	if (!timestamp) return "";
	const diff = Math.max(0, Date.now() - timestamp);
	const mins = Math.floor(diff / 60000);
	if (mins < 1) return "Just now";
	if (mins < 60) return `${mins}m ago`;
	const hours = Math.floor(mins / 60);
	if (hours < 24) return `${hours}h ago`;
	return new Date(timestamp).toLocaleDateString([], { month: "short", day: "numeric" });
}

export function CaelestiaTopPanel({
	position,
	isOpen,
	isPinned = false,
	onToggle,
	onTogglePin = onToggle,
	onContentInteract,
	onClose,
	activeTab,
	onTabChange,
	time,
	dateStr,
	mediaInfo,
	isPlaying,
	albumArtUrl,
	onTogglePlay,
	onSkipNext,
	onSkipPrevious,
	weather,
	cpuUsage,
	ramUsage,
	batteryLevel,
	isCharging = false,
	hasBattery = true,
	lowBatteryThreshold = 20,
	onHoverChange,
	shelfItems = [],
	shelfThumbs = {},
	selectedShelfIds = new Set(),
	onSelectShelfItem,
	onSelectAllShelfItems,
	onClearShelfSelection,
	onRemoveSelectedShelfItems,
	onOpenShelfItem,
	onRemoveShelfItem,
	onClearShelf,
	onPointerDownShelf,
	onPointerMoveShelf,
	isDragHovering = false,
	activeNotification = null,
	onDismissActiveNotification,
	unreadNotificationCount = 0,
	windowsNotificationAccess = "unknown",
	onRequestWindowsNotificationAccess,
	onOpenWindowsNotificationCenter,
	onOpenWindowsNotificationApp,
	windowsNotifications = [],
	onDismissWindowsNotification,
	onClearAllNotifications,
	isHidden = false,
	shadowEnabled = true,
	shadowIntensity = 0.5,
	shadowSpread = 0,
	volume = 0.5,
	onVolumeChange,
	brightness = 50,
	onBrightnessChange,
	isHovered,
	hoverExpandEnabled = true,
	triggerIndicatorEnabled = true,
	triggerIndicatorWidth = 120,
	triggerIndicatorHeight = 3,
	isEdgeHovered = false
}: CaelestiaTopPanelProps) {
	const [isHandleHovered, setIsHandleHovered] = useState(false);
	const [isClearingNotifications, setIsClearingNotifications] = useState(false);
	const hoverTimeoutRef = useRef<any>(null);

	// Notch expands on hover OR when clicked (pinned via isPinned or active via isOpen)
	const isHoverExpanded = Boolean(isOpen || isPinned || (hoverExpandEnabled && isHandleHovered));

	// Low battery state for red notch outline
	const isLowBattery = Boolean(hasBattery && !isCharging && batteryLevel <= lowBatteryThreshold);

	// Wi-Fi & Bluetooth state for Control Tab
	const [controlSubView, setControlSubView] = useState<"wifi" | "bluetooth" | null>(null);
	const [wifiStatus, setWifiStatus] = useState<{
		enabled: boolean;
		connected: boolean;
		ssid?: string;
		signal?: number;
		ip?: string;
		vpn?: string;
	}>({ enabled: true, connected: false });
	const [btEnabled, setBtEnabled] = useState<boolean>(true);
	const [btConnectedName, setBtConnectedName] = useState<string | null>(null);

	useEffect(() => {
		if (activeTab !== 1) {
			setControlSubView(null);
		}
	}, [activeTab]);

	const fetchWifi = useCallback(async () => {
		try {
			const status = await invoke<{
				enabled: boolean;
				connected: boolean;
				ssid?: string;
				signal?: number;
				ip?: string;
				vpn?: string;
			}>("get_wifi_status");
			setWifiStatus(status);
		} catch {}
	}, []);

	const fetchBluetooth = useCallback(async () => {
		try {
			const enabled = await invoke<boolean>("get_bluetooth_state");
			setBtEnabled(enabled);
			if (enabled) {
				const devices = await invoke<Array<{ name: string; connected: boolean }>>("bluetooth_list_devices");
				const connected = devices.find((d) => d.connected);
				setBtConnectedName(connected?.name || null);
			} else {
				setBtConnectedName(null);
			}
		} catch {}
	}, []);

	useEffect(() => {
		if (!isHoverExpanded || activeTab !== 1) return;
		void fetchWifi();
		void fetchBluetooth();
		let unlistenWifi: (() => void) | null = null;
		let unlistenBt: (() => void) | null = null;
		import("@tauri-apps/api/event").then(({ listen }) => {
			listen("wifi-changed", () => void fetchWifi()).then((fn) => {
				unlistenWifi = fn;
			});
			listen("bluetooth-changed", () => void fetchBluetooth()).then((fn) => {
				unlistenBt = fn;
			});
		});
		return () => {
			unlistenWifi?.();
			unlistenBt?.();
		};
	}, [isHoverExpanded, activeTab, fetchWifi, fetchBluetooth]);

	const handleToggleWifi = async (e: React.MouseEvent) => {
		e.stopPropagation();
		try {
			const next = !wifiStatus.enabled;
			await invoke("set_wifi_state", { enabled: next });
			setWifiStatus((prev) => ({ ...prev, enabled: next }));
			void fetchWifi();
		} catch {}
	};

	const handleToggleBluetooth = async (e: React.MouseEvent) => {
		e.stopPropagation();
		try {
			const next = !btEnabled;
			await invoke("set_bluetooth_state", { enabled: next });
			setBtEnabled(next);
			void fetchBluetooth();
		} catch {}
	};

	const activeNotificationsList = useMemo(() => {
		const list: Array<{
			id: string;
			title: string;
			message: string;
			timestamp: number;
			type?: SystemNotification["type"];
			appId?: string;
			appName?: string;
		}> = [];
		const seenIds = new Set<string>();

		if (activeNotification) {
			list.push({
				id: activeNotification.id,
				title: activeNotification.title,
				message: activeNotification.message,
				timestamp: activeNotification.timestamp,
				type: activeNotification.type,
				appId: activeNotification.appId,
				appName: activeNotification.type === "toast" ? (activeNotification.appId || "Windows") : "System"
			});
			seenIds.add(activeNotification.id);
		}

		if (windowsNotifications && windowsNotifications.length > 0) {
			for (const notif of windowsNotifications) {
				if (notif.active && !seenIds.has(notif.id)) {
					seenIds.add(notif.id);
					list.push({
						id: notif.id,
						title: notif.title || notif.app_name,
						message: notif.body,
						timestamp: notif.timestamp,
						type: "toast",
						appId: notif.app_id,
						appName: notif.app_name || notif.app_id || "Windows"
					});
				}
			}
		}

		return list;
	}, [activeNotification, windowsNotifications]);

	const handleNotificationCenterClick = (event: React.MouseEvent<HTMLButtonElement>) => {
		event.stopPropagation();
		onOpenWindowsNotificationCenter?.();
		if (windowsNotificationAccess !== "allowed" && windowsNotificationAccess !== "denied") {
			onRequestWindowsNotificationAccess?.();
		}
	};

	const handleMouseEnter = () => {
		if (hoverTimeoutRef.current) {
			clearTimeout(hoverTimeoutRef.current);
			hoverTimeoutRef.current = null;
		}
		setIsHandleHovered(true);
		onHoverChange?.(true);
	};

	const handleMouseLeave = () => {
		if (hoverTimeoutRef.current) {
			clearTimeout(hoverTimeoutRef.current);
			hoverTimeoutRef.current = null;
		}
		setIsHandleHovered(false);
		if (!isOpen && !isPinned) {
			onHoverChange?.(false);
		}
	};

	useEffect(() => {
		if (isHovered !== undefined && !isHovered && !isOpen && !isPinned) {
			if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
			setIsHandleHovered(false);
		}
	}, [isHovered, isOpen, isPinned]);

	useEffect(() => {
		import("@tauri-apps/api/event").then(({ listen }) => {
			const unlistenPromise = listen("notch-pointer-left", () => {
				if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
				setIsHandleHovered(false);
				if (!isOpen && !isPinned) {
					onHoverChange?.(false);
				}
			});
			return () => {
				unlistenPromise.then((f) => f());
			};
		});
		return () => {
			if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
		};
	}, [isOpen, isPinned, onHoverChange]);

	const isAudioActive = Boolean(isPlaying || mediaInfo?.is_playing);

	const [audioSessions, setAudioSessions] = useState<
		{ pid: number; name: string; volume: number; is_muted: boolean }[]
	>([]);

	useEffect(() => {
		if (!isHoverExpanded || activeTab !== 2) return;
		let cancelled = false;
		const loadAudioSessions = async () => {
			try {
				const list = await invoke<
					{ pid: number; name: string; volume: number; is_muted: boolean }[]
				>("get_audio_sessions");
				if (!cancelled && Array.isArray(list)) {
					setAudioSessions(list);
				}
			} catch {
				// Fallback if not supported
			}
		};
		loadAudioSessions();
		const interval = window.setInterval(loadAudioSessions, 2000);
		return () => {
			cancelled = true;
			window.clearInterval(interval);
		};
	}, [isHoverExpanded, activeTab]);

	const lastTabScrollTimeRef = useRef(0);
	const handleNotchWheel = useCallback(
		(e: React.WheelEvent) => {
			if (!isHoverExpanded) return;

			const target = e.target as HTMLElement | null;
			if (
				target?.closest?.(
					".notch-hover-notif-list, .notch-hover-slider-card, .caelestia-shelf-grid, .notch-media-sources-strip"
				)
			) {
				return;
			}

			const delta = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
			if (Math.abs(delta) < 15) return;

			const now = Date.now();
			if (now - lastTabScrollTimeRef.current < 200) return;

			if (delta > 0) {
				lastTabScrollTimeRef.current = now;
				onTabChange((activeTab + 1) % NOTCH_TABS.length);
			} else if (delta < 0) {
				lastTabScrollTimeRef.current = now;
				onTabChange((activeTab - 1 + NOTCH_TABS.length) % NOTCH_TABS.length);
			}
		},
		[isHoverExpanded, activeTab, onTabChange]
	);

	const [selectedSourceId, setSelectedSourceId] = useState<string | null>(
		() => mediaInfo.source_id || null
	);

	useEffect(() => {
		if (mediaInfo.source_id) {
			setSelectedSourceId(mediaInfo.source_id);
		}
	}, [mediaInfo.source_id]);

	const combinedSources = useMemo(() => {
		const list: Array<{
			id: string;
			name: string;
			title?: string;
			isPlaying: boolean;
			isSelected: boolean;
		}> = [];
		const knownNames = new Set<string>();

		if (mediaInfo.available_sources && mediaInfo.available_sources.length > 0) {
			for (const src of mediaInfo.available_sources) {
				knownNames.add(src.app_name.toLowerCase());
				list.push({
					id: src.id,
					name: src.app_name,
					title: src.title,
					isPlaying: src.is_playing,
					isSelected: selectedSourceId ? src.id === selectedSourceId : src.is_selected
				});
			}
		} else if (mediaInfo.source_name || mediaInfo.title) {
			const id = mediaInfo.source_id || "current";
			knownNames.add((mediaInfo.source_name || "").toLowerCase());
			list.push({
				id,
				name: mediaInfo.source_name || "Media Player",
				title: mediaInfo.title,
				isPlaying: Boolean(isPlaying || mediaInfo.is_playing),
				isSelected: selectedSourceId ? selectedSourceId === id : true
			});
		}

		for (const a of audioSessions) {
			const norm = a.name.toLowerCase();
			if (!knownNames.has(norm) && !norm.includes("bloom") && a.volume > 0) {
				knownNames.add(norm);
				const id = `audio:${a.pid}`;
				list.push({
					id,
					name: a.name,
					title: "Audio",
					isPlaying: !a.is_muted,
					isSelected: selectedSourceId === id
				});
			}
		}

		return list;
	}, [
		mediaInfo.available_sources,
		mediaInfo.source_name,
		mediaInfo.title,
		mediaInfo.source_id,
		mediaInfo.is_playing,
		isPlaying,
		audioSessions,
		selectedSourceId
	]);

	const handleSelectSource = useCallback(
		(sourceId: string) => {
			setSelectedSourceId(sourceId);
			if (sourceId.startsWith("audio:")) return;
			invoke("select_media_source", { sourceId }).catch(() => {});
		},
		[]
	);

	const selectedAudioItem = useMemo(() => {
		if (!selectedSourceId || !selectedSourceId.startsWith("audio:")) return null;
		return combinedSources.find((s) => s.id === selectedSourceId) || null;
	}, [selectedSourceId, combinedSources]);

	const activeMediaPlaying = Boolean(
		selectedAudioItem ? selectedAudioItem.isPlaying : isPlaying || mediaInfo?.is_playing
	);

	const displayMediaTitle = selectedAudioItem
		? selectedAudioItem.title && selectedAudioItem.title !== "Audio"
			? selectedAudioItem.title
			: selectedAudioItem.name
		: mediaInfo.title || "Nothing playing right now";

	const displayMediaArtist = selectedAudioItem
		? selectedAudioItem.isPlaying
			? "Playing system audio"
			: "Muted audio"
		: mediaInfo.artist || mediaInfo.source_name || "Start music on Spotify or Windows Media";

	const handleMediaPlayPause = useCallback(() => {
		if (selectedAudioItem) {
			const pid = parseInt(selectedAudioItem.id.replace("audio:", ""), 10);
			if (!isNaN(pid)) {
				const newMuted = selectedAudioItem.isPlaying;
				invoke("set_app_mute", { pid, muted: newMuted }).catch(() => {});
				setAudioSessions((prev) =>
					prev.map((s) => (s.pid === pid ? { ...s, is_muted: newMuted } : s))
				);
				return;
			}
		}
		onTogglePlay();
	}, [selectedAudioItem, onTogglePlay]);

	useEffect(() => {
		if (!isOpen) return;
		const handleKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				e.preventDefault();
				e.stopPropagation();
				onClose();
			}
		};
		window.addEventListener("keydown", handleKeyDown, true);
		return () => window.removeEventListener("keydown", handleKeyDown, true);
	}, [isOpen, onClose]);

	const renderNotificationIcon = (type: SystemNotification["type"], animated: boolean = false) => {
		switch (type) {
			case "wifi":
				return <Wifi size={13} className={animated ? "notif-anim-wifi" : ""} style={{ color: "#38bdf8" }} />;
			case "bluetooth":
				return <Bluetooth size={13} className={animated ? "notif-anim-bt" : ""} style={{ color: "#818cf8" }} />;
			case "charging":
				return <BatteryCharging size={13} className={animated ? "notif-anim-charging" : ""} style={{ color: "#34C759" }} />;
			case "battery":
				return <BatteryWarning size={13} className={animated ? "notif-anim-battery" : ""} style={{ color: "#ff453a" }} />;
			case "update":
				return <Sparkles size={13} className={animated ? "notif-anim-update" : ""} style={{ color: "#c084fc" }} />;
			case "usb":
				return <Usb size={13} className={animated ? "notif-anim-usb" : ""} style={{ color: "#06b6d4" }} />;
			case "system":
			case "toast":
			default:
				return <Bell size={13} className={animated ? "notif-anim-bell" : ""} style={{ color: "var(--bloom-accent, var(--c-accent, #e2869b))" }} />;
		}
	};

	const contentRef = useRef<HTMLDivElement>(null);
	const [measuredContentWidth, setMeasuredContentWidth] = useState<number>(0);

	useLayoutEffect(() => {
		const el = contentRef.current;
		if (!el) return;
		const update = () => {
			const w = el.getBoundingClientRect().width;
			if (w > 0) {
				setMeasuredContentWidth(Math.ceil(w));
			}
		};
		update();
		const ro = new ResizeObserver(update);
		ro.observe(el);
		return () => ro.disconnect();
	}, [dateStr, time, isAudioActive, shelfItems?.length, activeNotification, unreadNotificationCount, isHoverExpanded]);

	const notchCollapsedWidth = useMemo(() => {
		if (activeNotification) {
			return measuredContentWidth > 0
				? Math.max(190, Math.min(measuredContentWidth + 36, 420))
				: 220;
		}
		if (measuredContentWidth > 0) {
			return Math.max(150, Math.min(measuredContentWidth + 36, 340));
		}
		if (isAudioActive) return shelfItems && shelfItems.length > 0 ? 250 : 210;
		if (shelfItems && shelfItems.length > 0) return 200;
		return 170;
	}, [activeNotification, isAudioActive, shelfItems, measuredContentWidth]);

	return (
		<div
			className="caelestia-notch-wrapper"
			data-position={position}
			onClick={(e) => e.stopPropagation()}
			onPointerDown={(e) => e.stopPropagation()}
			onMouseDown={(e) => e.stopPropagation()}
		>
			{/* Edge trigger zone when notch is hidden in smart/peek mode */}
			<AnimatePresence>
				{isHidden && !isHoverExpanded && (
					<motion.div
						key="caelestia-notch-edge-trigger"
						className={`caelestia-notch-edge-trigger ${isEdgeHovered ? "hovered" : ""}`}
						data-position={position}
						style={{
							minWidth: `${Math.max(120, triggerIndicatorWidth)}px`
						}}
						onClick={(e) => {
							e.stopPropagation();
							onContentInteract?.();
						}}
						onMouseEnter={handleMouseEnter}
						onMouseLeave={handleMouseLeave}
						title="Open Notch"
						initial={{ opacity: 0 }}
						animate={{ opacity: 1 }}
						exit={{ opacity: 0 }}
						transition={{ duration: 0.18 }}
					>
						{triggerIndicatorEnabled && (
							<div
								className="caelestia-notch-trigger-bar"
								style={{
									width: `${triggerIndicatorWidth}px`,
									height: `${triggerIndicatorHeight}px`
								}}
							/>
						)}
					</motion.div>
				)}
			</AnimatePresence>

			<header
				className={`caelestia-notch ${isHandleHovered ? "hovered" : ""} ${isHoverExpanded ? "is-hover-expanded" : ""} ${isPinned ? "is-pinned" : ""} ${isLowBattery ? "is-low-battery" : ""} ${isAudioActive ? "has-audio" : ""} ${activeNotification ? `has-notification notif-${activeNotification.type}` : ""} ${isDragHovering ? "drag-hover" : ""}`}
				data-collapsed={!isHoverExpanded}
				data-hidden={isHidden}
				data-position={position}
				style={{
					"--notch-w": isHoverExpanded ? "460px" : `${notchCollapsedWidth}px`,
					"--notch-h": isHoverExpanded ? "220px" : activeNotification ? "50px" : "30px",
					"--caelestia-notch-shadow": shadowEnabled
						? `0 20px 50px ${shadowSpread - 10}px rgba(0, 0, 0, ${(shadowIntensity * 0.75).toFixed(3)}), 0 8px 20px ${Math.round(shadowSpread / 2) - 6}px rgba(0, 0, 0, ${(shadowIntensity * 0.5).toFixed(3)})`
						: "none",
					"--caelestia-notch-collapsed-shadow": shadowEnabled
						? isHoverExpanded
							? `0 16px 42px rgba(0, 0, 0, 0.65)`
							: `0 4px 16px ${shadowSpread}px rgba(0, 0, 0, ${(shadowIntensity * 0.65).toFixed(3)})`
						: "none"
				} as React.CSSProperties}
				onPointerDownCapture={(e) => {
					if (e.button === 0) {
						onContentInteract?.();
					}
				}}
				onMouseEnter={handleMouseEnter}
				onMouseLeave={handleMouseLeave}
				onWheel={handleNotchWheel}
			>
				{/* Fluid concave ears with @property --ear */}
				<span className="caelestia-notch-ear caelestia-notch-ear--left" aria-hidden="true" />
				<span className="caelestia-notch-ear caelestia-notch-ear--right" aria-hidden="true" />

				<div className="caelestia-notch-shell">
					<div
						className="caelestia-notch-label"
						onClick={(e) => {
							e.stopPropagation();
							onContentInteract?.();
						}}
						aria-expanded={isHoverExpanded}
						title={
							isHoverExpanded
								? undefined
								: activeNotification
									? `${activeNotification.title}: ${activeNotification.message}`
									: "Click to open Caelestia Notch"
						}
					>
						<AnimatePresence mode="wait" initial={false}>
							{isHoverExpanded ? (
								<motion.div
									key="notch-hover-card"
									className="caelestia-notch-hover-card"
									initial={{ opacity: 0 }}
									animate={{ opacity: 1 }}
									exit={{ opacity: 0 }}
									transition={{ duration: 0.14, ease: "easeInOut" }}
								>
									{/* 5-Tab Bar (Labels show ONLY when active, color adapts to theme settings) */}
									<div className="notch-tabs-pill-bar" onClick={(e) => e.stopPropagation()}>
										<div className="notch-tabs-pill-list" role="tablist">
											{NOTCH_TABS.map((tab) => {
												const isActive = activeTab === tab.id;
												return (
													<button
														key={tab.key}
														type="button"
														role="tab"
														aria-selected={isActive}
														className={`notch-tab-pill-btn ${isActive ? "active" : ""}`}
														onClick={() => onTabChange(tab.id)}
														title={tab.label}
													>
														<span className="notch-tab-icon">
															{tab.key === "notifications" && <Bell size={14} />}
															{tab.key === "control" && <Sliders size={14} />}
															{tab.key === "media" && <Play size={14} />}
															{tab.key === "calendar" && <Calendar size={14} />}
															{tab.key === "shelf" && <Layers size={14} />}
														</span>
														<AnimatePresence initial={false}>
															{isActive && (
																<motion.span
																	className="notch-tab-label"
																	initial={{ width: 0, opacity: 0 }}
																	animate={{ width: "auto", opacity: 1 }}
																	exit={{ width: 0, opacity: 0 }}
																	transition={{ duration: 0.18, ease: "easeOut" }}
																>
																	{tab.label}
																</motion.span>
															)}
														</AnimatePresence>
														{tab.key === "notifications" && unreadNotificationCount > 0 && !isActive && (
															<span className="notch-tab-badge">
																{unreadNotificationCount > 9 ? "9+" : unreadNotificationCount}
															</span>
														)}
														{tab.key === "shelf" && shelfItems && shelfItems.length > 0 && !isActive && (
															<span className="notch-tab-badge">
																{shelfItems.length}
															</span>
														)}
													</button>
												);
											})}
										</div>

										{/* Pin & Close Actions */}
										<div className="notch-tab-actions">
											<button
												type="button"
												className={`notch-action-btn notch-pin-btn ${isPinned ? "pinned" : ""}`}
												onClick={(e) => {
													e.stopPropagation();
													onTogglePin?.();
												}}
												title={isPinned ? "Unpin notch (auto-hides when unfocused)" : "Pin notch (stays visible)"}
											>
												{isPinned ? <PinOff size={13} /> : <Pin size={13} />}
											</button>
											{(isOpen || isPinned) && (
												<button
													type="button"
													className="notch-action-btn notch-close-btn"
													onClick={(e) => {
														e.stopPropagation();
														onClose();
													}}
													title="Close notch"
												>
													<X size={13} />
												</button>
											)}
										</div>
									</div>

									{/* Tab View Body */}
									<div className="caelestia-tab-body" onClick={(e) => e.stopPropagation()}>
										<AnimatePresence mode="wait" initial={false}>
											{/* TAB 0: NOTIFICATIONS */}
											{activeTab === 0 && (
												<motion.div
													key="tab-notifications"
													className="caelestia-tab-view tab-view-notifications"
													initial={{ opacity: 0, y: 4 }}
													animate={{ opacity: 1, y: 0 }}
													exit={{ opacity: 0, y: -4 }}
													transition={{ duration: 0.15 }}
												>
													<div className="notch-hover-notif-header">
														<div className="notch-hover-notif-title-wrap">
															<Bell size={13} style={{ color: "var(--bloom-accent, var(--c-accent, #e2869b))" }} />
															<span className="notch-hover-notif-heading">Notifications</span>
															<span className="notch-hover-notif-count-badge">
																{activeNotificationsList.length}
															</span>
														</div>
														<div className="notch-hover-notif-actions">
															<button
																type="button"
																className="notch-hover-notif-btn"
																title="Open Windows Notification Center"
																onClick={handleNotificationCenterClick}
															>
																Action Center
															</button>
															{onClearAllNotifications && activeNotificationsList.length > 0 && (
																<button
																	type="button"
																	className="notch-hover-notif-btn"
																	title="Clear all active notifications"
																	disabled={isClearingNotifications}
																	onClick={(e) => {
																		e.stopPropagation();
																		if (isClearingNotifications) return;
																		setIsClearingNotifications(true);
																		setTimeout(() => {
																			onClearAllNotifications();
																			setIsClearingNotifications(false);
																		}, 280);
																	}}
																>
																	Clear all
																</button>
															)}
														</div>
													</div>

													<div
														className="notch-hover-notif-list"
														onWheel={(e) => {
															if (Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
																e.stopPropagation();
															}
														}}
													>
														{activeNotificationsList.length === 0 ? (
															<div className="notch-notif-empty">
																<Bell size={22} style={{ opacity: 0.35, marginBottom: 4 }} />
																<span>No notifications</span>
															</div>
														) : (
															<AnimatePresence initial={false}>
																{activeNotificationsList.map((item, idx) => (
																	<motion.div
																		key={item.id}
																		layout
																		className={`notch-hover-notif-item ${isClearingNotifications ? "is-clearing" : ""}`}
																		initial={{ opacity: 0, y: -6, scale: 0.96 }}
																		animate={
																			isClearingNotifications
																				? {
																						opacity: 0,
																						x: 48,
																						scale: 0.92,
																						height: 0,
																						marginBottom: 0,
																						paddingTop: 0,
																						paddingBottom: 0
																				  }
																				: { opacity: 1, y: 0, scale: 1 }
																		}
																		exit={{
																			opacity: 0,
																			x: 36,
																			scale: 0.92,
																			height: 0,
																			marginBottom: 0,
																			paddingTop: 0,
																			paddingBottom: 0,
																			overflow: "hidden",
																			transition: { duration: 0.22, ease: "easeOut" }
																		}}
																		transition={
																			isClearingNotifications
																				? { duration: 0.22, delay: idx * 0.035, ease: "easeIn" }
																				: { layout: { duration: 0.22, ease: "easeOut" } }
																		}
																		onClick={(e) => {
																			e.stopPropagation();
																			if (item.appId) {
																				onOpenWindowsNotificationApp?.(item.appId);
																			} else {
																				onOpenWindowsNotificationCenter?.();
																			}
																			if (activeNotification && activeNotification.id === item.id) {
																				onDismissActiveNotification?.();
																			}
																			onDismissWindowsNotification?.(item.id);
																		}}
																		title="Click to open notification"
																	>
																		<div className={`notch-hover-notif-icon-badge ${item.type ? `type-${item.type}` : ""}`}>
																			{renderNotificationIcon(item.type || "toast")}
																		</div>
																		<div className="notch-hover-notif-content">
																			<div className="notch-hover-notif-top">
																				<span className="notch-hover-notif-app">{item.title || item.appName}</span>
																				{item.timestamp ? (
																					<span className="notch-hover-notif-time">{formatNotifTime(item.timestamp)}</span>
																				) : null}
																			</div>
																			<div className="notch-hover-notif-msg">{item.message}</div>
																		</div>
																		<button
																			type="button"
																			className="notch-hover-notif-close"
																			title="Dismiss"
																			onClick={(e) => {
																				e.stopPropagation();
																				if (activeNotification && activeNotification.id === item.id) {
																					onDismissActiveNotification?.();
																				}
																				onDismissWindowsNotification?.(item.id);
																			}}
																		>
																			<X size={11} />
																		</button>
																	</motion.div>
																))}
															</AnimatePresence>
														)}
													</div>
												</motion.div>
											)}

											{/* TAB 1: CONTROL (Wi-Fi, Bluetooth, Volume, Brightness & Specs) */}
											{activeTab === 1 && (
												<motion.div
													key="tab-control"
													className="caelestia-tab-view tab-view-control"
													initial={{ opacity: 0, y: 4 }}
													animate={{ opacity: 1, y: 0 }}
													exit={{ opacity: 0, y: -4 }}
													transition={{ duration: 0.15 }}
												>
													{controlSubView === "wifi" ? (
														<div className="notch-control-subview">
															<WifiPanel
																enabled={wifiStatus.enabled}
																onToggle={async () => {
																	const next = !wifiStatus.enabled;
																	await invoke("set_wifi_state", { enabled: next }).catch(() => {});
																	setWifiStatus((prev) => ({ ...prev, enabled: next }));
																	void fetchWifi();
																}}
																onBack={() => setControlSubView(null)}
																onPinChange={() => {}}
															/>
														</div>
													) : controlSubView === "bluetooth" ? (
														<div className="notch-control-subview">
															<BluetoothPanel
																enabled={btEnabled}
																onToggle={async () => {
																	const next = !btEnabled;
																	await invoke("set_bluetooth_state", { enabled: next }).catch(() => {});
																	setBtEnabled(next);
																	void fetchBluetooth();
																}}
																onBack={() => setControlSubView(null)}
																onPinChange={() => {}}
															/>
														</div>
													) : (
														<>
															{/* Wi-Fi & Bluetooth Systray-style Quick Tiles */}
															<div className="notch-control-tiles-row">
																{/* Wi-Fi Tile */}
																<div
																	className={`notch-cc-tile ${wifiStatus.enabled ? "active" : ""}`}
																	onClick={handleToggleWifi}
																	title={`Toggle Wi-Fi (${wifiStatus.enabled ? (wifiStatus.ssid || "Connected") : "Off"})`}
																>
																	<div className="notch-cc-tile-icon-wrap">
																		{wifiStatus.enabled ? <Wifi size={14} /> : <WifiOff size={14} />}
																	</div>
																	<div className="notch-cc-tile-text">
																		<span className="notch-cc-tile-title">Wi-Fi</span>
																		<span className="notch-cc-tile-status">
																			{!wifiStatus.enabled
																				? "Off"
																				: wifiStatus.connected
																					? wifiStatus.ssid || "Connected"
																					: "Disconnected"}
																		</span>
																	</div>
																	<button
																		type="button"
																		className="notch-cc-tile-more-btn"
																		onClick={(e) => {
																			e.stopPropagation();
																			setControlSubView("wifi");
																		}}
																		title="Lihat Jaringan Wi-Fi"
																	>
																		<ChevronRight size={13} />
																	</button>
																</div>

																{/* Bluetooth Tile */}
																<div
																	className={`notch-cc-tile ${btEnabled ? "active" : ""}`}
																	onClick={handleToggleBluetooth}
																	title={`Toggle Bluetooth (${btEnabled ? "On" : "Off"})`}
																>
																	<div className="notch-cc-tile-icon-wrap">
																		{btEnabled ? <Bluetooth size={14} /> : <BluetoothOff size={14} />}
																	</div>
																	<div className="notch-cc-tile-text">
																		<span className="notch-cc-tile-title">Bluetooth</span>
																		<span className="notch-cc-tile-status">
																			{!btEnabled ? "Off" : btConnectedName ? btConnectedName : "On"}
																		</span>
																	</div>
																	<button
																		type="button"
																		className="notch-cc-tile-more-btn"
																		onClick={(e) => {
																			e.stopPropagation();
																			setControlSubView("bluetooth");
																		}}
																		title="Lihat Perangkat Bluetooth"
																	>
																		<ChevronRight size={13} />
																	</button>
																</div>
															</div>

															{/* Sliders Row */}
															<div className="notch-control-sliders-row">
																{/* Volume Slider Card */}
																<div
																	className="notch-hover-slider-card"
																	onWheel={(e) => {
																		e.stopPropagation();
																		if (!onVolumeChange) return;
																		const delta = e.deltaY < 0 ? 0.04 : -0.04;
																		const nextVol = Math.max(0, Math.min(1, Math.round((volume + delta) * 100) / 100));
																		onVolumeChange(nextVol);
																	}}
																	title="Volume (Scroll to adjust)"
																>
																	<span className="notch-hover-slider-icon">
																		{volume === 0 ? <VolumeX size={13} /> : <Volume2 size={13} style={{ color: "var(--bloom-accent, var(--c-accent, #e2869b))" }} />}
																	</span>
																	<div
																		className="notch-hover-slider-track"
																		onClick={(e) => {
																			e.stopPropagation();
																			if (!onVolumeChange) return;
																			const rect = e.currentTarget.getBoundingClientRect();
																			const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
																			onVolumeChange(Math.round(pct * 100) / 100);
																		}}
																	>
																		<div
																			className="notch-hover-slider-fill"
																			style={{ width: `${Math.round(volume * 100)}%` }}
																		/>
																	</div>
																	<span className="notch-hover-slider-val">{Math.round(volume * 100)}%</span>
																</div>

																{/* Brightness Slider Card */}
																<div
																	className="notch-hover-slider-card"
																	onWheel={(e) => {
																		e.stopPropagation();
																		if (!onBrightnessChange) return;
																		const delta = e.deltaY < 0 ? 4 : -4;
																		const nextBri = Math.max(0, Math.min(100, Math.round(brightness + delta)));
																		onBrightnessChange(nextBri);
																	}}
																	title="Brightness (Scroll to adjust)"
																>
																	<span className="notch-hover-slider-icon">
																		<Sun size={13} style={{ color: "var(--bloom-accent, var(--c-accent, #e2869b))" }} />
																	</span>
																	<div
																		className="notch-hover-slider-track"
																		onClick={(e) => {
																			e.stopPropagation();
																			if (!onBrightnessChange) return;
																			const rect = e.currentTarget.getBoundingClientRect();
																			const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
																			onBrightnessChange(Math.round(pct * 100));
																		}}
																	>
																		<div
																			className="notch-hover-slider-fill brightness-fill"
																			style={{ width: `${Math.round(brightness)}%` }}
																		/>
																	</div>
																	<span className="notch-hover-slider-val">{Math.round(brightness)}%</span>
																</div>
															</div>

															{/* System Specs Chips */}
															<div className="notch-control-stats-row">
																<div className="notch-spec-chip">
																	<span className="notch-spec-label">CPU</span>
																	<span className="notch-spec-val">{Math.round(cpuUsage)}%</span>
																	<div className="notch-spec-bar">
																		<div className="notch-spec-bar-fill" style={{ width: `${Math.min(100, cpuUsage)}%` }} />
																	</div>
																</div>
																<div className="notch-spec-chip">
																	<span className="notch-spec-label">RAM</span>
																	<span className="notch-spec-val">{Math.round(ramUsage)}%</span>
																	<div className="notch-spec-bar">
																		<div className="notch-spec-bar-fill" style={{ width: `${Math.min(100, ramUsage)}%` }} />
																	</div>
																</div>
																<div className="notch-spec-chip">
																	<span className="notch-spec-label">BAT</span>
																	<span className="notch-spec-val">{Math.round(batteryLevel)}%</span>
																	<div className="notch-spec-bar">
																		<div
																			className="notch-spec-bar-fill"
																			style={{
																				width: `${Math.min(100, batteryLevel)}%`,
																				background: batteryLevel < 20 ? "#ff453a" : undefined
																			}}
																		/>
																	</div>
																</div>
															</div>
														</>
													)}
												</motion.div>
											)}

											{/* TAB 2: MEDIA PLAYER (2-Column Vinyl Cover + Audio Controls) */}
											{activeTab === 2 && (
												<motion.div
													key="tab-media"
													className="caelestia-tab-view tab-view-media"
													initial={{ opacity: 0, y: 4 }}
													animate={{ opacity: 1, y: 0 }}
													exit={{ opacity: 0, y: -4 }}
													transition={{ duration: 0.15 }}
												>
													{/* Left Column: Rotating Vinyl Record Cover */}
													<div className="notch-player-disc-column">
														<div className={`notch-vinyl-record ${activeMediaPlaying ? "spinning" : "paused"}`}>
															<div className="notch-vinyl-grooves" />
															<div className="notch-vinyl-label">
																{albumArtUrl ? (
																	<img src={albumArtUrl} alt="Album Art" className="notch-vinyl-art" />
																) : (
																	<div className="notch-vinyl-placeholder">
																		<Disc size={22} style={{ color: "var(--bloom-accent, var(--c-accent, #e2869b))" }} />
																	</div>
																)}
																<div className="notch-vinyl-center-hole" />
															</div>
														</div>
													</div>

													{/* Right Column: Track Info, Audio Sources & Playback Controls */}
													<div className="notch-player-info-column">
														<div className="notch-player-meta">
															<div className="notch-player-title" title={displayMediaTitle}>
																{displayMediaTitle}
															</div>
															<div className="notch-player-artist" title={displayMediaArtist}>
																{displayMediaArtist}
															</div>
														</div>

														{combinedSources.length > 0 && (
															<div className="notch-player-sources">
																{combinedSources.map((src) => (
																	<button
																		key={src.id}
																		type="button"
																		className={`notch-source-chip ${src.isSelected ? "active" : ""}`}
																		onClick={() => handleSelectSource(src.id)}
																		title={`Pilih sumber: ${src.name}`}
																	>
																		<span className={`source-dot ${src.isPlaying ? "playing" : ""}`} />
																		<span className="source-app-name">{src.name}</span>
																	</button>
																))}
															</div>
														)}

														<div className="notch-player-controls-row">
															<button
																type="button"
																className="notch-hover-btn"
																title="Sebelumnya"
																onClick={onSkipPrevious}
															>
																<SkipBack size={13} />
															</button>
															<button
																type="button"
																className="notch-hover-btn notch-player-main-play-btn"
																title={activeMediaPlaying ? "Jeda" : "Putar"}
																onClick={handleMediaPlayPause}
															>
																{activeMediaPlaying ? <Pause size={14} /> : <Play size={14} style={{ marginLeft: 1 }} />}
															</button>
															<button
																type="button"
																className="notch-hover-btn"
																title="Berikutnya"
																onClick={onSkipNext}
															>
																<SkipForward size={13} />
															</button>
														</div>
													</div>
												</motion.div>
											)}

											{/* TAB 3: CALENDAR (2-Column Interactive Calendar & Todo) */}
											{activeTab === 3 && (
												<motion.div
													key="tab-calendar"
													className="caelestia-tab-view tab-view-calendar"
													initial={{ opacity: 0, y: 4 }}
													animate={{ opacity: 1, y: 0 }}
													exit={{ opacity: 0, y: -4 }}
													transition={{ duration: 0.15 }}
												>
													<NotchCalendar time={time} weather={weather} />
												</motion.div>
											)}

											{/* TAB 4: SHELF */}
											{activeTab === 4 && (
												<motion.div
													key="tab-shelf"
													className="caelestia-tab-view tab-view-shelf"
													initial={{ opacity: 0, y: 4 }}
													animate={{ opacity: 1, y: 0 }}
													exit={{ opacity: 0, y: -4 }}
													transition={{ duration: 0.15 }}
												>
													<div className="caelestia-shelf-header">
														<div className="caelestia-shelf-title-wrap">
															<Layers size={13} style={{ color: "var(--bloom-accent, var(--c-accent, #e2869b))" }} />
															<span className="caelestia-shelf-title">Notch Shelf</span>
															<span className="caelestia-shelf-count">
																{selectedShelfIds.size > 0
																	? `${selectedShelfIds.size} of ${shelfItems.length} selected`
																	: shelfItems && shelfItems.length > 0
																		? `${shelfItems.length} / 10 items`
																		: "Empty"}
															</span>
														</div>
														<div className="caelestia-shelf-header-actions">
															{selectedShelfIds.size > 0 ? (
																<>
																	{onSelectAllShelfItems && onClearShelfSelection && (
																		<button
																			type="button"
																			className="caelestia-shelf-action-btn"
																			onClick={
																				selectedShelfIds.size === shelfItems.length
																					? onClearShelfSelection
																					: onSelectAllShelfItems
																			}
																			title={selectedShelfIds.size === shelfItems.length ? "Deselect all" : "Select all"}
																		>
																			{selectedShelfIds.size === shelfItems.length ? "Deselect all" : "Select all"}
																		</button>
																	)}
																	{onRemoveSelectedShelfItems && (
																		<button
																			type="button"
																			className="caelestia-shelf-action-btn danger"
																			onClick={onRemoveSelectedShelfItems}
																			title="Remove selected items"
																		>
																			Remove ({selectedShelfIds.size})
																		</button>
																	)}
																</>
															) : (
																<>
																	{shelfItems && shelfItems.length > 1 && onSelectAllShelfItems && (
																		<button
																			type="button"
																			className="caelestia-shelf-action-btn"
																			onClick={onSelectAllShelfItems}
																			title="Select all items"
																		>
																			Select all
																		</button>
																	)}
																	{shelfItems && shelfItems.length > 0 && onClearShelf && (
																		<button
																			type="button"
																			className="caelestia-shelf-clear-btn"
																			onClick={onClearShelf}
																			title="Clear all shelf items"
																		>
																			Clear all
																		</button>
																	)}
																</>
															)}
														</div>
													</div>

													{(!shelfItems || shelfItems.length === 0) ? (
														<div className={`caelestia-shelf-empty ${isDragHovering ? "drag-hover" : ""}`}>
															<Layers size={22} style={{ opacity: 0.35, marginBottom: 4 }} />
															<span className="caelestia-shelf-empty-title">
																{isDragHovering ? "Drop items here" : "Shelf is empty"}
															</span>
															<span className="caelestia-shelf-empty-sub">
																Drag files or text here to stash temporarily.
															</span>
														</div>
													) : (
														<div
															className={`caelestia-shelf-grid ${selectedShelfIds.size > 0 ? "has-selection" : ""}`}
															onClick={(e) => {
																if (e.target === e.currentTarget && selectedShelfIds.size > 0) {
																	onClearShelfSelection?.();
																}
															}}
														>
															{isDragHovering && (
																<div className="caelestia-shelf-drop-target">
																	<div className="caelestia-shelf-drop-target-icon">
																		<Inbox size={20} />
																	</div>
																	<span className="caelestia-shelf-drop-target-text">Drop here</span>
																</div>
															)}
															{shelfItems.map((item) => {
																const preview = item.path && shelfThumbs ? shelfThumbs[item.path] : undefined;
																const thumb = preview?.thumb;
																const isSelected = selectedShelfIds.has(item.id);
																return (
																	<div
																		key={item.id}
																		className={`caelestia-shelf-tile ${isSelected ? "selected" : ""}`}
																		title={item.type === "text" ? item.text?.slice(0, 1000) : item.path}
																		onPointerDown={(e) => onPointerDownShelf?.(e, item)}
																		onPointerMove={(e) => onPointerMoveShelf?.(e, item)}
																		onClick={(e) => {
																			if ((e.target as HTMLElement).closest(".caelestia-shelf-remove-btn, .caelestia-shelf-select-btn")) return;
																			if (e.ctrlKey || e.metaKey || e.shiftKey || selectedShelfIds.size > 0) {
																				e.stopPropagation();
																				onSelectShelfItem?.(item.id, e.shiftKey);
																				return;
																			}
																			onOpenShelfItem?.(item);
																		}}
																	>
																		{onSelectShelfItem && (
																			<button
																				type="button"
																				className={`caelestia-shelf-select-btn ${isSelected ? "selected" : ""}`}
																				title={isSelected ? "Deselect item" : "Select item"}
																				onPointerDown={(e) => e.stopPropagation()}
																				onClick={(e) => {
																					e.stopPropagation();
																					onSelectShelfItem(item.id, e.shiftKey);
																				}}
																			>
																				{isSelected && <Check size={11} strokeWidth={3} />}
																			</button>
																		)}
																		<div className="caelestia-shelf-preview">
																			{item.type === "text" ? (
																				<span className="caelestia-shelf-text-body">{item.text}</span>
																			) : thumb ? (
																				<img src={thumb} alt="" draggable={false} />
																			) : (
																				<ShelfTypeIcon
																					name={item.name}
																					folder={preview?.folder ?? false}
																					size={22}
																				/>
																			)}
																		</div>
																		<span className="caelestia-shelf-tile-name">
																			{item.type === "text"
																				? `Text · ${item.text?.length ?? 0} chars`
																				: item.name}
																		</span>
																		{onRemoveShelfItem && (
																			<button
																				type="button"
																				className="caelestia-shelf-remove-btn"
																				title="Remove from shelf"
																				onPointerDown={(e) => e.stopPropagation()}
																				onClick={(e) => {
																					e.stopPropagation();
																					onRemoveShelfItem(item.id);
																				}}
																			>
																				<X size={10} strokeWidth={2.5} />
																			</button>
																		)}
																	</div>
																);
															})}
														</div>
													)}
												</motion.div>
											)}
										</AnimatePresence>
									</div>
								</motion.div>
							) : (
								<motion.div
									key="notch-collapsed-content"
									ref={contentRef}
									className="caelestia-handle-content"
									initial={{ opacity: 0 }}
									animate={{ opacity: 1 }}
									exit={{ opacity: 0 }}
									transition={{ duration: 0.12, ease: "easeInOut" }}
								>
									<AnimatePresence mode="wait" initial={false}>
										{activeNotification ? (
											<motion.div
												key={`notif-${activeNotification.id}`}
												className={`notch-notification-banner ${activeNotification.type === "toast" ? "is-toast" : ""}`}
												layout="position"
												onClick={() => activeNotification.appId && onOpenWindowsNotificationApp?.(activeNotification.appId)}
												style={{ cursor: activeNotification.appId ? "pointer" : undefined }}
												initial={{ opacity: 0, y: position === "bottom" ? 6 : -6 }}
												animate={{ opacity: 1, y: 0 }}
												exit={{
													opacity: 0,
													scale: 0.9,
													y: position === "bottom" ? 6 : -6,
													filter: "blur(4px)",
													transition: { duration: 0.2, ease: "easeInOut" }
												}}
												transition={{ type: "spring", stiffness: 360, damping: 28, mass: 0.75 }}
											>
												<div className={`notch-notif-badge type-${activeNotification.type}`}>
													<span className="notch-notif-badge-halo" />
													{renderNotificationIcon(activeNotification.type, true)}
												</div>
												<div className="notch-notification-text">
													<strong className="notch-notification-title">{activeNotification.title}</strong>
													<span className="notch-notification-body">{activeNotification.message}</span>
												</div>
												{onDismissActiveNotification && (
													<span
														className="notch-notif-close-btn"
														role="button"
														tabIndex={0}
														title="Dismiss"
														onClick={(e) => {
															e.stopPropagation();
															onDismissActiveNotification();
														}}
													>
														<X size={11} />
													</span>
												)}
											</motion.div>
										) : (
											<motion.span
												key="notch-status-content"
												className="caelestia-handle-status-wrap"
												initial={{ opacity: 0 }}
												animate={{ opacity: 1 }}
												exit={{ opacity: 0 }}
												transition={{ duration: 0.15 }}
											>
												{isAudioActive && (
													<span
														className="notch-media-indicator"
														title={
															mediaInfo?.title
																? `${mediaInfo.title} • ${mediaInfo.artist || ""}`
																: "Playing audio"
														}
													>
														<Disc size={13} className="notch-media-disc spinning" />
														<span className="notch-eq-bars">
															<span className="notch-eq-bar b1" />
															<span className="notch-eq-bar b2" />
															<span className="notch-eq-bar b3" />
														</span>
													</span>
												)}
												{shelfItems && shelfItems.length > 0 && (
													<span className="caelestia-handle-shelf" title={`${shelfItems.length} items in shelf`}>
														<Inbox size={11} />
														<span>{shelfItems.length}</span>
													</span>
												)}
												<span className="caelestia-handle-datetime">
													<ChevronDown size={13} className="caelestia-handle-chevron" />
													<span className="caelestia-handle-text">
														{dateStr ? `${dateStr} • ${time || ""}` : time || ""}
													</span>
												</span>
											</motion.span>
										)}
									</AnimatePresence>
									{unreadNotificationCount > 0 && !activeNotification && (
										<button
											type="button"
											className="caelestia-handle-notification-button"
											title={`${unreadNotificationCount} unread Windows notification${unreadNotificationCount === 1 ? "" : "s"}`}
											aria-label={`Open Windows notifications, ${unreadNotificationCount} unread`}
											disabled={windowsNotificationAccess === "requesting"}
											onClick={handleNotificationCenterClick}
										>
											<Bell size={13} />
											<span className="caelestia-handle-notification-count">
												{unreadNotificationCount > 99 ? "99+" : unreadNotificationCount}
											</span>
										</button>
									)}
								</motion.div>
							)}
						</AnimatePresence>
					</div>
				</div>
			</header>
		</div>
	);
}
