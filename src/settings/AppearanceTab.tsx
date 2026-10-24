import { Palette, Droplet, Contrast, Droplets, Sun, Square, Maximize2, Frame, Type, Layers } from "lucide-react";
import { SettingRow } from "./SettingRow";

interface AppearanceTabProps {
	performanceMode: boolean;
	togglePerformanceMode: () => void;
	themeMode: string;
	handleThemeModeChange: (mode: string) => void;
	themeColor: string;
	handleThemeColorChange: (color: string) => void;
	themeTextColor: string;
	handleThemeTextColorChange: (color: string) => void;
	themeAccentColor: string;
	handleThemeAccentColorChange: (color: string) => void;
	themeOpacity: number;
	handleOpacityChange: (val: number) => void;
	themeSaturation: number;
	handleSaturationChange: (val: number) => void;
	themeBrightness: number;
	handleBrightnessChange: (val: number) => void;
	dockShadowEnabled: boolean;
	toggleDockShadow: () => void;
	dockShadowIntensity: number;
	handleDockShadowIntensityChange: (val: number) => void;
	dockShadowSpread: number;
	handleDockShadowSpreadChange: (val: number) => void;
	notchShadowEnabled: boolean;
	toggleNotchShadow: () => void;
	notchShadowIntensity: number;
	handleNotchShadowIntensityChange: (val: number) => void;
	notchShadowSpread: number;
	handleNotchShadowSpreadChange: (val: number) => void;
	overlayShadowEnabled: boolean;
	toggleOverlayShadow: () => void;
	overlayShadowIntensity: number;
	handleOverlayShadowIntensityChange: (val: number) => void;
	overlayShadowSpread: number;
	handleOverlayShadowSpreadChange: (val: number) => void;
	alttabShadowEnabled: boolean;
	toggleAlttabShadow: () => void;
	alttabShadowIntensity: number;
	handleAlttabShadowIntensityChange: (val: number) => void;
	alttabShadowSpread: number;
	handleAlttabShadowSpreadChange: (val: number) => void;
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
	performanceMode,
	togglePerformanceMode,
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
	dockShadowEnabled,
	toggleDockShadow,
	dockShadowIntensity,
	handleDockShadowIntensityChange,
	dockShadowSpread,
	handleDockShadowSpreadChange,
	notchShadowEnabled,
	toggleNotchShadow,
	notchShadowIntensity,
	handleNotchShadowIntensityChange,
	notchShadowSpread,
	handleNotchShadowSpreadChange,
	overlayShadowEnabled,
	toggleOverlayShadow,
	overlayShadowIntensity,
	handleOverlayShadowIntensityChange,
	overlayShadowSpread,
	handleOverlayShadowSpreadChange,
	alttabShadowEnabled,
	toggleAlttabShadow,
	alttabShadowIntensity,
	handleAlttabShadowIntensityChange,
	alttabShadowSpread,
	handleAlttabShadowSpreadChange,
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
								<SettingRow
					icon={Layers}
					label="Performance Mode (Flat UI)"
					desc="Disable blur and heavy glassmorphism to save GPU and battery"
				>
					<label className="toggle-switch">
						<input
							type="checkbox"
							checked={performanceMode}
							onChange={togglePerformanceMode}
						/>
						<span className="slider"></span>
					</label>
				</SettingRow>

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

				{themeMode !== "adaptive" && (
					<SettingRow
						icon={Droplet}
						label="Accent Color"
						desc="Choose accent color for active indicators, sliders & highlights"
					>
						<div className="color-picker-row">
							<input
								type="color"
								value={themeAccentColor}
								onChange={(e) => handleThemeAccentColorChange(e.target.value)}
								className="color-picker-input"
							/>
							<span className="color-picker-label">{themeAccentColor.toUpperCase()}</span>
						</div>
					</SettingRow>
				)}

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
					desc={
						performanceMode
							? "Locked to solid flat in Performance Mode"
							: `Adjust theme transparency (${Math.round(themeOpacity * 100)}%)`
					}
					divider={showAdvancedSliders}
				>
					<input
						type="range"
						min="0.1"
						max="1.0"
						step="0.05"
						value={performanceMode ? 1.0 : themeOpacity}
						disabled={performanceMode}
						onChange={(e) => handleOpacityChange(parseFloat(e.target.value))}
						className={`settings-slider ${performanceMode ? "opacity-50 cursor-not-allowed" : ""}`}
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

			<div className="setting-group-label">Shadows</div>
			<div className="setting-group">
				<SettingRow
					icon={Layers}
					label="Dock Shadow"
					desc="Drop shadow along the dock edge"
				>
					<label className="toggle-switch">
						<input
							type="checkbox"
							checked={dockShadowEnabled}
							onChange={toggleDockShadow}
						/>
						<span className="slider"></span>
					</label>
				</SettingRow>

