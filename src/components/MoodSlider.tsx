import React, { useMemo, useState, useCallback } from "react";
import { AnimatePresence } from "framer-motion";
import {
  saveMoodForDate,
  getTodayMood,
  getYesterdayMood,
  getMoodLogs,
  type MoodValue,
} from "../utils/moodStore";
import MoodTrends from "./MoodTrends";
import { MoodDipNote, MoodSupportNudge } from "./MoodFeedback";
import { shouldShowMoodSupport, markMoodSupportShown } from "../utils/trendAlert";

/* --- Inline SVG icons --- */
/**
 * Mood colour scale for the trends views: warm for good moods (the card's own
 * red/rose), cooling through mauve into blue for low ones. Keep in sync with
 * the --mood-N variables in styles.css.
 */
export const MOOD_COLORS: Record<MoodValue, string> = {
  5: "#ff4d4d", // great — the card's red
  4: "#ff7f8f", // good — rose
  3: "#b98fd0", // okay — mauve
  2: "#8395d8", // down — dusky blue
  1: "#5f73b0", // low — slate blue
};

export function Face({
  kind,
  active,
  size = "min(12vw, 40px)",
  tint,
}: {
  kind: MoodValue;
  active: boolean;
  size?: string;
  /** Overrides the active red, e.g. with MOOD_COLORS[kind]. */
  tint?: string;
}) {
  const color = tint ?? (active ? "rgba(255,77,77,1)" : "rgba(231,236,255,0.4)");
  const glow = tint ? `0 0 6px ${tint}cc` : active ? "0 0 6px rgba(255,77,77,0.8)" : "none";

  const mouth = (() => {
    switch (kind) {
      case 1:
        return (
          <path
            d="M7 18c3-5 11-5 14 0"
            stroke="currentColor"
            strokeWidth="2"
            fill="none"
            strokeLinecap="round"
          />
        );
      case 2:
        return (
          <path
            d="M8 17c2-3 8-3 10 0"
            stroke="currentColor"
            strokeWidth="2"
            fill="none"
            strokeLinecap="round"
          />
        );
      case 3:
        return (
          <line
            x1="9"
            y1="17"
            x2="17"
            y2="17"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        );
      case 4:
        return (
          <path
            d="M8 16c2 2 6 2 8 0"
            stroke="currentColor"
            strokeWidth="2"
            fill="none"
            strokeLinecap="round"
          />
        );
      case 5:
        return (
          <path
            d="M7 15c3 5 11 5 14 0"
            stroke="currentColor"
            strokeWidth="2"
            fill="none"
            strokeLinecap="round"
          />
        );
      default:
        return null;
    }
  })();

  return (
    <svg
      viewBox="0 0 28 28"
      style={{
        width: size,
        height: size,
        color,
        filter: `drop-shadow(${glow})`,
      }}
      xmlns="http://www.w3.org/2000/svg"
      preserveAspectRatio="xMidYMid meet"
    >
      <circle
        cx="14"
        cy="14"
        r="11"
        stroke="currentColor"
        strokeWidth="1.6"
        fill="none"
        opacity={0.7}
      />
      <circle cx="11" cy="11" r="1.6" fill="currentColor" />
      <circle cx="17" cy="11" r="1.6" fill="currentColor" />
      {mouth}
    </svg>
  );
}

/* --- Mood scale meta --- */
const MOODS: { id: MoodValue; label: string }[] = [
  { id: 1, label: "Low" },
  { id: 2, label: "Down" },
  { id: 3, label: "Neutral" },
  { id: 4, label: "Good" },
  { id: 5, label: "Great" },
];

