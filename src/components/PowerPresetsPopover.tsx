import { useEffect, useState, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { motion, AnimatePresence } from "framer-motion";
import { Battery, BatteryCharging, Check, Zap, Leaf, Gauge, ExternalLink, X } from "lucide-react";

interface PowerPreset {
	guid: string;
	name: string;
	is_active: boolean;
}

interface PowerPresetsPopoverProps {
	isOpen: boolean;
	onClose: () => void;
	batteryLevel: number;
	isCharging: boolean;
}

const DEFAULT_PRESETS: PowerPreset[] = [
	{
		guid: "a1841308-3541-4fab-bc81-f71556f20b4a",
		name: "Power Saver / Best Efficiency",
		is_active: false
	},
	{
		guid: "381b4222-f694-41f0-9685-ff5bb260df2e",
		name: "Balanced",
		is_active: true
	},
	{
		guid: "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c",
		name: "High Performance / Best Performance",
		is_active: false
	}
];

export function PowerPresetsPopover({
	isOpen,
	onClose,
	batteryLevel,
	isCharging
}: PowerPresetsPopoverProps) {
	const [presets, setPresets] = useState<PowerPreset[]>(DEFAULT_PRESETS);
	const [activeGuid, setActiveGuid] = useState<string>("381b4222-f694-41f0-9685-ff5bb260df2e");
	const [applying, setApplying] = useState(false);

	const loadPresets = useCallback(async () => {
		try {
			const list = await invoke<PowerPreset[]>("get_power_presets");
			if (list && list.length > 0) {
				setPresets(list);
				const active = list.find((p) => p.is_active);
				if (active) setActiveGuid(active.guid);
			}
		} catch {
			// Keep default presets if powercfg is restricted
		}
	}, []);

	useEffect(() => {
		if (isOpen) {
			void loadPresets();
		}
	}, [isOpen, loadPresets]);

	const handleSelectPreset = async (preset: PowerPreset) => {
		setActiveGuid(preset.guid);
		setApplying(true);
		try {
			await invoke("set_power_preset", { guid: preset.guid });
			setPresets((prev) =>
				prev.map((p) => ({
					...p,
					is_active: p.guid === preset.guid
				}))
			);
		} catch (e) {
			console.error("Failed to set power preset:", e);
		} finally {
			setApplying(false);
		}
	};

	const openPowerSettings = async () => {
		try {
			await invoke("open_battery_saver_settings");
		} catch {
			await invoke("open_dock_extra", { kind: "settings", path: "ms-settings:powersleep" }).catch(() => {});
		}
	};

	const getPresetIcon = (name: string) => {
		const lower = name.toLowerCase();
		if (lower.includes("saver") || lower.includes("efficiency") || lower.includes("irit")) {
			return <Leaf size={15} style={{ color: "#34C759" }} />;
		}
		if (lower.includes("performance") || lower.includes("ultra")) {
			return <Gauge size={15} style={{ color: "#FF9500" }} />;
		}
		return <Zap size={15} style={{ color: "#007AFF" }} />;
	};

	return (
		<AnimatePresence>
			{isOpen && (
				<motion.div
					className="topbar-popover power-presets-popover"
					initial={{ opacity: 0, scaleY: 0.1, scaleX: 0.96 }}
					animate={{ opacity: 1, scaleY: 1, scaleX: 1 }}
					exit={{ opacity: 0, scaleY: 0.1, scaleX: 0.96 }}
					style={{ originY: 0 }}
					transition={{ type: "spring", stiffness: 480, damping: 32, mass: 0.8 }}
					onClick={(e) => e.stopPropagation()}
				>
					<div className="topbar-popover-header">
						<span className="topbar-popover-title">Power & Battery</span>
						<button
							type="button"
							className="topbar-popover-btn"
							onClick={onClose}
							title="Close"
						>
							<X size={13} />
						</button>
					</div>

					<div className="power-battery-card">
						<div className="power-battery-icon-wrap">
							{isCharging ? (
								<BatteryCharging size={22} style={{ color: "#34C759" }} />
							) : (
								<Battery size={22} />
							)}
						</div>
						<div className="power-battery-info">
							<span className="power-battery-level">{batteryLevel}%</span>
							<span className="power-battery-status">
								{isCharging ? "Charging" : "Discharging (Battery)"}
							</span>
						</div>
					</div>

					<div className="power-presets-section-title">Power Presets</div>

					<div className="power-presets-list">
						{presets.map((preset) => {
							const isSelected = preset.guid === activeGuid || preset.is_active;
							return (
								<button
									key={preset.guid}
									type="button"
									className={`power-preset-item ${isSelected ? "selected" : ""}`}
									disabled={applying}
									onClick={() => handleSelectPreset(preset)}
								>
									<div className="power-preset-left">
										{getPresetIcon(preset.name)}
										<span className="power-preset-name">{preset.name}</span>
									</div>
									{isSelected && <Check size={14} className="power-preset-check" />}
								</button>
							);
						})}
					</div>

					<div className="topbar-popover-footer">
						<button
							type="button"
							className="power-settings-link"
							onClick={openPowerSettings}
						>
							<span>Battery & Power Settings</span>
							<ExternalLink size={12} />
						</button>
					</div>
				</motion.div>
			)}
		</AnimatePresence>
	);
}
