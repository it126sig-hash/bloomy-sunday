import { Palette, Droplet, Contrast, Droplets, Sun, Square, Maximize2, Frame, Type } from "lucide-react";
import { SettingRow } from "./SettingRow";

interface AppearanceTabProps {
	themeMode: string;
	handleThemeModeChange: (mode: string) => void;
	themeColor: string;
	handleThemeColorChange: (color: string) => void;
	themeTextColor: string;
	handleThemeTextColorChange: (color: string) => void;
	themeOpacity: number;
	handleOpacityChange: (val: number) => void;
	themeSaturation: number;
	handleSaturationChange: (val: number) => void;
	themeBrightness: number;
	handleBrightnessChange: (val: number) => void;
	cornersEnabled: boolean;
	toggleCorners: () => void;
	cornerSize: number;
	handleCornerSizeChange: (val: number) => void;
	screenBorderEnabled: boolean;
	toggleScreenBorder: () => void;
	screenBorderWidth: number;
	handleScreenBorderWidthChange: (val: number) => void;
	screenBorderColor: string;
	handleScreenBorderColorChange: (val: string) => void;
	screenBorderRadius: number;
	handleScreenBorderRadiusChange: (val: number) => void;
	screenBorderInset: number;
	handleScreenBorderInsetChange: (val: number) => void;
	scale: number;
	handleScaleChange: (val: number) => void;
}

