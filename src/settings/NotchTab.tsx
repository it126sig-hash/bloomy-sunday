import {
	PanelTop,
	Eye,
	LayoutGrid,
	Music,
	CloudSun,
	Timer,
	Archive,
	X
} from "lucide-react";
import { SettingRow } from "./SettingRow";

interface NotchTabProps {
	notchMode: string;
	setNotchModeValue: (mode: string) => void;
	notchPosition: string;
	setNotchPositionValue: (position: string) => void;
	notchEdgeDelay: number;
	handleNotchEdgeDelayChange: (val: number) => void;
	notchHoverExpand: boolean;
	toggleNotchHoverExpand: () => void;
	notchRememberTab: boolean;
	toggleNotchRememberTab: () => void;
	notchDefaultTab: number;
	changeNotchDefaultTab: (tab: number) => void;
	musicModeEnabled: boolean;
	toggleMusicMode: () => void;
	shelfPersist: boolean;
	toggleShelfPersist: () => void;
	weatherEnabled: boolean;
	toggleWeather: () => void;
	tempUnitFahrenheit: boolean;
	toggleTempUnit: () => void;
	cityName: string;
	setCityName: (name: string) => void;
	citySearchResults: Array<{ name: string; country: string; latitude: number; longitude: number }>;
	showCityDropdown: boolean;
	setShowCityDropdown: (show: boolean) => void;
	selectCity: (city: {
		name: string;
		country: string;
		latitude: number;
		longitude: number;
	}) => void;
	handleCityClear: () => void;
}

export function NotchTab({
	notchMode,
	setNotchModeValue,
	notchPosition,
	setNotchPositionValue,
	notchEdgeDelay,
	handleNotchEdgeDelayChange,
	notchHoverExpand,
	toggleNotchHoverExpand,
	notchRememberTab,
	toggleNotchRememberTab,
	notchDefaultTab,
	changeNotchDefaultTab,
	musicModeEnabled,
	toggleMusicMode,
	shelfPersist,
	toggleShelfPersist,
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
	handleCityClear
}: NotchTabProps) {
	return (
		<>
			<div className="setting-group-label">Notch</div>
			<div className="setting-group">
				<SettingRow icon={PanelTop} label="Notch Behavior" desc="Choose how the notch appears">
					<select
						className="settings-select"
						value={notchMode}
						onChange={(e) => setNotchModeValue(e.target.value)}
					>
						<option value="fixed">Fixed</option>
						<option value="smart">Smart</option>
						<option value="peek">Peek</option>
					</select>
				</SettingRow>

				<SettingRow icon={PanelTop} label="Position" desc="Choose the screen edge for the notch">
					<select
						className="settings-select"
						value={notchPosition}
						onChange={(e) => setNotchPositionValue(e.target.value)}
					>
						<option value="top">Top</option>
						<option value="bottom">Bottom</option>
					</select>
				</SettingRow>

				{notchMode !== "fixed" && (
					<SettingRow
						icon={Timer}
						label="Peek Delay"
						desc={
							notchEdgeDelay === 0
								? `Reveal instantly on ${notchPosition}-edge contact`
								: `Rest on the ${notchPosition} edge for ${notchEdgeDelay}ms to reveal`
						}
					>
						<input
							type="range"
							min="0"
							max="800"
							step="50"
							value={notchEdgeDelay}
							onChange={(e) => handleNotchEdgeDelayChange(parseInt(e.target.value))}
							className="settings-slider"
						/>
					</SettingRow>
				)}

				<SettingRow
					icon={Eye}
					label="Hover Expand Preview"
					desc="Expand quick dashboard & player card when hovering the collapsed notch"
				>
					<label className="toggle-switch">
						<input type="checkbox" checked={notchHoverExpand} onChange={toggleNotchHoverExpand} />
						<span className="slider"></span>
					</label>
				</SettingRow>

				<SettingRow
					icon={LayoutGrid}
					label="Remember Active Tab"
					desc="Reopen the tab you last viewed; turn off to choose a default tab"
				>
					<label className="toggle-switch">
						<input type="checkbox" checked={notchRememberTab} onChange={toggleNotchRememberTab} />
						<span className="slider"></span>
					</label>
				</SettingRow>

				{!notchRememberTab && (
					<SettingRow icon={LayoutGrid} label="Default Open Tab" desc="Select which tab opens upon clicking the notch">
						<select
							className="settings-select"
							value={notchDefaultTab}
							onChange={(e) => changeNotchDefaultTab(parseInt(e.target.value, 10))}
						>
							<option value={0}>Dashboard</option>
							<option value={1}>Media</option>
							<option value={2}>Shelf</option>
						</select>
					</SettingRow>
				)}

				<SettingRow
					icon={Music}
					label="Music Mode"
					desc="Show active audio wave indicator and interactive media controls"
					divider={false}
				>
					<label className="toggle-switch">
						<input type="checkbox" checked={musicModeEnabled} onChange={toggleMusicMode} />
						<span className="slider"></span>
					</label>
				</SettingRow>
			</div>

			<div className="setting-group-label">Shelf</div>
			<div className="setting-group">
				<SettingRow
					icon={Archive}
					label="Keep Items"
					desc="Keep shelf items after Bloom closes"
					divider={false}
				>
					<label className="toggle-switch">
						<input type="checkbox" checked={shelfPersist} onChange={toggleShelfPersist} />
						<span className="slider"></span>
					</label>
				</SettingRow>
			</div>

			<div className="setting-group-label">Weather</div>
			<div className="setting-group">
				<SettingRow
					icon={CloudSun}
					label="Weather Status"
					desc={cityName || "Auto-detect location"}
				>
					<div className="weather-controls">
						<div className="unit-toggle-minimal" onClick={toggleTempUnit}>
							<span className={!tempUnitFahrenheit ? "active" : ""}>C</span>
							<span className={tempUnitFahrenheit ? "active" : ""}>F</span>
						</div>
						<label className="toggle-switch">
							<input type="checkbox" checked={weatherEnabled} onChange={toggleWeather} />
							<span className="slider"></span>
						</label>
					</div>
				</SettingRow>

				{weatherEnabled && (
					<div className="manual-city-input">
						<div className="city-input-row">
							<input
								type="text"
								placeholder="Search city..."
								value={cityName}
								onChange={(e) => setCityName(e.target.value)}
								onFocus={() => citySearchResults.length > 0 && setShowCityDropdown(true)}
								onKeyDown={(e) => {
									if (e.key === "Enter" && citySearchResults.length > 0) {
										e.preventDefault();
										selectCity(citySearchResults[0]);
									}
									if (e.key === "Escape") {
										setShowCityDropdown(false);
									}
								}}
								onBlur={() => setTimeout(() => setShowCityDropdown(false), 150)}
							/>
							{cityName && (
								<button
									className="city-clear-btn"
									onMouseDown={(e) => {
										e.preventDefault();
										handleCityClear();
									}}
									title="Clear city"
								>
									<X size={10} strokeWidth={2.5} />
								</button>
							)}
						</div>
						{showCityDropdown && citySearchResults.length > 0 && (
							<div className="city-dropdown">
								{citySearchResults.map((city) => (
									<button
										key={`${city.name}-${city.latitude}`}
										className="city-dropdown-item"
										onMouseDown={(e) => {
											e.preventDefault();
											selectCity(city);
										}}
									>
										<span className="city-dropdown-name">{city.name}</span>
										<span className="city-dropdown-country">{city.country}</span>
									</button>
								))}
							</div>
						)}
					</div>
				)}
			</div>
		</>
	);
}
