import { useState, useMemo, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
	Calendar as CalendarIcon,
	Disc,
	LayoutGrid,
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
	ChevronDown,
	Inbox,
	Wifi,
	Bluetooth,
	BatteryCharging,
	BatteryWarning,
	Trash2,
	ExternalLink
} from "lucide-react";
import { ShelfTypeIcon } from "./ShelfTypeIcon";
import "./CaelestiaTopPanel.css";

export interface SystemNotification {
	id: string;
	type: "wifi" | "bluetooth" | "battery" | "charging";
	title: string;
	message: string;
	timestamp: number;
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

export interface CaelestiaTopPanelProps {
	isOpen: boolean;
	onToggle: () => void;
	onClose: () => void;
	activeTab: number;
	onTabChange: (tab: number) => void;
	time: string;
	dateStr?: string;
	mediaInfo: {
		title?: string;
		artist?: string;
		album?: string;
		is_playing?: boolean;
		has_media?: boolean;
	};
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
	onOpenShelfItem?: (item: ShelfItem) => void;
	onRemoveShelfItem?: (id: string) => void;
	onClearShelf?: () => void;
	onPointerDownShelf?: (e: React.PointerEvent<HTMLDivElement>, item: ShelfItem) => void;
	onPointerMoveShelf?: (e: React.PointerEvent<HTMLDivElement>, item: ShelfItem) => void;
	isDragHovering?: boolean;
	notifications?: SystemNotification[];
	activeNotification?: SystemNotification | null;
	onClearNotifications?: () => void;
	onRemoveNotification?: (id: string) => void;
}

export interface WorkspaceItem {
	id: number;
	name: string;
	is_active?: boolean;
	wallpaper?: string;
}

export function CaelestiaTopPanel({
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
	onOpenShelfItem,
	onRemoveShelfItem,
	onClearShelf,
	onPointerDownShelf,
	onPointerMoveShelf,
	isDragHovering = false,
	notifications = [],
	activeNotification = null,
	onClearNotifications,
	onRemoveNotification
}: CaelestiaTopPanelProps) {
	const [workspaces, setWorkspaces] = useState<WorkspaceItem[]>([
		{ id: 0, name: "Workspace 1", is_active: true }
	]);
	const [activeWorkspace, setActiveWorkspace] = useState(0);
	const [isHandleHovered, setIsHandleHovered] = useState(false);

	const isAudioActive = Boolean(isPlaying || mediaInfo?.is_playing);

	useEffect(() => {
		let cancelled = false;
		const loadDesktops = async () => {
			try {
				const list = await invoke<WorkspaceItem[]>("get_virtual_desktops");
				if (!cancelled && Array.isArray(list) && list.length > 0) {
					setWorkspaces(list);
					const active = list.find((w) => w.is_active);
					if (active !== undefined) {
						setActiveWorkspace(active.id);
					}
				}
			} catch {
				// Fallback if command not supported
			}
		};

		loadDesktops();
		if (isOpen && activeTab === 2) {
			const interval = window.setInterval(loadDesktops, 2000);
			return () => {
				cancelled = true;
				window.clearInterval(interval);
			};
		}
		return () => {
			cancelled = true;
		};
	}, [isOpen, activeTab]);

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

	const handleSwitchWorkspace = (target: number) => {
		const diff = target - activeWorkspace;
		if (diff !== 0) {
			invoke("switch_virtual_desktop", { direction: diff }).catch(() => {});
			setActiveWorkspace(target);
			setWorkspaces((prev) =>
				prev.map((w) => ({
					...w,
					is_active: w.id === target
				}))
			);
		}
	};

	const renderNotificationIcon = (type: SystemNotification["type"]) => {
		switch (type) {
			case "wifi":
				return <Wifi size={13} style={{ color: "#38bdf8" }} />;
			case "bluetooth":
				return <Bluetooth size={13} style={{ color: "#818cf8" }} />;
			case "charging":
				return <BatteryCharging size={13} style={{ color: "#34C759" }} />;
			case "battery":
			default:
				return <BatteryWarning size={13} style={{ color: "#ff453a" }} />;
		}
	};

	const formatNotifTime = (timestamp: number): string => {
		const diff = Math.floor((Date.now() - timestamp) / 1000);
		if (diff < 60) return "Just now";
		if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
		const d = new Date(timestamp);
		return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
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

	return (
		<div
			className="caelestia-notch-wrapper"
			onClick={(e) => e.stopPropagation()}
			onPointerDown={(e) => e.stopPropagation()}
			onMouseDown={(e) => e.stopPropagation()}
		>
			{/* Collapsed top handle with Camellia Notch Ears */}
			<button
				type="button"
				className={`caelestia-top-handle ${isOpen ? "open" : ""} ${isHandleHovered ? "hovered" : ""} ${isAudioActive ? "has-audio" : ""}`}
				onMouseEnter={() => {
					setIsHandleHovered(true);
					onHoverChange?.(true);
				}}
				onMouseLeave={() => {
					setIsHandleHovered(false);
					onHoverChange?.(false);
				}}
				onClick={(e) => {
					e.stopPropagation();
					onToggle();
				}}
				title="Click to toggle Caelestia Notch"
			>
				<div className="top-handle-ear-left" />
				<div className="top-handle-ear-right" />
				<span className="caelestia-handle-content">
					{activeNotification ? (
						<span className="notch-notification-banner">
							{renderNotificationIcon(activeNotification.type)}
							<span className="notch-notification-text">
								<strong>{activeNotification.title}</strong>
								<span>{activeNotification.message}</span>
							</span>
						</span>
					) : (
						<>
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
						</>
					)}
				</span>
			</button>

			{/* Expanding Top Panel with Camellia Notch Ears */}
			<div
				className={`caelestia-top-panel ${isOpen ? "visible" : ""}`}
				onMouseEnter={() => onHoverChange?.(true)}
				onMouseLeave={() => onHoverChange?.(false)}
				onClick={(e) => e.stopPropagation()}
				onPointerDown={(e) => e.stopPropagation()}
				onMouseDown={(e) => e.stopPropagation()}
			>
				<div className="caelestia-panel-ear-left" />
				<div className="caelestia-panel-ear-right" />
				{/* Top Tabs */}
				<nav className="caelestia-tabs">
					<button
						type="button"
						className={`caelestia-tab-btn ${activeTab === 0 ? "active" : ""}`}
						onClick={() => onTabChange(0)}
					>
						<CalendarIcon size={14} />
						<span>Dashboard</span>
					</button>

					<button
						type="button"
						className={`caelestia-tab-btn ${activeTab === 1 ? "active" : ""}`}
						onClick={() => onTabChange(1)}
					>
						<Disc size={14} />
						<span>Media</span>
					</button>

					<button
						type="button"
						className={`caelestia-tab-btn ${activeTab === 2 ? "active" : ""}`}
						onClick={() => onTabChange(2)}
					>
						<LayoutGrid size={14} />
						<span>Workspaces</span>
					</button>

					<button
						type="button"
						className={`caelestia-tab-btn ${activeTab === 3 ? "active" : ""}`}
						onClick={() => onTabChange(3)}
					>
						<Bell size={14} />
						<span>Notifications</span>
						{notifications && notifications.length > 0 && (
							<span className="caelestia-shelf-badge">{notifications.length}</span>
						)}
					</button>

					<button
						type="button"
						className={`caelestia-tab-btn ${activeTab === 4 ? "active" : ""}`}
						onClick={() => onTabChange(4)}
					>
						<Inbox size={14} />
						<span>Shelf</span>
						{shelfItems && shelfItems.length > 0 && (
							<span className="caelestia-shelf-badge">{shelfItems.length}</span>
						)}
					</button>

					<div
						className="caelestia-tab-underline"
						style={{ transform: `translateX(${activeTab * 100}%)` }}
					/>

					<button
						type="button"
						className="caelestia-panel-close-btn"
						onClick={onClose}
						title="Close panel"
					>
						<X size={14} />
					</button>
				</nav>

				{/* Sliding Views Track */}
				<div className="caelestia-views-wrapper">
					<div
						className="caelestia-views-track"
						style={{ transform: `translateX(-${activeTab * 20}%)` }}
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
													height: isPlaying ? `${8 + (i % 5) * 3}px` : "4px"
												}}
											/>
										))}
									</div>
									<div className={`caelestia-full-disc ${isPlaying ? "spinning" : "paused"}`}>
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
									<div className="full-song-title">
										{mediaInfo.title || "Nothing playing right now"}
									</div>
									<div className="full-song-artist">
										{mediaInfo.artist || "Start music on Spotify or Windows Media"}
									</div>

									<div className="full-controls-row">
										<button type="button" className="full-ctrl-btn" onClick={onSkipPrevious}>
											<SkipBack size={18} />
										</button>
										<button
											type="button"
											className="caelestia-play-circle-btn"
											onClick={onTogglePlay}
										>
											{isPlaying ? <Pause size={20} /> : <Play size={20} />}
										</button>
										<button type="button" className="full-ctrl-btn" onClick={onSkipNext}>
											<SkipForward size={18} />
										</button>
									</div>

									<div className="caelestia-wave-progress">
										<span className="wave-time">0:00</span>
										<div className="wave-track">
											<div className="wave-fill" style={{ width: isPlaying ? "65%" : "0%" }} />
										</div>
										<span className="wave-time">3:45</span>
									</div>

									<div className="caelestia-player-badge">
										<Disc size={12} />
										<span>{isPlaying ? "Playing Now" : "Paused"}</span>
									</div>
								</div>

								{/* Right: Large Bongo Cat */}
								<div className="caelestia-bongo-large-wrapper">
									<BongoCatSvg isPlaying={isPlaying} isLarge />
								</div>
							</div>
						</div>

						{/* TAB 2: WORKSPACES */}
						<div className="caelestia-view">
							<div className="caelestia-ws-grid">
								{workspaces.map((ws) => (
									<div
										key={ws.id}
										className={`caelestia-ws-card ${activeWorkspace === ws.id ? "active" : ""}`}
										onClick={() => handleSwitchWorkspace(ws.id)}
									>
										<div className="caelestia-ws-header">
											<span className="caelestia-ws-num">{ws.id + 1}</span>
											<span className="caelestia-ws-title">{ws.name}</span>
											{activeWorkspace === ws.id && (
												<span className="caelestia-ws-active-pill">Active</span>
											)}
										</div>
										<div className="caelestia-ws-mock-window">
											<div className="mock-window-bar">
												<span className="mock-dot" />
												<span className="mock-dot" />
												<span className="mock-dot" />
											</div>
											<div className="mock-window-body">
												{activeWorkspace === ws.id ? "Current Desktop" : `Desktop ${ws.id + 1}`}
											</div>
										</div>
									</div>
								))}
							</div>
						</div>

						{/* TAB 3: NOTIFICATIONS */}
						<div className="caelestia-view">
							<div className="caelestia-notif-container">
								<div className="caelestia-notif-header">
									<div className="caelestia-notif-title-wrap">
										<Bell size={15} style={{ color: "var(--c-accent)" }} />
										<span className="caelestia-notif-title">Notifications</span>
										<span className="caelestia-notif-count">
											{notifications && notifications.length > 0
												? `${notifications.length} notifications`
												: "All caught up"}
										</span>
									</div>
									<div className="caelestia-notif-actions">
										<button
											type="button"
											className="caelestia-notif-action-btn"
											onClick={() => invoke("open_notification_center").catch(() => {})}
											title="Open Windows Action Center (Win+N)"
										>
											<ExternalLink size={12} />
											<span>Action Center</span>
										</button>
										{notifications && notifications.length > 0 && onClearNotifications && (
											<button
												type="button"
												className="caelestia-notif-clear-btn"
												onClick={onClearNotifications}
												title="Clear all notifications"
											>
												<Trash2 size={12} />
												<span>Clear all</span>
											</button>
										)}
									</div>
								</div>

								{(!notifications || notifications.length === 0) ? (
									<div className="caelestia-notif-empty">
										<Bell size={32} style={{ opacity: 0.35, color: "var(--c-accent)" }} />
										<span className="caelestia-notif-empty-title">
											No New Notifications
										</span>
										<span className="caelestia-notif-empty-sub">
											System events like Wi-Fi connection, Bluetooth pairing, and battery status will appear here.
										</span>
									</div>
								) : (
									<div className="caelestia-notif-list">
										{notifications.map((item) => (
											<div key={item.id} className="caelestia-notif-card">
												<div className={`caelestia-notif-icon-wrap ${item.type}`}>
													{renderNotificationIcon(item.type)}
												</div>
												<div className="caelestia-notif-content">
													<div className="caelestia-notif-item-header">
														<span className="caelestia-notif-item-title">{item.title}</span>
														<span className="caelestia-notif-item-time">
															{formatNotifTime(item.timestamp)}
														</span>
													</div>
													<div className="caelestia-notif-item-msg">{item.message}</div>
												</div>
												{onRemoveNotification && (
													<button
														type="button"
														className="caelestia-notif-remove-btn"
														title="Dismiss"
														onClick={() => onRemoveNotification(item.id)}
													>
														<X size={12} />
													</button>
												)}
											</div>
										))}
									</div>
								)}
							</div>
						</div>

						{/* TAB 4: SHELF (Stashed files & text) */}
						<div className="caelestia-view">
							<div className="caelestia-shelf-container">
								<div className="caelestia-shelf-header">
									<div className="caelestia-shelf-title-wrap">
										<Inbox size={15} style={{ color: "var(--c-accent)" }} />
										<span className="caelestia-shelf-title">Notch Shelf</span>
										<span className="caelestia-shelf-count">
											{shelfItems && shelfItems.length > 0
												? `${shelfItems.length} / 10 items`
												: "Empty"}
										</span>
									</div>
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
								</div>

								{(!shelfItems || shelfItems.length === 0) ? (
									<div className={`caelestia-shelf-empty ${isDragHovering ? "drag-hover" : ""}`}>
										<Inbox size={32} style={{ opacity: 0.4 }} />
										<span className="caelestia-shelf-empty-title">
											{isDragHovering ? "Drop items here" : "Shelf is empty"}
										</span>
										<span className="caelestia-shelf-empty-sub">
											Drag and drop files or selected text here to stash them temporarily. Click to open or copy anytime.
										</span>
									</div>
								) : (
									<div className="caelestia-shelf-grid">
										{shelfItems.map((item) => {
											const preview = item.path && shelfThumbs ? shelfThumbs[item.path] : undefined;
											const thumb = preview?.thumb;
											return (
												<div
													key={item.id}
													className="caelestia-shelf-tile"
													title={item.type === "text" ? item.text?.slice(0, 1000) : item.path}
													onPointerDown={(e) => onPointerDownShelf?.(e, item)}
													onPointerMove={(e) => onPointerMoveShelf?.(e, item)}
													onClick={() => onOpenShelfItem?.(item)}
												>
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
							</div>
						</div>
					</div>
				</div>
			</div>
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
