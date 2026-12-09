import { useState } from "react";
import {
  getWeekComparison,
  localISO,
  type MoodLog,
  type MoodValue,
  type WeekStats,
} from "../utils/moodStore";
import { Face, MOOD_COLORS } from "./MoodSlider";

type Range = "week" | "month";
const RANGES: { id: Range; label: string; days: number }[] = [
  { id: "week", label: "Week", days: 7 },
  { id: "month", label: "Month", days: 30 },
];

// Below this many real entries, the chart is just 1-2 bars — show an
// encouraging message instead until there's enough history to look like a trend.
const MIN_ENTRIES_FOR_CHART = 3;

const MOOD_LABEL: Record<MoodValue, string> = {
  1: "Low",
  2: "Down",
  3: "Neutral",
  4: "Good",
  5: "Great",
};

const WEEKDAY_LETTER = ["S", "M", "T", "W", "T", "F", "S"];

type Day = { date: string; weekday: number; mood: MoodValue | null };

// The last `count` calendar days ending today, oldest first, with each day's
// mood (or null if it was skipped).
function lastDays(logs: MoodLog[], count: number): Day[] {
  const byDate = new Map(logs.map((l) => [l.date, l.mood]));
  const days: Day[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const date = localISO(d);
    days.push({ date, weekday: d.getDay(), mood: byDate.get(date) ?? null });
  }
  return days;
}

function formatShortDate(iso: string): string {
  const [, m, d] = iso.split("-");
  return `${Number(m)}/${Number(d)}`;
}

// e.g. "Friday, Oct 24"
function formatLongDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
}

// Mood mix: how often the shown days were good (4-5), okay (3) or low (1-2).
const MIX_GROUPS = [
  { id: "good", label: "Good", moods: [4, 5] },
  { id: "okay", label: "Okay", moods: [3] },
  { id: "low", label: "Low", moods: [1, 2] },
] as const;

// Percentages that always add up to 100 (largest-remainder rounding).
function roundedPercents(counts: number[]): number[] {
  const total = counts.reduce((a, b) => a + b, 0);
  const raw = counts.map((c) => (c / total) * 100);
  const floored = raw.map(Math.floor);
  let left = 100 - floored.reduce((a, b) => a + b, 0);
  raw
    .map((r, i) => ({ i, rem: r - floored[i] }))
    .sort((a, b) => b.rem - a.rem)
    .forEach(({ i }) => {
      if (left > 0) {
        floored[i]++;
        left--;
      }
    });
  return floored;
}

function MoodMix({ days }: { days: Day[] }) {
  const moods = days.map((d) => d.mood).filter((m): m is MoodValue => m !== null);
  if (moods.length < MIN_ENTRIES_FOR_CHART) return null;
  const counts = MIX_GROUPS.map((g) => moods.filter((m) => (g.moods as readonly number[]).includes(m)).length);
  const percents = roundedPercents(counts);
  return (
    <div className="mood-mix">
      <div className="mood-mix-bar" aria-hidden>
        {MIX_GROUPS.map((g, i) =>
          percents[i] > 0 ? (
            <span key={g.id} className={`mood-mix-seg mood-mix-${g.id}`} style={{ flexGrow: percents[i] }} />
          ) : null
        )}
      </div>
      <div className="mood-mix-legend">
        {MIX_GROUPS.map((g, i) => (
          <span key={g.id} className="mood-mix-item">
            <span className={`mood-mix-swatch mood-mix-${g.id}`} />
            {g.label} {percents[i]}%
          </span>
        ))}
      </div>
    </div>
  );
}

// Monday-first weekday headers for the month calendar.
const CALENDAR_HEADERS = ["M", "T", "W", "T", "F", "S", "S"];

/**
 * Month view as a calendar: the last 30 days laid out in weeks (Monday
 * first). A logged day shows its mood face on a soft glow (stronger for
 * better moods) with a small faint date under it; a skipped day shows only
 * its date. Note days get a dot and are tappable.
 */
function MonthCalendar({
  days,
  notes,
  selectedDate,
  onSelect,
}: {
  days: Day[];
  notes: Map<string, string>;
  selectedDate: string | null;
  onSelect: (date: string) => void;
}) {
  const leadingBlanks = (days[0].weekday + 6) % 7; // Sunday=0 → Monday-first index
  const todayDate = days[days.length - 1].date;
  return (
    <div className="mood-calendar">
      {CALENDAR_HEADERS.map((h, i) => (
        <span key={`h${i}`} className="mood-calendar-header">
          {h}
        </span>
      ))}
      {Array.from({ length: leadingBlanks }, (_, i) => (
        <span key={`b${i}`} className="mood-calendar-blank" />
      ))}
      {days.map((day) => {
        const hasNote = notes.has(day.date);
        const dayNum = Number(day.date.slice(8, 10));
        const classes = [
          "mood-calendar-day",
          day.mood ? `logged glow-${day.mood}` : "skipped",
          day.date === todayDate ? "today" : "",
          hasNote ? "has-note" : "",
          selectedDate === day.date ? "selected" : "",
        ].join(" ");
        return (
          <span
            key={day.date}
            className={classes}
            title={`${formatShortDate(day.date)} · ${day.mood ? MOOD_LABEL[day.mood] : "No check-in"}`}
            onClick={hasNote ? () => onSelect(day.date) : undefined}
            role={hasNote ? "button" : undefined}
            aria-label={hasNote ? `Read your note from ${formatShortDate(day.date)}` : undefined}
          >
            <span className="mood-calendar-face">
              {day.mood && <Face kind={day.mood} active size="22px" tint={MOOD_COLORS[day.mood]} />}
              {hasNote && <span className="mood-calendar-dot" />}
            </span>
            <span className="mood-calendar-date">{dayNum}</span>
          </span>
        );
      })}
    </div>
  );
}

