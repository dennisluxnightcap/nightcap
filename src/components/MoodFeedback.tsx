import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { getTodayMood, saveNoteForDate } from "../utils/moodStore";

const NOTE_MAX_LENGTH = 500;
const SUPPORT_URL = "https://findahelpline.com";

/**
 * Shown on a clear downward trend: a gentle prompt with an optional note,
 * saved with tonight's mood (it then shows as a dot on the chart).
 */
export function MoodDipNote({
  message,
  hasMoodToday,
  onShown,
  onSaved,
  onDraftChange,
}: {
  message: string;
  /** Notes attach to tonight's mood entry, so saving waits for a mood. */
  hasMoodToday: boolean;
  onShown?: () => void;
  onSaved: () => void;
  /** Lets the parent keep the box open once something has been typed. */
  onDraftChange?: (hasText: boolean) => void;
}) {
  const existing = getTodayMood()?.note ?? "";
  const [text, setText] = useState(existing);
  const [saved, setSaved] = useState(existing.length > 0);

  // Same as TrendAlertBanner: only burn the cooldown once actually displayed.
  useEffect(() => {
    onShown?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    // Outer layer animates the height so the box slides open/closed smoothly
    // (and the content below moves with it) instead of popping in.
    // Clipping is only needed while it animates; afterwards it's switched off
    // so the card's glow isn't cut off.
    <motion.div
      style={{ overflow: "hidden" }}
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto", transitionEnd: { overflow: "visible" } }}
      exit={{ opacity: 0, height: 0, overflow: "hidden" }}
      transition={{ duration: 1.2, ease: "easeInOut" }}
    >
    <div className="mood-feedback-card">
      <p className="trend-alert-text">{message}</p>
      <textarea
        className="mood-note-input"
        value={text}
        maxLength={NOTE_MAX_LENGTH}
        rows={3}
        placeholder="What's on your mind?"
        onChange={(e) => {
          setText(e.target.value);
          setSaved(false);
          onDraftChange?.(e.target.value.trim().length > 0);
        }}
      />
      <div className="mood-note-actions">
        {!hasMoodToday && text.trim().length > 0 && (
          <span className="mood-note-wait">Pick tonight's mood above to save</span>
        )}
        <button
          className="mood-note-save"
          disabled={saved || !hasMoodToday || text.trim().length === 0}
          onClick={() => {
            saveNoteForDate(text);
            setSaved(true);
            onSaved();
          }}
        >
          {saved ? "Saved" : "Save note"}
        </button>
      </div>
    </div>
    </motion.div>
  );
}

/** Rare, calm safety net for a sustained run of the lowest mood. */
export function MoodSupportNudge({ onShown }: { onShown: () => void }) {
  useEffect(() => {
    onShown();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <motion.div
      className="mood-feedback-card"
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: "easeOut" }}
    >
      <p className="trend-alert-text">
        It's been a heavy couple of weeks. Talking to someone you trust can help.
      </p>
      <a className="mood-support-link" href={SUPPORT_URL} target="_blank" rel="noopener noreferrer">
        Find support near you
      </a>
    </motion.div>
  );
}