				{dockShadowEnabled && (
					<>
						<SettingRow
							icon={Layers}
							label="Dock Shadow Intensity"
							desc={`Shadow strength (${Math.round(dockShadowIntensity * 100)}%)`}
						>
							<input
								type="range"
								min="0.1"
								max="1.0"
								step="0.05"
								value={dockShadowIntensity}
								onChange={(e) => handleDockShadowIntensityChange(parseFloat(e.target.value))}
								className="settings-slider"
							/>
						</SettingRow>

						<SettingRow
							icon={Layers}
							label="Dock Shadow Spread"
							desc={`Shadow expansion (${dockShadowSpread}px)`}
						>
							<input
								type="range"
								min="-10"
								max="25"
								step="1"
								value={dockShadowSpread}
								onChange={(e) => handleDockShadowSpreadChange(parseInt(e.target.value, 10))}
								className="settings-slider"
							/>
						</SettingRow>
					</>
				)}

				<SettingRow
					icon={Layers}
					label="Notch Shadow"
					desc="Drop shadow under the top notch"
				>
					<label className="toggle-switch">
						<input
							type="checkbox"
							checked={notchShadowEnabled}
							onChange={toggleNotchShadow}
						/>
						<span className="slider"></span>
					</label>
				</SettingRow>

				{notchShadowEnabled && (
					<>
						<SettingRow
							icon={Layers}
							label="Notch Shadow Intensity"
							desc={`Shadow strength (${Math.round(notchShadowIntensity * 100)}%)`}
						>
							<input
								type="range"
								min="0.1"
								max="1.0"
								step="0.05"
								value={notchShadowIntensity}
								onChange={(e) => handleNotchShadowIntensityChange(parseFloat(e.target.value))}
								className="settings-slider"
							/>
						</SettingRow>

						<SettingRow
							icon={Layers}
							label="Notch Shadow Spread"
							desc={`Shadow expansion (${notchShadowSpread}px)`}
						>
							<input
								type="range"
								min="-10"
								max="25"
								step="1"
								value={notchShadowSpread}
								onChange={(e) => handleNotchShadowSpreadChange(parseInt(e.target.value, 10))}
								className="settings-slider"
							/>
						</SettingRow>
					</>
				)}

				<SettingRow
					icon={Layers}
					label="Volume & Brightness Shadow"
					desc="Drop shadow for volume and brightness flyouts"
				>
					<label className="toggle-switch">
						<input
							type="checkbox"
							checked={overlayShadowEnabled}
							onChange={toggleOverlayShadow}
						/>
						<span className="slider"></span>
					</label>
				</SettingRow>

				{overlayShadowEnabled && (
					<>
						<SettingRow
							icon={Layers}
							label="Volume & Brightness Intensity"
							desc={`Shadow strength (${Math.round(overlayShadowIntensity * 100)}%)`}
						>
							<input
								type="range"
								min="0.1"
								max="1.0"
								step="0.05"
								value={overlayShadowIntensity}
								onChange={(e) => handleOverlayShadowIntensityChange(parseFloat(e.target.value))}
								className="settings-slider"
							/>
						</SettingRow>

						<SettingRow
							icon={Layers}
							label="Volume & Brightness Spread"
							desc={`Shadow expansion (${overlayShadowSpread}px)`}
						>
							<input
								type="range"
								min="-10"
								max="25"
								step="1"
								value={overlayShadowSpread}
								onChange={(e) => handleOverlayShadowSpreadChange(parseInt(e.target.value, 10))}
								className="settings-slider"
							/>
						</SettingRow>
					</>
				)}

				<SettingRow
					icon={Layers}
					label="Alt+Tab Shadow"
					desc="Drop shadow for the task switcher drawer"
					divider={alttabShadowEnabled}
				>
					<label className="toggle-switch">
						<input
							type="checkbox"
							checked={alttabShadowEnabled}
							onChange={toggleAlttabShadow}
						/>
						<span className="slider"></span>
					</label>
				</SettingRow>

				{alttabShadowEnabled && (
					<>
						<SettingRow
							icon={Layers}
							label="Alt+Tab Shadow Intensity"
							desc={`Shadow strength (${Math.round(alttabShadowIntensity * 100)}%)`}
						>
							<input
								type="range"
								min="0.1"
								max="1.0"
								step="0.05"
								value={alttabShadowIntensity}
								onChange={(e) => handleAlttabShadowIntensityChange(parseFloat(e.target.value))}
								className="settings-slider"
							/>
						</SettingRow>

						<SettingRow
							icon={Layers}
							label="Alt+Tab Shadow Spread"
							desc={`Shadow expansion (${alttabShadowSpread}px)`}
							divider={false}
						>
							<input
								type="range"
								min="-10"
								max="25"
								step="1"
								value={alttabShadowSpread}
								onChange={(e) => handleAlttabShadowSpreadChange(parseInt(e.target.value, 10))}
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
