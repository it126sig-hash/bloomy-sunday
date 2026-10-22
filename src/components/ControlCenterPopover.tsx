import { useState, useEffect, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
	Wifi,
	WifiOff,
	Bluetooth,
	BluetoothOff,
	Volume2,
	VolumeX,
	Sun,
	Moon,
	Play,
	Pause,
	SkipBack,
	SkipForward,
	Music,
	Settings,
	RotateCw,
	Activity,
	ChevronRight
} from "lucide-react";
import "./ControlCenter.css";

interface WifiStatus {
	enabled: boolean;
	connected: boolean;
	ssid?: string;
	ip?: string;
	vpn?: string;
}

interface MediaInfo {
	title: string;
	artist: string;
	is_playing: boolean;
	has_media: boolean;
	artwork?: string[];
}

interface ControlCenterPopoverProps {
	isOpen: boolean;
	onClose: () => void;
	onOpenWifi?: () => void;
}

export function ControlCenterPopover({
	isOpen,
	onClose: _onClose,
	onOpenWifi
}: ControlCenterPopoverProps) {
	const [volume, setVolume] = useState<number>(0.5);
	const [isMuted, setIsMuted] = useState<boolean>(false);
	const [brightness, setBrightness] = useState<number>(70);
	const [wifiStatus, setWifiStatus] = useState<WifiStatus>({
		enabled: true,
		connected: false
	});
	const [bluetoothEnabled, setBluetoothEnabled] = useState<boolean>(true);
	const [dndActive, setDndActive] = useState<boolean>(false);
	const [mediaInfo, setMediaInfo] = useState<MediaInfo>({
		title: "",
		artist: "",
		is_playing: false,
		has_media: false
	});

	// Fetch initial volume & brightness
	const fetchAudioAndDisplay = useCallback(async () => {
		try {
			const vol = await invoke<number>("get_volume");
			if (typeof vol === "number") setVolume(vol);
		} catch {
			// Ignore
		}
		try {
			const br = await invoke<number>("get_brightness");
			if (typeof br === "number") setBrightness(br);
		} catch {
			// Ignore
		}
		try {
			const ws = await invoke<WifiStatus>("get_wifi_status");
			setWifiStatus(ws);
		} catch {
			// Ignore
		}
		try {
			const bt = await invoke<boolean>("get_bluetooth_state");
			setBluetoothEnabled(bt);
		} catch {
			// Ignore
		}
	}, []);

	useEffect(() => {
		if (!isOpen) return;

		void fetchAudioAndDisplay();

		const unlistenVol = listen<{ volume: number; is_muted: boolean }>("volume-change", (e) => {
			setVolume(e.payload.volume);
			setIsMuted(e.payload.is_muted);
		});

		const unlistenBr = listen<{ brightness: number }>("brightness-change", (e) => {
			setBrightness(e.payload.brightness);
		});

		const unlistenWifi = listen("wifi-changed", () => {
			void invoke<WifiStatus>("get_wifi_status")
				.then((ws) => setWifiStatus(ws))
				.catch(() => {});
		});

		const unlistenBt = listen("bluetooth-changed", () => {
			void invoke<boolean>("get_bluetooth_state")
				.then((bt) => setBluetoothEnabled(bt))
				.catch(() => {});
		});

		const unlistenMedia = listen<MediaInfo>("media-update", (e) => {
			if (e.payload) setMediaInfo(e.payload);
		});

		return () => {
			unlistenVol.then((f) => f());
			unlistenBr.then((f) => f());
			unlistenWifi.then((f) => f());
			unlistenBt.then((f) => f());
			unlistenMedia.then((f) => f());
		};
	}, [isOpen, fetchAudioAndDisplay]);

	const handleVolumeChange = (newVal: number) => {
		setVolume(newVal);
		setIsMuted(false);
		void invoke("set_volume", { volume: newVal });
	};

	const handleBrightnessChange = (newVal: number) => {
		setBrightness(newVal);
		void invoke("set_brightness", { brightness: newVal });
	};

	const toggleWifi = async () => {
		try {
			const next = !wifiStatus.enabled;
			await invoke("set_wifi_state", { enabled: next });
			setWifiStatus((prev) => ({ ...prev, enabled: next }));
		} catch {
			// Ignore
		}
	};

	const toggleBluetooth = async () => {
		try {
			const next = !bluetoothEnabled;
			await invoke("set_bluetooth_state", { enabled: next });
			setBluetoothEnabled(next);
		} catch {
			// Ignore
		}
	};

	const handleMediaPlayPause = async (e: React.MouseEvent) => {
		e.stopPropagation();
		try {
			await invoke("media_play_pause");
			setMediaInfo((prev) => ({ ...prev, is_playing: !prev.is_playing }));
		} catch {
			// Ignore
		}
	};

	const handleMediaNext = async (e: React.MouseEvent) => {
		e.stopPropagation();
		try {
			await invoke("media_next");
		} catch {
			// Ignore
		}
	};

	const handleMediaPrev = async (e: React.MouseEvent) => {
		e.stopPropagation();
		try {
			await invoke("media_previous");
		} catch {
			// Ignore
		}
	};

	if (!isOpen) return null;

	return (
		<div className="control-center-panel" onClick={(e) => e.stopPropagation()}>
			{/* 2x2 Quick Toggles Grid */}
			<div className="cc-grid-section">
				{/* Wi-Fi Pill */}
				<div
					className={`cc-tile ${wifiStatus.enabled ? "active" : ""}`}
					onClick={toggleWifi}
					title={`Toggle Wi-Fi${wifiStatus.connected ? ` (${wifiStatus.ssid || "Connected"}${wifiStatus.ip ? ` - ${wifiStatus.ip}` : ""}${wifiStatus.vpn ? ` [VPN: ${wifiStatus.vpn}]` : ""})` : ""}`}
				>
					<div className="cc-tile-icon-wrap">
						{wifiStatus.enabled ? <Wifi size={16} /> : <WifiOff size={16} />}
					</div>
					<div className="cc-tile-text">
						<span className="cc-tile-title">Wi-Fi</span>
						<span className="cc-tile-status">
							{!wifiStatus.enabled
								? "Off"
								: wifiStatus.connected
									? wifiStatus.ssid || "Connected"
									: "Disconnected"}
						</span>
						{wifiStatus.connected && (wifiStatus.ip || wifiStatus.vpn) && (
							<span className="cc-tile-substatus">
								{wifiStatus.ip}
								{wifiStatus.vpn ? `${wifiStatus.ip ? " • " : ""}${wifiStatus.vpn}` : ""}
							</span>
						)}
					</div>
					{onOpenWifi && (
						<button
							type="button"
							className="cc-tile-more-btn"
							onClick={(e) => {
								e.stopPropagation();
								onOpenWifi();
							}}
							title="View Networks"
						>
							<ChevronRight size={14} />
						</button>
					)}
				</div>

				{/* Bluetooth Pill */}
				<div
					className={`cc-tile ${bluetoothEnabled ? "active" : ""}`}
					onClick={toggleBluetooth}
					title="Toggle Bluetooth"
				>
					<div className="cc-tile-icon-wrap">
						{bluetoothEnabled ? <Bluetooth size={16} /> : <BluetoothOff size={16} />}
					</div>
					<div className="cc-tile-text">
						<span className="cc-tile-title">Bluetooth</span>
						<span className="cc-tile-status">{bluetoothEnabled ? "On" : "Off"}</span>
					</div>
				</div>

				{/* Focus / DND Pill */}
				<div
					className={`cc-tile ${dndActive ? "active" : ""}`}
					onClick={() => setDndActive((prev) => !prev)}
					title="Do Not Disturb / Focus"
				>
					<div className="cc-tile-icon-wrap">
						<Moon size={16} />
					</div>
					<div className="cc-tile-text">
						<span className="cc-tile-title">Focus</span>
						<span className="cc-tile-status">{dndActive ? "On" : "Off"}</span>
					</div>
				</div>

				{/* System Settings Pill */}
				<div
					className="cc-tile"
					onClick={async () => {
						try {
							await invoke("open_system_action", { action: "settings" });
						} catch {
							await invoke("open_dock_extra", {
								kind: "settings",
								path: "ms-settings:"
							}).catch(() => {});
						}
					}}
					title="Windows Settings"
				>
					<div className="cc-tile-icon-wrap">
						<Settings size={16} />
					</div>
					<div className="cc-tile-text">
						<span className="cc-tile-title">Settings</span>
						<span className="cc-tile-status">System</span>
					</div>
				</div>
			</div>

			{/* Sliders Section */}
			<div className="cc-sliders-section">
				{/* Volume Slider */}
				<div className="cc-slider-card">
					<div className="cc-slider-label">
						{isMuted || volume === 0 ? (
							<VolumeX size={15} style={{ opacity: 0.6 }} />
						) : (
							<Volume2 size={15} />
						)}
						<span>Volume</span>
						<span className="cc-slider-val">{Math.round(volume * 100)}%</span>
					</div>
					<div className="cc-slider-track-wrap">
						<input
							type="range"
							min="0"
							max="1"
							step="0.01"
							value={volume}
							onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
							className="cc-slider-input"
						/>
						<div className="cc-slider-fill" style={{ width: `${Math.round(volume * 100)}%` }} />
					</div>
				</div>

				{/* Brightness Slider */}
				<div className="cc-slider-card">
					<div className="cc-slider-label">
						<Sun size={15} />
						<span>Brightness</span>
						<span className="cc-slider-val">{brightness}%</span>
					</div>
					<div className="cc-slider-track-wrap">
						<input
							type="range"
							min="0"
							max="100"
							step="1"
							value={brightness}
							onChange={(e) => handleBrightnessChange(parseInt(e.target.value))}
							className="cc-slider-input"
						/>
						<div className="cc-slider-fill" style={{ width: `${brightness}%` }} />
					</div>
				</div>
			</div>

			{/* Media Player Card (if media present) */}
			{mediaInfo.has_media && (
				<div className="cc-media-card">
					<div className="cc-media-info">
						{mediaInfo.artwork && mediaInfo.artwork[0] ? (
							<img src={mediaInfo.artwork[0]} alt="" className="cc-media-art" />
						) : (
							<div className="cc-media-placeholder">
								<Music size={16} />
							</div>
						)}
						<div className="cc-media-meta">
							<span className="cc-media-title">{mediaInfo.title || "Unknown Track"}</span>
							<span className="cc-media-artist">{mediaInfo.artist || "Unknown Artist"}</span>
						</div>
					</div>
					<div className="cc-media-controls">
						<button
							type="button"
							className="cc-media-btn"
							onClick={handleMediaPrev}
							title="Previous Track"
						>
							<SkipBack size={14} />
						</button>
						<button
							type="button"
							className="cc-media-btn cc-media-btn-play"
							onClick={handleMediaPlayPause}
							title={mediaInfo.is_playing ? "Pause" : "Play"}
						>
							{mediaInfo.is_playing ? <Pause size={14} /> : <Play size={14} />}
						</button>
						<button
							type="button"
							className="cc-media-btn"
							onClick={handleMediaNext}
							title="Next Track"
						>
							<SkipForward size={14} />
						</button>
					</div>
				</div>
			)}

			{/* Bottom Actions Row */}
			<div className="cc-bottom-actions">
				<button
					type="button"
					className="cc-bottom-btn"
					onClick={async () => {
						try {
							await invoke("open_dock_extra", {
								kind: "folder",
								path: "taskmgr.exe"
							});
						} catch {
							// Ignore
						}
					}}
					title="Task Manager"
				>
					<Activity size={13} />
					<span>Task Mgr</span>
				</button>

				<button
					type="button"
					className="cc-bottom-btn"
					onClick={async () => {
						try {
							await invoke("open_control_panel");
						} catch {
							await invoke("open_dock_extra", {
								kind: "folder",
								path: "control.exe"
							}).catch(() => {});
						}
					}}
					title="Control Panel"
				>
					<span>Control Panel</span>
				</button>

				<button
					type="button"
					className="cc-bottom-btn"
					onClick={() => invoke("restart_bloom").catch(() => {})}
					title="Restart Bloom"
				>
					<RotateCw size={13} />
					<span>Restart</span>
				</button>
			</div>
		</div>
	);
}
