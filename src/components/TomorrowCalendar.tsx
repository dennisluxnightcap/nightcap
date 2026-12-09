import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import TomorrowCalendar, {
  endOfDayMs,
  tomorrowDateKey,
  type CalendarDay,
  type CalendarPermission,
  type NextAlarm,
} from "../utils/calendar";

// Just enough to know what's happening tomorrow; the rest collapses to "+N more".
const MAX_SHOWN = 2;
// An alarm closer than this to the first event gets a gentle heads-up.
const TIGHT_MS = 30 * 60000;

type Item = { title: string; time?: string; begin?: number };

// All-day events first, then timed events in start order.
function toItems(day: CalendarDay): Item[] {
  return [...day.allDay.map((title) => ({ title })), ...day.timed];
}

// One line about tomorrow's alarm, checked against the first timed event.
// "warn" only when something looks off and there's an event at stake.
function alarmLine(alarm: NextAlarm | null, items: Item[]): { text: string; warn: boolean } | null {
  if (!alarm || alarm.known === false) return null;
  const firstBegin = items.find((i) => i.begin != null)?.begin;
  const forTomorrow = alarm.time != null && alarm.time < endOfDayMs(tomorrowDateKey());

  if (!forTomorrow || !alarm.label) {
    return { text: "No alarm set for tomorrow", warn: firstBegin != null };
  }
  if (firstBegin != null) {
    const gap = firstBegin - alarm.time!;
    if (gap < 0) return { text: `Alarm at ${alarm.label}, after your first event`, warn: true };
    if (gap < TIGHT_MS) {
      const min = Math.round(gap / 60000);
      return {
        text: min === 0
          ? `Alarm at ${alarm.label}, right as your first event starts`
          : `Alarm at ${alarm.label}, only ${min} min before your first event`,
        warn: true,
      };
    }
  }
  return { text: `Alarm set for ${alarm.label}`, warn: false };
}

// A short list under tomorrow's weather, plus a check on tomorrow's alarm.
// An empty day gets a quiet one-liner; hidden entirely when the plugin isn't
// available (e.g. in a desktop browser).
export default function TomorrowCalendarLine() {
  const [permission, setPermission] = useState<CalendarPermission | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [alarm, setAlarm] = useState<NextAlarm | null>(null);

  const load = async () => {
    try {
      setAlarm(await TomorrowCalendar.getNextAlarm());
    } catch {
      setAlarm(null);
    }
    try {
      const { state } = await TomorrowCalendar.checkPermission();
      setPermission(state);
      if (state !== "granted") return;
      const day = await TomorrowCalendar.getDay({ date: tomorrowDateKey() });
      setItems(toItems(day));
    } catch {
      setPermission(null);
    }
  };

  useEffect(() => {
    load();
    // Re-check after returning from the app's settings page (or after
    // setting an alarm in the clock app).
    const onVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  const request = async () => {
    try {
      const { state } = await TomorrowCalendar.requestPermission();
      setPermission(state);
      if (state === "granted") load();
    } catch {
      // ignore
    }
  };

  if (permission === null) return null;

  const shown = items.slice(0, MAX_SHOWN);
  const more = items.length - shown.length;
  const alarmInfo = alarmLine(alarm, permission === "granted" ? items : []);

  // Its own section, styled like the weather block above it.
  return (
    <>
      <hr className="insight-divider" />
      <motion.div
        className="bedtime-history weather-card"
        style={{ borderBottom: "none" }}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 1.0, delay: 0.3, ease: "easeOut" }}
      >
        <p className="history-label">Tomorrow's calendar</p>
        {permission === "granted" && items.length === 0 ? (
          <p className="calendar-empty">Nothing in your calendar tomorrow</p>
        ) : permission === "granted" ? (
          <ul className="calendar-list">
            {shown.map((item, i) => (
              <li key={i} className="calendar-item">
                <span className="calendar-time">{item.time ?? "All day"}</span>
                <span className="calendar-title">{item.title}</span>
              </li>
            ))}
            {more > 0 && <li className="calendar-more">+{more} more</li>}
          </ul>
        ) : (
          <button className="calendar-enable" onClick={request}>
            Show your events for tomorrow
          </button>
        )}

        {alarmInfo && (
          <p className={`calendar-alarm${alarmInfo.warn ? " calendar-alarm--warn" : ""}`}>
            <span className="calendar-alarm-icon" aria-hidden>⏰</span>
            {alarmInfo.text}
          </p>
        )}
      </motion.div>
    </>
  );
}
