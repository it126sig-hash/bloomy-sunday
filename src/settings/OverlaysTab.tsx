import { Volume2, Sun, ArrowLeftToLine, ArrowRightToLine, Monitor } from "lucide-react";
import type { MonitorPayload } from "./types";
import { SettingRow } from "./SettingRow";

interface OverlaysTabProps {
	monitors?: MonitorPayload[];
	overlayDisplay?: string;
	setOverlayDisplayValue?: (display: string) => void;
	volumeOverlayEnabled: boolean;
	toggleVolumeOverlay: () => void;
	volumeEdgeEnabled: boolean;
	toggleVolumeEdge: () => void;
	brightnessOverlayEnabled: boolean;
	toggleBrightnessOverlay: () => void;
	brightnessEdgeEnabled: boolean;
	toggleBrightnessEdge: () => void;
}

export function OverlaysTab({
	monitors,
	overlayDisplay,
	setOverlayDisplayValue,
	volumeOverlayEnabled,
	toggleVolumeOverlay,
	volumeEdgeEnabled,
	toggleVolumeEdge,
	brightnessOverlayEnabled,
	toggleBrightnessOverlay,
	brightnessEdgeEnabled,
	toggleBrightnessEdge
}: OverlaysTabProps) {
	return (
		<>
			<div className="setting-group-label">Overlays</div>
			<div className="setting-group">
				<SettingRow icon={Volume2} label="Volume HUD" desc="Bloom volume overlay">
					<label className="toggle-switch">
						<input type="checkbox" checked={volumeOverlayEnabled} onChange={toggleVolumeOverlay} />
						<span className="slider"></span>
					</label>
				</SettingRow>

				{volumeOverlayEnabled && (
					<SettingRow
						icon={ArrowLeftToLine}
						label="Show on Edge Hover"
						desc="Slide in from left edge"
					>
						<label className="toggle-switch">
							<input type="checkbox" checked={volumeEdgeEnabled} onChange={toggleVolumeEdge} />
							<span className="slider"></span>
						</label>
					</SettingRow>
				)}

				<SettingRow icon={Sun} label="Brightness HUD" desc="Bloom brightness overlay">
					<label className="toggle-switch">
						<input
							type="checkbox"
							checked={brightnessOverlayEnabled}
							onChange={toggleBrightnessOverlay}
						/>
						<span className="slider"></span>
					</label>
				</SettingRow>

				{brightnessOverlayEnabled && (
					<SettingRow
						icon={ArrowRightToLine}
						label="Show on Edge Hover"
						desc="Slide in from right edge"
						divider={Boolean(monitors && monitors.length > 1 && setOverlayDisplayValue)}
					>
						<label className="toggle-switch">
							<input
								type="checkbox"
								checked={brightnessEdgeEnabled}
								onChange={toggleBrightnessEdge}
							/>
							<span className="slider"></span>
						</label>
					</SettingRow>
				)}

				{monitors && monitors.length > 1 && setOverlayDisplayValue && (
					<SettingRow icon={Monitor} label="Display" desc="Select which monitor displays HUD overlays" divider={false}>
						<select
							className="settings-select"
							value={overlayDisplay || "primary"}
							onChange={(e) => setOverlayDisplayValue(e.target.value)}
						>
							<option value="primary">Primary Display</option>
							{monitors.map((m, idx) => (
								<option key={m.id || idx} value={m.name || m.id}>
									{m.name} {m.is_primary ? "(Primary)" : `(${m.width}x${m.height})`}
								</option>
							))}
						</select>
					</SettingRow>
				)}
			</div>
		</>
	);
}
