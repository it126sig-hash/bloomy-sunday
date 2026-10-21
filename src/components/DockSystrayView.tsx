import { useState, useEffect, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { RefreshCw, ExternalLink, Grid2X2 } from "lucide-react";

interface TrayApp {
	name: string;
	path: string;
	tray_ids: string[];
	window_handles: number[];
}

interface DockSystrayViewProps {
	onClose: () => void;
	onContextMenuOpen?: (open: boolean) => void;
}

export function DockSystrayView({ onClose, onContextMenuOpen }: DockSystrayViewProps) {
	const [trayApps, setTrayApps] = useState<TrayApp[]>([]);
	const [icons, setIcons] = useState<Record<string, string>>({});
	const [loading, setLoading] = useState(false);

	const fetchTrayApps = useCallback(async () => {
		setLoading(true);
		try {
			const apps = await invoke<TrayApp[]>("get_tray_apps");
			setTrayApps(apps);

			// Concurrently fetch icons for all tray apps
			const iconResults = await Promise.allSettled(
				apps.map(async (app) => {
					const icon = await invoke<string | null>("get_app_icon", {
						path: app.path,
						name: app.name,
						hwnd: app.window_handles[0] || null
					});
					return { path: app.path, icon };
				})
			);

			const newIcons: Record<string, string> = {};
			for (const res of iconResults) {
				if (res.status === "fulfilled" && res.value.icon) {
					newIcons[res.value.path] = res.value.icon;
				}
			}
			setIcons(newIcons);
		} catch (err) {
			console.error("Failed to load tray apps:", err);
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		void fetchTrayApps();
	}, [fetchTrayApps]);

	const handleLeftClick = async (trayId: string) => {
		try {
			await invoke("activate_tray_icon", { trayId });
			onClose();
		} catch (e) {
			console.error("Failed to activate tray icon:", e);
		}
	};

	const handleRightClick = async (e: React.MouseEvent, trayId: string) => {
		e.preventDefault();
		e.stopPropagation();
		onContextMenuOpen?.(true);
		try {
			await invoke("show_tray_context_menu", { trayId });
		} catch (e) {
			console.error("Failed to show tray context menu:", e);
		} finally {
			onContextMenuOpen?.(false);
		}
	};

	const handleOpenWindowsTray = async () => {
		onClose();
		try {
			await invoke("open_system_tray");
		} catch (e) {
			console.error("Failed to open native system tray:", e);
		}
	};

	return (
		<div className="dock-systray-container">
			{/* Header info & action bar */}
			<div className="dock-systray-header">
				<div className="dock-systray-title-wrap">
					<span className="dock-systray-title">System Tray</span>
					<span className="dock-systray-badge">
						{`${trayApps.length} ${trayApps.length === 1 ? "App" : "Apps"}`}
					</span>
				</div>
				<div className="dock-systray-actions">
					<button
						type="button"
						className="dock-systray-action-btn"
						onClick={fetchTrayApps}
						title="Refresh system tray apps"
					>
						<RefreshCw size={13} className={loading ? "animate-spin" : ""} />
					</button>
					<button
						type="button"
						className="dock-systray-action-btn"
						onClick={handleOpenWindowsTray}
						title="Open Windows Native Tray (Win+B)"
					>
						<ExternalLink size={13} />
					</button>
				</div>
			</div>

			{/* Tray apps grid */}
			{trayApps.length === 0 ? (
				<div className="dock-systray-empty">
					<Grid2X2 size={24} style={{ opacity: 0.35 }} />
					<span>{loading ? "Scanning tray apps..." : "No background tray apps running"}</span>
					<button
						type="button"
						className="dock-systray-open-native-btn"
						onClick={handleOpenWindowsTray}
					>
						<ExternalLink size={12} />
						<span>Open Windows Tray</span>
					</button>
				</div>
			) : (
				<div className="dock-systray-grid">
					{trayApps.map((app) => {
						const icon = icons[app.path];
						const trayId = app.tray_ids[0] || app.path;
						return (
							<button
								key={app.path + trayId}
								type="button"
								className="dock-systray-item"
								title={`${app.name}\nLeft-click: Open\nRight-click: Context Menu`}
								onClick={() => handleLeftClick(trayId)}
								onContextMenu={(e) => handleRightClick(e, trayId)}
							>
								{icon ? (
									<img src={icon} alt={app.name} className="dock-systray-icon" draggable={false} />
								) : (
									<div className="dock-systray-fallback">{app.name.charAt(0).toUpperCase()}</div>
								)}
							</button>
						);
					})}
				</div>
			)}
		</div>
	);
}
