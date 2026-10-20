import { useEffect, useState, useCallback, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { motion, AnimatePresence } from "framer-motion";
import { RefreshCw, X } from "lucide-react";

interface TrayApp {
	name: string;
	path: string;
	tray_ids: string[];
	window_handles: number[];
}

interface SystrayPopoverProps {
	isOpen: boolean;
	onClose: () => void;
}

export function SystrayPopover({ isOpen, onClose }: SystrayPopoverProps) {
	const [trayApps, setTrayApps] = useState<TrayApp[]>([]);
	const [icons, setIcons] = useState<Record<string, string>>({});
	const [loading, setLoading] = useState(false);
	const popoverRef = useRef<HTMLDivElement>(null);

	const fetchTrayApps = useCallback(async () => {
		setLoading(true);
		try {
			const apps = await invoke<TrayApp[]>("get_tray_apps");
			setTrayApps(apps);

			// Fetch icons for each tray app
			for (const app of apps) {
				try {
					const icon = await invoke<string | null>("get_app_icon", {
						path: app.path,
						name: app.name,
						hwnd: app.window_handles[0] || null
					});
					if (icon) {
						setIcons((prev) => ({ ...prev, [app.path]: icon }));
					}
				} catch {
					// Ignore individual icon load errors
				}
			}
		} catch (err) {
			console.error("Failed to load tray apps:", err);
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		if (isOpen) {
			void fetchTrayApps();
		}
	}, [isOpen, fetchTrayApps]);

	const handleLeftClick = async (trayId: string) => {
		onClose();
		try {
			await invoke("activate_tray_icon", { trayId });
		} catch (e) {
			console.error("Failed to activate tray icon:", e);
		}
	};

	const handleRightClick = async (e: React.MouseEvent, trayId: string) => {
		e.preventDefault();
		e.stopPropagation();
		onClose();
		try {
			await invoke("show_tray_context_menu", { trayId });
		} catch (e) {
			console.error("Failed to show tray context menu:", e);
		}
	};

	return (
		<AnimatePresence>
			{isOpen && (
				<motion.div
					ref={popoverRef}
					className="topbar-popover systray-popover"
					initial={{ opacity: 0, scaleY: 0.1, scaleX: 0.96 }}
					animate={{ opacity: 1, scaleY: 1, scaleX: 1 }}
					exit={{ opacity: 0, scaleY: 0.1, scaleX: 0.96 }}
					style={{ originY: 0 }}
					transition={{ type: "spring", stiffness: 480, damping: 32, mass: 0.8 }}
					onClick={(e) => e.stopPropagation()}
					onContextMenu={(e) => e.preventDefault()}
				>
					<div className="topbar-popover-header">
						<span className="topbar-popover-title">System Tray</span>
						<div className="topbar-popover-actions">
							<button
								type="button"
								className="topbar-popover-btn"
								onClick={fetchTrayApps}
								title="Refresh"
							>
								<RefreshCw size={13} className={loading ? "animate-spin" : ""} />
							</button>
							<button
								type="button"
								className="topbar-popover-btn"
								onClick={onClose}
								title="Close"
							>
								<X size={13} />
							</button>
						</div>
					</div>

					<div className="systray-grid">
						{trayApps.length === 0 ? (
							<div className="systray-empty">
								{loading ? "Loading icons..." : "No hidden icons"}
							</div>
						) : (
							trayApps.map((app) => {
								const icon = icons[app.path];
								const trayId = app.tray_ids[0] || app.path;
								return (
									<button
										key={app.path + trayId}
										type="button"
										className="systray-item"
										title={`${app.name}\nLeft-click: Open\nRight-click: Menu`}
										onClick={() => handleLeftClick(trayId)}
										onContextMenu={(e) => handleRightClick(e, trayId)}
									>
										{icon ? (
											<img src={icon} alt={app.name} className="systray-item-icon" />
										) : (
											<div className="systray-item-fallback">
												{app.name.charAt(0).toUpperCase()}
											</div>
										)}
									</button>
								);
							})
						)}
					</div>
				</motion.div>
			)}
		</AnimatePresence>
	);
}
