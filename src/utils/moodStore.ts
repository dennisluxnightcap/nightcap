// src/utils/moodStore.ts
export type MoodValue = 1 | 2 | 3 | 4 | 5;

export type MoodLog = {
  date: string;   // YYYY-MM-DD
  mood: MoodValue;
  ts: number;     // epoch ms
  note?: string;  // optional note written that day (offered on a downward trend)
};

const KEY = "moodLogs_v1";

export function localISO(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function getMoodLogs(): MoodLog[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as MoodLog[]) : [];
  } catch {
    return [];
  }
}

export function saveMoodForDate(mood: MoodValue, date = localISO()): MoodLog[] {
  if (typeof window === "undefined") return [];
  const now = Date.now();
  const logs = getMoodLogs();
  const idx = logs.findIndex((e) => e.date === date);
  if (idx >= 0) {
    // Keep any note already written for this day.
    logs[idx] = { ...logs[idx], date, mood, ts: now };
  } else {
    logs.push({ date, mood, ts: now });
  }
  localStorage.setItem(KEY, JSON.stringify(logs));
  return logs;
}

/** Attach (or clear, if empty) a note on a day that already has a mood. */
export function saveNoteForDate(note: string, date = localISO()): MoodLog[] {
  if (typeof window === "undefined") return [];
  const logs = getMoodLogs();
  const idx = logs.findIndex((e) => e.date === date);
  if (idx < 0) return logs;
  const trimmed = note.trim();
  if (trimmed) {
    logs[idx] = { ...logs[idx], note: trimmed };
  } else {
    const { note: _removed, ...rest } = logs[idx];
    logs[idx] = rest;
  }
  localStorage.setItem(KEY, JSON.stringify(logs));
  return logs;
}

export type WeekStats = { avg: number | null; count: number };

// Fewer check-ins than this and a week's average isn't shown: one or two days
// shouldn't stand in for a whole week.
const MIN_ENTRIES_FOR_WEEK_AVG = 3;

/**
 * "This week" = the last 7 days including today; "last week" = the 7 days
 * before that. Averages only count days with a check-in.
 */
export function getWeekComparison(
  logs: MoodLog[] = getMoodLogs(),
  now: Date = new Date()
): { thisWeek: WeekStats; lastWeek: WeekStats } {
  const byDate = new Map(logs.map((l) => [l.date, l.mood]));
  const stats = (fromDaysAgo: number): WeekStats => {
    const moods: number[] = [];
    for (let i = fromDaysAgo; i < fromDaysAgo + 7; i++) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const m = byDate.get(localISO(d));
      if (m) moods.push(m);
    }
    const avg =
      moods.length >= MIN_ENTRIES_FOR_WEEK_AVG
        ? moods.reduce((a, b) => a + b, 0) / moods.length
        : null;
    return { avg, count: moods.length };
  };
  return { thisWeek: stats(0), lastWeek: stats(7) };
}

export function getTodayMood(): MoodLog | undefined {
  const today = localISO();
  return getMoodLogs().find((e) => e.date === today);
}

// ✅ NEW FUNCTION
export function getYesterdayMood(): MoodLog | undefined {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const yesterday = localISO(d);
  return getMoodLogs().find((e) => e.date === yesterday);
}

export function getMoodAverage(logs: MoodLog[]): number {
  if (!logs.length) return 0;
  return logs.reduce((sum, e) => sum + e.mood, 0) / logs.length;
}

/** Consecutive-day check-in streak, ending today (or yesterday if today isn't logged yet). */
export function getMoodStreak(logs: MoodLog[] = getMoodLogs()): number {
  if (!logs.length) return 0;
  const dates = new Set(logs.map((e) => e.date));
  const cursor = new Date();

  if (!dates.has(localISO(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!dates.has(localISO(cursor))) return 0;
  }

  let streak = 0;
  while (dates.has(localISO(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}
