import { StrictMode, useState, useEffect, useRef, useCallback, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import { motion, AnimatePresence } from "framer-motion";
import { listen, emit } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import { useSettingsSync } from "./hooks/useSettingsSync";
import { useTrailingThrottle } from "./hooks/useTrailingThrottle";
import { getVersion } from "@tauri-apps/api/app";
import { reloadIfMirrorWasStale } from "./hooks/settingsMirror";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { MixerIcon, SpeakerIcon } from "./icons";
import "./Overlay.css";
import { EdgeSurface } from "./components/EdgeSurface";
import { AltTab } from "./components/AltTab";
import { initTheme } from "./theme";

// ─── App Volume Mixer ───────────────────────────────────────────────────────

interface AudioSession {
	pid: number;
	name: string;
	process_path: string | null;
	volume: number;
	is_muted: boolean;
}

// Sliders can unmount or lose focus while a drag is in progress. Always drop
// their document listeners so an old slider cannot keep sending changes.
function useMouseSliderDrag(onMove: (clientY: number) => void, onEnd?: () => void) {
	const moveRef = useRef(onMove);
	const endRef = useRef(onEnd);
	const cleanupRef = useRef<(() => void) | null>(null);
	moveRef.current = onMove;
	endRef.current = onEnd;

	useEffect(() => () => cleanupRef.current?.(), []);

	return (clientY: number) => {
		cleanupRef.current?.();
		moveRef.current(clientY);
		const handleMove = (event: MouseEvent) => moveRef.current(event.clientY);
		const cleanup = () => {
			document.removeEventListener("mousemove", handleMove);
			document.removeEventListener("mouseup", cleanup);
			window.removeEventListener("blur", cleanup);
			cleanupRef.current = null;
			endRef.current?.();
		};
		cleanupRef.current = cleanup;
		document.addEventListener("mousemove", handleMove);
		document.addEventListener("mouseup", cleanup);
		window.addEventListener("blur", cleanup);
	};
}

function MixerTile({
	session,
	onVolumeChange,
	onMuteToggle,
	draggingRef
}: {
	session: AudioSession;
	onVolumeChange: (pid: number, volume: number) => void;
	onMuteToggle: (pid: number) => void;
	draggingRef: { current: number | null };
}) {
	const [icon, setIcon] = useState<string | null>(null);
	const [showPercentage, setShowPercentage] = useState(false);
	const barRef = useRef<HTMLDivElement>(null);
	const percentageTimeoutRef = useRef<any>(null);
	const lastPercentageRef = useRef<number | null>(null);

	useEffect(() => {
		if (!session.process_path) return;
		let alive = true;
		invoke<string | null>("get_app_icon", {
			path: session.process_path,
			name: session.name,
			hwnd: null
		})
			.then((data) => {
				if (alive) setIcon(data);
			})
			.catch(() => {});
		return () => {
			alive = false;
		};
	}, [session.process_path, session.name]);

	const percentage = Math.round((session.is_muted ? 0 : session.volume) * 100);

	// Flash the percentage in place of the app logo while its volume changes,
	// matching the main notch's action button.
	useEffect(() => {
		const previous = lastPercentageRef.current;
		lastPercentageRef.current = percentage;
		if (previous === null || previous === percentage) return;
		setShowPercentage(true);
		if (percentageTimeoutRef.current) clearTimeout(percentageTimeoutRef.current);
		percentageTimeoutRef.current = setTimeout(() => setShowPercentage(false), 1200);
		return () => {
			if (percentageTimeoutRef.current) clearTimeout(percentageTimeoutRef.current);
		};
	}, [percentage]);

	const volumeFromY = (clientY: number) => {
		if (!barRef.current) return;
		const rect = barRef.current.getBoundingClientRect();
		const relativeY = rect.bottom - clientY;
		onVolumeChange(session.pid, Math.max(0, Math.min(1, relativeY / rect.height)));
	};
	const startDrag = useMouseSliderDrag(volumeFromY, () => {
		draggingRef.current = null;
	});

	const handleMouseDown = (e: React.MouseEvent) => {
		startDrag(e.clientY);
		draggingRef.current = session.pid;
	};

	return (
		<div className="volume-mixer-tile">
			<div
				ref={barRef}
				className="volume-mixer-bar"
				onMouseDown={handleMouseDown}
				onTouchStart={(e) => volumeFromY(e.touches[0].clientY)}
				title={`${session.name} — ${percentage}%`}
				style={{ cursor: "pointer" }}
			>
				<motion.div
					className="volume-mixer-fill"
					initial={false}
					animate={{ height: `${percentage}%` }}
					transition={{ type: "spring", stiffness: 300, damping: 35 }}
				/>
			</div>
			<button
				className={`volume-mixer-action ${session.is_muted ? "muted" : ""} ${
					showPercentage ? "showing-percent" : ""
				}`}
				onClick={() => onMuteToggle(session.pid)}
				title={session.is_muted ? "Unmute" : "Mute"}
			>
				{icon ? (
					<img src={icon} alt="" draggable={false} />
				) : (
					<span className="volume-mixer-action-fallback">
						{session.name.charAt(0).toUpperCase()}
					</span>
				)}
				<span className="volume-mixer-action-pct">{percentage}%</span>
			</button>
		</div>
	);
}

// ─── Volume Notch ───────────────────────────────────────────────────────────

// Mixer panel geometry. The expanded card grows with the number of apps (one
// narrow column each) up to a max, so a single app doesn't open a wide card.
// `MIXER_PANEL_PADDING` must match the horizontal padding on .volume-mixer-list.
const MIXER_COLUMN_WIDTH = 44;
const MIXER_COLUMN_GAP = 4;
const MIXER_PANEL_PADDING = 8;
const MIXER_MAX_COLUMNS = 4;
const MIXER_EMPTY_COLUMNS = 2;

// Last fetched session list, so reopening the mixer renders at the right width
// immediately instead of growing out of the empty-state width.
let lastKnownSessions: AudioSession[] = [];

// ─── Unified Volume & Brightness Controls Notch ─────────────────────────────

const SunIcon = ({ brightness }: { brightness: number }) => (
	<motion.div
		className="brightness-icon-container"
		animate={{ rotate: (brightness / 100) * 180 }}
		transition={{ type: "spring", stiffness: 200, damping: 25 }}
	>
		<svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
			<circle cx="12" cy="12" r="5" stroke="currentColor" strokeWidth="2.5" />
			<path
				d="M12 2V4M12 20V22M4.93 4.93L6.34 6.34M17.66 17.66L19.07 19.07M2 12H4M20 12H22M4.93 19.07L6.34 17.66M17.66 6.34L19.07 4.93"
				stroke="currentColor"
				strokeWidth="2.5"
				strokeLinecap="round"
			/>
		</svg>
	</motion.div>
);

function ControlsNotch({
	volume,
	isMuted,
	onVolumeChange,
	mixerExpanded,
	onMixerExpandedChange,
	brightness,
	onBrightnessChange,
	volumeEnabled = true,
	brightnessEnabled = true,
	shadowEnabled = true,
	shadowIntensity = 0.5,
	shadowSpread = 0
}: {
	volume: number;
	isMuted: boolean;
	onVolumeChange: (vol: number) => void;
	mixerExpanded: boolean;
	onMixerExpandedChange: (expanded: boolean) => void;
	brightness: number;
	onBrightnessChange: (val: number) => void;
	volumeEnabled?: boolean;
	brightnessEnabled?: boolean;
	shadowEnabled?: boolean;
	shadowIntensity?: number;
	shadowSpread?: number;
}) {
	const percentage = Math.round(volume * 100);
	const volumeBarRef = useRef<HTMLDivElement>(null);
	const brightnessBarRef = useRef<HTMLDivElement>(null);
	const shellRef = useRef<HTMLDivElement>(null);
	const draggingRef = useRef<number | null>(null);

	const [sessions, setSessions] = useState<AudioSession[]>(lastKnownSessions);
	const [sessionsLoaded, setSessionsLoaded] = useState(false);
	const [sessionsError, setSessionsError] = useState(false);
	const [showPercentage, setShowPercentage] = useState(false);
	const percentageTimeoutRef = useRef<any>(null);

	const showBoth = volumeEnabled && brightnessEnabled;
	const baseWidth = showBoth ? 76 : 42;

	// Panel width follows the app count (empty state keeps room for the message).
	const mixerColumns =
		sessions.length === 0 ? MIXER_EMPTY_COLUMNS : Math.min(sessions.length, MIXER_MAX_COLUMNS);
	const mixerPanelWidth =
		MIXER_PANEL_PADDING * 2 +
		mixerColumns * MIXER_COLUMN_WIDTH +
		(mixerColumns - 1) * MIXER_COLUMN_GAP;

	// Flash the percentage in place of the icon whenever the volume changes.
	useEffect(() => {
		setShowPercentage(true);
		if (percentageTimeoutRef.current) clearTimeout(percentageTimeoutRef.current);
		percentageTimeoutRef.current = setTimeout(() => setShowPercentage(false), 1200);
		return () => {
			if (percentageTimeoutRef.current) clearTimeout(percentageTimeoutRef.current);
		};
	}, [volume]);

	// A slider drag can end anywhere; clear the drag marker globally.
	useEffect(() => {
		const clearDrag = () => {
			draggingRef.current = null;
		};
		window.addEventListener("pointerup", clearDrag);
		window.addEventListener("pointercancel", clearDrag);
		return () => {
			window.removeEventListener("pointerup", clearDrag);
			window.removeEventListener("pointercancel", clearDrag);
		};
	}, []);

	const refreshSessions = useCallback(() => {
		invoke<AudioSession[]>("get_audio_sessions")
			.then((list) => {
				lastKnownSessions = list;
				setSessions((prev) => {
					const prevByPid = new Map(prev.map((s) => [s.pid, s]));
					return list.map((session) => {
						if (draggingRef.current === session.pid) {
							const local = prevByPid.get(session.pid);
							if (local) {
								return { ...session, volume: local.volume, is_muted: local.is_muted };
							}
						}
						return session;
					});
				});
				setSessionsLoaded(true);
				setSessionsError(false);
			})
			.catch(() => {
				setSessionsLoaded(true);
				setSessionsError(true);
			});
	}, []);

	useEffect(() => {
		if (!mixerExpanded) return;
		refreshSessions();
		const interval = setInterval(refreshSessions, 2000);
		return () => clearInterval(interval);
	}, [mixerExpanded, refreshSessions]);

	// Report the shell bounds so the mouse hook keeps the card interactive.
	const expandedRef = useRef(mixerExpanded);
	useEffect(() => {
		expandedRef.current = mixerExpanded;
	}, [mixerExpanded]);

	const reportPanelBounds = useCallback(() => {
		if (!expandedRef.current) return;
		const el = shellRef.current;
		if (!el) return;
		const rect = el.getBoundingClientRect();
		invoke("set_volume_mixer_rect", {
			x: rect.x,
			y: rect.y,
			width: rect.width,
			height: rect.height
		}).catch(() => {});
	}, []);

	useLayoutEffect(() => {
		if (!mixerExpanded) return;
		reportPanelBounds();
		const el = shellRef.current;
		const observer = el ? new ResizeObserver(reportPanelBounds) : null;
		if (el && observer) observer.observe(el);
		return () => {
			observer?.disconnect();
			invoke("clear_volume_mixer_rect").catch(() => {});
		};
	}, [mixerExpanded, reportPanelBounds]);

	const pendingAppVolumes = useRef<Map<number, number>>(new Map());
	const appVolumeFlushRef = useRef<any>(null);

	const flushAppVolumes = useCallback(() => {
		appVolumeFlushRef.current = null;
		const pending = pendingAppVolumes.current;
		pendingAppVolumes.current = new Map();
		pending.forEach((volume, pid) => {
			invoke("set_app_volume", { pid, volume }).catch(() => {});
		});
	}, []);

	const handleAppVolumeChange = useCallback(
		(pid: number, newVol: number) => {
			setSessions((prev) =>
				prev.map((s) =>
					s.pid === pid ? { ...s, volume: newVol, is_muted: newVol === 0 ? s.is_muted : false } : s
				)
			);
			pendingAppVolumes.current.set(pid, newVol);
			if (appVolumeFlushRef.current === null) {
				appVolumeFlushRef.current = setTimeout(flushAppVolumes, 60);
			}
		},
		[flushAppVolumes]
	);

	useEffect(
		() => () => {
			if (appVolumeFlushRef.current !== null) {
				clearTimeout(appVolumeFlushRef.current);
				flushAppVolumes();
			}
		},
		[flushAppVolumes]
	);

	const handleAppMuteToggle = useCallback(
		(pid: number) => {
			const session = sessions.find((s) => s.pid === pid);
			const muted = !(session?.is_muted ?? false);
			setSessions((prev) => prev.map((s) => (s.pid === pid ? { ...s, is_muted: muted } : s)));
			invoke("set_app_mute", { pid, muted }).catch(() => {});
		},
		[sessions]
	);

	const handleVolumeBarInteraction = (e: React.MouseEvent | React.TouchEvent) => {
		if (!volumeBarRef.current) return;
		const rect = volumeBarRef.current.getBoundingClientRect();
		const clientY = "touches" in e ? e.touches[0].clientY : e.clientY;
		const relativeY = rect.bottom - clientY;
		const newVolume = Math.max(0, Math.min(1, relativeY / rect.height));
		onVolumeChange(newVolume);
	};

	const startVolumeDrag = useMouseSliderDrag((clientY) => {
		if (!volumeBarRef.current) return;
		const rect = volumeBarRef.current.getBoundingClientRect();
		const relativeY = rect.bottom - clientY;
		const newVolume = Math.max(0, Math.min(1, relativeY / rect.height));
		onVolumeChange(newVolume);
	});

	const handleBrightnessBarInteraction = (e: React.MouseEvent | React.TouchEvent) => {
		if (!brightnessBarRef.current) return;
		const rect = brightnessBarRef.current.getBoundingClientRect();
		const clientY = "touches" in e ? e.touches[0].clientY : e.clientY;
		const relativeY = rect.bottom - clientY;
		const newBrightness = Math.max(0, Math.min(100, (relativeY / rect.height) * 100));
		onBrightnessChange(newBrightness);
	};

	const startBrightnessDrag = useMouseSliderDrag((clientY) => {
		if (!brightnessBarRef.current) return;
		const rect = brightnessBarRef.current.getBoundingClientRect();
		const relativeY = rect.bottom - clientY;
		const newBrightness = Math.max(0, Math.min(100, (relativeY / rect.height) * 100));
		onBrightnessChange(newBrightness);
	});

	const handleVolumeWheel = (e: React.WheelEvent) => {
		e.stopPropagation();
		const delta = e.deltaY < 0 ? 0.02 : -0.02;
		const next = Math.max(0, Math.min(1, Math.round((volume + delta) * 100) / 100));
		onVolumeChange(next);
	};

	const handleBrightnessWheel = (e: React.WheelEvent) => {
		e.stopPropagation();
		const delta = e.deltaY < 0 ? 2 : -2;
		const next = Math.max(0, Math.min(100, Math.round(brightness + delta)));
		onBrightnessChange(next);
	};

	return (
		<motion.div
			className="controls-notch-wrapper"
			style={{ transformOrigin: "right center" }}
			initial={{ scaleX: 0, opacity: 0, y: "-50%" }}
			animate={{ scaleX: 1, opacity: 1, y: "-50%" }}
			exit={{
				scaleX: 0,
				opacity: 0,
				y: "-50%",
				transition: { duration: 0.35, ease: [0.32, 0.72, 0, 1] }
			}}
			transition={{ duration: 0.45, ease: [0.32, 0.72, 0, 1] }}
		>
			<EdgeSurface edge="right" />
			<motion.div
				ref={shellRef}
				className="controls-notch"
				style={{
					boxShadow: shadowEnabled
						? `-14px 0 35px ${shadowSpread}px rgba(0, 0, 0, ${(shadowIntensity * 0.7).toFixed(3)})`
						: "none"
				}}
				animate={{ width: mixerExpanded ? baseWidth + mixerPanelWidth : baseWidth }}
				transition={{ duration: 0.45, ease: [0.32, 0.72, 0, 1] }}
				onAnimationComplete={reportPanelBounds}
			>
				<AnimatePresence>
					{mixerExpanded && (
						<motion.div
							className="volume-mixer-panel"
							style={{ width: mixerPanelWidth }}
							initial={{ opacity: 0 }}
							animate={{ opacity: 1 }}
							exit={{
								opacity: 0,
								x: 18,
								transition: {
									x: { duration: 0.28, ease: [0.32, 0.72, 0, 1] },
									opacity: { duration: 0.18, delay: 0.1 }
								}
							}}
						>
							<div
								className="volume-mixer-list"
								style={{ gridTemplateColumns: `repeat(${mixerColumns}, 1fr)` }}
							>
								{sessions.length === 0 ? (
									<div className="volume-mixer-empty">
										{!sessionsLoaded
											? "Loading..."
											: sessionsError
												? "Couldn't read audio sessions"
												: "No apps with audio"}
									</div>
								) : (
									sessions.map((session) => (
										<MixerTile
											key={session.pid}
											session={session}
											onVolumeChange={handleAppVolumeChange}
											onMuteToggle={handleAppMuteToggle}
											draggingRef={draggingRef}
										/>
									))
								)}
							</div>
						</motion.div>
					)}
				</AnimatePresence>

				<div className="controls-notch-sliders" style={{ width: baseWidth }}>
					{volumeEnabled && (
						<div className="controls-column volume-column" onWheel={handleVolumeWheel}>
							<div
								ref={volumeBarRef}
								className="volume-notch-bar"
								onMouseDown={(e) => startVolumeDrag(e.clientY)}
								onTouchStart={handleVolumeBarInteraction}
								style={{ cursor: "pointer" }}
								title={`Volume: ${percentage}% (Scroll to adjust)`}
							>
								<motion.div
									className="volume-notch-fill"
									initial={false}
									animate={{ height: isMuted ? "0%" : `${percentage}%` }}
									transition={{ type: "spring", stiffness: 300, damping: 35 }}
								/>
							</div>
							<button
								className={`volume-notch-action ${mixerExpanded ? "active" : ""} ${
									showPercentage ? "showing-percent" : ""
								}`}
								onClick={(e) => {
									e.stopPropagation();
									onMixerExpandedChange(!mixerExpanded);
								}}
								title="App volume mixer"
							>
								<span className="volume-notch-action-icon">
									<SpeakerIcon size={16} muted={isMuted} />
								</span>
								<span className="volume-notch-action-mixer">
									<MixerIcon size={16} />
								</span>
								<span className="volume-notch-action-percent">
									{isMuted ? "0%" : `${percentage}%`}
								</span>
							</button>
						</div>
					)}

					{brightnessEnabled && (
						<div className="controls-column brightness-column" onWheel={handleBrightnessWheel}>
							<div
								ref={brightnessBarRef}
								className="brightness-notch-bar"
								onMouseDown={(e) => startBrightnessDrag(e.clientY)}
								onTouchStart={handleBrightnessBarInteraction}
								style={{ cursor: "pointer" }}
								title={`Brightness: ${brightness}% (Scroll to adjust)`}
							>
								<motion.div
									className="brightness-notch-fill"
									initial={false}
									animate={{ height: `${brightness}%` }}
									transition={{ type: "spring", stiffness: 300, damping: 35 }}
								/>
							</div>
							<div className="brightness-notch-icon">
								<SunIcon brightness={brightness} />
							</div>
						</div>
					)}
				</div>
			</motion.div>
		</motion.div>
	);
}

// ─── Main Overlay Component ─────────────────────────────────────────────────

function OverlayApp() {
	useEffect(() => {
		return initTheme();
	}, []);

	type Mode = "idle" | "controls" | "splash" | "updating";
	const [mode, setMode] = useState<Mode>("idle");
	const [altTabOpen, setAltTabOpen] = useState(false);
	const [updateStatus, setUpdateStatus] = useState<string>("checking");
	const [updateProgress, setUpdateProgress] = useState(0);

	// Volume state
	const [volume, setVolume] = useState(0.5);
	const [isMuted, setIsMuted] = useState(false);
	const [mixerExpanded, setMixerExpanded] = useState(false);
	const [volumeOverlayEnabled, setVolumeOverlayEnabled] = useState(
		() => localStorage.getItem("bloom-volume-overlay-enabled") !== "false"
	);
	const [volumeEdgeEnabled, setVolumeEdgeEnabled] = useState(
		() => localStorage.getItem("bloom-volume-edge-enabled") === "true"
	);

	// Brightness state
	const [brightness, setBrightness] = useState(50);
	const [brightnessOverlayEnabled, setBrightnessOverlayEnabled] = useState(
		() => localStorage.getItem("bloom-brightness-overlay-enabled") !== "false"
	);
	const [brightnessEdgeEnabled, setBrightnessEdgeEnabled] = useState(
		() => localStorage.getItem("bloom-brightness-edge-enabled") === "true"
	);
	const [overlayShadowEnabled, setOverlayShadowEnabled] = useState(
		() => localStorage.getItem("bloom-overlay-shadow-enabled") !== "false"
	);
	const [overlayShadowIntensity, setOverlayShadowIntensity] = useState(() => {
		const val = localStorage.getItem("bloom-overlay-shadow-intensity");
		return val !== null ? parseFloat(val) : 0.5;
	});
	const [overlayShadowSpread, setOverlayShadowSpread] = useState(() => {
		const val = localStorage.getItem("bloom-overlay-shadow-spread");
		return val !== null ? parseInt(val, 10) : 0;
	});

	// Screen Corners state (Camellia Desktop Rice style)
	const [cornersEnabled, setCornersEnabled] = useState(
		() => localStorage.getItem("bloom-corners-enabled") !== "false"
	);
	const [cornerSize, setCornerSize] = useState(
		() => parseInt(localStorage.getItem("bloom-corner-size") || "26", 10)
	);
	const [dockEnabled, setDockEnabled] = useState(
		() => localStorage.getItem("bloom-dock-enabled") !== "false"
	);
	const [dockDisplay, setDockDisplay] = useState(
		() => localStorage.getItem("bloom-dock-display") || "primary"
	);
	const [overlayDisplay, setOverlayDisplay] = useState(
		() => localStorage.getItem("bloom-overlay-display") || "primary"
	);

	// Shared state
	const [scale, setScale] = useState(() =>
		parseFloat(localStorage.getItem("bloom-scale") || "1.0")
	);
	const timeoutRef = useRef<any>(null);
	const hideWindowTimeoutRef = useRef<any>(null);
	const splashActiveRef = useRef(false);
	const mixerExpandedRef = useRef(false);

	const resetHideTimeout = useCallback(() => {
		// Keep the notch pinned while the mixer panel is open; it closes on
		// mouse leave via the edge-hover timeout instead.
		if (mixerExpandedRef.current) return;
		if (timeoutRef.current) clearTimeout(timeoutRef.current);
		timeoutRef.current = setTimeout(() => {
			if (!splashActiveRef.current) setMode("idle");
		}, 2000);
	}, []);

	// Load scale from settings
	useEffect(() => {
		invoke("load_settings")
			.then(async (settings: any) => {
				if (await reloadIfMirrorWasStale(settings)) return;
				if (settings && settings["bloom-scale"] !== undefined) {
					setScale(parseFloat(settings["bloom-scale"]));
				}
				if (settings && settings["bloom-brightness-overlay-enabled"] !== undefined) {
					setBrightnessOverlayEnabled(settings["bloom-brightness-overlay-enabled"] === "true");
				}
				if (settings && settings["bloom-volume-overlay-enabled"] !== undefined) {
					setVolumeOverlayEnabled(settings["bloom-volume-overlay-enabled"] === "true");
				}
				if (settings && settings["bloom-corners-enabled"] !== undefined) {
					setCornersEnabled(settings["bloom-corners-enabled"] !== "false");
				}
				if (settings && settings["bloom-corner-size"] !== undefined) {
					setCornerSize(parseInt(String(settings["bloom-corner-size"]), 10) || 26);
				}
				if (settings && settings["bloom-dock-enabled"] !== undefined) {
					setDockEnabled(settings["bloom-dock-enabled"] !== "false");
				}
				if (settings && settings["bloom-overlay-shadow-enabled"] !== undefined) {
					setOverlayShadowEnabled(settings["bloom-overlay-shadow-enabled"] !== "false");
				}
				if (settings && settings["bloom-overlay-shadow-intensity"] !== undefined) {
					setOverlayShadowIntensity(parseFloat(String(settings["bloom-overlay-shadow-intensity"])) || 0.5);
				}
				if (settings && settings["bloom-overlay-shadow-spread"] !== undefined) {
					setOverlayShadowSpread(parseInt(String(settings["bloom-overlay-shadow-spread"]), 10) || 0);
				}
			})
			.catch(console.error);
	}, []);

	// Seed the HUD with the live system volume; the system worker's only
	// startup event fires before this webview can register listeners.
	useEffect(() => {
		invoke<{ volume: number; is_muted: boolean }>("get_volume_state")
			.then((state) => {
				setVolume(state.volume);
				setIsMuted(state.is_muted);
			})
			.catch(() => {});
	}, []);

	// ── Splash Detection ──
	useEffect(() => {
		const firstRun = localStorage.getItem("bloom-first-run") === null;
		const storedVersion = localStorage.getItem("bloom-app-version");

		const showSplash = (version?: string) => {
			splashActiveRef.current = true;
			setMode("splash");
			invoke("set_splash_fullscreen", { fullscreen: true });
			if (version) localStorage.setItem("bloom-app-version", version);
			setTimeout(() => emit("splash-done"), 2800);
		};

		// First run or old version without version key — splash immediately
		if (firstRun || storedVersion === null) {
			showSplash();
			// Still try to store the version in the background
			getVersion()
				.then((v) => localStorage.setItem("bloom-app-version", v))
				.catch(() => {});
			return;
		}

		// Has version key — check if it matches
		getVersion()
			.then((currentVersion) => {
				if (storedVersion !== currentVersion) {
					showSplash(currentVersion);
				} else {
					emit("splash-done");
				}
			})
			.catch(() => {
				// Version check failed — let bloom start
				emit("splash-done");
			});
	}, []);

	const onSplashComplete = useCallback(() => {
		localStorage.setItem("bloom-first-run", "done");
		setTimeout(() => {
			splashActiveRef.current = false;
			setMode("idle");
			invoke("set_splash_fullscreen", { fullscreen: false });
		}, 300);
	}, []);

	// ── Event Listeners ──
	useEffect(() => {
		const preventContext = (e: MouseEvent) => e.preventDefault();
		document.addEventListener("contextmenu", preventContext);

		const volPromise = listen("volume-change", (event: any) => {
			if (splashActiveRef.current || !volumeOverlayEnabled) return;
			invoke("hide_native_osd");
			const { volume: newVolume, is_muted } = event.payload;
			setVolume(newVolume);
			setIsMuted(is_muted);
			setMode("controls");
			resetHideTimeout();
		});

		const volEdgePromise = listen<boolean>("volume-edge-hover", () => {
			// Right edge hover trigger disabled: controls are now in notch hover peek
			return;
		});

		const brightPromise = listen("brightness-change", (event: any) => {
			if (splashActiveRef.current || !brightnessOverlayEnabled) return;
			invoke("hide_native_osd");
			const { brightness: newBrightness } = event.payload;
			setBrightness(newBrightness);
			setMode("controls");
			resetHideTimeout();
		});

		const brightEdgePromise = listen<boolean>("brightness-edge-hover", () => {
			// Right edge hover trigger disabled: controls are now in notch hover peek
			return;
		});

		const autoUpdatePromise = listen<{ status: string; progress?: number }>(
			"auto-update-status",
			(event) => {
				const { status, progress } = event.payload;
				setUpdateStatus(status);
				if (progress !== undefined) setUpdateProgress(progress);

				if (status === "checking" || status === "downloading" || status === "installing") {
					splashActiveRef.current = true;
					setMode("updating");
					invoke("set_splash_fullscreen", { fullscreen: true });
				} else if (status === "done") {
					splashActiveRef.current = false;
					setMode("idle");
					invoke("set_splash_fullscreen", { fullscreen: false });
				}
			}
		);

		return () => {
			volPromise.then((fn) => fn());
			volEdgePromise.then((fn) => fn());
			brightPromise.then((fn) => fn());
			brightEdgePromise.then((fn) => fn());
			autoUpdatePromise.then((fn) => fn());
			document.removeEventListener("contextmenu", preventContext);
		};
	}, [
		volumeOverlayEnabled,
		volumeEdgeEnabled,
		brightnessOverlayEnabled,
		brightnessEdgeEnabled,
		resetHideTimeout
	]);

	useSettingsSync({
		"bloom-volume-overlay-enabled": setVolumeOverlayEnabled,
		"bloom-volume-edge-enabled": setVolumeEdgeEnabled,
		"bloom-brightness-overlay-enabled": setBrightnessOverlayEnabled,
		"bloom-brightness-edge-enabled": setBrightnessEdgeEnabled,
		"bloom-corners-enabled": (val: any) => setCornersEnabled(val !== "false" && val !== false),
		"bloom-corner-size": (val: any) => setCornerSize(parseInt(String(val), 10) || 26),
		"bloom-dock-enabled": (val: any) => setDockEnabled(val !== "false" && val !== false),
		"bloom-dock-display": (val: any) => setDockDisplay(String(val || "primary")),
		"bloom-overlay-display": (val: any) => setOverlayDisplay(String(val || "primary")),
		"bloom-overlay-shadow-enabled": (val: any) => setOverlayShadowEnabled(val !== "false" && val !== false),
		"bloom-overlay-shadow-intensity": (val: any) => setOverlayShadowIntensity(parseFloat(String(val)) || 0.5),
		"bloom-overlay-shadow-spread": (val: any) => setOverlayShadowSpread(parseInt(String(val), 10) || 0),
		"bloom-scale": setScale
	});

	// Side effects: reset overlay mode to idle when both overlays are disabled
	useEffect(() => {
		if (splashActiveRef.current) return;
		if (!volumeOverlayEnabled && !brightnessOverlayEnabled && mode === "controls") setMode("idle");
	}, [volumeOverlayEnabled, brightnessOverlayEnabled, mode]);

	useEffect(() => {
		const isControls = mode === "controls";
		invoke("set_controls_overlay_visible", { visible: isControls }).catch(() => {});
	}, [mode]);

	// ── Window Visibility Management ──
	useEffect(() => {
		const syncWindow = async () => {
			try {
				const appWindow = getCurrentWebviewWindow();
				if (hideWindowTimeoutRef.current) {
					clearTimeout(hideWindowTimeoutRef.current);
					hideWindowTimeoutRef.current = null;
				}

				if (mode === "idle" && !altTabOpen) {
					if (cornersEnabled) {
						// Keep overlay visible for click-through screen corners
						await invoke("sync_overlay_position");
						await appWindow.show();
					} else {
						// Wait for exit animation to finish before hiding
						hideWindowTimeoutRef.current = setTimeout(async () => {
							await appWindow.hide();
						}, 400);
					}
				} else {
					// Position the window first, then show
					await invoke("sync_overlay_position");
					await appWindow.show();
				}
			} catch (e) {
				console.error("Window management error:", e);
			}
		};

		// Don't manage window visibility during splash — Rust handles it
		if (mode !== "splash" && !splashActiveRef.current) {
			syncWindow();
		}

		return () => {
			if (hideWindowTimeoutRef.current) clearTimeout(hideWindowTimeoutRef.current);
		};
	}, [mode, cornersEnabled, altTabOpen]);

	// ── Volume Controls ──
	const sendVolume = useTrailingThrottle((newVol: number) => {
		invoke("set_volume", { volume: newVol }).catch(() => {});
	}, 50);
	const handleVolumeChange = useCallback(
		(newVol: number) => {
			setVolume(newVol);
			setIsMuted(newVol === 0);
			setMode("controls");
			resetHideTimeout();
			sendVolume(newVol);
		},
		[resetHideTimeout, sendVolume]
	);

	const handleMixerExpandedChange = useCallback(
		(expanded: boolean) => {
			mixerExpandedRef.current = expanded;
			setMixerExpanded(expanded);
			if (expanded) {
				// Cancel a hide that was scheduled before the mixer opened (e.g.
				// the edge-hover timeout) so opening it can't close it mid-click.
				if (timeoutRef.current) {
					clearTimeout(timeoutRef.current);
					timeoutRef.current = null;
				}
			} else {
				resetHideTimeout();
			}
		},
		[resetHideTimeout]
	);

	// Collapse the mixer only after the notch's exit animation finishes (see
	// onExitComplete on AnimatePresence) so an open panel retracts as one
	// surface. Splash/update modes unmount the overlay without an exit, so
	// reset there instead; otherwise the mixer would reopen expanded.
	const collapseMixer = useCallback(() => {
		mixerExpandedRef.current = false;
		setMixerExpanded(false);
	}, []);

	useEffect(() => {
		if ((mode === "splash" || mode === "updating") && mixerExpanded) {
			collapseMixer();
		}
	}, [mode, mixerExpanded, collapseMixer]);

	// ── Brightness Controls ──
	const sendBrightness = useTrailingThrottle((newBrightness: number) => {
		invoke("set_brightness", { brightness: Math.round(newBrightness) }).catch(() => {});
	}, 50);
	const handleBrightnessChange = useCallback(
		(newBrightness: number) => {
			setBrightness(newBrightness);
			setMode("controls");
			resetHideTimeout();
			sendBrightness(newBrightness);
		},
		[resetHideTimeout, sendBrightness]
	);

	const dockOnThisDisplay = dockEnabled && (
		dockDisplay === overlayDisplay ||
		(dockDisplay === "primary" && (!overlayDisplay || overlayDisplay === "primary")) ||
		(overlayDisplay === "primary" && (!dockDisplay || dockDisplay === "primary"))
	);

	return (
		<div className="overlay-container">
			{/* Splash Screen */}
			<AnimatePresence>
				{mode === "splash" && (
					<motion.div
						className="splash-screen"
						initial={{ opacity: 1 }}
						exit={{ opacity: 0 }}
						transition={{ duration: 0.3 }}
					>
						<motion.img
							src="/bloom.png"
							className="splash-logo"
							draggable={false}
							initial={{ scale: 0, opacity: 0, rotate: 0 }}
							animate={{
								scale: [0, 1.1, 1, 1.2, 1, 1, 0.2],
								opacity: [0, 1, 1, 1, 1, 1, 0],
								rotate: [0, 0, 0, 0, 0, 540, 1080]
							}}
							transition={{
								duration: 3.2,
								times: [0, 0.17, 0.3, 0.43, 0.56, 0.78, 1],
								ease: ["easeOut", "easeInOut", "easeInOut", "easeInOut", "linear", "linear"]
							}}
							onAnimationComplete={onSplashComplete}
						/>
					</motion.div>
				)}
			</AnimatePresence>

			{/* Auto-Update Splash */}
			<AnimatePresence>
				{mode === "updating" && (
					<motion.div
						className="update-splash"
						initial={{ opacity: 0 }}
						animate={{ opacity: 1 }}
						exit={{ opacity: 0 }}
						transition={{ duration: 0.3 }}
					>
						<img src="/bloom.png" className="update-splash-logo" alt="Bloom" />
						<p className="update-splash-text">
							{updateStatus === "checking" && "Checking for updates..."}
							{updateStatus === "downloading" && `Downloading update... ${updateProgress}%`}
							{updateStatus === "installing" && "Installing update..."}
						</p>
						{updateStatus === "downloading" && (
							<div className="update-progress-bar">
								<div className="update-progress-fill" style={{ width: `${updateProgress}%` }} />
							</div>
						)}
					</motion.div>
				)}
			</AnimatePresence>

			{/* Volume / Brightness Overlay */}
			{mode !== "splash" && mode !== "updating" && (
				<div
					style={{
						zoom: scale,
						height: "100%",
						display: "flex",
						alignItems: "center",
						justifyContent: "flex-end",
						width: "100%"
					}}
				>
					<AnimatePresence
						mode="wait"
						onExitComplete={() => {
							if (mixerExpandedRef.current) collapseMixer();
						}}
					>
						{mode === "controls" && (
							<ControlsNotch
								volume={volume}
								isMuted={isMuted}
								onVolumeChange={handleVolumeChange}
								mixerExpanded={mixerExpanded}
								onMixerExpandedChange={handleMixerExpandedChange}
								brightness={brightness}
								onBrightnessChange={handleBrightnessChange}
								volumeEnabled={volumeOverlayEnabled}
								brightnessEnabled={brightnessOverlayEnabled}
								shadowEnabled={overlayShadowEnabled}
								shadowIntensity={overlayShadowIntensity}
								shadowSpread={overlayShadowSpread}
								key="controls-island"
							/>
						)}
					</AnimatePresence>
				</div>
			)}

			{/* Alt+Tab Task Switcher */}
			{mode !== "splash" && mode !== "updating" && (
				<div style={{ position: "absolute", inset: 0, pointerEvents: "none", zoom: scale }}>
					<AltTab onOpenChange={setAltTabOpen} />
				</div>
			)}

			{/* Screen Corner Curves (Camellia Desktop Rice style) */}
			{cornersEnabled && mode !== "splash" && mode !== "updating" && (
				<div
					className="screen-corners-layer"
					style={{ "--corner-size": `${cornerSize}px` } as React.CSSProperties}
				>
					{/* When dock is enabled on this display, the outer left edge is covered by the sidebar; render inner corners adjacent to dock */}
					{dockOnThisDisplay ? (
						<>
							<div className="corner-screen corner-inner-tl" />
							<div className="corner-screen corner-inner-bl" />
						</>
					) : (
						<>
							<div className="corner-screen corner-tl" />
							<div className="corner-screen corner-bl" />
						</>
					)}

					{/* 2 Outer right screen corners */}
					<div className="corner-screen corner-tr" />
					<div className="corner-screen corner-br" />
				</div>
			)}
		</div>
	);
}

createRoot(document.getElementById("root")!).render(
	<StrictMode>
		<OverlayApp />
	</StrictMode>
);