export default function MoodTrends({ logs }: { logs: MoodLog[] }) {
  const [range, setRange] = useState<Range>("week");
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  if (logs.length === 0) {
    return (
      <p className="history-label" style={{ opacity: 0.5, textAlign: "center" }}>
        Check in most days to start seeing your trends.
      </p>
    );
  }

  const { days: dayCount } = RANGES.find((r) => r.id === range)!;
  const days = lastDays(logs, dayCount);
  const isMonth = range === "month";
  const { thisWeek, lastWeek } = getWeekComparison(logs);
  const notes = new Map(logs.filter((l) => l.note).map((l) => [l.date, l.note!]));
  const hasNotesInView = days.some((d) => notes.has(d.date));
  const selectedNote = selectedDate ? notes.get(selectedDate) : undefined;
  const toggleSelected = (date: string) => setSelectedDate((s) => (s === date ? null : date));

  const weekTile = (stats: WeekStats, caption: string) => {
    const mood =
      stats.avg != null ? (Math.min(5, Math.max(1, Math.round(stats.avg))) as MoodValue) : null;
    return (
      <div className="mood-stat-tile">
        {mood ? (
          <Face kind={mood} active tint={MOOD_COLORS[mood]} />
        ) : (
          <span className="mood-stat-value">–</span>
        )}
        <span className="mood-stat-caption">{caption}</span>
      </div>
    );
  };

  return (
    <div className="mood-trends">
      <p className="history-label">Your trends</p>

      {/* Average mood (rounded to a face) for the 7 days before this week vs the last 7 days */}
      <div className="mood-stats-row">
        {weekTile(lastWeek, "Last week")}
        {weekTile(thisWeek, "This week")}
      </div>

      {logs.length < MIN_ENTRIES_FOR_CHART ? (
        <p className="history-label" style={{ opacity: 0.5, textAlign: "center", marginTop: "0.4rem" }}>
          Check in a couple more days to see your mood chart take shape.
        </p>
      ) : (
        <>
          <div className="mood-range-toggle" role="group" aria-label="Chart range">
            {RANGES.map((r) => (
              <button
                key={r.id}
                className={`mood-range-btn ${range === r.id ? "active" : ""}`}
                onClick={() => {
                  setRange(r.id);
                  setSelectedDate(null);
                }}
              >
                {r.label}
              </button>
            ))}
          </div>

          {isMonth ? (
            <MonthCalendar
              days={days}
              notes={notes}
              selectedDate={selectedDate}
              onSelect={toggleSelected}
            />
          ) : (
            <>
              <div className="mood-chart mood-chart--week">
                {days.map((day) => {
                  const hasNote = notes.has(day.date);
                  return (
                    <div
                      key={day.date}
                      className={`mood-bar-col ${hasNote ? "has-note" : ""} ${
                        selectedDate === day.date ? "selected" : ""
                      }`}
                      title={`${formatShortDate(day.date)} · ${day.mood ? MOOD_LABEL[day.mood] : "No check-in"}`}
                      onClick={hasNote ? () => toggleSelected(day.date) : undefined}
                      role={hasNote ? "button" : undefined}
                      aria-label={hasNote ? `Read your note from ${formatShortDate(day.date)}` : undefined}
                    >
                      {day.mood ? (
                        <>
                          {/* The day's face sits on top of its bar. */}
                          <span className="mood-bar-face">
                            <Face kind={day.mood} active size="20px" tint={MOOD_COLORS[day.mood]} />
                          </span>
                          <div
                            className={`mood-bar mood-bar-${day.mood}`}
                            style={{ height: `calc((100% - var(--mood-face-space)) * ${day.mood / 5})` }}
                          >
                            {hasNote && <span className="mood-note-dot" />}
                          </div>
                        </>
                      ) : (
                        <div className="mood-gap-dot" />
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="mood-chart-labels">
                {days.map((day, i) => (
                  <span
                    key={day.date}
                    className={`mood-chart-label ${i === days.length - 1 ? "today" : ""}`}
                  >
                    {WEEKDAY_LETTER[day.weekday]}
                  </span>
                ))}
              </div>
            </>
          )}

          {selectedDate && selectedNote ? (
            <div className="mood-note-view">
              <span className="mood-note-view-date">{formatLongDate(selectedDate)}</span>
              <p className="mood-note-view-text">{selectedNote}</p>
            </div>
          ) : hasNotesInView ? (
            <p className="mood-note-hint">Tap a day with a dot to read your note</p>
          ) : null}

          <MoodMix days={days} />
        </>
      )}
    </div>
  );
}
