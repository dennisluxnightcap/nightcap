import { nightcapDateKey } from "./nightcapDay";

export type ScreenTimeLog = {
  date: string; // YYYY-MM-DD
  totalMs: number;
};

const KEY = "nightcapScreenTime_v1";

export function getScreenTimeLogs(): ScreenTimeLog[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as ScreenTimeLog[]) : [];
  } catch {
    return [];
  }
}

export function recordScreenTime(totalMs: number, date = new Date()): void {
  if (typeof window === "undefined") return;
  const logs = getScreenTimeLogs();
  const today = nightcapDateKey(date);

  const idx = logs.findIndex((e) => e.date === today);
  const entry: ScreenTimeLog = { date: today, totalMs };

  if (idx >= 0) {
    logs[idx] = entry;
  } else {
    logs.push(entry);
  }

  logs.sort((a, b) => b.date.localeCompare(a.date));
  localStorage.setItem(KEY, JSON.stringify(logs));
}

export function getScreenTimeAverage(logs: ScreenTimeLog[]): number {
  if (!logs.length) return 0;
  return logs.reduce((sum, e) => sum + e.totalMs, 0) / logs.length;
}

/**
 * How far today's screen time came in under the user's recent average.
 * The average is taken over the 6 logged days before today (the same window
 * the 7-day chart uses, so "saved" shows exactly when today's dot is green).
 * Returns 0 when today is at/over average, too close to call, or there
 * isn't enough history yet.
 */
export function getTimeSavedMs(
  logs: ScreenTimeLog[] = getScreenTimeLogs(),
  todayKey: string = nightcapDateKey()
): number {
  const today = logs.find((e) => e.date === todayKey);
  const usual = getUsualScreenTimeMs(logs, todayKey);
  if (!today || usual == null) return 0;
  const saved = usual - today.totalMs;
  return saved >= 60000 ? saved : 0;
}

/** The "usual" today is compared against: average of the 6 logged days
 *  before today. null until there are at least 3 such days. */
export function getUsualScreenTimeMs(
  logs: ScreenTimeLog[] = getScreenTimeLogs(),
  todayKey: string = nightcapDateKey()
): number | null {
  const previous = logs
    .filter((e) => e.date < todayKey)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6);
  return previous.length < 3 ? null : getScreenTimeAverage(previous);
}

/** Consecutive-day logging streak, ending today (or yesterday if today isn't logged yet). */
export function getScreenTimeStreak(logs: ScreenTimeLog[] = getScreenTimeLogs()): number {
  if (!logs.length) return 0;
  const dates = new Set(logs.map((e) => e.date));
  const cursor = new Date();

  if (!dates.has(nightcapDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!dates.has(nightcapDateKey(cursor))) return 0;
  }

  let streak = 0;
  while (dates.has(nightcapDateKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}
