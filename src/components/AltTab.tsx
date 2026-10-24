import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { listen } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import { useSettingsSync } from "../hooks/useSettingsSync";
import "./AltTab.css";

export interface AltTabWindowInfo {
	hwnd: number;
	title: string;
	app_name: string;
	path: string;
	count: number;
	icon: string | null;
	profile_icon?: string | null;
	profile_name?: string | null;
}

export interface AltTabOpenPayload {
	direction?: number;
	mode?: "all" | "same_app";
	active_hwnd?: number;
	pinned?: boolean;
	source?: "keyboard" | "edge";
}

const SearchIcon = () => (
	<svg
		width="14"
		height="14"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		strokeWidth="2.2"
		strokeLinecap="round"
		strokeLinejoin="round"
	>
		<circle cx="11" cy="11" r="8" />
		<line x1="21" y1="21" x2="16.65" y2="16.65" />
	</svg>
);

const NewInstanceIcon = () => (
	<svg
		width="13"
		height="13"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		strokeWidth="2"
		strokeLinecap="round"
		strokeLinejoin="round"
	>
		<rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
		<line x1="8" y1="21" x2="16" y2="21" />
		<line x1="12" y1="17" x2="12" y2="21" />
		<line x1="12" y1="7" x2="12" y2="13" />
		<line x1="9" y1="10" x2="15" y2="10" />
	</svg>
);

const CloseWindowIcon = () => (
	<svg
		width="13"
		height="13"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		strokeWidth="2"
		strokeLinecap="round"
		strokeLinejoin="round"
	>
		<line x1="18" y1="6" x2="6" y2="18" />
		<line x1="6" y1="6" x2="18" y2="18" />
	</svg>
);

function AltTabEarTop() {
	return <span className="alttab-ear alttab-ear--top" aria-hidden="true" />;
}

function AltTabEarBottom() {
	return <span className="alttab-ear alttab-ear--bottom" aria-hidden="true" />;
}