export function AppearanceTab({
	themeMode,
	handleThemeModeChange,
	themeColor,
	handleThemeColorChange,
	themeTextColor,
	handleThemeTextColorChange,
	themeOpacity,
	handleOpacityChange,
	themeSaturation,
	handleSaturationChange,
	themeBrightness,
	handleBrightnessChange,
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
	scale,
	handleScaleChange
}: AppearanceTabProps) {
	const showCustomColor = themeMode === "custom";
	const showAdvancedSliders = themeMode === "custom" || themeMode === "adaptive";

	return (
		<>
			<div className="setting-group-label">Theme</div>
			<div className="setting-group">
				<SettingRow icon={Palette} label="Theme Mode" desc="Configure visual styling">
					<select
						className="settings-select"
						value={themeMode}
						onChange={(e) => handleThemeModeChange(e.target.value)}
					>
						<option value="dark">Dark (Translucent)</option>
						<option value="light">Light (Translucent)</option>
						<option value="custom">Custom Color</option>
						<option value="adaptive">Adaptive Accent</option>
					</select>
				</SettingRow>

				{showCustomColor && (
					<>
						<SettingRow
							icon={Droplet}
							label="Background Color"
							desc="Choose background color for dock, notch & overlays"
						>
							<div className="color-picker-row">
								<input
									type="color"
									value={themeColor}
									onChange={(e) => handleThemeColorChange(e.target.value)}
									className="color-picker-input"
								/>
								<span className="color-picker-label">{themeColor.toUpperCase()}</span>
							</div>
						</SettingRow>

						<SettingRow
							icon={Type}
							label="Text Color"
							desc="Choose text & icon color for dock, notch & overlays"
						>
							<div className="color-picker-row">
								<input
									type="color"
									value={themeTextColor}
									onChange={(e) => handleThemeTextColorChange(e.target.value)}
									className="color-picker-input"
								/>
								<span className="color-picker-label">{themeTextColor.toUpperCase()}</span>
							</div>
						</SettingRow>
					</>
				)}

				<SettingRow
					icon={Contrast}
					label="Background Opacity"
					desc={`Adjust theme transparency (${Math.round(themeOpacity * 100)}%)`}
					divider={showAdvancedSliders}
				>
					<input
						type="range"
						min="0.1"
						max="1.0"
						step="0.05"
						value={themeOpacity}
						onChange={(e) => handleOpacityChange(parseFloat(e.target.value))}
						className="settings-slider"
					/>
				</SettingRow>

				{showAdvancedSliders && (
					<>
						<SettingRow
							icon={Droplets}
							label="Color Saturation"
							desc={`Adjust theme color vibrancy (${Math.round(themeSaturation * 100)}%)`}
						>
							<input
								type="range"
								min="0.0"
								max="1.0"
								step="0.02"
								value={themeSaturation}
								onChange={(e) => handleSaturationChange(parseFloat(e.target.value))}
								className="settings-slider"
							/>
						</SettingRow>

						<SettingRow
							icon={Sun}
							label="Background Brightness"
							desc={`Adjust background lightness (${Math.round(themeBrightness * 100)}%)`}
							divider={false}
						>
							<input
								type="range"
								min="0.0"
								max="1.0"
								step="0.02"
								value={themeBrightness}
								onChange={(e) => handleBrightnessChange(parseFloat(e.target.value))}
								className="settings-slider"
							/>
						</SettingRow>
					</>
				)}
			</div>

			<div className="setting-group-label">Display</div>
			<div className="setting-group">
				<SettingRow icon={Square} label="Screen Corners" desc="Rounded screen edges">
					<label className="toggle-switch">
						<input type="checkbox" checked={cornersEnabled} onChange={toggleCorners} />
						<span className="slider"></span>
					</label>
				</SettingRow>

				{cornersEnabled && (
					<SettingRow
						icon={Square}
						label="Corner Size"
						desc={`Corner roundness (${cornerSize}px)`}
					>
						<input
							type="range"
							min="12"
							max="48"
							step="1"
							value={cornerSize}
							onChange={(e) => handleCornerSizeChange(parseInt(e.target.value, 10))}
							className="settings-slider"
						/>
					</SettingRow>
				)}

				<SettingRow
					icon={Frame}
					label="Screen Border"
					desc="Thin customizable desktop frame (Caelestia Shell style)"
				>
					<label className="toggle-switch">
						<input type="checkbox" checked={screenBorderEnabled} onChange={toggleScreenBorder} />
						<span className="slider"></span>
					</label>
				</SettingRow>

				{screenBorderEnabled && (
					<>
						<SettingRow
							icon={Frame}
							label="Border Thickness"
							desc={`Width in pixels (${screenBorderWidth}px)`}
						>
							<input
								type="range"
								min="0.5"
								max="6"
								step="0.5"
								value={screenBorderWidth}
								onChange={(e) => handleScreenBorderWidthChange(parseFloat(e.target.value))}
								className="settings-slider"
							/>
						</SettingRow>

						<SettingRow
							icon={Square}
							label="Border Radius"
							desc={`Corner roundness (${screenBorderRadius}px)`}
						>
							<input
								type="range"
								min="0"
								max="32"
								step="1"
								value={screenBorderRadius}
								onChange={(e) => handleScreenBorderRadiusChange(parseInt(e.target.value, 10))}
								className="settings-slider"
							/>
						</SettingRow>

						<SettingRow
							icon={Maximize2}
							label="Border Inset (Padding)"
							desc={`Distance from screen edge (${screenBorderInset}px)`}
						>
							<input
								type="range"
								min="0"
								max="24"
								step="1"
								value={screenBorderInset}
								onChange={(e) => handleScreenBorderInsetChange(parseInt(e.target.value, 10))}
								className="settings-slider"
							/>
						</SettingRow>

						<SettingRow
							icon={Palette}
							label="Border Color"
							desc="Choose border color & opacity"
						>
							<input
								type="text"
								value={screenBorderColor}
								onChange={(e) => handleScreenBorderColorChange(e.target.value)}
								className="settings-input"
								style={{ width: "160px" }}
								placeholder="rgba(255, 255, 255, 0.15)"
							/>
						</SettingRow>
					</>
				)}

				<SettingRow
					icon={Maximize2}
					label="UI & Font Scale"
					desc={`Adjust desktop size (${Math.round(scale * 100)}%)`}
					divider={false}
				>
					<div className="scale-button-container">
						<button
							onClick={() => handleScaleChange(Math.max(0.8, parseFloat((scale - 0.1).toFixed(1))))}
							disabled={scale <= 0.8}
							className="scale-adjust-btn"
							title="Decrease Scale"
						>
							—
						</button>
						<span className="scale-display-value">{Math.round(scale * 100)}%</span>
						<button
							onClick={() => handleScaleChange(Math.min(1.3, parseFloat((scale + 0.1).toFixed(1))))}
							disabled={scale >= 1.3}
							className="scale-adjust-btn"
							title="Increase Scale"
						>
							+
						</button>
					</div>
				</SettingRow>
			</div>
		</>
	);
}
