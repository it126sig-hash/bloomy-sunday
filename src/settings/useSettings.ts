import { useState, useEffect, useCallback, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen, emit } from "@tauri-apps/api/event";
import { getVersion } from "@tauri-apps/api/app";
import type { UpdateCheckResult } from "../updater";
import type { MonitorPayload } from "./types";
import { useSettingsSync } from "../hooks/useSettingsSync";
import { reloadIfMirrorWasStale } from "../hooks/settingsMirror";
import { hexToHsl } from "../theme";
import {
	addCustomFolder,
	removeCustomFolder,
	toggleEnabledFolder,
	DEFAULT_ENABLED_FOLDERS
} from "../dockExtras";

function readBool(val: string | null): boolean {
	return val === "true";
}

export function useSettings() {
	const [saveError, setSaveError] = useState(
		() => sessionStorage.getItem("bloom-settings-save-error") !== null
	);
	const saveQueue = useRef<Promise<void>>(Promise.resolve());
	const saveFailed = useRef(false);
	const [autostart, setAutostart] = useState(false);
	const [weatherEnabled, setWeatherEnabled] = useState(true);
	const [musicModeEnabled, setMusicModeEnabled] = useState(true);
	const [notchHoverExpand, setNotchHoverExpand] = useState(
		() => localStorage.getItem("bloom-notch-hover-expand") !== "false"
	);
	const [notchTriggerIndicator, setNotchTriggerIndicator] = useState(
		() => localStorage.getItem("bloom-notch-trigger-indicator") !== "false"
	);
	const [notchTriggerWidth, setNotchTriggerWidth] = useState(() => {
		const val = localStorage.getItem("bloom-notch-trigger-indicator-width");
		return val !== null ? parseInt(val, 10) : 120;
	});
	const [notchTriggerHeight, setNotchTriggerHeight] = useState(() => {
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
	const [performanceMode, setPerformanceMode] = useState(
		() => localStorage.getItem("bloom-performance-mode") === "true"
	);
	const [shelfPersist, setShelfPersist] = useState(
		() => localStorage.getItem("bloom-shelf-persist") === "true"
	);
	const [volumeOverlayEnabled, setVolumeOverlayEnabled] = useState(true);
	const [volumeEdgeEnabled, setVolumeEdgeEnabled] = useState(
		() => localStorage.getItem("bloom-volume-edge-enabled") === "true"
	);
	const [brightnessOverlayEnabled, setBrightnessOverlayEnabled] = useState(
		() => localStorage.getItem("bloom-brightness-overlay-enabled") !== "false"
	);
	const [brightnessEdgeEnabled, setBrightnessEdgeEnabled] = useState(
		() => localStorage.getItem("bloom-brightness-edge-enabled") === "true"
	);
	const [cornersEnabled, setCornersEnabled] = useState(
		() => localStorage.getItem("bloom-corners-enabled") === "true"
	);
	const [cornerSize, setCornerSize] = useState(
		() => parseInt(localStorage.getItem("bloom-corner-size") || "26", 10)
	);
	const [screenBorderEnabled, setScreenBorderEnabled] = useState(
		() => localStorage.getItem("bloom-screen-border-enabled") !== "false"
	);
	const [screenBorderWidth, setScreenBorderWidth] = useState(
		() => parseFloat(localStorage.getItem("bloom-screen-border-width") || "1.5")
	);
	const [screenBorderColor, setScreenBorderColor] = useState(
		() => localStorage.getItem("bloom-screen-border-color") || "rgba(255, 255, 255, 0.15)"
	);
	const [screenBorderRadius, setScreenBorderRadius] = useState(
		() => parseFloat(localStorage.getItem("bloom-screen-border-radius") || "18")
	);
	const [screenBorderInset, setScreenBorderInset] = useState(
		() => parseFloat(localStorage.getItem("bloom-screen-border-inset") || "8")
	);
	const [showUpdateIndicator, setShowUpdateIndicator] = useState(
		() => localStorage.getItem("bloom-show-update-indicator") !== "false"
	);
	const [timeFormat24h, setTimeFormat24h] = useState(
		() => localStorage.getItem("bloom-time-format-24h") === "true"
	);
	const [tempUnitFahrenheit, setTempUnitFahrenheit] = useState(false);
	const [cityName, setCityName] = useState("");
	const [citySearchResults, setCitySearchResults] = useState<
		Array<{ name: string; country: string; latitude: number; longitude: number }>
	>([]);
	const [showCityDropdown, setShowCityDropdown] = useState(false);
	const [dockEnabled, setDockEnabled] = useState(true);
	const [dockPreviewEnabled, setDockPreviewEnabled] = useState(true);
	const [dockSeparatorEnabled, setDockSeparatorEnabled] = useState(
		() => localStorage.getItem("bloom-dock-separator-enabled") !== "false"
	);
	const [dockSeparateBrowserProfiles, setDockSeparateBrowserProfiles] = useState(
		() => localStorage.getItem("bloom-dock-separate-browser-profiles") !== "false"
	);
	const [startIcon, setStartIcon] = useState(
		() => localStorage.getItem("bloom-start-icon") || "default"
	);
	const [dockWinNumberEnabled, setDockWinNumberEnabled] = useState(
		() => localStorage.getItem("bloom-dock-win-number-enabled") !== "false"
	);
	const [alttabEnabled, setAlttabEnabled] = useState(
		() => localStorage.getItem("bloom-alttab-enabled") !== "false"
	);
	const [alttabConfirmOnRelease, setAlttabConfirmOnRelease] = useState(
		() => localStorage.getItem("bloom-alttab-confirm-on-release") !== "false"
	);
	const [alttabEdgeTrigger, setAlttabEdgeTrigger] = useState(
		() => localStorage.getItem("bloom-alttab-edge-trigger") === "true"
	);
	const [dockPosition, setDockPosition] = useState(
		() => {
			const position = localStorage.getItem("bloom-dock-position");
			return position === "right" || position === "top" || position === "bottom" ? position : "left";
		}
	);
	const [notchPosition, setNotchPosition] = useState(
		() => (localStorage.getItem("bloom-notch-position") === "bottom" ? "bottom" : "top")
	);
	const [monitors, setMonitors] = useState<MonitorPayload[]>([]);
	const [notchDisplay, setNotchDisplay] = useState(
		() => localStorage.getItem("bloom-notch-display") || "primary"
	);
	const [dockDisplay, setDockDisplay] = useState(
		() => localStorage.getItem("bloom-dock-display") || "primary"
	);
	const [overlayDisplay, setOverlayDisplay] = useState(
		() => localStorage.getItem("bloom-overlay-display") || "primary"
	);
	const [alttabPosition, setAlttabPosition] = useState(
		() => (localStorage.getItem("bloom-alttab-position") === "left" ? "left" : "right")
	);
	const [dockExtrasPosition, setDockExtrasPosition] = useState(
		() => localStorage.getItem("bloom-dock-extras-position") || "off"
	);
	const [dockExtrasDrives, setDockExtrasDrives] = useState(
		() => localStorage.getItem("bloom-dock-extras-drives") !== "false"
	);
	const [dockExtrasRecycleBin, setDockExtrasRecycleBin] = useState(
		() => localStorage.getItem("bloom-dock-extras-recycle-bin") !== "false"
	);
	const [dockExtrasFolders, setDockExtrasFolders] = useState(
		() => localStorage.getItem("bloom-dock-extras-folders") ?? DEFAULT_ENABLED_FOLDERS
	);
	const [dockExtrasCustomFolders, setDockExtrasCustomFolders] = useState(
		() => localStorage.getItem("bloom-dock-extras-custom-folders") || "[]"
	);
	const [dockMode, setDockMode] = useState(() => {
		// "smart" is the fresh-install default — keep in step with App.tsx,
		// Dock.tsx, and the backend fallback in commands.rs.
		const raw = localStorage.getItem("bloom-dock-mode") || "smart";
		return raw === "auto-hide" ? "smart" : raw;
	});
	const [dockEdgeDelay, setDockEdgeDelay] = useState(() => {
		const val = localStorage.getItem("bloom-dock-edge-delay");
		return val !== null ? parseInt(val) : 200;
	});
	const [notchMode, setNotchMode] = useState("fixed");
	const [notchEdgeDelay, setNotchEdgeDelay] = useState(() => {
		const val = localStorage.getItem("bloom-notch-edge-delay");
		return val !== null ? parseInt(val) : 200;
	});
	const [lowBatteryThreshold, setLowBatteryThreshold] = useState(20);
	const [updateStatus, setUpdateStatus] = useState<
		"idle" | "checking" | "available" | "uptodate" | "error" | "downloading" | "installing"
	>("idle");
	const [updateVersion, setUpdateVersion] = useState("");
	const [appVersion, setAppVersion] = useState("");
	const [autoUpdate, setAutoUpdate] = useState(
		() => localStorage.getItem("bloom-auto-update") === "true"
	);
	const [scale, setScale] = useState(() =>
		parseFloat(localStorage.getItem("bloom-scale") || "1.0")
	);
	const [themeMode, setThemeMode] = useState(
		() => localStorage.getItem("bloom-theme-mode") || "dark"
	);
	const [themeColor, setThemeColor] = useState(
		() => localStorage.getItem("bloom-theme-color") || "#007aff"
	);
	const [themeTextColor, setThemeTextColor] = useState(
		() => localStorage.getItem("bloom-theme-text-color") || "#ffffff"
	);
	const [themeAccentColor, setThemeAccentColor] = useState(
		() => localStorage.getItem("bloom-theme-accent-color") || "#e2869b"
	);
	const [themeOpacity, setThemeOpacity] = useState(() => {
		const val = localStorage.getItem("bloom-theme-opacity");
		return val !== null ? parseFloat(val) : 0.8;
	});
	const [themeSaturation, setThemeSaturation] = useState(() => {
		const val = localStorage.getItem("bloom-theme-saturation");
		return val !== null ? parseFloat(val) : 0.5;
	});
	const [themeBrightness, setThemeBrightness] = useState(() => {
		const val = localStorage.getItem("bloom-theme-brightness");
		return val !== null ? parseFloat(val) : 0.15;
	});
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
	const [alttabShadowEnabled, setAlttabShadowEnabled] = useState(
		() => localStorage.getItem("bloom-alttab-shadow-enabled") !== "false"
	);
	const [alttabShadowIntensity, setAlttabShadowIntensity] = useState(() => {
		const val = localStorage.getItem("bloom-alttab-shadow-intensity");
		return val !== null ? parseFloat(val) : 0.5;
	});
	const [alttabShadowSpread, setAlttabShadowSpread] = useState(() => {
		const val = localStorage.getItem("bloom-alttab-shadow-spread");
		return val !== null ? parseInt(val, 10) : 0;
	});
	const [exportStatus, setExportStatus] = useState<"idle" | "exporting" | "success" | "error">(
		"idle"
	);
	const [importStatus, setImportStatus] = useState<"idle" | "importing" | "success" | "error">(
		"idle"
	);

	// ── Load all settings from backend + localStorage ──
	const loadAllSettings = useCallback(async () => {
		try {
			const settings: Record<string, string> = await invoke("load_settings");
			if (await reloadIfMirrorWasStale(settings)) return;
			const getVal = (key: string) => {
				const val = settings[key];
				if (val !== undefined && val !== null) return String(val);
				return localStorage.getItem(key);
			};

			const apply = <T>(
				val: string | null,
				setter: (v: T) => void,
				transform: (v: string) => T
			) => {
				if (val !== null) setter(transform(val));
			};

			apply(getVal("bloom-weather-enabled"), setWeatherEnabled, readBool);
			apply(getVal("bloom-music-mode-enabled"), setMusicModeEnabled, readBool);
			apply(getVal("bloom-notch-hover-expand"), setNotchHoverExpand, readBool);
			apply(getVal("bloom-notch-trigger-indicator"), setNotchTriggerIndicator, readBool);
			apply(getVal("bloom-notch-trigger-indicator-width"), setNotchTriggerWidth, (v) => parseInt(v, 10) || 120);
			apply(getVal("bloom-notch-trigger-indicator-height"), setNotchTriggerHeight, (v) => parseInt(v, 10) || 3);
			apply(getVal("bloom-notch-remember-tab"), setNotchRememberTab, readBool);
			apply(getVal("bloom-notch-default-tab"), setNotchDefaultTab, (v) => parseInt(v, 10) || 0);
			apply(getVal("bloom-shelf-persist"), setShelfPersist, readBool);
			apply(getVal("bloom-performance-mode"), setPerformanceMode, readBool);
			apply(getVal("bloom-volume-overlay-enabled"), setVolumeOverlayEnabled, readBool);
			apply(getVal("bloom-brightness-overlay-enabled"), setBrightnessOverlayEnabled, readBool);
			apply(getVal("bloom-corners-enabled"), setCornersEnabled, readBool);
			apply(getVal("bloom-corner-size"), setCornerSize, (v) => parseInt(v, 10) || 26);
			apply(getVal("bloom-screen-border-enabled"), setScreenBorderEnabled, readBool);
			apply(getVal("bloom-screen-border-width"), setScreenBorderWidth, parseFloat);
			apply(getVal("bloom-screen-border-color"), setScreenBorderColor, (v) => v);
			apply(getVal("bloom-screen-border-radius"), setScreenBorderRadius, parseFloat);
			apply(getVal("bloom-screen-border-inset"), setScreenBorderInset, parseFloat);
			apply(getVal("bloom-time-format-24h"), setTimeFormat24h, readBool);
			apply(getVal("bloom-show-update-indicator"), setShowUpdateIndicator, readBool);
			apply(getVal("bloom-auto-update"), setAutoUpdate, readBool);
			apply(getVal("bloom-volume-edge-enabled"), setVolumeEdgeEnabled, readBool);
			apply(getVal("bloom-brightness-edge-enabled"), setBrightnessEdgeEnabled, readBool);
			apply(getVal("bloom-dock-enabled"), setDockEnabled, readBool);
			apply(getVal("bloom-dock-preview-enabled"), setDockPreviewEnabled, readBool);
			apply(getVal("bloom-dock-separator-enabled"), setDockSeparatorEnabled, readBool);
			apply(getVal("bloom-dock-separate-browser-profiles"), setDockSeparateBrowserProfiles, readBool);
			apply(getVal("bloom-start-icon"), setStartIcon, (v) => v);
			apply(getVal("bloom-dock-win-number-enabled"), setDockWinNumberEnabled, readBool);
			apply(getVal("bloom-alttab-enabled"), setAlttabEnabled, readBool);
			apply(getVal("bloom-alttab-confirm-on-release"), setAlttabConfirmOnRelease, readBool);
			apply(getVal("bloom-alttab-edge-trigger"), setAlttabEdgeTrigger, readBool);
			apply(getVal("bloom-dock-position"), setDockPosition, (v) => v);
			apply(getVal("bloom-notch-position"), setNotchPosition, (v) => v);
			apply(getVal("bloom-alttab-position"), setAlttabPosition, (v) => v);
			apply(getVal("bloom-dock-extras-position"), setDockExtrasPosition, (v) => v);
			apply(getVal("bloom-dock-extras-drives"), setDockExtrasDrives, readBool);
			apply(getVal("bloom-dock-extras-recycle-bin"), setDockExtrasRecycleBin, readBool);
			apply(getVal("bloom-dock-extras-folders"), setDockExtrasFolders, (v) => v);
			apply(getVal("bloom-dock-extras-custom-folders"), setDockExtrasCustomFolders, (v) => v);
			apply(getVal("bloom-dock-shadow-enabled"), setDockShadowEnabled, readBool);
			apply(getVal("bloom-dock-shadow-intensity"), setDockShadowIntensity, parseFloat);
			apply(getVal("bloom-dock-shadow-spread"), setDockShadowSpread, (v) => parseInt(v, 10) || 0);
			apply(getVal("bloom-notch-shadow-enabled"), setNotchShadowEnabled, readBool);
			apply(getVal("bloom-notch-shadow-intensity"), setNotchShadowIntensity, parseFloat);
			apply(getVal("bloom-notch-shadow-spread"), setNotchShadowSpread, (v) => parseInt(v, 10) || 0);
			apply(getVal("bloom-overlay-shadow-enabled"), setOverlayShadowEnabled, readBool);
			apply(getVal("bloom-overlay-shadow-intensity"), setOverlayShadowIntensity, parseFloat);
			apply(getVal("bloom-overlay-shadow-spread"), setOverlayShadowSpread, (v) => parseInt(v, 10) || 0);
			apply(getVal("bloom-alttab-shadow-enabled"), setAlttabShadowEnabled, readBool);
			apply(getVal("bloom-alttab-shadow-intensity"), setAlttabShadowIntensity, parseFloat);
			apply(getVal("bloom-alttab-shadow-spread"), setAlttabShadowSpread, (v) => parseInt(v, 10) || 0);

			apply(getVal("bloom-temp-unit"), setTempUnitFahrenheit, (v) => v === "fahrenheit");
			apply(getVal("bloom-scale"), setScale, parseFloat);
			apply(getVal("bloom-low-battery-threshold"), setLowBatteryThreshold, parseInt);

			apply(getVal("bloom-notch-mode"), setNotchMode, (v) => (v === "auto-hide" ? "smart" : v));
			apply(getVal("bloom-notch-edge-delay"), setNotchEdgeDelay, parseInt);
			apply(getVal("bloom-dock-mode"), setDockMode, (v) => (v === "auto-hide" ? "smart" : v));
			apply(getVal("bloom-dock-edge-delay"), setDockEdgeDelay, parseInt);

			const savedCity = getVal("bloom-weather-city");
			if (savedCity) setCityName(savedCity);

			apply(getVal("bloom-theme-mode"), setThemeMode, (v) => v);
			apply(getVal("bloom-theme-color"), setThemeColor, (v) => v);
			apply(getVal("bloom-theme-text-color"), setThemeTextColor, (v) => v);
			apply(getVal("bloom-theme-accent-color"), setThemeAccentColor, (v) => v);
			apply(getVal("bloom-theme-opacity"), setThemeOpacity, parseFloat);
			apply(getVal("bloom-theme-saturation"), setThemeSaturation, parseFloat);
			apply(getVal("bloom-theme-brightness"), setThemeBrightness, parseFloat);
		} catch (e) {
			console.error("Failed to load settings:", e);
		}
	}, []);

	// The file write is authoritative. Serialize controls that change several
	// settings, and update the local mirror only after the backend confirms the
	// write. A failed save reloads the page from persisted values and leaves a
	// visible error instead of keeping an optimistic control value on screen.
	const saveSetting = (key: string, value: string | null): Promise<boolean> => {
		const operation = saveQueue.current.then(async () => {
			if (saveFailed.current) return false;
			try {
				await invoke<void>("save_setting", { key, value });
			} catch (error) {
				console.error(`Failed to save ${key}:`, error);
				saveFailed.current = true;
				sessionStorage.setItem("bloom-settings-save-error", "true");
				setSaveError(true);
				window.setTimeout(() => window.location.reload(), 0);
				return false;
			}
			try {
				if (value === null) localStorage.removeItem(key);
				else localStorage.setItem(key, value);
				sessionStorage.removeItem("bloom-settings-save-error");
			} catch (error) {
				// The file is saved; a mirror failure must not be reported as a failed write.
				console.warn("Settings mirror update failed:", error);
			}
			setSaveError(false);
			return true;
		});
		saveQueue.current = operation.then(() => {});
		return operation;
	};

	// Coordinates only need the backend settings file. Keep them out of the
	// browser's localStorage mirror while preserving the same queued/error path.
	const saveLocation = (key: "bloom-weather-lat" | "bloom-weather-lon", value: string | null): Promise<boolean> => {
		const operation = saveQueue.current.then(async () => {
			if (saveFailed.current) return false;
			try {
				await invoke<void>("save_setting", { key, value });
			} catch (error) {
				console.error(`Failed to save ${key}:`, error);
				saveFailed.current = true;
				sessionStorage.setItem("bloom-settings-save-error", "true");
				setSaveError(true);
				window.setTimeout(() => window.location.reload(), 0);
				return false;
			}
			try {
				localStorage.removeItem(key);
				sessionStorage.removeItem("bloom-settings-save-error");
			} catch (error) {
				console.warn("Settings mirror cleanup failed:", error);
			}
			setSaveError(false);
			return true;
		});
		saveQueue.current = operation.then(() => {});
		return operation;
	};

	const dismissSaveError = () => {
		sessionStorage.removeItem("bloom-settings-save-error");
		setSaveError(false);
	};

	// ── Initialize on mount ──
	useEffect(() => {
		loadAllSettings();

		invoke<boolean>("is_autostart_enabled")
			.then(setAutostart)
			.catch(() => {});

		getVersion()
			.then((ver) => setAppVersion(ver || "3.1.2"))
			.catch(() => setAppVersion("3.1.2"));

		checkForUpdates(false);

		const fetchMonitors = () => {
			invoke<MonitorPayload[]>("get_available_monitors")
				.then(setMonitors)
				.catch(() => {});
		};
		fetchMonitors();
		window.addEventListener("focus", fetchMonitors);
		return () => {
			window.removeEventListener("focus", fetchMonitors);
		};
	}, []);

	// ── Sync settings from other windows ──
	useSettingsSync({
		"bloom-dock-mode": setDockMode,
		"bloom-dock-edge-delay": setDockEdgeDelay,
		"bloom-notch-mode": setNotchMode,
		"bloom-notch-edge-delay": setNotchEdgeDelay,
		"bloom-notch-trigger-indicator": setNotchTriggerIndicator,
		"bloom-notch-trigger-indicator-width": setNotchTriggerWidth,
		"bloom-notch-trigger-indicator-height": setNotchTriggerHeight,
		"bloom-dock-enabled": setDockEnabled,
		"bloom-dock-separator-enabled": setDockSeparatorEnabled,
		"bloom-dock-separate-browser-profiles": setDockSeparateBrowserProfiles,
		"bloom-start-icon": setStartIcon,
		"bloom-dock-preview-enabled": setDockPreviewEnabled,
		"bloom-dock-win-number-enabled": setDockWinNumberEnabled,
		"bloom-alttab-enabled": setAlttabEnabled,
		"bloom-alttab-confirm-on-release": setAlttabConfirmOnRelease,
		"bloom-alttab-edge-trigger": setAlttabEdgeTrigger,
		"bloom-dock-position": (v) => setDockPosition(v === "right" || v === "top" || v === "bottom" ? v : "left"),
		"bloom-notch-position": (v) => setNotchPosition(v === "bottom" ? "bottom" : "top"),
		"bloom-notch-display": (v: unknown) => setNotchDisplay(String(v || "primary")),
		"bloom-dock-display": (v: unknown) => setDockDisplay(String(v || "primary")),
		"bloom-overlay-display": (v: unknown) => setOverlayDisplay(String(v || "primary")),
		"bloom-alttab-position": (v) => setAlttabPosition(v === "left" ? "left" : "right"),
		"bloom-dock-extras-position": setDockExtrasPosition,
		"bloom-dock-extras-drives": setDockExtrasDrives,
		"bloom-dock-extras-recycle-bin": setDockExtrasRecycleBin,
		"bloom-dock-extras-folders": setDockExtrasFolders,
		"bloom-dock-extras-custom-folders": setDockExtrasCustomFolders,
		"bloom-weather-enabled": setWeatherEnabled,
		"bloom-music-mode-enabled": setMusicModeEnabled,
		"bloom-notch-hover-expand": setNotchHoverExpand,
		"bloom-notch-remember-tab": setNotchRememberTab,
		"bloom-notch-default-tab": (v: unknown) => {
			const tab = parseInt(String(v), 10) || 0;
			setNotchDefaultTab(Math.min(tab === 3 ? 2 : tab, 2));
		},
		"bloom-shelf-persist": setShelfPersist,
		"bloom-performance-mode": setPerformanceMode,
		"bloom-corners-enabled": setCornersEnabled,
		"bloom-corner-size": (v) => setCornerSize(parseInt(String(v), 10) || 26),
		"bloom-screen-border-enabled": setScreenBorderEnabled,
		"bloom-screen-border-width": setScreenBorderWidth,
		"bloom-screen-border-color": setScreenBorderColor,
		"bloom-screen-border-radius": setScreenBorderRadius,
		"bloom-screen-border-inset": setScreenBorderInset,
		"bloom-show-update-indicator": setShowUpdateIndicator,
		"bloom-time-format-24h": setTimeFormat24h,
		"bloom-low-battery-threshold": setLowBatteryThreshold,
		"bloom-scale": setScale,
		"bloom-temp-unit": (v) => setTempUnitFahrenheit(v === "fahrenheit"),
		"bloom-auto-update": setAutoUpdate,
		"bloom-volume-overlay-enabled": setVolumeOverlayEnabled,
		"bloom-volume-edge-enabled": setVolumeEdgeEnabled,
		"bloom-brightness-overlay-enabled": setBrightnessOverlayEnabled,
		"bloom-brightness-edge-enabled": setBrightnessEdgeEnabled,
		"bloom-theme-mode": setThemeMode,
		"bloom-theme-color": setThemeColor,
		"bloom-theme-text-color": setThemeTextColor,
		"bloom-theme-accent-color": setThemeAccentColor,
		"bloom-theme-opacity": setThemeOpacity,
		"bloom-theme-saturation": setThemeSaturation,
		"bloom-theme-brightness": setThemeBrightness,
		"bloom-dock-shadow-enabled": setDockShadowEnabled,
		"bloom-dock-shadow-intensity": setDockShadowIntensity,
		"bloom-dock-shadow-spread": (v) => setDockShadowSpread(parseInt(String(v), 10) || 0),
		"bloom-notch-shadow-enabled": setNotchShadowEnabled,
		"bloom-notch-shadow-intensity": setNotchShadowIntensity,
		"bloom-notch-shadow-spread": (v) => setNotchShadowSpread(parseInt(String(v), 10) || 0),
		"bloom-overlay-shadow-enabled": setOverlayShadowEnabled,
		"bloom-overlay-shadow-intensity": setOverlayShadowIntensity,
		"bloom-overlay-shadow-spread": (v) => setOverlayShadowSpread(parseInt(String(v), 10) || 0),
		"bloom-alttab-shadow-enabled": setAlttabShadowEnabled,
		"bloom-alttab-shadow-intensity": setAlttabShadowIntensity,
		"bloom-alttab-shadow-spread": (v) => setAlttabShadowSpread(parseInt(String(v), 10) || 0),
		"bloom-weather-city": (v) => setCityName(v || "")
	});

	// ── Listen for system accent changes (adaptive theme) ──
	useEffect(() => {
		const unlisten = listen<string>("system-accent-changed", (event) => {
			const mode = localStorage.getItem("bloom-theme-mode") || "dark";
			if (mode === "adaptive") {
				try {
					const hsl = hexToHsl(event.payload);
					setThemeSaturation(hsl.s / 100);
					setThemeBrightness(hsl.l / 100);
				} catch (e) {
					console.error("Failed to parse system accent color change HSL:", e);
				}
			}
		});
		return () => {
			unlisten.then((fn) => fn());
		};
	}, []);

	// ── City search debounce ──
	useEffect(() => {
		if (cityName.trim().length < 2) {
			setCitySearchResults([]);
			setShowCityDropdown(false);
			return;
		}

		const timeout = setTimeout(async () => {
			try {
				const res = await fetch(
					`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityName)}&count=5&language=en&format=json`
				);
				const data = await res.json();
				if (data.results && data.results.length > 0) {
					setCitySearchResults(
						data.results.map((r: any) => ({
							name: r.name,
							country: r.country || "",
							latitude: r.latitude,
							longitude: r.longitude
						}))
					);
					setShowCityDropdown(true);
				} else {
					setCitySearchResults([]);
				}
			} catch {
				setCitySearchResults([]);
			}
		}, 300);

		return () => clearTimeout(timeout);
	}, [cityName]);

	// ── Update checker ──
	const checkForUpdates = async (manual = true) => {
		setUpdateStatus("checking");
		try {
			const result = await invoke<UpdateCheckResult>("check_for_updates", { force: manual });
			if (result.available) {
				setUpdateStatus("available");
				setUpdateVersion(result.version ?? "");
			} else {
				setUpdateStatus("uptodate");
			}
		} catch (e) {
			console.error("Updater error:", e);
			setUpdateStatus("error");
		}
	};

	const installUpdate = async () => {
		try {
			setUpdateStatus("downloading");
			await invoke("install_update");
			setUpdateStatus("idle");
		} catch (e) {
			console.error(e);
			setUpdateStatus("error");
		}
	};

	// Reflect install progress triggered from any window (including auto-update).
	useEffect(() => {
		const unlisten = listen<{ status: string; progress?: number }>(
			"auto-update-status",
			(event) => {
				switch (event.payload.status) {
					case "downloading":
						setUpdateStatus("downloading");
						break;
					case "installing":
						setUpdateStatus("installing");
						break;
					case "done":
						setUpdateStatus((prev) =>
							prev === "downloading" || prev === "installing" ? "idle" : prev
						);
						break;
				}
			}
		);
		return () => {
			unlisten.then((fn) => fn());
		};
	}, []);

	// ── Autostart ──
	const toggleAutostart = async () => {
		try {
			const currentlyEnabled = await invoke<boolean>("is_autostart_enabled");
			const nextState = !currentlyEnabled;
			await invoke("set_autostart", { enabled: nextState });
			setAutostart(nextState);
		} catch (err) {
			console.error("Failed to toggle autostart:", err);
		}
	};

	// ── Simple boolean toggles ──
	const toggleWeather = () => {
		const next = !weatherEnabled;
		setWeatherEnabled(next);
		saveSetting("bloom-weather-enabled", String(next));
	};

	const toggleMusicMode = () => {
		const next = !musicModeEnabled;
		setMusicModeEnabled(next);
		saveSetting("bloom-music-mode-enabled", String(next));
	};

	const toggleNotchHoverExpand = () => {
		const next = !notchHoverExpand;
		setNotchHoverExpand(next);
		saveSetting("bloom-notch-hover-expand", String(next));
	};

	const toggleNotchRememberTab = () => {
		const next = !notchRememberTab;
		setNotchRememberTab(next);
		saveSetting("bloom-notch-remember-tab", String(next));
	};

	const changeNotchDefaultTab = (tab: number) => {
		const next = Math.max(0, Math.min(tab, 2));
		setNotchDefaultTab(next);
		saveSetting("bloom-notch-default-tab", String(next));
	};

	const togglePerformanceMode = () => {
		const next = !performanceMode;
		setPerformanceMode(next);
		saveSetting("bloom-performance-mode", String(next));
	};

	const toggleShelfPersist = () => {
		const next = !shelfPersist;
		setShelfPersist(next);
		saveSetting("bloom-shelf-persist", String(next));
	};

	const toggleVolumeOverlay = () => {
		const next = !volumeOverlayEnabled;
		setVolumeOverlayEnabled(next);
		saveSetting("bloom-volume-overlay-enabled", String(next));
	};

	const toggleVolumeEdge = () => {
		const next = !volumeEdgeEnabled;
		setVolumeEdgeEnabled(next);
		saveSetting("bloom-volume-edge-enabled", String(next));
	};

	const toggleBrightnessOverlay = () => {
		const next = !brightnessOverlayEnabled;
		setBrightnessOverlayEnabled(next);
		saveSetting("bloom-brightness-overlay-enabled", String(next));
	};

	const toggleBrightnessEdge = () => {
		const next = !brightnessEdgeEnabled;
		setBrightnessEdgeEnabled(next);
		saveSetting("bloom-brightness-edge-enabled", String(next));
	};

	const toggleCorners = () => {
		const next = !cornersEnabled;
		setCornersEnabled(next);
		saveSetting("bloom-corners-enabled", String(next));
	};

	const handleCornerSizeChange = (val: number) => {
		setCornerSize(val);
		saveSetting("bloom-corner-size", String(val));
	};

	const toggleScreenBorder = () => {
		const next = !screenBorderEnabled;
		setScreenBorderEnabled(next);
		saveSetting("bloom-screen-border-enabled", String(next));
	};

	const handleScreenBorderWidthChange = (val: number) => {
		setScreenBorderWidth(val);
		saveSetting("bloom-screen-border-width", String(val));
	};

	const handleScreenBorderColorChange = (val: string) => {
		setScreenBorderColor(val);
		saveSetting("bloom-screen-border-color", val);
	};

	const handleScreenBorderRadiusChange = (val: number) => {
		setScreenBorderRadius(val);
		saveSetting("bloom-screen-border-radius", String(val));
	};

	const handleScreenBorderInsetChange = (val: number) => {
		setScreenBorderInset(val);
		saveSetting("bloom-screen-border-inset", String(val));
	};

	const toggleUpdateIndicator = () => {
		const next = !showUpdateIndicator;
		setShowUpdateIndicator(next);
		saveSetting("bloom-show-update-indicator", String(next));
	};

	const toggleTimeFormat24h = () => {
		const next = !timeFormat24h;
		setTimeFormat24h(next);
		saveSetting("bloom-time-format-24h", String(next));
	};

	const toggleTempUnit = () => {
		const next = !tempUnitFahrenheit;
		setTempUnitFahrenheit(next);
		saveSetting("bloom-temp-unit", next ? "fahrenheit" : "celsius");
	};

	const toggleDock = () => {
		const next = !dockEnabled;
		setDockEnabled(next);
		saveSetting("bloom-dock-enabled", String(next));
	};

	const toggleDockPreview = () => {
		const next = !dockPreviewEnabled;
		setDockPreviewEnabled(next);
		saveSetting("bloom-dock-preview-enabled", String(next));
	};

	const toggleDockSeparator = () => {
		const next = !dockSeparatorEnabled;
		setDockSeparatorEnabled(next);
		saveSetting("bloom-dock-separator-enabled", String(next));
	};

	const toggleDockSeparateBrowserProfiles = () => {
		const next = !dockSeparateBrowserProfiles;
		setDockSeparateBrowserProfiles(next);
		saveSetting("bloom-dock-separate-browser-profiles", String(next));
	};

	const handleStartIconChange = (icon: string) => {
		setStartIcon(icon);
		saveSetting("bloom-start-icon", icon);
	};

	const toggleDockWinNumber = () => {
		const next = !dockWinNumberEnabled;
		setDockWinNumberEnabled(next);
		saveSetting("bloom-dock-win-number-enabled", String(next));
	};

	const toggleAlttab = () => {
		const next = !alttabEnabled;
		setAlttabEnabled(next);
		saveSetting("bloom-alttab-enabled", String(next));
	};

	const toggleAlttabConfirmOnRelease = () => {
		const next = !alttabConfirmOnRelease;
		setAlttabConfirmOnRelease(next);
		saveSetting("bloom-alttab-confirm-on-release", String(next));
	};

	const toggleAlttabEdgeTrigger = () => {
		const next = !alttabEdgeTrigger;
		setAlttabEdgeTrigger(next);
		saveSetting("bloom-alttab-edge-trigger", String(next));
	};

	const handleDockExtrasPositionChange = (position: string) => {
		setDockExtrasPosition(position);
		saveSetting("bloom-dock-extras-position", position);
	};

	const toggleDockExtrasDrives = () => {
		const next = !dockExtrasDrives;
		setDockExtrasDrives(next);
		saveSetting("bloom-dock-extras-drives", String(next));
	};

	const toggleDockExtrasRecycleBin = () => {
		const next = !dockExtrasRecycleBin;
		setDockExtrasRecycleBin(next);
		saveSetting("bloom-dock-extras-recycle-bin", String(next));
	};

	const toggleDockExtraFolder = (id: string) => {
		const next = toggleEnabledFolder(dockExtrasFolders, id);
		setDockExtrasFolders(next);
		saveSetting("bloom-dock-extras-folders", next);
	};

	const handleAddDockExtraFolder = async () => {
		try {
			const { open: openDialog } = await import("@tauri-apps/plugin-dialog");
			const selected = await openDialog({
				title: "Add a folder to the dock",
				directory: true,
				multiple: false
			});
			if (typeof selected === "string") {
				const next = addCustomFolder(dockExtrasCustomFolders, selected);
				setDockExtrasCustomFolders(next);
				saveSetting("bloom-dock-extras-custom-folders", next);
			}
		} catch (e) {
			console.error("Folder picker failed:", e);
		}
	};

	const handleRemoveDockExtraFolder = (path: string) => {
		const next = removeCustomFolder(dockExtrasCustomFolders, path);
		setDockExtrasCustomFolders(next);
		saveSetting("bloom-dock-extras-custom-folders", next);
	};

	const toggleAutoUpdate = () => {
		const next = !autoUpdate;
		setAutoUpdate(next);
		saveSetting("bloom-auto-update", String(next));
	};

	// ── Value setters ──
	const setDockModeValue = (newMode: string) => {
		setDockMode(newMode);
		saveSetting("bloom-dock-mode", newMode);
	};

	const setNotchModeValue = (newMode: string) => {
		setNotchMode(newMode);
		saveSetting("bloom-notch-mode", newMode);
	};

	const setDockPositionValue = (position: string) => {
		setDockPosition(position);
		saveSetting("bloom-dock-position", position);
	};

	const setNotchPositionValue = (position: string) => {
		setNotchPosition(position);
		saveSetting("bloom-notch-position", position);
	};

	const setNotchDisplayValue = (display: string) => {
		setNotchDisplay(display);
		saveSetting("bloom-notch-display", display);
	};

	const setDockDisplayValue = (display: string) => {
		setDockDisplay(display);
		saveSetting("bloom-dock-display", display);
	};

	const setOverlayDisplayValue = (display: string) => {
		setOverlayDisplay(display);
		saveSetting("bloom-overlay-display", display);
	};

	const setAlttabPositionValue = (position: string) => {
		setAlttabPosition(position);
		saveSetting("bloom-alttab-position", position);
	};

	const handleDockEdgeDelayChange = (val: number) => {
		setDockEdgeDelay(val);
		saveSetting("bloom-dock-edge-delay", val.toString());
	};

	const handleNotchEdgeDelayChange = (val: number) => {
		setNotchEdgeDelay(val);
		saveSetting("bloom-notch-edge-delay", val.toString());
	};

	const toggleNotchTriggerIndicator = () => {
		const next = !notchTriggerIndicator;
		setNotchTriggerIndicator(next);
		saveSetting("bloom-notch-trigger-indicator", String(next));
	};

	const handleNotchTriggerWidthChange = (val: number) => {
		setNotchTriggerWidth(val);
		saveSetting("bloom-notch-trigger-indicator-width", val.toString());
	};

	const handleNotchTriggerHeightChange = (val: number) => {
		setNotchTriggerHeight(val);
		saveSetting("bloom-notch-trigger-indicator-height", val.toString());
	};

	const handleThresholdChange = (val: number) => {
		setLowBatteryThreshold(val);
		saveSetting("bloom-low-battery-threshold", val.toString());
	};

	const handleScaleChange = (val: number) => {
		setScale(val);
		saveSetting("bloom-scale", val.toString());
	};

	// ── Theme handlers ──
	const handleThemeModeChange = async (mode: string) => {
		setThemeMode(mode);
		saveSetting("bloom-theme-mode", mode);

		if (mode === "adaptive") {
			try {
				const accentHex = await invoke<string>("get_system_accent_color");
				const hsl = hexToHsl(accentHex);
				setThemeSaturation(hsl.s / 100);
				saveSetting("bloom-theme-saturation", String(hsl.s / 100));
				setThemeBrightness(hsl.l / 100);
				saveSetting("bloom-theme-brightness", String(hsl.l / 100));
			} catch (e) {
				console.error("Failed to parse adaptive accent HSL:", e);
			}
		}
	};

	const handleThemeColorChange = (color: string) => {
		setThemeColor(color);
		saveSetting("bloom-theme-color", color);

		try {
			const hsl = hexToHsl(color);
			setThemeSaturation(hsl.s / 100);
			saveSetting("bloom-theme-saturation", String(hsl.s / 100));
			setThemeBrightness(hsl.l / 100);
			saveSetting("bloom-theme-brightness", String(hsl.l / 100));
		} catch (e) {
			console.error("Failed to parse custom color HSL:", e);
		}
	};

	const handleThemeTextColorChange = (color: string) => {
		setThemeTextColor(color);
		saveSetting("bloom-theme-text-color", color);
	};

	const handleThemeAccentColorChange = (color: string) => {
		setThemeAccentColor(color);
		saveSetting("bloom-theme-accent-color", color);
	};

	const handleOpacityChange = (value: number) => {
		setThemeOpacity(value);
		saveSetting("bloom-theme-opacity", String(value));
	};

	const handleSaturationChange = (value: number) => {
		setThemeSaturation(value);
		saveSetting("bloom-theme-saturation", String(value));
	};

	const handleBrightnessChange = (value: number) => {
		setThemeBrightness(value);
		saveSetting("bloom-theme-brightness", String(value));
	};

	// ── Shadow handlers ──
	const toggleDockShadow = () => {
		const next = !dockShadowEnabled;
		setDockShadowEnabled(next);
		saveSetting("bloom-dock-shadow-enabled", String(next));
	};
	const handleDockShadowIntensityChange = (val: number) => {
		setDockShadowIntensity(val);
		saveSetting("bloom-dock-shadow-intensity", String(val));
	};
	const handleDockShadowSpreadChange = (val: number) => {
		setDockShadowSpread(val);
		saveSetting("bloom-dock-shadow-spread", String(val));
	};

	const toggleNotchShadow = () => {
		const next = !notchShadowEnabled;
		setNotchShadowEnabled(next);
		saveSetting("bloom-notch-shadow-enabled", String(next));
	};
	const handleNotchShadowIntensityChange = (val: number) => {
		setNotchShadowIntensity(val);
		saveSetting("bloom-notch-shadow-intensity", String(val));
	};
	const handleNotchShadowSpreadChange = (val: number) => {
		setNotchShadowSpread(val);
		saveSetting("bloom-notch-shadow-spread", String(val));
	};

	const toggleOverlayShadow = () => {
		const next = !overlayShadowEnabled;
		setOverlayShadowEnabled(next);
		saveSetting("bloom-overlay-shadow-enabled", String(next));
	};
	const handleOverlayShadowIntensityChange = (val: number) => {
		setOverlayShadowIntensity(val);
		saveSetting("bloom-overlay-shadow-intensity", String(val));
	};
	const handleOverlayShadowSpreadChange = (val: number) => {
		setOverlayShadowSpread(val);
		saveSetting("bloom-overlay-shadow-spread", String(val));
	};

	const toggleAlttabShadow = () => {
		const next = !alttabShadowEnabled;
		setAlttabShadowEnabled(next);
		saveSetting("bloom-alttab-shadow-enabled", String(next));
	};
	const handleAlttabShadowIntensityChange = (val: number) => {
		setAlttabShadowIntensity(val);
		saveSetting("bloom-alttab-shadow-intensity", String(val));
	};
	const handleAlttabShadowSpreadChange = (val: number) => {
		setAlttabShadowSpread(val);
		saveSetting("bloom-alttab-shadow-spread", String(val));
	};

	// ── City search ──
	const selectCity = async (city: {
		name: string;
		country: string;
		latitude: number;
		longitude: number;
	}) => {
		setCityName(city.name);
		setShowCityDropdown(false);
		setCitySearchResults([]);
		const saved =
			(await saveLocation("bloom-weather-lat", city.latitude.toString())) &&
			(await saveLocation("bloom-weather-lon", city.longitude.toString())) &&
			(await saveSetting("bloom-weather-city", city.name));
		if (saved) emit("weather-refresh", { lat: city.latitude, lon: city.longitude });
	};

	const handleCityClear = async () => {
		setCityName("");
		setShowCityDropdown(false);
		setCitySearchResults([]);
		const saved =
			(await saveLocation("bloom-weather-lat", null)) &&
			(await saveLocation("bloom-weather-lon", null)) &&
			(await saveSetting("bloom-weather-city", null));
		if (saved) emit("weather-refresh", true);
	};

	// ── Reset to defaults ──
	const resetToDefaults = async () => {
		try {
			const { ask } = await import("@tauri-apps/plugin-dialog");
			const confirmed = await ask(
				"All settings return to their defaults and Bloomy Sunday restarts. Pinned apps and custom icons are kept.",
				{
					title: "Reset Bloomy Sunday to Defaults",
					kind: "warning",
					okLabel: "Reset and Restart",
					cancelLabel: "Cancel"
				}
			);
			if (!confirmed) return;

			await invoke("reset_settings");

			// settings.json is cleared, but every window also caches bloom keys
			// in localStorage; drop them so the restart can't resurrect values.
			// The first-run/version sentinels are lifecycle markers, not
			// preferences — keeping them avoids replaying the splash, which
			// would also re-trigger the first-run autostart enable.
			const keep = new Set(["bloom-first-run", "bloom-app-version"]);
			for (const key of Object.keys(localStorage)) {
				if (key.startsWith("bloom-") && !keep.has(key)) localStorage.removeItem(key);
			}

			await invoke("restart_bloom").catch(console.error);
		} catch (e) {
			console.error("Reset failed:", e);
		}
	};

	// ── Export / Import ──
	// The backend opens the native dialog and owns the file path, so these
	// cannot be used to read or write arbitrary files from a webview.
	const handleExportSettings = async () => {
		setExportStatus("exporting");
		try {
			const filePath = await invoke<string | null>("export_settings_to_file");
			if (filePath) {
				setExportStatus("success");
				setTimeout(() => setExportStatus("idle"), 2000);
			} else {
				setExportStatus("idle");
			}
		} catch (e) {
			console.error("Export failed:", e);
			setExportStatus("error");
			setTimeout(() => setExportStatus("idle"), 3000);
		}
	};

	const handleImportSettings = async () => {
		setImportStatus("importing");
		try {
			const filePath = await invoke<string | null>("import_settings_from_file");
			if (filePath) {
				await loadAllSettings();
				setImportStatus("success");
				setTimeout(() => setImportStatus("idle"), 2000);
			} else {
				setImportStatus("idle");
			}
		} catch (e) {
			console.error("Import failed:", e);
			setImportStatus("error");
			setTimeout(() => setImportStatus("idle"), 3000);
		}
	};

	return {
		saveError,
		dismissSaveError,
		// System
		autostart,
		toggleAutostart,
		autoUpdate,
		toggleAutoUpdate,
		lowBatteryThreshold,
		handleThresholdChange,
		timeFormat24h,
		toggleTimeFormat24h,
		showUpdateIndicator,
		toggleUpdateIndicator,
		scale,
		handleScaleChange,
		cornersEnabled,
		toggleCorners,
		cornerSize,
		handleCornerSizeChange,
		screenBorderEnabled,
		toggleScreenBorder,
		screenBorderWidth,
		handleScreenBorderWidthChange,
		screenBorderColor,
		handleScreenBorderColorChange,
		screenBorderRadius,
		handleScreenBorderRadiusChange,
		screenBorderInset,
		handleScreenBorderInsetChange,

		// Theme
		themeMode,
		handleThemeModeChange,
		themeColor,
		handleThemeColorChange,
		themeTextColor,
		handleThemeTextColorChange,
		themeAccentColor,
		handleThemeAccentColorChange,
		themeOpacity,
		handleOpacityChange,
		themeSaturation,
		handleSaturationChange,
		themeBrightness,
		handleBrightnessChange,

		// Shadows
		dockShadowEnabled,
		dockShadowIntensity,
		dockShadowSpread,
		toggleDockShadow,
		handleDockShadowIntensityChange,
		handleDockShadowSpreadChange,
		notchShadowEnabled,
		notchShadowIntensity,
		notchShadowSpread,
		toggleNotchShadow,
		handleNotchShadowIntensityChange,
		handleNotchShadowSpreadChange,
		overlayShadowEnabled,
		overlayShadowIntensity,
		overlayShadowSpread,
		toggleOverlayShadow,
		handleOverlayShadowIntensityChange,
		handleOverlayShadowSpreadChange,
		alttabShadowEnabled,
		alttabShadowIntensity,
		alttabShadowSpread,
		toggleAlttabShadow,
		handleAlttabShadowIntensityChange,
		handleAlttabShadowSpreadChange,

		// Notch
		notchMode,
		setNotchModeValue,
		notchPosition,
		setNotchPositionValue,
		notchEdgeDelay,
		handleNotchEdgeDelayChange,
		notchTriggerIndicator,
		toggleNotchTriggerIndicator,
		notchTriggerWidth,
		handleNotchTriggerWidthChange,
		notchTriggerHeight,
		handleNotchTriggerHeightChange,
		musicModeEnabled,
		toggleMusicMode,
		notchHoverExpand,
		toggleNotchHoverExpand,
		notchRememberTab,
		toggleNotchRememberTab,
		notchDefaultTab,
		changeNotchDefaultTab,
		shelfPersist,
		toggleShelfPersist,
		performanceMode,
		togglePerformanceMode,

		// Weather
		weatherEnabled,
		toggleWeather,
		tempUnitFahrenheit,
		toggleTempUnit,
		cityName,
		setCityName,
		citySearchResults,
		showCityDropdown,
		setShowCityDropdown,
		selectCity,
		handleCityClear,

		monitors,
		notchDisplay,
		setNotchDisplayValue,
		dockDisplay,
		setDockDisplayValue,
		overlayDisplay,
		setOverlayDisplayValue,

		// Dock
		dockEnabled,
		toggleDock,
		dockPosition,
		setDockPositionValue,
		dockMode,
		setDockModeValue,
		dockEdgeDelay,
		handleDockEdgeDelayChange,
		dockPreviewEnabled,
		toggleDockPreview,
		dockSeparatorEnabled,
		toggleDockSeparator,
		dockSeparateBrowserProfiles,
		toggleDockSeparateBrowserProfiles,
		startIcon,
		handleStartIconChange,
		dockWinNumberEnabled,
		toggleDockWinNumber,
		alttabEnabled,
		toggleAlttab,
		alttabConfirmOnRelease,
		toggleAlttabConfirmOnRelease,
		alttabEdgeTrigger,
		toggleAlttabEdgeTrigger,
		alttabPosition,
		setAlttabPositionValue,
		dockExtrasPosition,
		handleDockExtrasPositionChange,
		dockExtrasDrives,
		toggleDockExtrasDrives,
		dockExtrasRecycleBin,
		toggleDockExtrasRecycleBin,
		dockExtrasFolders,
		toggleDockExtraFolder,
		dockExtrasCustomFolders,
		handleAddDockExtraFolder,
		handleRemoveDockExtraFolder,

		// Overlays
		volumeOverlayEnabled,
		toggleVolumeOverlay,
		volumeEdgeEnabled,
		toggleVolumeEdge,
		brightnessOverlayEnabled,
		toggleBrightnessOverlay,
		brightnessEdgeEnabled,
		toggleBrightnessEdge,

		// Updates
		updateStatus,
		updateVersion,
		appVersion,
		checkForUpdates,
		installUpdate,

		// Import / Export
		exportStatus,
		importStatus,
		handleExportSettings,
		handleImportSettings,

		// Utilities
		restartBloom: () => invoke("restart_bloom"),
		resetToDefaults,
		quitBloom: () => invoke("quit_bloom")
	};
}