export function AltTab({ onOpenChange }: { onOpenChange?: (open: boolean) => void }) {
	const [isOpen, setIsOpen] = useState(false);
	const [windows, setWindows] = useState<AltTabWindowInfo[]>([]);
	const [selectedIndex, setSelectedIndex] = useState(0);
	const [searchQuery, setSearchQuery] = useState("");
	const [isPinned, setIsPinned] = useState(false);
	const [iconMap, setIconMap] = useState<Record<string, string>>({});
	const [filterMode, setFilterMode] = useState<"all" | "same_app">("all");
	const [activeAppName, setActiveAppName] = useState<string>("");
	const [shadowEnabled, setShadowEnabled] = useState(
		() => localStorage.getItem("bloom-alttab-shadow-enabled") !== "false"
	);
	const [shadowIntensity, setShadowIntensity] = useState(() => {
		const val = localStorage.getItem("bloom-alttab-shadow-intensity");
		return val !== null ? parseFloat(val) : 0.5;
	});
	const [shadowSpread, setShadowSpread] = useState(() => {
		const val = localStorage.getItem("bloom-alttab-shadow-spread");
		return val !== null ? parseInt(val, 10) : 0;
	});
	const [edgeTriggerEnabled, setEdgeTriggerEnabled] = useState(
		() => localStorage.getItem("bloom-alttab-edge-trigger") === "true"
	);
	const [position, setPosition] = useState(() =>
		localStorage.getItem("bloom-alttab-position") === "left" ? "left" : "right"
	);
	const [isEdgeHovered, setIsEdgeHovered] = useState(false);

	useSettingsSync({
		"bloom-alttab-shadow-enabled": (v) => setShadowEnabled(v !== false),
		"bloom-alttab-shadow-intensity": (v) => setShadowIntensity(Number(v)),
		"bloom-alttab-shadow-spread": (v) => setShadowSpread(parseInt(String(v), 10) || 0),
		"bloom-alttab-edge-trigger": (v) => setEdgeTriggerEnabled(v === "true" || v === true),
		"bloom-alttab-position": (v) => setPosition(v === "left" ? "left" : "right")
	});

	const inputRef = useRef<HTMLInputElement>(null);
	const listRef = useRef<HTMLDivElement>(null);
	const drawerRef = useRef<HTMLDivElement>(null);
	const selectedRowRef = useRef<HTMLDivElement>(null);

	const [contextMenu, setContextMenu] = useState<{
		x: number;
		y: number;
		win: AltTabWindowInfo;
	} | null>(null);

	const isOpenRef = useRef(isOpen);
	isOpenRef.current = isOpen;

	const isPinnedRef = useRef(isPinned);
	isPinnedRef.current = isPinned;

	useEffect(() => {
		onOpenChange?.(isOpen);
	}, [isOpen, onOpenChange]);

	const pendingConfirmRef = useRef(false);
	const openSeqRef = useRef(0);

	const selectedIndexRef = useRef(selectedIndex);
	selectedIndexRef.current = selectedIndex;

	const filteredWindows = useMemo(() => {
		if (!searchQuery.trim()) return windows;
		const query = searchQuery.toLowerCase();
		return windows.filter(
			(w) =>
				w.app_name.toLowerCase().includes(query) ||
				w.title.toLowerCase().includes(query)
		);
	}, [windows, searchQuery]);

	const filteredWindowsRef = useRef(filteredWindows);
	filteredWindowsRef.current = filteredWindows;

	const peekTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const currentPeekHwndRef = useRef<number | null>(null);

	const handlePeek = useCallback((hwnd: number) => {
		if (peekTimerRef.current) {
			clearTimeout(peekTimerRef.current);
		}
		peekTimerRef.current = setTimeout(() => {
			if (currentPeekHwndRef.current === hwnd) return;
			currentPeekHwndRef.current = hwnd;
			invoke("peek_window", { hwnd, source: "alttab" }).catch(() => {});
		}, 60);
	}, []);

	const handleUnpeek = useCallback(() => {
		if (peekTimerRef.current) {
			clearTimeout(peekTimerRef.current);
			peekTimerRef.current = null;
		}
		if (currentPeekHwndRef.current !== null) {
			currentPeekHwndRef.current = null;
			invoke("unpeek_window", { source: "alttab" }).catch(() => {});
		}
	}, []);

	useEffect(() => {
		return () => {
			handleUnpeek();
		};
	}, [handleUnpeek]);

	const handleClose = useCallback(() => {
		openSeqRef.current++;
		pendingConfirmRef.current = false;
		handleUnpeek();
		setIsOpen(false);
		setIsPinned(false);
		setSearchQuery("");
		setFilterMode("all");
		setActiveAppName("");
		setContextMenu(null);
		invoke("set_alttab_active", { active: false, pinned: false }).catch(() => {});
	}, [handleUnpeek]);

	const handleConfirmSelection = useCallback(async (targetWindow?: AltTabWindowInfo) => {
		handleUnpeek();
		const target = targetWindow ?? filteredWindowsRef.current[selectedIndexRef.current];
		if (target) {
			await invoke("switch_to_window", { hwnd: target.hwnd }).catch(() => {});
		}
		handleClose();
	}, [handleClose, handleUnpeek]);

	// Register Tauri backend keyboard hook events
	useEffect(() => {
		let active = true;
		let unlistenOpen: (() => void) | undefined;
		let unlistenCycle: (() => void) | undefined;
		let unlistenConfirm: (() => void) | undefined;
		let unlistenClose: (() => void) | undefined;
		let unlistenEdgeHover: (() => void) | undefined;

		listen<number | AltTabOpenPayload>("alt-tab-open", async (event) => {
			if (!active) return;
			const seq = ++openSeqRef.current;
			pendingConfirmRef.current = false;
			const payload = event.payload;
			const direction = typeof payload === "number" ? payload : (payload?.direction ?? 1);
			const mode = typeof payload === "object" ? (payload.mode ?? "all") : "all";
			const activeHwnd = typeof payload === "object" ? payload.active_hwnd : undefined;
			const pinned = typeof payload === "object" && typeof payload.pinned === "boolean"
				? payload.pinned
				: true;

			try {
				const fullList = await invoke<AltTabWindowInfo[]>("get_alttab_windows");
				if (!active || openSeqRef.current !== seq) {
					handleClose();
					return;
				}
				let list = fullList;
				let currentName = "";

				if (mode === "same_app" && activeHwnd) {
					const activeWin = fullList.find((w) => w.hwnd === activeHwnd);
					if (activeWin) {
						currentName = activeWin.app_name;
						list = fullList.filter(
							(w) => (activeWin.path && w.path === activeWin.path) || w.app_name === activeWin.app_name
						);
					}
				}

				setFilterMode(mode);
				setActiveAppName(currentName);
				setWindows(list);
				setSearchQuery("");
				setIsPinned(pinned);

				// Fast Alt+Tab switches to the 2nd window in Z-order (index 1) by default; edge trigger defaults to 0
				const initialIdx = typeof payload === "object" && payload.direction === 0
					? 0
					: (list.length > 1 ? (direction < 0 ? list.length - 1 : 1) : 0);
				setSelectedIndex(initialIdx);

				// Quick tap check: if Alt was released before windows finished loading
				if (pendingConfirmRef.current && !pinned) {
					pendingConfirmRef.current = false;
					const target = list[initialIdx];
					if (target) {
						invoke("switch_to_window", { hwnd: target.hwnd }).catch(() => {});
					}
					handleClose();
					return;
				}

				setIsOpen(true);
				setContextMenu(null);
			} catch (e) {
				console.error("Failed to fetch Alt+Tab windows", e);
				handleClose();
			}
		}).then((un) => {
			if (!active) un();
			else unlistenOpen = un;
		});

		listen<number>("alt-tab-cycle", (event) => {
			if (!active) return;
			const dir = event.payload ?? 1;
			setSelectedIndex((prev) => {
				const len = filteredWindowsRef.current.length;
				if (len === 0) return 0;
				const next = (prev + dir + len) % len;
				const target = filteredWindowsRef.current[next];
				if (target) handlePeek(target.hwnd);
				return next;
			});
		}).then((un) => {
			if (!active) un();
			else unlistenCycle = un;
		});

		listen("alt-tab-confirm", () => {
			if (!active) return;
			if (!isPinnedRef.current) {
				if (isOpenRef.current) {
					handleConfirmSelection();
				} else {
					pendingConfirmRef.current = true;
				}
			}
		}).then((un) => {
			if (!active) un();
			else unlistenConfirm = un;
		});

		listen("alt-tab-close", () => {
			if (!active) return;
			openSeqRef.current++;
			handleClose();
		}).then((un) => {
			if (!active) un();
			else unlistenClose = un;
		});

		listen<boolean>("alttab-edge-hover", (event) => {
			if (!active) return;
			setIsEdgeHovered(Boolean(event.payload));
		}).then((un) => {
			if (!active) un();
			else unlistenEdgeHover = un;
		});

		return () => {
			active = false;
			unlistenOpen?.();
			unlistenCycle?.();
			unlistenConfirm?.();
			unlistenClose?.();
			unlistenEdgeHover?.();
		};
	}, [handleClose, handleConfirmSelection, handlePeek]);

	// Fetch app icons asynchronously with local state caching
	useEffect(() => {
		if (!isOpen || windows.length === 0) return;
		windows.forEach((win) => {
			const key = win.path;
			if (!iconMap[key]) {
				invoke<string | null>("get_app_icon", {
					path: win.path,
					name: win.app_name,
					hwnd: win.hwnd
				})
					.then((icon) => {
						if (icon) {
							setIconMap((prev) => ({ ...prev, [key]: icon }));
						}
					})
					.catch(() => {});
			}
		});
	}, [isOpen, windows, iconMap]);

	// Keep selected item visible in view
	useEffect(() => {
		if (!isOpen) return;
		const el = selectedRowRef.current;
		if (el) {
			el.scrollIntoView({ block: "nearest", behavior: "smooth" });
		}
	}, [selectedIndex, isOpen]);

	// Reset selected index when search changes
	useEffect(() => {
		setSelectedIndex(0);
	}, [searchQuery]);

	// Focus search input when switcher is pinned/searchable so the user can type right away
	useEffect(() => {
		if (isOpen && isPinned) {
			const timer = setTimeout(() => {
				if (inputRef.current) {
					inputRef.current.focus();
					inputRef.current.select();
				}
			}, 25);
			return () => clearTimeout(timer);
		}
	}, [isOpen, isPinned]);

	// Close context menu on outside click
	useEffect(() => {
		if (!contextMenu) return;
		const handlePointerDown = (e: MouseEvent) => {
			const target = e.target as HTMLElement | null;
			if (target?.closest(".alttab-context-menu")) return;
			setContextMenu(null);
		};
		window.addEventListener("pointerdown", handlePointerDown);
		return () => window.removeEventListener("pointerdown", handlePointerDown);
	}, [contextMenu]);

	// Handle keyboard navigation while search input is active or panel is pinned
	const handleKeyDown = (e: React.KeyboardEvent) => {
		if (e.key === "Tab") {
			e.preventDefault();
			// Tab cycling is handled globally by the low-level hook to avoid duplicate jumps
			return;
		} else if (e.key === "ArrowDown") {
			e.preventDefault();
			if (isPinned) {
				const len = filteredWindows.length;
				if (len > 0) {
					setSelectedIndex((prev) => {
						const next = (prev + 1) % len;
						const target = filteredWindows[next];
						if (target) handlePeek(target.hwnd);
						return next;
					});
				}
			}
		} else if (e.key === "ArrowUp") {
			e.preventDefault();
			if (isPinned) {
				const len = filteredWindows.length;
				if (len > 0) {
					setSelectedIndex((prev) => {
						const next = (prev - 1 + len) % len;
						const target = filteredWindows[next];
						if (target) handlePeek(target.hwnd);
						return next;
					});
				}
			}
		} else if (e.key === "Enter") {
			e.preventDefault();
			handleConfirmSelection();
		} else if (e.key === "Escape") {
			e.preventDefault();
			if (contextMenu) {
				setContextMenu(null);
			} else {
				handleClose();
			}
		}
	};

	const handleSearchActivate = () => {
		inputRef.current?.focus();
	};

	const handleItemContextMenu = (e: React.MouseEvent, win: AltTabWindowInfo, idx: number) => {
		e.preventDefault();
		e.stopPropagation();
		setSelectedIndex(idx);
		handlePeek(win.hwnd);

		if (!drawerRef.current) return;
		const drawerRect = drawerRef.current.getBoundingClientRect();
		const scale = parseFloat(localStorage.getItem("bloom-scale") || "1.0") || 1.0;

		const clickX = (e.clientX - drawerRect.left) / scale;
		const clickY = (e.clientY - drawerRect.top) / scale;

		const menuWidth = 180;
		const menuHeight = 78;
		const drawerWidth = drawerRect.width / scale;
		const drawerHeight = drawerRect.height / scale;

		const x = Math.max(8, Math.min(clickX, drawerWidth - menuWidth - 8));
		const y = Math.max(8, Math.min(clickY, drawerHeight - menuHeight - 8));

		setContextMenu({ x, y, win });
	};

	const handleRunAnotherInstance = async (win: AltTabWindowInfo) => {
		handleUnpeek();
		setContextMenu(null);
		handleClose();
		await invoke("launch_new_instance", {
			appPath: win.path,
			appName: win.app_name
		}).catch(() => {});
	};

	const handleCloseWindow = async (win: AltTabWindowInfo) => {
		handleUnpeek();
		setContextMenu(null);
		await invoke("close_window", { hwnd: win.hwnd }).catch(() => {});
		setWindows((prev) => {
			const next = prev.filter((w) => w.hwnd !== win.hwnd);
			if (next.length === 0) {
				handleClose();
				return [];
			}
			const counts: Record<string, number> = {};
			for (const w of next) {
				counts[w.app_name] = (counts[w.app_name] || 0) + 1;
			}
			return next.map((w) => ({
				...w,
				count: counts[w.app_name] || 1
			}));
		});
	};

	return (
		<>
			{/* Selected edge trigger marker bar */}
			{edgeTriggerEnabled && !isOpen && (
				<motion.div
					className={`alttab-edge-bar alttab-edge-bar--${position} ${isEdgeHovered ? "hovered" : ""}`}
					initial={{ opacity: 0, scaleY: 0.6 }}
					animate={{ opacity: 1, scaleY: 1 }}
					exit={{ opacity: 0, scaleY: 0.6 }}
					transition={{ duration: 0.2 }}
					aria-hidden="true"
				/>
			)}

			<AnimatePresence>
				{isOpen && (
					<>
					{/* Transparent backdrop to catch clicks outside the drawer */}
					<motion.div
						className="alttab-backdrop"
						initial={{ opacity: 0 }}
						animate={{ opacity: 1 }}
						exit={{ opacity: 0 }}
						onClick={handleClose}
					/>

					{/* Drawer attached to the selected screen edge */}
					<motion.div
						className={`alttab-wrapper alttab-wrapper--${position}`}
						style={{ transformOrigin: `${position} center`, y: "-50%" }}
						initial={{ scaleX: 0, opacity: 0, y: "-50%" }}
						animate={{ scaleX: 1, opacity: 1, y: "-50%" }}
						exit={{
							scaleX: 0,
							opacity: 0,
							y: "-50%",
							transition: { duration: 0.22, ease: [0.32, 0.72, 0, 1] }
						}}
						transition={{ duration: 0.32, ease: [0.32, 0.72, 0, 1] }}
						onKeyDown={handleKeyDown}
					>
						{/* Liquid Notch Ears (curving into right screen edge) */}
						<AltTabEarTop />
						<AltTabEarBottom />
						<div
							ref={drawerRef}
							className="alttab-drawer"
							style={{
								boxShadow: shadowEnabled
									? `${position === "right" ? "-" : ""}14px 0 40px ${shadowSpread}px rgba(0, 0, 0, ${(shadowIntensity * 0.8).toFixed(3)})`
									: "none"
							}}
							onClick={(e) => e.stopPropagation()}
						>
							{/* Search input header */}
							<div className="alttab-search-box" onMouseDown={handleSearchActivate}>
								<span className="alttab-search-icon">
									<SearchIcon />
								</span>
								<input
									ref={inputRef}
									type="text"
									className="alttab-search-input"
									placeholder={filterMode === "same_app" && activeAppName ? `Search in ${activeAppName}...` : "Search windows..."}
									value={searchQuery}
									onChange={(e) => setSearchQuery(e.target.value)}
									onMouseDown={handleSearchActivate}
									autoFocus
								/>
							</div>

							{/* List of active windows */}
							<div
								ref={listRef}
								className="alttab-list"
								onScroll={() => contextMenu && setContextMenu(null)}
								onMouseLeave={handleUnpeek}
							>
								{filteredWindows.length === 0 ? (
									<div className="alttab-empty">
										{filterMode === "same_app" && activeAppName
											? `No other windows found for ${activeAppName}`
											: "No windows found"}
									</div>
								) : (
									filteredWindows.map((win, idx) => {
										const isSelected = idx === selectedIndex;
										const iconSrc = iconMap[win.path];
										return (
											<div
												key={`${win.hwnd}-${idx}`}
												ref={isSelected ? selectedRowRef : null}
												className={`alttab-item ${isSelected ? "selected" : ""}`}
												onClick={() => handleConfirmSelection(win)}
												onContextMenu={(e) => handleItemContextMenu(e, win, idx)}
												onMouseEnter={() => {
													setSelectedIndex(idx);
													handlePeek(win.hwnd);
												}}
											>
												<div className="alttab-icon-box">
													{iconSrc ? (
														<img
															src={iconSrc}
															alt=""
															className="alttab-icon-img"
															draggable={false}
														/>
													) : (
														<span className="alttab-icon-fallback">
															{win.app_name.charAt(0).toUpperCase()}
														</span>
													)}
													{win.profile_icon && (
														<img
															src={win.profile_icon}
															alt={win.profile_name || "Profile"}
															title={win.profile_name || undefined}
															className="alttab-profile-badge"
															draggable={false}
														/>
													)}
												</div>

												<div className="alttab-info">
													<div className="alttab-app-name">{win.app_name}</div>
													<div className="alttab-window-title" title={win.title}>
														{win.title}
													</div>
												</div>

												{win.count > 1 && (
													<div className="alttab-badge" title={`${win.count} windows`}>
														{win.count}
													</div>
												)}
											</div>
										);
									})
								)}
							</div>

							{/* Context Menu for window item */}
							{contextMenu && (
								<div
									className="alttab-context-menu"
									style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
									onClick={(e) => e.stopPropagation()}
									onContextMenu={(e) => {
										e.preventDefault();
										e.stopPropagation();
									}}
								>
									<div
										className="alttab-context-item"
										onClick={() => handleRunAnotherInstance(contextMenu.win)}
									>
										<NewInstanceIcon />
										<span>Run another instance</span>
									</div>
									<div className="alttab-context-divider" />
									<div
										className="alttab-context-item quit"
										onClick={() => handleCloseWindow(contextMenu.win)}
									>
										<CloseWindowIcon />
										<span>Close window</span>
									</div>
								</div>
							)}
						</div>
					</motion.div>
				</>
			)}
		</AnimatePresence>
		</>
	);
}
