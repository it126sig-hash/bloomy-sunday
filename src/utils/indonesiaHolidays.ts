// Indonesian National Holidays & Cuti Bersama utility
// Built-in offline fallback + async sync with APIHariLibur_V2

export interface HolidayItem {
	date: string; // YYYY-MM-DD
	summary: string;
	isCuti?: boolean;
}

const STORAGE_KEY = "bloom-indonesia-holidays-cache";
const STORAGE_TIME_KEY = "bloom-indonesia-holidays-cache-time";
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

// Offline baseline for 2025 - 2027
const BASELINE_HOLIDAYS: Record<string, string> = {
	// 2025
	"2025-01-01": "Tahun Baru 2025 Masehi",
	"2025-01-27": "Isra Mikraj Nabi Muhammad SAW",
	"2025-01-29": "Tahun Baru Imlek 2576 Kongzili",
	"2025-03-29": "Hari Suci Nyepi (Tahun Baru Saka 1947)",
	"2025-03-31": "Hari Raya Idul Fitri 1446 H",
	"2025-04-01": "Hari Raya Idul Fitri 1446 H",
	"2025-04-18": "Wafat Yesus Kristus",
	"2025-04-20": "Kebangkitan Yesus Kristus (Paskah)",
	"2025-05-01": "Hari Buruh Internasional",
	"2025-05-12": "Hari Raya Waisak 2569 BE",
	"2025-05-29": "Kenaikan Yesus Kristus",
	"2025-06-01": "Hari Lahir Pancasila",
	"2025-06-06": "Hari Raya Idul Adha 1446 H",
	"2025-06-27": "1 Muharam / Tahun Baru Islam 1447 H",
	"2025-08-17": "Proklamasi Kemerdekaan RI",
	"2025-09-05": "Maulid Nabi Muhammad SAW",
	"2025-12-25": "Hari Raya Natal",

	// 2026
	"2026-01-01": "Hari Tahun Baru Masehi",
	"2026-01-16": "Isra Mikraj Nabi Muhammad SAW",
	"2026-02-16": "Cuti Bersama Tahun Baru Imlek",
	"2026-02-17": "Tahun Baru Imlek 2577",
	"2026-03-18": "Cuti Bersama Hari Suci Nyepi",
	"2026-03-19": "Hari Suci Nyepi (Tahun Baru Saka)",
	"2026-03-20": "Cuti Bersama Idul Fitri",
	"2026-03-21": "Hari Raya Idul Fitri 1447 H",
	"2026-03-22": "Hari Raya Idul Fitri 1447 H",
	"2026-03-23": "Cuti Bersama Idul Fitri",
	"2026-03-24": "Cuti Bersama Idul Fitri",
	"2026-04-03": "Wafat Isa Almasih",
	"2026-04-05": "Hari Paskah",
	"2026-05-01": "Hari Buruh Internasional",
	"2026-05-14": "Kenaikan Isa Almasih",
	"2026-05-15": "Cuti Bersama Kenaikan Isa Almasih",
	"2026-05-27": "Hari Raya Idul Adha 1447 H",
	"2026-05-28": "Cuti Bersama Idul Adha",
	"2026-05-31": "Hari Raya Waisak 2570 BE",
	"2026-06-01": "Hari Lahir Pancasila",
	"2026-06-16": "Tahun Baru Hijriah / 1 Muharram",
	"2026-08-17": "Hari Kemerdekaan RI",
	"2026-08-25": "Maulid Nabi Muhammad SAW",
	"2026-12-24": "Cuti Bersama Natal",
	"2026-12-25": "Hari Raya Natal",

	// 2027
	"2027-01-01": "Hari Tahun Baru Masehi",
	"2027-01-05": "Isra Mikraj Nabi Muhammad SAW",
	"2027-02-05": "Cuti Bersama Tahun Baru Imlek",
	"2027-02-06": "Tahun Baru Imlek",
	"2027-03-08": "Hari Suci Nyepi",
	"2027-03-09": "Cuti Bersama Idul Fitri",
	"2027-03-10": "Hari Raya Idul Fitri",
	"2027-03-11": "Hari Raya Idul Fitri",
	"2027-03-12": "Cuti Bersama Idul Fitri",
	"2027-03-15": "Cuti Bersama Idul Fitri",
	"2027-03-26": "Wafat Isa Almasih",
	"2027-05-01": "Hari Buruh Internasional",
	"2027-05-06": "Kenaikan Isa Almasih",
	"2027-05-18": "Hari Raya Idul Adha",
	"2027-05-19": "Cuti Bersama Waisak",
	"2027-05-20": "Hari Raya Waisak",
	"2027-06-01": "Hari Lahir Pancasila",
	"2027-06-06": "Tahun Baru Islam / 1 Muharam",
	"2027-08-15": "Maulid Nabi Muhammad SAW",
	"2027-08-17": "Hari Kemerdekaan RI",
	"2027-12-24": "Cuti Bersama Natal",
	"2027-12-25": "Hari Raya Natal"
};

let memoryCache: Record<string, string> | null = null;

function loadCachedHolidays(): Record<string, string> {
	if (memoryCache !== null) return memoryCache;
	try {
		const stored = localStorage.getItem(STORAGE_KEY);
		if (stored) {
			const parsed = JSON.parse(stored);
			if (typeof parsed === "object" && parsed !== null) {
				const merged: Record<string, string> = { ...BASELINE_HOLIDAYS, ...parsed };
				memoryCache = merged;
				return merged;
			}
		}
	} catch {}
	const fallback: Record<string, string> = { ...BASELINE_HOLIDAYS };
	memoryCache = fallback;
	return fallback;
}

export async function syncIndonesianHolidays(): Promise<void> {
	const lastSync = parseInt(localStorage.getItem(STORAGE_TIME_KEY) || "0", 10);
	if (Date.now() - lastSync < CACHE_TTL_MS) {
		return;
	}

	try {
		const res = await fetch("https://raw.githubusercontent.com/guangrei/APIHariLibur_V2/main/holidays.json", {
			signal: AbortSignal.timeout(6000)
		});
		if (!res.ok) return;
		const data = await res.json();
		const mapped: Record<string, string> = {};
		for (const [key, val] of Object.entries(data)) {
			if (key === "info") continue;
			if (val && typeof val === "object" && "summary" in val) {
				mapped[key] = (val as { summary: string }).summary;
			}
		}
		if (Object.keys(mapped).length > 0) {
			const merged = { ...BASELINE_HOLIDAYS, ...mapped };
			memoryCache = merged;
			localStorage.setItem(STORAGE_KEY, JSON.stringify(mapped));
			localStorage.setItem(STORAGE_TIME_KEY, String(Date.now()));
		}
	} catch {
		// Silent fallback to baseline
	}
}

export function formatDateKey(year: number, monthIndex: number, day: number): string {
	const m = String(monthIndex + 1).padStart(2, "0");
	const d = String(day).padStart(2, "0");
	return `${year}-${m}-${d}`;
}

export function getIndonesianHoliday(year: number, monthIndex: number, day: number): { summary: string; isCuti: boolean } | null {
	const holidays = loadCachedHolidays();
	const key = formatDateKey(year, monthIndex, day);
	const summary = holidays[key];
	if (!summary) return null;
	const isCuti = summary.toLowerCase().includes("cuti bersama");
	return { summary, isCuti };
}
