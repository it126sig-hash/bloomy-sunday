import { useState, useEffect, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
	Settings,
	Bell,
	SlidersHorizontal,
	Battery,
	BatteryCharging,
	Wifi,
	WifiOff,
	Grid2X2
} from "lucide-react";
import { PowerPresetsPopover } from "./PowerPresetsPopover";
import { SystrayPopover } from "./SystrayPopover";

interface WifiStatus {
	enabled: boolean;
	connected: boolean;
	ssid?: string;
}

interface TopBarRightProps {
	batteryLevel: number;
	isCharging: boolean;
	onWifiClick?: () => void;
	onActivePopupChange?: (hasPopup: boolean) => void;
}

export function TopBarRight({
	batteryLevel,
	isCharging,
	onWifiClick,
	onActivePopupChange
}: TopBarRightProps) {
	const [powerOpen, setPowerOpen] = useState(false);
	const [trayOpen, setTrayOpen] = useState(false);
	const [wifiStatus, setWifiStatus] = useState<WifiStatus>({
		enabled: true,
		connected: false,
		ssid: undefined
	});

	const fetchWifi = useCallback(async () => {
		try {
			const status = await invoke<WifiStatus>("get_wifi_status");
			setWifiStatus(status);
		} catch {
			// Ignore
		}
	}, []);

	useEffect(() => {
		void fetchWifi();
		const unlisten = listen("wifi-changed", () => {
			void fetchWifi();
		});
		const interval = setInterval(fetchWifi, 5000);
		return () => {
			clearInterval(interval);
			unlisten.then((f) => f());
		};
	}, [fetchWifi]);

	useEffect(() => {
		onActivePopupChange?.(powerOpen || trayOpen);
	}, [powerOpen, trayOpen, onActivePopupChange]);

	const handleOpenSettings = async (e: React.MouseEvent) => {
		e.stopPropagation();
		try {
			await invoke("open_settings_window");
		} catch (err) {
			console.error("Failed to open settings window:", err);
		}
	};

	const handleOpenNotifications = async (e: React.MouseEvent) => {
		e.stopPropagation();
		try {
			await invoke("open_notification_center");
		} catch (err) {
			console.error("Failed to open notifications:", err);
		}
	};

	const handleOpenControlPanel = async (e: React.MouseEvent) => {
		e.stopPropagation();
		try {
			await invoke("open_control_panel");
		} catch {
			await invoke("open_dock_extra", { kind: "folder", path: "control.exe" }).catch(() => {});
		}
	};

	const togglePowerPopover = (e: React.MouseEvent) => {
		e.stopPropagation();
		setTrayOpen(false);
		setPowerOpen((prev) => !prev);
	};

	const toggleTrayPopover = (e: React.MouseEvent) => {
		e.stopPropagation();
		setPowerOpen(false);
		setTrayOpen((prev) => !prev);
	};

	return (
		<div className="topbar-section topbar-right">
			{/* 1. Bloom Settings icon */}
			<button
				type="button"
				className="topbar-btn"
				onClick={handleOpenSettings}
				title="Bloom Settings"
			>
				<Settings size={15} />
			</button>

			<span className="topbar-separator">|</span>

			{/* 2. Notification Bell icon */}
			<button
				type="button"
				className="topbar-btn"
				onClick={handleOpenNotifications}
				title="Notifications"
			>
				<Bell size={15} />
			</button>

			<span className="topbar-separator">|</span>

			{/* 3. Control Panel icon */}
			<button
				type="button"
				className="topbar-btn"
				onClick={handleOpenControlPanel}
				title="Windows Control Panel"
			>
				<SlidersHorizontal size={15} />
			</button>

			<span className="topbar-separator">|</span>

			{/* 4. Battery icon + level */}
			<div className="topbar-item-wrap">
				<button
					type="button"
					className={`topbar-btn topbar-battery-btn ${powerOpen ? "active" : ""}`}
					onClick={togglePowerPopover}
					title={`Battery: ${batteryLevel}% ${isCharging ? "(Charging)" : ""}\nClick for Power Presets`}
				>
					{isCharging ? (
						<BatteryCharging size={15} style={{ color: "#34C759" }} />
					) : (
						<Battery size={15} />
					)}
					<span className="topbar-stat-text">{batteryLevel}%</span>
				</button>

				<PowerPresetsPopover
					isOpen={powerOpen}
					onClose={() => setPowerOpen(false)}
					batteryLevel={batteryLevel}
					isCharging={isCharging}
				/>
			</div>

			<span className="topbar-separator">|</span>

			{/* 5. Wi-Fi icon + SSID */}
			<button
				type="button"
				className="topbar-btn topbar-wifi-btn"
				onClick={(e) => {
					e.stopPropagation();
					setPowerOpen(false);
					setTrayOpen(false);
					onWifiClick?.();
				}}
				title={`Wi-Fi: ${wifiStatus.connected ? wifiStatus.ssid || "Connected" : "Not connected"}\nClick to open Wi-Fi settings`}
			>
				{wifiStatus.connected ? <Wifi size={15} /> : <WifiOff size={15} style={{ opacity: 0.5 }} />}
				{wifiStatus.connected && wifiStatus.ssid && (
					<span className="topbar-stat-text topbar-wifi-ssid">{wifiStatus.ssid}</span>
				)}
			</button>

			<span className="topbar-separator">|</span>

			{/* 6. System Tray icon */}
			<div className="topbar-item-wrap">
				<button
					type="button"
					className={`topbar-btn topbar-tray-btn ${trayOpen ? "active" : ""}`}
					onClick={toggleTrayPopover}
					title="System Tray"
				>
					<Grid2X2 size={15} />
				</button>

				<SystrayPopover isOpen={trayOpen} onClose={() => setTrayOpen(false)} />
			</div>
		</div>
	);
}
