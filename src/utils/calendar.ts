import { registerPlugin } from "@capacitor/core";
import { nightcapDateKey } from "./nightcapDay";

export type CalendarPermission = "granted" | "denied" | "prompt" | "prompt-with-rationale";

export interface CalendarDay {
  allDay: string[];
  /** Timed events starting that day, earliest first; `time` is pre-formatted
   *  in the phone's 12/24-hour setting. */
  timed: { title: string; time: string; begin?: number }[];
}

export interface NextAlarm {
  /** false when the next system "alarm" isn't from a clock app, so the real
   *  alarm (if any) can't be seen -- show nothing then */
  known?: boolean;
  /** epoch ms, or null when no alarm is set */
  time?: number | null;
  /** pre-formatted in the phone's 12/24-hour setting */
  label?: string;
}

export interface TomorrowCalendarPlugin {
  checkPermission(): Promise<{ state: CalendarPermission }>;
  requestPermission(): Promise<{ state: CalendarPermission }>;
  getDay(options: { date: string }): Promise<CalendarDay>;
  getNextAlarm(): Promise<NextAlarm>;
}

/** Local midnight at the end of the given "YYYY-MM-DD" day. */
export function endOfDayMs(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y, m - 1, d + 1).getTime();
}

const TomorrowCalendar = registerPlugin<TomorrowCalendarPlugin>("TomorrowCalendar");

/** The calendar date after tonight's nightcap day (so at 1am it's still the
 *  day after last evening, matching the weather card). */
export function tomorrowDateKey(now: Date = new Date()): string {
  const [y, m, d] = nightcapDateKey(now).split("-").map(Number);
  const t = new Date(y, m - 1, d + 1);
  const mm = String(t.getMonth() + 1).padStart(2, "0");
  const dd = String(t.getDate()).padStart(2, "0");
  return `${t.getFullYear()}-${mm}-${dd}`;
}

export default TomorrowCalendar;
