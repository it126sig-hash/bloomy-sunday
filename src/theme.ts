import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { reloadIfMirrorWasStale } from "./hooks/settingsMirror";

// Convert a hex color string to rgba with a specified alpha
function hexToRgba(hex: string, alpha: number): string {
	hex = hex.replace("#", "");
	if (hex.length === 3) {
		hex = hex
			.split("")
			.map((char) => char + char)
			.join("");
	}
	const r = parseInt(hex.substring(0, 2), 16) || 0;
	const g = parseInt(hex.substring(2, 4), 16) || 0;
	const b = parseInt(hex.substring(4, 6), 16) || 0;
	return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export interface HSL {
	h: number;
	s: number;
	l: number;
}

// Convert Hex to HSL
export function hexToHsl(hex: string): HSL {
	hex = hex.replace("#", "");
	if (hex.length === 3) {
		hex = hex
			.split("")
			.map((char) => char + char)
			.join("");
	}
	const r = (parseInt(hex.substring(0, 2), 16) || 0) / 255;
	const g = (parseInt(hex.substring(2, 4), 16) || 0) / 255;
	const b = (parseInt(hex.substring(4, 6), 16) || 0) / 255;

	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);
	let h = 0;
	let s = 0;
	const l = (max + min) / 2;

	if (max !== min) {
		const d = max - min;
		s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
		switch (max) {
			case r:
				h = (g - b) / d + (g < b ? 6 : 0);
				break;
			case g:
				h = (b - r) / d + 2;
				break;
			case b:
				h = (r - g) / d + 4;
				break;
		}
		h /= 6;
	}

	return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

// Convert HSL back to Hex color string
function hslToHex(h: number, s: number, l: number): string {
	s /= 100;
	l /= 100;
	const c = (1 - Math.abs(2 * l - 1)) * s;
	const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
	const m = l - c / 2;
	let r = 0,
		g = 0,
		b = 0;

	if (0 <= h && h < 60) {
		r = c;
		g = x;
		b = 0;
	} else if (60 <= h && h < 120) {
		r = x;
		g = c;
		b = 0;
	} else if (120 <= h && h < 180) {
		r = 0;
		g = c;
		b = x;
	} else if (180 <= h && h < 240) {
		r = 0;
		g = x;
		b = c;
	} else if (240 <= h && h < 300) {
		r = x;
		g = 0;
		b = c;
	} else if (300 <= h && h < 360) {
		r = c;
		g = 0;
		b = x;
	}

	const toHex = (val: number) => {
		const hexVal = Math.round((val + m) * 255).toString(16);
		return hexVal.length === 1 ? "0" + hexVal : hexVal;
	};

	return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export async function applyTheme(
	mode: string,
	customColor: string,
	opacity?: number,
	saturation?: number,
	brightness?: number,
	textColor?: string,
	accentColor?: string
) {
	const root = document.documentElement;
	const isPerformance = localStorage.getItem("bloom-performance-mode") === "true";
	document.body.classList.toggle("performance-mode", isPerformance);
	document.documentElement.classList.toggle("performance-mode", isPerformance);
	root.classList.toggle("performance-mode", isPerformance);

	if (opacity === undefined || opacity === null) {
		const cachedOpacity = localStorage.getItem("bloom-theme-opacity");
		opacity = cachedOpacity !== null ? parseFloat(cachedOpacity) : 0.8;
	}

	if (saturation === undefined || saturation === null) {
		const cachedSaturation = localStorage.getItem("bloom-theme-saturation");
		saturation = cachedSaturation !== null ? parseFloat(cachedSaturation) : 0.5;
	}

	if (brightness === undefined || brightness === null) {
		const cachedBrightness = localStorage.getItem("bloom-theme-brightness");
		brightness = cachedBrightness !== null ? parseFloat(cachedBrightness) : 0.15;
	}

	if (textColor === undefined || textColor === null) {
		textColor = localStorage.getItem("bloom-theme-text-color") || "";
	}

	if (accentColor === undefined || accentColor === null) {
		accentColor = localStorage.getItem("bloom-theme-accent-color") || "#e2869b";
	}

	const op = isPerformance ? 0.98 : opacity;
	const opExpanded = isPerformance ? 1.0 : Math.min(1.0, opacity + 0.12);

	if (mode === "light") {
		const resolvedText = textColor || "#1c1c1e";
		const resolvedTextMuted = textColor
			? (textColor.startsWith("#") ? hexToRgba(textColor, 0.65) : textColor)
			: "rgba(28, 28, 30, 0.65)";
		const bg = isPerformance ? "rgba(245, 245, 247, 0.98)" : `rgba(255, 255, 255, ${op})`;
		const bgExpanded = isPerformance ? "rgba(255, 255, 255, 1.0)" : `rgba(245, 245, 247, ${opExpanded})`;
		const border = "rgba(0, 0, 0, 0.12)";
		const groupBg = "rgba(0, 0, 0, 0.04)";
		const accent = accentColor || "#e2869b";

		root.style.setProperty("--bloom-bg", bg);
		root.style.setProperty("--bloom-bg-expanded", bgExpanded);
		root.style.setProperty("--bloom-text", resolvedText);
		root.style.setProperty("--bloom-text-muted", resolvedTextMuted);
		root.style.setProperty("--bloom-border", border);
		root.style.setProperty("--bloom-group-bg", groupBg);
		root.style.setProperty("--bloom-accent", accent);
		root.style.setProperty("--bloom-scrollbar-thumb", "rgba(0, 0, 0, 0.15)");
		root.style.setProperty("--c-frame-bg", bg);
		root.style.setProperty("--c-panel-bg", bg);
		root.style.setProperty("--surface", bg);
		root.style.setProperty("--c-text-main", resolvedText);
		root.style.setProperty("--c-text-muted", resolvedTextMuted);
		root.style.setProperty("--c-card-bg", groupBg);
		root.style.setProperty("--c-card-hover", "rgba(0, 0, 0, 0.08)");
		root.style.setProperty("--c-border", border);
		root.style.setProperty("--c-accent", accent);
		root.style.setProperty("--c-accent-soft", hexToRgba(accent, 0.18));
		root.style.setProperty("--bloom-accent-soft", hexToRgba(accent, 0.18));
		root.classList.add("light-mode");
		root.classList.remove("dark-mode");
		document.body.classList.add("light-mode");
		document.body.classList.remove("dark-mode");
		root.classList.add("theme-light");
		root.classList.remove("theme-dark", "theme-custom", "theme-adaptive");
	} else if (mode === "custom") {
		const hsl = hexToHsl(customColor);
		hsl.s = saturation * 100;
		hsl.l = brightness * 100;
		const finalBgColor = hslToHex(hsl.h, hsl.s, hsl.l);
		const isLight = brightness > 0.55;

		const resolvedText = textColor || (isLight ? "#1c1c1e" : "#ffffff");
		const resolvedTextMuted = textColor
			? (textColor.startsWith("#") ? hexToRgba(textColor, 0.65) : textColor)
			: (isLight ? "rgba(28, 28, 30, 0.65)" : "rgba(255, 255, 255, 0.65)");

		const bg = hexToRgba(finalBgColor, op);
		const bgExpanded = hexToRgba(finalBgColor, opExpanded);
		const border = isLight ? "rgba(0, 0, 0, 0.12)" : "rgba(255, 255, 255, 0.12)";
		const groupBg = isLight ? "rgba(0, 0, 0, 0.04)" : "rgba(255, 255, 255, 0.06)";
		const groupHover = isLight ? "rgba(0, 0, 0, 0.08)" : "rgba(255, 255, 255, 0.12)";
		const accent = accentColor || "#e2869b";

		root.style.setProperty("--bloom-bg", bg);
		root.style.setProperty("--bloom-bg-expanded", bgExpanded);
		root.style.setProperty("--bloom-text", resolvedText);
		root.style.setProperty("--bloom-text-muted", resolvedTextMuted);
		root.style.setProperty("--bloom-border", border);
		root.style.setProperty("--bloom-group-bg", groupBg);
		root.style.setProperty("--bloom-accent", accent);
		root.style.setProperty(
			"--bloom-scrollbar-thumb",
			isLight ? "rgba(0, 0, 0, 0.15)" : "rgba(255, 255, 255, 0.15)"
		);
		root.style.setProperty("--c-frame-bg", bg);
		root.style.setProperty("--c-panel-bg", bg);
		root.style.setProperty("--surface", bg);
		root.style.setProperty("--c-text-main", resolvedText);
		root.style.setProperty("--c-text-muted", resolvedTextMuted);
		root.style.setProperty("--c-card-bg", groupBg);
		root.style.setProperty("--c-card-hover", groupHover);
		root.style.setProperty("--c-border", border);
		root.style.setProperty("--c-accent", accent);
		root.style.setProperty("--c-accent-soft", hexToRgba(accent, 0.22));
		root.style.setProperty("--bloom-accent-soft", hexToRgba(accent, 0.22));
		root.classList.add("theme-custom");
		root.classList.remove("theme-light", "theme-dark", "theme-adaptive");
		if (isLight) {
			root.classList.add("light-mode");
			root.classList.remove("dark-mode");
			document.body.classList.add("light-mode");
			document.body.classList.remove("dark-mode");
		} else {
			root.classList.add("dark-mode");
			root.classList.remove("light-mode");
			document.body.classList.add("dark-mode");
			document.body.classList.remove("light-mode");
		}
	} else if (mode === "adaptive") {
		try {
			const accentHex = await invoke<string>("get_system_accent_color");
			const hsl = hexToHsl(accentHex);
			hsl.s = saturation * 100;
			hsl.l = brightness * 100;
			const finalBgColor = hslToHex(hsl.h, hsl.s, hsl.l);
			const isLight = brightness > 0.55;

			const resolvedText = textColor || (isLight ? "#1c1c1e" : "#ffffff");
			const resolvedTextMuted = textColor
				? (textColor.startsWith("#") ? hexToRgba(textColor, 0.65) : textColor)
				: (isLight ? "rgba(28, 28, 30, 0.65)" : "rgba(255, 255, 255, 0.65)");

			const bg = hexToRgba(finalBgColor, op);
			const bgExpanded = hexToRgba(finalBgColor, opExpanded);
			const border = isLight ? "rgba(0, 0, 0, 0.12)" : "rgba(255, 255, 255, 0.12)";
			const groupBg = isLight ? "rgba(0, 0, 0, 0.04)" : "rgba(255, 255, 255, 0.06)";
			const groupHover = isLight ? "rgba(0, 0, 0, 0.08)" : "rgba(255, 255, 255, 0.12)";

			root.style.setProperty("--bloom-bg", bg);
			root.style.setProperty("--bloom-bg-expanded", bgExpanded);
			root.style.setProperty("--bloom-text", resolvedText);
			root.style.setProperty("--bloom-text-muted", resolvedTextMuted);
			root.style.setProperty("--bloom-border", border);
			root.style.setProperty("--bloom-group-bg", groupBg);
			root.style.setProperty("--bloom-accent", accentHex);
			root.style.setProperty(
				"--bloom-scrollbar-thumb",
				isLight ? "rgba(0, 0, 0, 0.15)" : "rgba(255, 255, 255, 0.15)"
			);
			root.style.setProperty("--c-frame-bg", bg);
			root.style.setProperty("--c-panel-bg", bg);
			root.style.setProperty("--surface", bg);
			root.style.setProperty("--c-text-main", resolvedText);
			root.style.setProperty("--c-text-muted", resolvedTextMuted);
			root.style.setProperty("--c-card-bg", groupBg);
			root.style.setProperty("--c-card-hover", groupHover);
			root.style.setProperty("--c-border", border);
			root.style.setProperty("--c-accent", accentHex);
			root.style.setProperty("--c-accent-soft", hexToRgba(accentHex, 0.22));
			root.style.setProperty("--bloom-accent-soft", hexToRgba(accentHex, 0.22));
			root.classList.add("theme-adaptive");
			root.classList.remove("theme-light", "theme-dark", "theme-custom");
			if (isLight) {
				root.classList.add("light-mode");
				root.classList.remove("dark-mode");
				document.body.classList.add("light-mode");
				document.body.classList.remove("dark-mode");
			} else {
				root.classList.add("dark-mode");
				root.classList.remove("light-mode");
				document.body.classList.add("dark-mode");
				document.body.classList.remove("light-mode");
			}
		} catch (e) {
			console.error("Failed to apply adaptive theme:", e);
			applyTheme("dark", customColor, op, saturation, brightness, textColor, accentColor);
		}
	} else {
		// default/dark
		const resolvedText = textColor || "#ffffff";
		const resolvedTextMuted = textColor
			? (textColor.startsWith("#") ? hexToRgba(textColor, 0.65) : textColor)
			: "rgba(255, 255, 255, 0.6)";

		const bg = isPerformance ? "rgba(22, 22, 26, 0.98)" : `rgba(0, 0, 0, ${op})`;
		const bgExpanded = isPerformance ? "rgba(28, 28, 34, 1.0)" : `rgba(0, 0, 0, ${opExpanded})`;
		const border = "rgba(255, 255, 255, 0.1)";
		const groupBg = "rgba(255, 255, 255, 0.04)";
		const accent = accentColor || "#e2869b";

		root.style.setProperty("--bloom-bg", bg);
		root.style.setProperty("--bloom-bg-expanded", bgExpanded);
		root.style.setProperty("--bloom-text", resolvedText);
		root.style.setProperty("--bloom-text-muted", resolvedTextMuted);
		root.style.setProperty("--bloom-border", border);
		root.style.setProperty("--bloom-group-bg", groupBg);
		root.style.setProperty("--bloom-accent", accent);
		root.style.setProperty("--bloom-scrollbar-thumb", "rgba(255, 255, 255, 0.1)");
		root.style.setProperty("--c-frame-bg", bg);
		root.style.setProperty("--c-panel-bg", bg);
		root.style.setProperty("--surface", bg);
		root.style.setProperty("--c-text-main", resolvedText);
		root.style.setProperty("--c-text-muted", resolvedTextMuted);
		root.style.setProperty("--c-card-bg", groupBg);
		root.style.setProperty("--c-card-hover", "rgba(255, 255, 255, 0.12)");
		root.style.setProperty("--c-border", border);
		root.style.setProperty("--c-accent", accent);
		root.style.setProperty("--c-accent-soft", hexToRgba(accent, 0.18));
		root.style.setProperty("--bloom-accent-soft", hexToRgba(accent, 0.18));
		root.classList.add("dark-mode");
		root.classList.remove("light-mode");
		document.body.classList.add("dark-mode");
		document.body.classList.remove("light-mode");
		root.classList.add("theme-dark");
		root.classList.remove("theme-light", "theme-custom", "theme-adaptive");
	}
}

export function initTheme() {
	const syncMode = localStorage.getItem("bloom-theme-mode") || "dark";
	const syncColor = localStorage.getItem("bloom-theme-color") || "#007aff";
	const syncOpacityVal = localStorage.getItem("bloom-theme-opacity");
	const syncOpacity = syncOpacityVal !== null ? parseFloat(syncOpacityVal) : 0.8;
	const syncSaturationVal = localStorage.getItem("bloom-theme-saturation");
	const syncSaturation = syncSaturationVal !== null ? parseFloat(syncSaturationVal) : 0.5;
	const syncBrightnessVal = localStorage.getItem("bloom-theme-brightness");
	const syncBrightness = syncBrightnessVal !== null ? parseFloat(syncBrightnessVal) : 0.15;
	const syncTextColor = localStorage.getItem("bloom-theme-text-color") || "";
	const syncAccentColor = localStorage.getItem("bloom-theme-accent-color") || "#e2869b";

	const isPerformance = localStorage.getItem("bloom-performance-mode") === "true";
	document.body.classList.toggle("performance-mode", isPerformance);
	document.documentElement.classList.toggle("performance-mode", isPerformance);

	// Fast synchronous draw using cached localStorage
	applyTheme(syncMode, syncColor, syncOpacity, syncSaturation, syncBrightness, syncTextColor, syncAccentColor);

	// Sync settings.json in background to avoid flickers
	invoke<Record<string, any>>("load_settings")
		.then(async (settings) => {
			// Don't write a stale mirror value back while the window reloads.
			if (await reloadIfMirrorWasStale(settings)) return;
			const mode = settings["bloom-theme-mode"] ? String(settings["bloom-theme-mode"]) : syncMode;
			const color = settings["bloom-theme-color"]
				? String(settings["bloom-theme-color"])
				: syncColor;
			const opacityVal = settings["bloom-theme-opacity"]
				? parseFloat(String(settings["bloom-theme-opacity"]))
				: syncOpacity;
			const saturationVal = settings["bloom-theme-saturation"]
				? parseFloat(String(settings["bloom-theme-saturation"]))
				: syncSaturation;
			const brightnessVal = settings["bloom-theme-brightness"]
				? parseFloat(String(settings["bloom-theme-brightness"]))
				: syncBrightness;
			const textColorVal = settings["bloom-theme-text-color"]
				? String(settings["bloom-theme-text-color"])
				: syncTextColor;
			const accentVal = settings["bloom-theme-accent-color"]
				? String(settings["bloom-theme-accent-color"])
				: syncAccentColor;

			if (
				mode !== syncMode ||
				color !== syncColor ||
				opacityVal !== syncOpacity ||
				saturationVal !== syncSaturation ||
				brightnessVal !== syncBrightness ||
				textColorVal !== syncTextColor ||
				accentVal !== syncAccentColor
			) {
				localStorage.setItem("bloom-theme-mode", mode);
				localStorage.setItem("bloom-theme-color", color);
				localStorage.setItem("bloom-theme-opacity", String(opacityVal));
				localStorage.setItem("bloom-theme-saturation", String(saturationVal));
				localStorage.setItem("bloom-theme-brightness", String(brightnessVal));
				localStorage.setItem("bloom-theme-text-color", textColorVal);
				localStorage.setItem("bloom-theme-accent-color", accentVal);
				applyTheme(mode, color, opacityVal, saturationVal, brightnessVal, textColorVal, accentVal);
			}
		})
		.catch(console.error);

	// Helper: read all theme values from localStorage and apply
	const applyThemeFromStorage = () => {
		const mode = localStorage.getItem("bloom-theme-mode") || "dark";
		const color = localStorage.getItem("bloom-theme-color") || "#007aff";
		const opacity = parseFloat(localStorage.getItem("bloom-theme-opacity") || "0.80");
		const saturation = parseFloat(localStorage.getItem("bloom-theme-saturation") || "0.50");
		const brightness = parseFloat(localStorage.getItem("bloom-theme-brightness") || "0.15");
		const textColor = localStorage.getItem("bloom-theme-text-color") || "";
		const accent = localStorage.getItem("bloom-theme-accent-color") || "#e2869b";
		applyTheme(mode, color, opacity, saturation, brightness, textColor, accent);
	};

	const bloomThemeKeys = [
		"bloom-theme-mode",
		"bloom-theme-color",
		"bloom-theme-text-color",
		"bloom-theme-accent-color",
		"bloom-theme-opacity",
		"bloom-theme-saturation",
		"bloom-theme-brightness",
		"bloom-performance-mode"
	];

	const handleThemeSettingChange = (key: string, value: any) => {
		if (bloomThemeKeys.includes(key)) {
			if (value !== null && value !== undefined) {
				localStorage.setItem(key, String(value));
			} else {
				localStorage.removeItem(key);
			}
			applyThemeFromStorage();
		}
	};

	// Listen to setting changes broadcasted from settings window
	const settingsPromise = listen<{ key: string; value: any }>("settings-changed", (event) => {
		handleThemeSettingChange(event.payload.key, event.payload.value);
	});

	// Listen to system accent color updates in case of adaptive theme
	const accentPromise = listen<string>("system-accent-changed", (event) => {
		const currentMode = localStorage.getItem("bloom-theme-mode") || "dark";
		if (currentMode === "adaptive") {
			const opacity = parseFloat(localStorage.getItem("bloom-theme-opacity") || "0.80");
			const saturation = parseFloat(localStorage.getItem("bloom-theme-saturation") || "0.50");
			const brightness = parseFloat(localStorage.getItem("bloom-theme-brightness") || "0.15");
			const textColor = localStorage.getItem("bloom-theme-text-color") || "";
			applyTheme("adaptive", event.payload, opacity, saturation, brightness, textColor);
		}
	});

	// Listen to external edits (e.g. settings.json edited outside the app)
	const externalPromise = listen<{ key: string; value: any }>(
		"settings-external-changed",
		(event) => {
			handleThemeSettingChange(event.payload.key, event.payload.value);
		}
	);

	return () => {
		settingsPromise.then((f) => f());
		accentPromise.then((f) => f());
		externalPromise.then((f) => f());
	};
}