export default function MoodSlider({
  onNext,
  onPrev,
}: {
  onNext: () => void;
  onPrev?: () => void;
}) {
  // Nothing is saved until the user taps a face: auto-filled moods would skew
  // the weekly averages, mood mix and trend messages. Until then, neutral
  // gets a soft hint pulse (see .mood-btn.suggested).
  const [value, setValue] = useState<MoodValue | null>(() => getTodayMood()?.mood ?? null);

  const glow = useMemo(
    () =>
      value === null || value === 3
        ? "0 0 20px rgba(255,255,255,0.15)"
        : "0 0 20px rgba(255,77,77,0.35)",
    [value]
  );

  // Feedback reacts to tonight's answer only -- no week-vs-week averages,
  // which could say "you've been sadder" right after two happy nights.
  // The one exception is the rare support nudge below (most of the last two
  // weeks at the very lowest mood). It's worked out once tonight's mood is in
  // and then kept fixed for the visit, so it doesn't flicker between taps.
  const [trendChecked, setTrendChecked] = useState(() => getTodayMood() != null);
  const [showSupport, setShowSupport] = useState(() =>
    getTodayMood() ? shouldShowMoodSupport(getMoodLogs()) : false
  );
  // Bumped after saving a note so the chart re-reads storage and shows its dot.
  const [, setNoteVersion] = useState(0);
  // Set once the user starts typing a note, so switching away from the
  // lowest face doesn't throw their draft away.
  const [hasDraft, setHasDraft] = useState(false);

  // Note box: on tonight's lowest mood, or while a draft is being written.
  // Once tonight's note is saved it closes (the note then lives on the chart
  // as a dot), and it doesn't come back tonight.
  const hasNoteToday = Boolean(getTodayMood()?.note);
  const showNoteBox = !hasNoteToday && (value === 1 || hasDraft);

  const yesterdayMood = getYesterdayMood();
  const logs = getMoodLogs();

  return (
    <section className="mood-section">
      {/* --- Header --- */}
      <div className="section-hero mood-hero">
        <div className="badge">
          <svg
            viewBox="0 0 48 48"
            xmlns="http://www.w3.org/2000/svg"
            style={{
              width: "36px",
              height: "36px",
              filter: "drop-shadow(0 0 8px rgba(255,77,77,0.6))",
            }}
          >
            <circle
              cx="24"
              cy="24"
              r="20"
              stroke="#fff"
              strokeWidth="2"
              fill="none"
            />
            <circle cx="18" cy="20" r="2" fill="#fff" />
            <circle cx="30" cy="20" r="2" fill="#fff" />
            <path
              d="M16 29c3 3 13 3 16 0"
              stroke="#fff"
              strokeWidth="2"
              strokeLinecap="round"
              fill="none"
            />
          </svg>
        </div>

        {yesterdayMood ? (
          <h2 className="title">
            Yesterday you felt{" "}
            <Face kind={yesterdayMood.mood} active={true} /> – how about{" "}
            <span className="accent-red">today</span>?
          </h2>
        ) : (
          <h2 className="title">
            How are you <span className="accent-red">feeling</span> right now?
          </h2>
        )}
      </div>

      {/* --- Mood card --- */}
      <div className="bubble-card">
        <div className="mood-row" style={{ boxShadow: glow }}>
          {MOODS.map((m) => (
            <button
              key={m.id}
              className={`mood-btn ${value === m.id ? "active" : ""} ${
                value === null && m.id === 3 ? "suggested" : ""
              }`}
              onClick={() => {
                // Save to storage immediately so history reflects this choice
                saveMoodForDate(m.id);
                setValue(m.id);
                if (!trendChecked) {
                  setShowSupport(shouldShowMoodSupport(getMoodLogs()));
                  setTrendChecked(true);
                }
              }}
              aria-label={m.label}
              title={m.label}
            >
              <Face kind={m.id} active={value === m.id} />
            </button>
          ))}
        </div>

        {showSupport && <MoodSupportNudge onShown={markMoodSupportShown} />}

        <AnimatePresence initial={false}>
        {showNoteBox ? (
          <MoodDipNote
            key="note"
            message="Rough day? Writing down what's on your mind can help you let go of it for tonight."
            hasMoodToday={value !== null}
            onSaved={() => {
              setHasDraft(false);
              setNoteVersion((v) => v + 1); // re-reads storage: box closes, dot appears
            }}
            onDraftChange={setHasDraft}
          />
        ) : null}
        </AnimatePresence>

        <hr className="mood-trends-divider" />
        <MoodTrends logs={logs} />

      </div>

      {/* --- Nav buttons --- */}
      <div style={{ marginTop: 16 }}>
        <nav className="nav-buttons" aria-label="Card navigation">
          <button
            className="nav-btn primary"
            onClick={onPrev ? onPrev : undefined}
            aria-label="Back"
            disabled={!onPrev}
            title={onPrev ? "Back" : ""}
          >
            <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
              <path d="M16 19L8 12l8-7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>

          <button
            className="nav-btn primary pulse"
            onClick={onNext}
            aria-label="Next"
            title="Next"
          >
            <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
              <path d="M8 5l8 7-8 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </nav>
      </div>
    </section>
  );
}
