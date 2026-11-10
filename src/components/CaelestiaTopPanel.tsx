import { useState, useMemo, useEffect, useRef, useLayoutEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
	Disc,
	Bell,
	Sun,
	Cloud,
	CloudRain,
	SkipBack,
	Play,
	Pause,
	SkipForward,
	Globe,
	Terminal,
	Settings,
	X,
	Check,
	Trash2,
	ChevronDown,
	Inbox,
	Wifi,
	Bluetooth,
	BatteryCharging,
	BatteryWarning,
	Sparkles,
	Volume2,
	VolumeX,
	MapPin,
	Usb,
	ArrowLeft
} from "lucide-react";
import { ShelfTypeIcon } from "./ShelfTypeIcon";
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
	onToggle: () => void;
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
	onToggle,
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
	const [hoverSlide, setHoverSlide] = useState<number>(0);
	const [isClearingNotifications, setIsClearingNotifications] = useState(false);
	const isBackToHoverRef = useRef(false);
	const isHoverExpanded = hoverExpandEnabled && isHandleHovered && !isOpen;
	const hoverTimeoutRef = useRef<any>(null);

	const handleBackToHover = useCallback((e?: React.MouseEvent) => {
		e?.stopPropagation();
		isBackToHoverRef.current = true;
		onClose();
	}, [onClose]);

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

	const hasActiveNotifications = activeNotificationsList.length > 0;
	const currentSlide = hasActiveNotifications ? hoverSlide : 1;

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
		setHoverSlide(0);
		setIsHandleHovered(true);
		onHoverChange?.(true);
	};

	const handleMouseLeave = () => {
		if (hoverTimeoutRef.current) {
			clearTimeout(hoverTimeoutRef.current);
			hoverTimeoutRef.current = null;
		}
		setHoverSlide(0);
		setIsHandleHovered(false);
		onHoverChange?.(false);
	};

	useEffect(() => {
		if (isHovered !== undefined && !isHovered) {
			if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
			setHoverSlide(0);
			setIsHandleHovered(false);
		}
	}, [isHovered]);

	useEffect(() => {
		if (!isOpen) {
			if (isBackToHoverRef.current) {
				isBackToHoverRef.current = false;
				setIsHandleHovered(true);
				onHoverChange?.(true);
				return;
			}
			if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
			setHoverSlide(0);
			setIsHandleHovered(false);
			onHoverChange?.(false);
		}
	}, [isOpen, onHoverChange]);

	useEffect(() => {
		import("@tauri-apps/api/event").then(({ listen }) => {
			const unlistenPromise = listen("notch-pointer-left", () => {
				if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
				setHoverSlide(0);
				setIsHandleHovered(false);
				onHoverChange?.(false);
			});
			return () => {
				unlistenPromise.then((f) => f());
			};
		});
		return () => {
			if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
		};
	}, [onHoverChange]);

	const fullDateStr = useMemo(() => {
		const now = new Date();
		const weekday = now.toLocaleDateString("en-US", { weekday: "long" });
		const day = now.getDate();
		const month = now.toLocaleDateString("en-US", { month: "short" });
		const year = now.getFullYear();
		return `${weekday} ${day} ${month} ${year}`;
	}, [time, dateStr]);

	const displayLocation = weather.cityName || "Bandung, West Java";

	const isAudioActive = Boolean(isPlaying || mediaInfo?.is_playing);

	const [audioSessions, setAudioSessions] = useState<
		{ pid: number; name: string; volume: number; is_muted: boolean }[]
	>([]);

	useEffect(() => {
		if (!isOpen || activeTab !== 1) return;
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
	}, [isOpen, activeTab]);

	const lastTabScrollTimeRef = useRef(0);
	const lastHoverWheelTimeRef = useRef(0);
	const handleNotchWheel = useCallback(
		(e: React.WheelEvent) => {
			if (!isOpen) {
				if (!isHoverExpanded || !hasActiveNotifications) return;

				const delta = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
				if (Math.abs(delta) < 15) return;

				const now = Date.now();
				if (now - lastHoverWheelTimeRef.current < 200) return;

				if (delta > 0) {
					if (hoverSlide === 0) {
						lastHoverWheelTimeRef.current = now;
						setHoverSlide(1);
					}
				} else if (delta < 0) {
					if (hoverSlide === 1) {
						lastHoverWheelTimeRef.current = now;
						setHoverSlide(0);
					}
				}
				return;
			}

			const delta = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
			if (Math.abs(delta) < 15) return;

			const now = Date.now();
			if (now - lastTabScrollTimeRef.current < 220) return;

			if (delta > 0) {
				if (activeTab < 2) {
					lastTabScrollTimeRef.current = now;
					onTabChange(activeTab + 1);
				}
			} else if (delta < 0) {
				if (activeTab > 0) {
					lastTabScrollTimeRef.current = now;
					onTabChange(activeTab - 1);
				}
			}
		},
		[isOpen, isHoverExpanded, hasActiveNotifications, hoverSlide, activeTab, onTabChange]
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

	const sourcesBarRef = useRef<HTMLDivElement>(null);
	const lastSourceScrollTimeRef = useRef(0);

	const handleSourcesBarWheel = useCallback(
		(e: React.WheelEvent) => {
			e.stopPropagation();
			const bar = sourcesBarRef.current;
			if (bar) {
				const delta = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
				bar.scrollLeft += delta;
			}

			if (combinedSources.length <= 1) return;

			const now = Date.now();
			if (now - lastSourceScrollTimeRef.current < 200) return;
			const delta = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
			if (Math.abs(delta) < 15) return;

			const curIdx = combinedSources.findIndex((s) => s.isSelected);
			let nextIdx = curIdx >= 0 ? curIdx : 0;
			if (delta > 0) {
				nextIdx = (nextIdx + 1) % combinedSources.length;
			} else {
				nextIdx = (nextIdx - 1 + combinedSources.length) % combinedSources.length;
			}

			if (nextIdx !== curIdx && combinedSources[nextIdx]) {
				lastSourceScrollTimeRef.current = now;
				handleSelectSource(combinedSources[nextIdx].id);
			}
		},
		[combinedSources, handleSelectSource]
	);

	const viewsWrapperRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (viewsWrapperRef.current) {
			viewsWrapperRef.current.scrollLeft = 0;
		}
	}, [activeTab]);

	useEffect(() => {
		const bar = sourcesBarRef.current;
		if (!bar) return;
		const activeChip = bar.querySelector(".caelestia-source-chip.active") as HTMLElement | null;
		if (activeChip) {
			const targetLeft = activeChip.offsetLeft - (bar.clientWidth - activeChip.offsetWidth) / 2;
			bar.scrollTo({ left: Math.max(0, targetLeft), behavior: "smooth" });
		}
	}, [selectedSourceId, combinedSources]);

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
		: mediaInfo.artist || "Start music on Spotify or Windows Media";

	const displayMediaSource = selectedAudioItem
		? selectedAudioItem.name
		: mediaInfo.source_name;

	const candidateAudioSources = useMemo(() => {
		const playing = combinedSources.filter((s) => s.isPlaying);
		return playing.length > 1 ? playing : combinedSources;
	}, [combinedSources]);
	const hasMultipleAudios = candidateAudioSources.length > 1;

	const hoverTrackTitle = selectedAudioItem
		? selectedAudioItem.title && selectedAudioItem.title !== "Audio"
			? selectedAudioItem.title
			: selectedAudioItem.name
		: mediaInfo?.title || "No media playing";

	const hoverTrackArtist = selectedAudioItem
		? selectedAudioItem.isPlaying
			? "Playing system audio"
			: "Muted audio"
		: mediaInfo?.artist || mediaInfo?.source_name || (isAudioActive ? "Playing audio" : "Ready to play");

	const lastHoverPlayerWheelTimeRef = useRef(0);
	const handleHoverPlayerWheel = useCallback(
		(e: React.WheelEvent) => {
			e.stopPropagation();

			if (candidateAudioSources.length <= 1) return;

			const delta = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
			if (Math.abs(delta) < 15) return;

			const now = Date.now();
			if (now - lastHoverPlayerWheelTimeRef.current < 220) return;

			const curIdx = candidateAudioSources.findIndex(
				(s) => s.isSelected || (selectedSourceId && s.id === selectedSourceId)
			);
			let nextIdx = curIdx >= 0 ? curIdx : 0;
			if (delta > 0) {
				nextIdx = (nextIdx + 1) % candidateAudioSources.length;
			} else {
				nextIdx = (nextIdx - 1 + candidateAudioSources.length) % candidateAudioSources.length;
			}

			if (nextIdx !== curIdx && candidateAudioSources[nextIdx]) {
				lastHoverPlayerWheelTimeRef.current = now;
				handleSelectSource(candidateAudioSources[nextIdx].id);
			}
		},
		[candidateAudioSources, selectedSourceId, handleSelectSource]
	);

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
				onClose();
			}
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [isOpen, onClose]);

	const parsedTime = useMemo(() => {
		if (!time) return { hour: "--", min: "--" };
		const parts = time.split(":");
		return {
			hour: parts[0] || "--",
			min: parts[1]?.slice(0, 2) || "--"
		};
	}, [time]);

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
				return <Bell size={13} className={animated ? "notif-anim-bell" : ""} style={{ color: "var(--c-accent)" }} />;
		}
	};

	const renderWeatherIcon = (condition: string) => {
		const c = condition.toLowerCase();
		if (c.includes("rain") || c.includes("drizzle")) {
			return <CloudRain className="caelestia-weather-icon rain" size={32} />;
		}
		if (c.includes("cloud") || c.includes("overcast")) {
			return <Cloud className="caelestia-weather-icon cloud" size={32} />;
		}
		return <Sun className="caelestia-weather-icon sun" size={32} />;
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
			{isHidden && !isOpen && (
				<div
					className={`caelestia-notch-edge-trigger ${isEdgeHovered ? "hovered" : ""}`}
					data-position={position}
					style={{
						minWidth: `${Math.max(380, triggerIndicatorWidth)}px`
					}}
					onClick={(e) => {
						e.stopPropagation();
						onToggle();
					}}
					onMouseEnter={() => {
						onHoverChange?.(true);
					}}
					onMouseLeave={() => {
						onHoverChange?.(false);
					}}
					title="Open Notch"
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
				</div>
			)}

			<header
				className={`caelestia-notch ${isHandleHovered ? "hovered" : ""} ${isHoverExpanded ? "is-hover-expanded" : ""} ${isAudioActive ? "has-audio" : ""} ${activeNotification ? `has-notification notif-${activeNotification.type}` : ""} ${isDragHovering ? "drag-hover" : ""}`}
				data-collapsed={!isOpen}
				data-hidden={isHidden}
				data-position={position}
				style={{
					"--notch-w": isHoverExpanded ? "430px" : `${notchCollapsedWidth}px`,
					"--notch-h": isHoverExpanded ? "170px" : activeNotification ? "50px" : "30px",
					"--caelestia-notch-shadow": shadowEnabled
						? `0 20px 50px ${shadowSpread - 10}px rgba(0, 0, 0, ${(shadowIntensity * 0.75).toFixed(3)}), 0 8px 20px ${Math.round(shadowSpread / 2) - 6}px rgba(0, 0, 0, ${(shadowIntensity * 0.5).toFixed(3)})`
						: "none",
					"--caelestia-notch-collapsed-shadow": shadowEnabled
						? isHoverExpanded
							? `0 16px 42px rgba(0, 0, 0, 0.65)`
							: `0 4px 16px ${shadowSpread}px rgba(0, 0, 0, ${(shadowIntensity * 0.65).toFixed(3)})`
						: "none"
				} as React.CSSProperties}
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
							if (!isOpen) {
								onToggle();
							} else {
								handleBackToHover(e);
							}
						}}
						aria-expanded={isOpen}
						title={
							isHoverExpanded
								? undefined
								: activeNotification
									? `${activeNotification.title}: ${activeNotification.message}`
									: "Click to expand Caelestia Notch"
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
									{currentSlide === 0 ? (
										<div className="notch-hover-slide notch-hover-slide-notif">
											<div className="notch-hover-notif-header">
												<div className="notch-hover-notif-title-wrap">
													<Bell size={13} className="notch-hover-notif-header-icon" />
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
													{onClearAllNotifications && (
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
											</div>
										</div>
									) : (
										<div className="notch-hover-slide notch-hover-slide-current">
											{/* Row 1: Date & Location on left, Time & Battery on right */}
											<div className="notch-hover-header">
												<div className="notch-hover-date-col">
													<div className="notch-hover-date">{fullDateStr}</div>
													<div className="notch-hover-location">
														<MapPin size={10} className="notch-hover-pin-icon" />
														<span>{displayLocation}</span>
													</div>
												</div>
												<div className="notch-hover-meta">
													<span className="notch-hover-time">{time}</span>
													<span className="notch-hover-battery">{batteryLevel}%</span>
													<button
														type="button"
														className="notch-notification-button"
														title={windowsNotificationAccess === "allowed" ? "Open Windows notifications" : "Open Windows notifications; Bloom access is not enabled"}
														aria-label={windowsNotificationAccess === "allowed" ? `Open Windows notifications, ${unreadNotificationCount} unread` : "Open Windows notifications; Bloom notification access is not enabled"}
														disabled={windowsNotificationAccess === "requesting"}
														onClick={handleNotificationCenterClick}
													>
														<Bell size={14} />
														{unreadNotificationCount > 0 && (
															<span className="notch-notification-count">
																{unreadNotificationCount > 99 ? "99+" : unreadNotificationCount}
															</span>
														)}
													</button>
												</div>
											</div>

											{/* Row 2: Player control kecil */}
											<div
												className={`notch-hover-player ${hasMultipleAudios ? "has-multiple-sources" : ""}`}
												onClick={(e) => e.stopPropagation()}
												onWheel={handleHoverPlayerWheel}
												title={hasMultipleAudios ? "Scroll over player to switch audio" : undefined}
											>
												<div className="notch-hover-player-art">
													{albumArtUrl ? (
														<img src={albumArtUrl} alt="Album Art" className="notch-hover-art-img" />
													) : (
														<div className={`notch-hover-art-placeholder ${activeMediaPlaying ? "spinning" : ""}`}>
															<Disc size={18} />
														</div>
													)}
												</div>
												<div className="notch-hover-player-info">
													<div className="notch-hover-track-title" title={hoverTrackTitle}>
														{hoverTrackTitle}
													</div>
													<div className="notch-hover-track-artist" title={hoverTrackArtist}>
														<span>{hoverTrackArtist}</span>
														{hasMultipleAudios && (
															<span
																className="notch-hover-audio-count-pill"
																title="Multiple audios active. Scroll to switch."
															>
																{candidateAudioSources.findIndex((s) => s.isSelected || (selectedSourceId && s.id === selectedSourceId)) + 1}/{candidateAudioSources.length}
															</span>
														)}
													</div>
												</div>
												<div className="notch-hover-player-controls">
													<button
														type="button"
														className="notch-hover-btn"
														title="Previous track"
														onClick={(e) => {
															e.stopPropagation();
															onSkipPrevious();
														}}
													>
														<SkipBack size={12} />
													</button>
													<button
														type="button"
														className="notch-hover-btn notch-hover-play-btn"
														title={activeMediaPlaying ? "Pause" : "Play"}
														onClick={(e) => {
															e.stopPropagation();
															handleMediaPlayPause();
														}}
													>
														{activeMediaPlaying ? <Pause size={13} /> : <Play size={13} style={{ marginLeft: 1 }} />}
													</button>
													<button
														type="button"
														className="notch-hover-btn"
														title="Next track"
														onClick={(e) => {
															e.stopPropagation();
															onSkipNext();
														}}
													>
														<SkipForward size={12} />
													</button>
												</div>
											</div>

											{/* Row 3: Indikator Volume & Brightness yang bisa discroll untuk diadjust */}
											<div className="notch-hover-sliders-row" onClick={(e) => e.stopPropagation()}>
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
														{volume === 0 ? <VolumeX size={12} /> : <Volume2 size={12} />}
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
													<span className="notch-hover-slider-val">
														{Math.round(volume * 100)}%
													</span>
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
														<Sun size={12} />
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
													<span className="notch-hover-slider-val">
														{Math.round(brightness)}%
													</span>
												</div>
											</div>
										</div>
									)}

									{/* 2-slide dot indicators: "tambahkan indikator titik sebagai penanda ada 2 slide." */}
									{hasActiveNotifications && (
										<div className="notch-hover-dots" onClick={(e) => e.stopPropagation()}>
											<button
												type="button"
												className={`notch-hover-dot ${currentSlide === 0 ? "active" : ""}`}
												onClick={() => setHoverSlide(0)}
												aria-label="Slide 1: Notifikasi"
												title="Notifikasi"
											/>
											<button
												type="button"
												className={`notch-hover-dot ${currentSlide === 1 ? "active" : ""}`}
												onClick={() => setHoverSlide(1)}
												aria-label="Slide 2: Notch aktif"
												title="Notch aktif"
											/>
										</div>
									)}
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

					<div className="caelestia-notch-body">
						<div className="caelestia-notch-body-inner">
							<button
								type="button"
								className="caelestia-panel-back-btn"
								onClick={handleBackToHover}
								title="Back to notch hover"
							>
								<ArrowLeft size={14} />
							</button>

							<button
								type="button"
								className="caelestia-panel-close-btn"
								onClick={onClose}
								title="Close panel"
							>
								<X size={14} />
							</button>

							{/* Sliding Views Track */}
				<div
					ref={viewsWrapperRef}
					className="caelestia-views-wrapper"
					onScroll={(e) => {
						if (e.currentTarget.scrollLeft !== 0) {
							e.currentTarget.scrollLeft = 0;
						}
					}}
				>
					<div
						className="caelestia-views-track"
						style={{ transform: `translateX(-${activeTab * 33.333333}%)` }}
					>
						{/* TAB 0: DASHBOARD & CALENDAR */}
						<div className="caelestia-view">
							<div className="caelestia-dashboard-grid">
								{/* Left Column: Weather & Quick Links */}
								<div className="caelestia-col">
									<div className="caelestia-bento-card weather-card">
										{renderWeatherIcon(weather.weatherCondition)}
										<div>
											<div className="weather-temp">
												{weather.temperature !== null
													? `${Math.round(weather.temperature)}°${weather.tempUnit || "C"}`
													: "22°C"}
											</div>
											<div className="weather-desc">
												{weather.weatherCondition || "Clear"}
												{weather.cityName ? ` • ${weather.cityName}` : ""}
											</div>
										</div>
									</div>

									<div className="caelestia-date-links-row">
										<div className="caelestia-bento-card date-card">
											<div className="date-card-hour">{parsedTime.hour}</div>
											<div className="date-dots">••••</div>
											<div className="date-card-hour">{parsedTime.min}</div>
											<div className="date-sub">{dateStr || "Today"}</div>
										</div>

										<div className="caelestia-links-grid">
											<button
												type="button"
												className="caelestia-mini-link"
												onClick={() => openUrl("https://google.com")}
												title="Open Browser"
											>
												<Globe size={16} />
											</button>
											<button
												type="button"
												className="caelestia-mini-link"
												onClick={() => openUrl("https://github.com")}
												title="Open GitHub"
											>
												<Terminal size={16} />
											</button>
											<button
												type="button"
												className="caelestia-mini-link"
												onClick={() => invoke("open_settings_window").catch(() => {})}
												title="Open Settings"
											>
												<Settings size={16} />
											</button>
											<button
												type="button"
												className="caelestia-mini-link"
												onClick={() => onTabChange(1)}
												title="Open Media Tab"
											>
												<Disc size={16} />
											</button>
										</div>
									</div>
								</div>

								{/* Middle Column: Specs & Calendar */}
								<div className="caelestia-col">
									<div className="caelestia-bento-card profile-card">
										<div className="avatar-circle">
											<Disc size={20} className="avatar-icon" />
										</div>
										<div className="sys-specs">
											<span>
												<strong>Windows 11</strong> • Caelestia
											</span>
											<span>
												CPU: <strong>{Math.round(cpuUsage)}%</strong> • RAM:{" "}
												<strong>{Math.round(ramUsage)}%</strong>
											</span>
											<span>
												Battery: <strong>{Math.round(batteryLevel)}%</strong>
											</span>
										</div>
									</div>

									<div className="caelestia-bento-card calendar-card">
										<CalendarWidget />
										<div className="caelestia-eq-bars">
											<div className="eq-bar">
												<div
													className="eq-bar-fill"
													style={{ height: isPlaying ? "85%" : "30%" }}
												/>
											</div>
											<div className="eq-bar">
												<div
													className="eq-bar-fill"
													style={{ height: isPlaying ? "55%" : "50%" }}
												/>
											</div>
											<div className="eq-bar">
												<div
													className="eq-bar-fill"
													style={{ height: isPlaying ? "75%" : "20%" }}
												/>
											</div>
										</div>
									</div>
								</div>

								{/* Right Column: Mini Disc & Animated Bongo Cat */}
								<div className="caelestia-col">
									<div className="caelestia-bento-card media-mini-card">
										<div className={`caelestia-disc-cover ${isPlaying ? "spinning" : "paused"}`}>
											{albumArtUrl ? (
												<img src={albumArtUrl} alt="" className="caelestia-disc-art" />
											) : (
												<div className="caelestia-disc-grooves">
													<div className="caelestia-disc-hole" />
												</div>
											)}
										</div>

										<div className="media-mini-info">
											<div className="mini-song-title">{mediaInfo.title || "No Media Playing"}</div>
											<div className="mini-song-artist">{mediaInfo.artist || "Bloom Shell"}</div>
										</div>

										<div className="mini-controls">
											<button
												type="button"
												className="mini-ctrl-btn"
												onClick={onSkipPrevious}
												title="Previous"
											>
												<SkipBack size={14} />
											</button>
											<button
												type="button"
												className="mini-ctrl-btn play"
												onClick={onTogglePlay}
												title={isPlaying ? "Pause" : "Play"}
											>
												{isPlaying ? <Pause size={14} /> : <Play size={14} />}
											</button>
											<button
												type="button"
												className="mini-ctrl-btn"
												onClick={onSkipNext}
												title="Next"
											>
												<SkipForward size={14} />
											</button>
										</div>

										{/* Animated Bongo Cat */}
										<BongoCatSvg isPlaying={isPlaying} />
									</div>
								</div>
							</div>
						</div>

						{/* TAB 1: MEDIA FULL VIEW */}
						<div className="caelestia-view">
							<div className="caelestia-media-full-view">
								{/* Left: Radial Visualizer & Vinyl Disc */}
								<div className="caelestia-radial-visualizer">
									<div className="caelestia-radial-bars">
										{Array.from({ length: 24 }).map((_, i) => (
											<div
												key={i}
												className="caelestia-r-bar"
												style={{
													transform: `rotate(${i * 15}deg) translateY(-54px)`,
													height: activeMediaPlaying ? `${8 + (i % 5) * 3}px` : "4px"
												}}
											/>
										))}
									</div>
									<div className={`caelestia-full-disc ${activeMediaPlaying ? "spinning" : "paused"}`}>
										{albumArtUrl ? (
											<img src={albumArtUrl} alt="" className="caelestia-disc-art" />
										) : (
											<div className="caelestia-disc-grooves">
												<div className="caelestia-disc-hole" />
											</div>
										)}
									</div>
								</div>

								{/* Center: Track Info & Full Controls */}
								<div className="caelestia-media-center-info">
									{/* Source Switcher */}
									{combinedSources.length > 0 && (
										<div
											ref={sourcesBarRef}
											className="caelestia-media-sources-bar"
											role="tablist"
											aria-label="Media Sources"
											onWheel={handleSourcesBarWheel}
											title={combinedSources.length > 1 ? "Audio sources (scroll or click to select)" : "Active audio source"}
										>
											{combinedSources.map((src) => (
												<button
													key={src.id}
													type="button"
													className={`caelestia-source-chip ${src.isSelected ? "active" : ""}`}
													onClick={() => handleSelectSource(src.id)}
													title={`Control ${src.name}${src.title ? `: ${src.title}` : ""}`}
												>
													<span className={`source-dot ${src.isPlaying ? "playing" : ""}`} />
													<span className="source-app-name">{src.name}</span>
												</button>
											))}
										</div>
									)}

									<div className="full-song-title">
										{displayMediaTitle}
									</div>
									<div className="full-song-artist">
										{displayMediaArtist}
									</div>

									<div className="full-controls-row">
										<button type="button" className="full-ctrl-btn" onClick={onSkipPrevious}>
											<SkipBack size={18} />
										</button>
										<button
											type="button"
											className="caelestia-play-circle-btn"
											onClick={handleMediaPlayPause}
										>
											{activeMediaPlaying ? <Pause size={20} /> : <Play size={20} />}
										</button>
										<button type="button" className="full-ctrl-btn" onClick={onSkipNext}>
											<SkipForward size={18} />
										</button>
									</div>

									<div className="caelestia-wave-progress">
										<span className="wave-time">0:00</span>
										<div className="wave-track">
											<div className="wave-fill" style={{ width: activeMediaPlaying ? "65%" : "0%" }} />
										</div>
										<span className="wave-time">3:45</span>
									</div>

									<div className="caelestia-player-badge">
										<Disc size={12} />
										<span>
											{displayMediaSource ? `${displayMediaSource} • ` : ""}
											{activeMediaPlaying ? "Playing Now" : "Paused"}
										</span>
									</div>
								</div>

								{/* Right: Large Bongo Cat */}
								<div className="caelestia-bongo-large-wrapper">
									<BongoCatSvg isPlaying={activeMediaPlaying} isLarge />
								</div>
							</div>
						</div>

						{/* TAB 2: SHELF (Stashed files & text) */}
						<div className="caelestia-view">
							<div className="caelestia-shelf-container">
								{(() => {
									const hasShelfSelection = Boolean(selectedShelfIds && selectedShelfIds.size > 0);
									return (
										<>
											<div className="caelestia-shelf-header">
												<div className="caelestia-shelf-title-wrap">
													<Inbox size={15} style={{ color: "var(--c-accent)" }} />
													<span className="caelestia-shelf-title">Notch Shelf</span>
													<span className="caelestia-shelf-count">
														{hasShelfSelection
															? `${selectedShelfIds.size} selected`
															: shelfItems && shelfItems.length > 0
															? `${shelfItems.length} / 10 items`
															: "Empty"}
													</span>
												</div>
												<div className="caelestia-shelf-header-actions">
													{hasShelfSelection ? (
														<>
															{onSelectAllShelfItems && (
																<button
																	type="button"
																	className="caelestia-shelf-action-btn"
																	onClick={onSelectAllShelfItems}
																	title="Select all items"
																>
																	Select all
																</button>
															)}
															{onClearShelfSelection && (
																<button
																	type="button"
																	className="caelestia-shelf-action-btn"
																	onClick={onClearShelfSelection}
																	title="Deselect all"
																>
																	Deselect
																</button>
															)}
															{onRemoveSelectedShelfItems && (
																<button
																	type="button"
																	className="caelestia-shelf-action-btn danger"
																	onClick={onRemoveSelectedShelfItems}
																	title="Remove selected items from shelf"
																>
																	<Trash2 size={11} style={{ marginRight: 3 }} />
																	Delete
																</button>
															)}
														</>
													) : (
														shelfItems && shelfItems.length > 0 && onClearShelf && (
															<button
																type="button"
																className="caelestia-shelf-clear-btn"
																onClick={onClearShelf}
																title="Clear all shelf items"
															>
																Clear all
															</button>
														)
													)}
												</div>
											</div>

											{(!shelfItems || shelfItems.length === 0) ? (
												<div className={`caelestia-shelf-empty ${isDragHovering ? "drag-hover" : ""}`}>
													<Inbox size={32} style={{ opacity: 0.4 }} className="caelestia-shelf-empty-icon" />
													<span className="caelestia-shelf-empty-title">
														{isDragHovering ? "Drop items here" : "Shelf is empty"}
													</span>
													<span className="caelestia-shelf-empty-sub">
														Drag and drop files or selected text here to stash them temporarily. Click to open or copy anytime.
													</span>
												</div>
											) : (
												<div
													className={`caelestia-shelf-grid ${hasShelfSelection ? "has-selection" : ""}`}
													onWheel={(e) => {
														const el = e.currentTarget;
														if (el.scrollWidth > el.clientWidth) {
															e.stopPropagation();
															el.scrollLeft += e.deltaY;
														}
													}}
												>
													{isDragHovering && (
														<div className="caelestia-shelf-drop-target">
															<div className="caelestia-shelf-drop-target-icon">
																<Inbox size={22} />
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
																	if (e.ctrlKey || e.metaKey || e.shiftKey) {
																		e.stopPropagation();
																		onSelectShelfItem?.(item.id, e.shiftKey);
																		return;
																	}
																	if (hasShelfSelection) {
																		e.stopPropagation();
																		onSelectShelfItem?.(item.id, false);
																		return;
																	}
																	onOpenShelfItem?.(item);
																}}
															>
																{onSelectShelfItem && (
																	<button
																		type="button"
																		className={`caelestia-shelf-select-btn ${isSelected ? "selected" : ""}`}
																		title={isSelected ? "Deselect" : "Select"}
																		onPointerDown={(e) => e.stopPropagation()}
																		onClick={(e) => {
																			e.stopPropagation();
																			onSelectShelfItem(item.id, false);
																		}}
																	>
																		{isSelected && <Check size={10} strokeWidth={3} />}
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
																			size={24}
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
										</>
									);
								})()}
							</div>
						</div>

					</div>
				</div>

				{/* Bottom Tab Indicators */}
				<div
					className="caelestia-tabs-bottom"
					onWheel={(e) => {
						e.stopPropagation();
						handleNotchWheel(e);
					}}
				>
					<div className="caelestia-tab-dots">
						{[0, 1, 2].map((idx) => {
							const isShelf = idx === 2;
							const shelfCount = shelfItems ? shelfItems.length : 0;
							const label = idx === 0 ? "Dashboard" : idx === 1 ? "Media" : `Shelf${shelfCount > 0 ? ` (${shelfCount})` : ""}`;
							return (
								<button
									key={idx}
									type="button"
									className={`caelestia-tab-dot ${activeTab === idx ? "active" : ""} ${isShelf && isDragHovering ? "drag-hover" : ""}`}
									onClick={() => onTabChange(idx)}
									aria-label={label}
									title={label}
								/>
							);
						})}
					</div>
				</div>
			</div>
		</div>
	</div>
</header>
</div>
	);
}

function CalendarWidget() {
	const [date] = useState(new Date());
	const year = date.getFullYear();
	const month = date.getMonth();
	const today = date.getDate();

	const daysInMonth = new Date(year, month + 1, 0).getDate();
	const firstDay = (new Date(year, month, 1).getDay() + 6) % 7; // Monday = 0

	const days = [];
	for (let i = 0; i < firstDay; i++) {
		days.push(<span key={`empty-${i}`} className="cal-num empty" />);
	}
	for (let d = 1; d <= daysInMonth; d++) {
		const isToday = d === today;
		days.push(
			<span key={d} className={`cal-num ${isToday ? "today" : ""}`}>
				{d}
			</span>
		);
	}

	return (
		<div className="caelestia-cal-grid">
			<span className="cal-day-head">Mo</span>
			<span className="cal-day-head">Tu</span>
			<span className="cal-day-head">We</span>
			<span className="cal-day-head">Th</span>
			<span className="cal-day-head">Fr</span>
			<span className="cal-day-head">Sa</span>
			<span className="cal-day-head">Su</span>
			{days}
		</div>
	);
}

function BongoCatSvg({ isPlaying, isLarge }: { isPlaying: boolean; isLarge?: boolean }) {
	return (
		<svg
			className={`caelestia-bongo-cat ${isLarge ? "large" : ""}`}
			viewBox="0 0 120 65"
			style={{
				width: isLarge ? 130 : 76,
				height: isLarge ? 75 : 42
			}}
		>
			<path d={isLarge ? "M5 54 L115 52" : "M10 52 L110 52"} />
			<path d="M30 52 C28 32, 38 22, 45 25 L48 14 L56 22 C64 20, 72 20, 78 22 L86 14 L89 25 C96 28, 100 38, 95 52" />
			<circle cx="55" cy="34" r={isLarge ? 2 : 1.8} fill="currentColor" />
			<circle cx="77" cy="34" r={isLarge ? 2 : 1.8} fill="currentColor" />
			<path d="M63 37 Q66 40 69 37" />
			<ellipse
				className={`caelestia-paw-anim ${!isPlaying ? "paused" : ""}`}
				cx="38"
				cy="50"
				rx={isLarge ? 7 : 6}
				ry={isLarge ? 4.5 : 4}
			/>
			<ellipse
				className={`caelestia-paw-anim ${!isPlaying ? "paused" : ""}`}
				style={{ animationDelay: "0.18s" }}
				cx="90"
				cy="50"
				rx={isLarge ? 7 : 6}
				ry={isLarge ? 4.5 : 4}
			/>
		</svg>
	);
}
