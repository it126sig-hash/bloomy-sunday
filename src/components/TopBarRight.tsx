import { useState, useEffect, useCallback, useRef } from "react";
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
import { WifiPopover } from "./WifiPopover";
import { ControlCenterPopover } from "./ControlCenterPopover";

interface WifiStatus {
	enabled: boolean;
	connected: boolean;
	ssid?: string;
}

interface TopBarRightProps {
	batteryLevel: number;
	isCharging: boolean;
	onActivePopupChange?: (hasPopup: boolean) => void;
}

type PopoverId = "systray" | "wifi" | "battery" | "control_center" | null;

export function TopBarRight({
	batteryLevel,
	isCharging,
	onActivePopupChange
}: TopBarRightProps) {
	const [activePopover, setActivePopover] = useState<PopoverId>(null);
	const [wifiStatus, setWifiStatus] = useState<WifiStatus>({
		enabled: true,
		connected: false,
		ssid: undefined
	});
	const containerRef = useRef<HTMLDivElement>(null);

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
		onActivePopupChange?.(activePopover !== null);
	}, [activePopover, onActivePopupChange]);

	// Close popovers on click outside or blur
	useEffect(() => {
		if (!activePopover) return;

		const handlePointerDown = (e: MouseEvent) => {
			if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
				setActivePopover(null);
			}
		};
		const handleBlur = () => setActivePopover(null);

		document.addEventListener("pointerdown", handlePointerDown);
		window.addEventListener("blur", handleBlur);
		return () => {
			document.removeEventListener("pointerdown", handlePointerDown);
			window.removeEventListener("blur", handleBlur);
		};
	}, [activePopover]);

	const togglePopover = (id: PopoverId, e: React.MouseEvent) => {
		e.stopPropagation();
		setActivePopover((prev) => (prev === id ? null : id));
	};

	const handleOpenSettings = async (e: React.MouseEvent) => {
		e.stopPropagation();
		setActivePopover(null);
		try {
			await invoke("open_settings_window");
		} catch (err) {
			console.error("Failed to open settings window:", err);
		}
	};

	const handleOpenNotifications = async (e: React.MouseEvent) => {
		e.stopPropagation();
		setActivePopover(null);
		try {
			await invoke("open_notification_center");
		} catch (err) {
			console.error("Failed to open notifications:", err);
		}
	};

	const handleControlCenterContextMenu = async (e: React.MouseEvent) => {
		e.preventDefault();
		e.stopPropagation();
		setActivePopover(null);
		try {
			// Right-click triggers Windows Quick Settings (Win+A)
			await invoke("open_quick_settings");
		} catch (err) {
			console.error("Failed to open Windows quick settings:", err);
		}
	};

	const handleToggleWifi = async () => {
		try {
			await invoke("wifi_toggle");
		} catch {
			// Ignore
		}
	};

	return (
		<div className="topbar-section topbar-right" ref={containerRef}>
			{/* 1. System Tray icon */}
			<div className="topbar-item-wrap">
				<button
					type="button"
					className={`topbar-btn topbar-tray-btn ${activePopover === "systray" ? "active" : ""}`}
					onClick={(e) => togglePopover("systray", e)}
					title="System Tray"
				>
					<Grid2X2 size={15} />
				</button>

				<SystrayPopover
					isOpen={activePopover === "systray"}
					onClose={() => setActivePopover(null)}
				/>
			</div>

			<span className="topbar-separator">|</span>

			{/* 2. Wi-Fi icon + SSID */}
			<div className="topbar-item-wrap">
				<button
					type="button"
					className={`topbar-btn topbar-wifi-btn ${activePopover === "wifi" ? "active" : ""}`}
					onClick={(e) => togglePopover("wifi", e)}
					title={`Wi-Fi: ${wifiStatus.connected ? wifiStatus.ssid || "Connected" : "Not connected"}\nClick to view networks`}
				>
					{wifiStatus.connected ? (
						<Wifi size={15} />
					) : (
						<WifiOff size={15} style={{ opacity: 0.5 }} />
					)}
					{wifiStatus.connected && wifiStatus.ssid && (
						<span className="topbar-stat-text topbar-wifi-ssid">{wifiStatus.ssid}</span>
					)}
				</button>

				<WifiPopover
					isOpen={activePopover === "wifi"}
					onClose={() => setActivePopover(null)}
					enabled={wifiStatus.enabled}
					onToggle={handleToggleWifi}
				/>
			</div>

			<span className="topbar-separator">|</span>

			{/* 3. Battery icon + level */}
			<div className="topbar-item-wrap">
				<button
					type="button"
					className={`topbar-btn topbar-battery-btn ${activePopover === "battery" ? "active" : ""}`}
					onClick={(e) => togglePopover("battery", e)}
					title={`Battery: ${batteryLevel}% ${isCharging ? "(Charging)" : ""}\nClick for Power Presets`}
				>
					{isCharging ? (
						<BatteryCharging size={15} style={{ color: "var(--c-accent)" }} />
					) : (
						<Battery size={15} />
					)}
					<span className="topbar-stat-text">{batteryLevel}%</span>
				</button>

				<PowerPresetsPopover
					isOpen={activePopover === "battery"}
					onClose={() => setActivePopover(null)}
					batteryLevel={batteryLevel}
					isCharging={isCharging}
				/>
			</div>

			<span className="topbar-separator">|</span>

			{/* 4. Control Center icon */}
			<div className="topbar-item-wrap">
				<button
					type="button"
					className={`topbar-btn topbar-cc-btn ${activePopover === "control_center" ? "active" : ""}`}
					onClick={(e) => togglePopover("control_center", e)}
					onContextMenu={handleControlCenterContextMenu}
					title="Control Center (Left-click: Bloom CC, Right-click: Windows Win+A)"
				>
					<SlidersHorizontal size={15} />
				</button>

				<ControlCenterPopover
					isOpen={activePopover === "control_center"}
					onClose={() => setActivePopover(null)}
					onOpenWifi={() => setActivePopover("wifi")}
				/>
			</div>

			<span className="topbar-separator">|</span>

			{/* 5. Notification Bell icon */}
			<button
				type="button"
				className="topbar-btn"
				onClick={handleOpenNotifications}
				title="Notifications"
			>
				<Bell size={15} />
			</button>

			<span className="topbar-separator">|</span>

			{/* 6. Bloom Settings icon (far right) */}
			<button
				type="button"
				className="topbar-btn"
				onClick={handleOpenSettings}
				title="Bloom Settings"
			>
				<Settings size={15} />
			</button>
		</div>
	);
}
