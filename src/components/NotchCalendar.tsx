import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import {
	ChevronLeft,
	ChevronRight,
	Check,
	Plus,
	Trash2,
	MapPin,
	Sparkles
} from "lucide-react";
import {
	getIndonesianHoliday,
	syncIndonesianHolidays,
	formatDateKey
} from "../utils/indonesiaHolidays";

interface TodoItem {
	id: string;
	text: string;
	done: boolean;
	dateKey?: string;
}

const TODOS_STORAGE_KEY = "bloom-notch-todos";

interface NotchCalendarProps {
	time: string;
	weather: {
		temperature: number | null;
		weatherCondition: string;
		cityName?: string;
		tempUnit?: string;
	};
}

export function NotchCalendar({ time, weather }: NotchCalendarProps) {
	const today = useMemo(() => new Date(), []);
	const todayKey = useMemo(
		() => formatDateKey(today.getFullYear(), today.getMonth(), today.getDate()),
		[today]
	);

	const [viewYear, setViewYear] = useState<number>(() => today.getFullYear());
	const [viewMonth, setViewMonth] = useState<number>(() => today.getMonth());
	const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);

	// Sync Indonesian holidays on mount
	useEffect(() => {
		void syncIndonesianHolidays();
	}, []);

	// To-Do list state with localStorage persistence
	const [todos, setTodos] = useState<TodoItem[]>(() => {
		try {
			const stored = localStorage.getItem(TODOS_STORAGE_KEY);
			if (stored) {
				const parsed = JSON.parse(stored);
				if (Array.isArray(parsed)) return parsed as TodoItem[];
			}
		} catch {}
		return [
			{ id: "1", text: "Welcome to Bloom", done: true },
			{ id: "2", text: "Explore notch tabs", done: false }
		];
	});

	const [newTodoInput, setNewTodoInput] = useState("");

	useEffect(() => {
		try {
			localStorage.setItem(TODOS_STORAGE_KEY, JSON.stringify(todos));
		} catch {}
	}, [todos]);

	const handleAddTodo = (e: React.FormEvent) => {
		e.preventDefault();
		const trimmed = newTodoInput.trim();
		if (!trimmed) return;
		const newItem: TodoItem = {
			id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
			text: trimmed,
			done: false,
			dateKey: selectedDateKey
		};
		setTodos((prev) => [newItem, ...prev]);
		setNewTodoInput("");
	};

	const handleToggleTodo = (id: string) => {
		setTodos((prev) =>
			prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t))
		);
	};

	const handleDeleteTodo = (id: string, e: React.MouseEvent) => {
		e.stopPropagation();
		setTodos((prev) => prev.filter((t) => t.id !== id));
	};

	// Month navigation
	const prevMonth = useCallback(() => {
		setViewMonth((m) => {
			if (m === 0) {
				setViewYear((y) => y - 1);
				return 11;
			}
			return m - 1;
		});
	}, []);

	const nextMonth = useCallback(() => {
		setViewMonth((m) => {
			if (m === 11) {
				setViewYear((y) => y + 1);
				return 0;
			}
			return m + 1;
		});
	}, []);

	const resetToToday = useCallback(() => {
		const now = new Date();
		setViewYear(now.getFullYear());
		setViewMonth(now.getMonth());
		setSelectedDateKey(formatDateKey(now.getFullYear(), now.getMonth(), now.getDate()));
	}, []);

	// Wheel navigation with throttle
	const lastWheelTimeRef = useRef<number>(0);
	const handleCalendarWheel = (e: React.WheelEvent) => {
		e.stopPropagation();
		const now = Date.now();
		if (now - lastWheelTimeRef.current < 220) return;
		if (Math.abs(e.deltaY) < 15) return;

		lastWheelTimeRef.current = now;
		if (e.deltaY > 0) {
			nextMonth();
		} else {
			prevMonth();
		}
	};

	// Calendar calculations (Monday = 0)
	const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
	const firstDayOffset = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7;

	const monthName = new Date(viewYear, viewMonth, 1).toLocaleDateString("id-ID", {
		month: "long",
		year: "numeric"
	});

	// Parse selected date info
	const selectedDateObj = useMemo(() => {
		const [y, m, d] = selectedDateKey.split("-").map(Number);
		return new Date(y, (m || 1) - 1, d || 1);
	}, [selectedDateKey]);

	const selectedHoliday = useMemo(() => {
		const [y, m, d] = selectedDateKey.split("-").map(Number);
		return getIndonesianHoliday(y, (m || 1) - 1, d || 1);
	}, [selectedDateKey]);

	const selectedDateLabel = useMemo(() => {
		return selectedDateObj.toLocaleDateString("id-ID", {
			weekday: "long",
			day: "numeric",
			month: "short",
			year: "numeric"
		});
	}, [selectedDateObj]);

	const isSelectedToday = selectedDateKey === todayKey;

	const displayLocation = weather.cityName || "Indonesia";

	return (
		<div className="notch-calendar-two-col" onClick={(e) => e.stopPropagation()}>
			{/* COLUMN 1: INTERACTIVE CALENDAR */}
			<div className="notch-cal-col-left" onWheel={handleCalendarWheel}>
				<div className="notch-cal-nav-bar">
					<button
						type="button"
						className="notch-cal-nav-btn"
						onClick={prevMonth}
						title="Bulan sebelumnya (Scroll naik)"
					>
						<ChevronLeft size={13} />
					</button>

					<div className="notch-cal-month-title-wrap">
						<span className="notch-cal-month-title">{monthName}</span>
						{(viewYear !== today.getFullYear() || viewMonth !== today.getMonth()) && (
							<button
								type="button"
								className="notch-cal-today-reset"
								onClick={resetToToday}
								title="Kembali ke hari ini"
							>
								Hari Ini
							</button>
						)}
					</div>

					<button
						type="button"
						className="notch-cal-nav-btn"
						onClick={nextMonth}
						title="Bulan berikutnya (Scroll turun)"
					>
						<ChevronRight size={13} />
					</button>
				</div>

				<div className="notch-cal-grid-table">
					<div className="notch-cal-weekdays-row">
						<span className="cal-head-cell">Sn</span>
						<span className="cal-head-cell">Sl</span>
						<span className="cal-head-cell">Rb</span>
						<span className="cal-head-cell">Km</span>
						<span className="cal-head-cell">Jm</span>
						<span className="cal-head-cell cal-head-weekend">Sb</span>
						<span className="cal-head-cell cal-head-weekend">Mg</span>
					</div>

					<div className="notch-cal-days-grid">
						{/* Empty padding cells for start offset */}
						{Array.from({ length: firstDayOffset }).map((_, i) => (
							<span key={`pad-${i}`} className="cal-day-cell cal-day-empty" />
						))}

						{/* Actual days of the month */}
						{Array.from({ length: daysInMonth }).map((_, i) => {
							const dayNum = i + 1;
							const dateKey = formatDateKey(viewYear, viewMonth, dayNum);
							const dayOfWeek = (firstDayOffset + i) % 7;
							const isWeekend = dayOfWeek === 5 || dayOfWeek === 6; // Saturday or Sunday
							const isTodayCell = dateKey === todayKey;
							const isSelectedCell = dateKey === selectedDateKey;
							const holiday = getIndonesianHoliday(viewYear, viewMonth, dayNum);

							return (
								<button
									key={dateKey}
									type="button"
									className={`cal-day-cell ${isWeekend ? "cal-day-weekend" : ""} ${isTodayCell ? "cal-day-today" : ""} ${isSelectedCell ? "cal-day-selected" : ""} ${holiday ? (holiday.isCuti ? "cal-day-cuti" : "cal-day-holiday") : ""}`}
									onClick={() => setSelectedDateKey(dateKey)}
									title={holiday ? `${dayNum} - ${holiday.summary}` : `${dayNum} ${monthName}`}
								>
									<span className="cal-day-text">{dayNum}</span>
									{holiday && <span className="cal-holiday-dot" />}
								</button>
							);
						})}
					</div>
				</div>
			</div>

			{/* COLUMN 2: TODAY INFO, EVENTS & TO-DO LIST */}
			<div className="notch-cal-col-right">
				{/* Top Date Header */}
				<div className="notch-cal-info-header">
					<div className="notch-cal-date-top">
						<span className="notch-cal-selected-date">{selectedDateLabel}</span>
						{isSelectedToday && <span className="notch-cal-today-badge">Hari Ini</span>}
					</div>
					<div className="notch-cal-meta-sub">
						<span className="notch-cal-time-pill">{time}</span>
						<span className="notch-cal-loc-pill" title={displayLocation}>
							<MapPin size={10} />
							{displayLocation}
						</span>
						{weather.temperature !== null && (
							<span className="notch-cal-temp-pill">
								{Math.round(weather.temperature)}°{weather.tempUnit || "C"}
							</span>
						)}
					</div>
				</div>

				{/* Holiday banner if applicable */}
				{selectedHoliday && (
					<div
						className={`notch-cal-holiday-card ${selectedHoliday.isCuti ? "is-cuti" : "is-libur"}`}
						title={selectedHoliday.summary}
					>
						<Sparkles size={11} className="notch-cal-holiday-icon" />
						<div className="notch-cal-holiday-text">
							<span className="notch-cal-holiday-type">
								{selectedHoliday.isCuti ? "Cuti Bersama" : "Libur Nasional"}
							</span>
							<span className="notch-cal-holiday-name">{selectedHoliday.summary}</span>
						</div>
					</div>
				)}

				{/* Interactive To-Do List */}
				<div className="notch-todo-container">
					<div className="notch-todo-header">
						<span className="notch-todo-title">To-do list</span>
						<span className="notch-todo-count">
							{todos.filter((t) => !t.done).length} aktif
						</span>
					</div>

					<form className="notch-todo-form" onSubmit={handleAddTodo}>
						<input
							type="text"
							className="notch-todo-input"
							placeholder="Tambah tugas baru..."
							value={newTodoInput}
							onChange={(e) => setNewTodoInput(e.target.value)}
							maxLength={60}
						/>
						<button
							type="submit"
							className="notch-todo-add-btn"
							disabled={!newTodoInput.trim()}
							title="Tambah tugas"
						>
							<Plus size={12} />
						</button>
					</form>

					<div className="notch-todo-list">
						{todos.length === 0 ? (
							<div className="notch-todo-empty">Belum ada tugas</div>
						) : (
							todos.map((todo) => (
								<div
									key={todo.id}
									className={`notch-todo-item ${todo.done ? "is-done" : ""}`}
									onClick={() => handleToggleTodo(todo.id)}
								>
									<span className={`notch-todo-check ${todo.done ? "checked" : ""}`}>
										{todo.done && <Check size={10} strokeWidth={3} />}
									</span>
									<span className="notch-todo-text" title={todo.text}>
										{todo.text}
									</span>
									<button
										type="button"
										className="notch-todo-delete-btn"
										onClick={(e) => handleDeleteTodo(todo.id, e)}
										title="Hapus"
									>
										<Trash2 size={11} />
									</button>
								</div>
							))
						)}
					</div>
				</div>
			</div>
		</div>
	);
}
