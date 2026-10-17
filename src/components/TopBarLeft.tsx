import { useState, useEffect, useCallback, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { motion, AnimatePresence } from "framer-motion";
import {
	Monitor,
	Settings,
	User,
	Download,
	FileText,
	Moon,
	RotateCw,
	Power,
	Layers
} from "lucide-react";

interface AppInfo {
	name: string;
	path: string;
	is_running: boolean;
	hwnd?: number;
}

interface TopBarLeftProps {
	onMenuOpenChange?: (open: boolean) => void;
}

export function TopBarLeft({ onMenuOpenChange }: TopBarLeftProps) {
	const [menuOpen, setMenuOpen] = useState(false);
	const [activeAppName, setActiveAppName] = useState<string>("Desktop");
	const [activeDesktop, setActiveDesktop] = useState<number>(1);
	const menuRef = useRef<HTMLDivElement>(null);

	// Fetch active foreground app name
	const updateActiveApp = useCallback(async () => {
		try {
			// Try custom command first
			const name = await invoke<string>("get_foreground_app_name");
			if (name && name !== "Desktop" && name !== "Program Manager") {
				setActiveAppName(name);
				return;
			}
		} catch {
			// Fallback to first running app from get_active_windows
		}

		try {
			const windows = await invoke<AppInfo[]>("get_active_windows");
			if (windows && windows.length > 0) {
				const top = windows[0];
				if (top && top.name) {
					setActiveAppName(top.name);
				}
			}
		} catch {
			// Ignore polling error
		}
	}, []);

	useEffect(() => {
		void updateActiveApp();
		const unlisten = listen("windows-changed", () => {
			void updateActiveApp();
		});
		const interval = setInterval(updateActiveApp, 2000);
		return () => {
			clearInterval(interval);
			unlisten.then((f) => f());
		};
	}, [updateActiveApp]);

	const toggleMenu = (e: React.MouseEvent) => {
		e.stopPropagation();
		const next = !menuOpen;
		setMenuOpen(next);
		onMenuOpenChange?.(next);
	};

	const closeMenu = () => {
		setMenuOpen(false);
		onMenuOpenChange?.(false);
	};

	const handleAction = async (action: () => Promise<void>) => {
		closeMenu();
		try {
			await action();
		} catch (err) {
			console.error("Menu action failed:", err);
		}
	};

	const switchDesktop = async (targetIndex: number) => {
		const delta = targetIndex - activeDesktop;
		if (delta === 0) return;
		setActiveDesktop(targetIndex);
		try {
			await invoke("switch_virtual_desktop", { direction: delta });
		} catch (err) {
			console.error("Failed to switch virtual desktop:", err);
		}
	};

	return (
		<div className="topbar-section topbar-left">
			{/* Home / App Menu button */}
			<div className="topbar-item-wrap">
				<button
					type="button"
					className={`topbar-btn topbar-home-btn ${menuOpen ? "active" : ""}`}
					onClick={toggleMenu}
					title="Bloom Menu"
				>
					<Layers size={16} />
				</button>

				{/* Dropdown Menu */}
				<AnimatePresence>
					{menuOpen && (
						<motion.div
							ref={menuRef}
							className="topbar-dropdown topbar-app-menu"
							initial={{ opacity: 0, scaleY: 0.1, scaleX: 0.96 }}
							animate={{ opacity: 1, scaleY: 1, scaleX: 1 }}
							exit={{ opacity: 0, scaleY: 0.1, scaleX: 0.96 }}
							style={{ originY: 0 }}
							transition={{ type: "spring", stiffness: 480, damping: 32, mass: 0.8 }}
							onClick={(e) => e.stopPropagation()}
						>
							<div className="topbar-dropdown-group">
								<button
									type="button"
									className="topbar-dropdown-item"
									onClick={() =>
										handleAction(async () => {
											try {
												await invoke("open_this_pc");
											} catch {
												await invoke("open_dock_extra", {
													kind: "folder",
													path: "shell:MyComputerFolder"
												});
											}
										})
									}
								>
									<Monitor size={15} />
									<span>This PC</span>
								</button>
								<button
									type="button"
									className="topbar-dropdown-item"
									onClick={() =>
										handleAction(async () => {
											try {
												await invoke("open_system_action", { action: "settings" });
											} catch {
												await invoke("open_dock_extra", {
													kind: "settings",
													path: "ms-settings:"
												});
											}
										})
									}
								>
									<Settings size={15} />
									<span>System Settings</span>
								</button>
							</div>

							<div className="topbar-dropdown-divider" />

							<div className="topbar-dropdown-group">
								<div className="topbar-dropdown-label">Folders</div>
								<button
									type="button"
									className="topbar-dropdown-item"
									onClick={() =>
										handleAction(async () => {
											try {
												await invoke("open_shell_folder", { folder: "users" });
											} catch {
												await invoke("open_dock_extra", {
													kind: "folder",
													path: "shell:UsersFilesFolder"
												});
											}
										})
									}
								>
									<User size={15} />
									<span>Users</span>
								</button>
								<button
									type="button"
									className="topbar-dropdown-item"
									onClick={() =>
										handleAction(async () => {
											try {
												await invoke("open_shell_folder", { folder: "downloads" });
											} catch {
												await invoke("open_dock_extra", {
													kind: "folder",
													path: "shell:Downloads"
												});
											}
										})
									}
								>
									<Download size={15} />
									<span>Downloads</span>
								</button>
								<button
									type="button"
									className="topbar-dropdown-item"
									onClick={() =>
										handleAction(async () => {
											try {
												await invoke("open_shell_folder", { folder: "documents" });
											} catch {
												await invoke("open_dock_extra", {
													kind: "folder",
													path: "shell:Personal"
												});
											}
										})
									}
								>
									<FileText size={15} />
									<span>Documents</span>
								</button>
							</div>

							<div className="topbar-dropdown-divider" />

							<div className="topbar-dropdown-group">
								<div className="topbar-dropdown-label">Power</div>
								<button
									type="button"
									className="topbar-dropdown-item"
									onClick={() =>
										handleAction(async () => {
											await invoke("system_power_action", { action: "sleep" });
										})
									}
								>
									<Moon size={15} />
									<span>Sleep</span>
								</button>
								<button
									type="button"
									className="topbar-dropdown-item"
									onClick={() =>
										handleAction(async () => {
											await invoke("system_power_action", { action: "restart" });
										})
									}
								>
									<RotateCw size={15} />
									<span>Restart</span>
								</button>
								<button
									type="button"
									className="topbar-dropdown-item power-off-item"
									onClick={() =>
										handleAction(async () => {
											await invoke("system_power_action", { action: "poweroff" });
										})
									}
								>
									<Power size={15} />
									<span>Power Off</span>
								</button>
							</div>
						</motion.div>
					)}
				</AnimatePresence>
			</div>

			<span className="topbar-separator">|</span>

			{/* Active Running App Name */}
			<div className="topbar-active-app" title={activeAppName}>
				<span className="topbar-app-name-text">{activeAppName}</span>
			</div>

			<span className="topbar-separator">|</span>

			{/* Virtual Desktops (e.g. 1, 2, 3...) */}
			<div className="topbar-desktops">
				{[1, 2, 3].map((num) => {
					const isActive = activeDesktop === num;
					return (
						<button
							key={num}
							type="button"
							className={`topbar-desktop-btn ${isActive ? "active" : ""}`}
							onClick={() => switchDesktop(num)}
							title={`Switch to Desktop ${num}`}
						>
							{num}
						</button>
					);
				})}
			</div>
		</div>
	);
}
