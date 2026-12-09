import { useEffect, useRef, useState } from "react";
import { animate } from "framer-motion";
import { formatDuration } from "../utils/screenTime";

const START_DELAY_MS = 4000; // wait for the opening screen's rise-in
const NEAR_MS = 60000; // within a minute of usual counts as "about usual"

type Phase = "idle" | "go" | "landed";

// Today vs. the user's usual, shown as a small phone next to the difference.
// Under usual: the phone's screen dims to sleep while the saved minutes count
// up, then a green glow swells once and settles into a faint afterglow -- the
// reward. Over usual: the screen warms to a soft red with one gentle red bloom.
// Everything plays once and stays still. Perf: only opacity/transform animate
// on large layers, and the count-up writes straight to the DOM (no re-renders).
export default function ScreenTimeCompare({
  todayMs,
  usualMs,
}: {
  todayMs: number;
  usualMs: number;
}) {
  const diff = todayMs - usualMs;
  const mood: "under" | "over" | "near" =
    diff <= -NEAR_MS ? "under" : diff >= NEAR_MS ? "over" : "near";
  const diffMin = Math.max(1, Math.round(Math.abs(diff) / 60000));
  const countSec = Math.min(2.6, 1.6 + diffMin / 90);

  const [phase, setPhase] = useState<Phase>("idle");
  const valueRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let controls: ReturnType<typeof animate> | undefined;
    const t = setTimeout(() => {
      setPhase("go");
      if (mood !== "under") return;
      controls = animate(0, diffMin, {
        duration: countSec,
        ease: [0.22, 1, 0.36, 1],
        onUpdate: (v) => {
          if (valueRef.current) valueRef.current.textContent = formatDuration(Math.round(v) * 60000);
        },
        onComplete: () => setPhase("landed"),
      });
    }, START_DELAY_MS);
    return () => {
      clearTimeout(t);
      controls?.stop();
    };
  }, [diffMin, mood, countSec]);

  const caption =
    mood === "under" ? "less than usual" : mood === "over" ? "more than usual" : "right around your usual";
  const phaseClass = phase === "landed" ? " go landed" : phase === "go" ? " go" : "";

  return (
    <div
      className={`st-cmp st-cmp--${mood}${phaseClass}`}
      style={{ ["--st-dur" as string]: `${countSec}s` }}
    >
      <div className="st-phone" aria-hidden>
        <div className="st-phone-spill" />
        <div className="st-phone-screen">
          <div className="st-phone-light" />
          <div className="st-phone-warm" />
          <div className="st-phone-reward" />
        </div>
        <span className="st-phone-cam" />
        <span className="st-phone-home" />
      </div>

      <div className="st-cmp-readout">
        {mood !== "near" && (
          <span ref={valueRef} className="st-cmp-value">
            {mood === "under" ? formatDuration(0) : formatDuration(diffMin * 60000)}
          </span>
        )}
        <span className="st-cmp-caption">{caption}</span>
      </div>
    </div>
  );
}
