import { useMemo, useState } from "react";
import { motion } from "framer-motion";

const TITLE = "Time to wind down";
const STAR_COUNT = 26;

// The close of the opening screen: the day ending. When it scrolls into view
// (once), the sky turns from sunset to night, stars come out one by one and
// a moon rises, while the text arc plays in: "Today's done" -> "Time to wind
// down" -> the way on to the news. All timing lives in CSS (.wd.night ...).
export default function WindDownClose({ onDone }: { onDone: () => void }) {
  const [night, setNight] = useState(false);

  // Placed once per mount so the sky doesn't reshuffle on re-render.
  const stars = useMemo(
    () =>
      Array.from({ length: STAR_COUNT }, (_, i) => {
        const big = Math.random() < 0.2;
        const r = (a: number, b: number) => a + Math.random() * (b - a);
        return {
          big,
          size: big ? r(2.2, 3) : r(1, 1.8),
          left: r(3, 97),
          top: r(6, 82),
          opacity: big ? 0.95 : r(0.35, 0.75),
          delay: 1.2 + (i / STAR_COUNT) * 4 + r(0, 0.4),
        };
      }),
    []
  );

  return (
    <motion.section
      className={`wd${night ? " night" : ""}`}
      viewport={{ once: true, amount: 0.45 }}
      onViewportEnter={() => setNight(true)}
    >
      <div className="wd-sky wd-sky--dusk" />
      <div className="wd-sky wd-sky--twilight" />
      <div className="wd-sky wd-sky--night" />
      <div className="wd-horizon" />
      <div className="wd-moon" />
      {stars.map((s, i) => (
        <span
          key={i}
          className={`wd-star${s.big ? " wd-star--big" : ""}`}
          style={{
            width: s.size,
            height: s.size,
            left: `${s.left}%`,
            top: `${s.top}%`,
            transitionDelay: `${s.delay.toFixed(2)}s`,
            ["--o" as string]: s.opacity,
          }}
        />
      ))}

      <p className="wd-eyebrow">Today's done</p>
      <span className="wd-sep" style={{ ["--sd" as string]: "1s" }} />
      <p className="wd-title">
        {TITLE.split(" ").map((word, i) => (
          <span key={i} className="wd-word" style={{ ["--d" as string]: `${1.3 + i * 0.4}s` }}>
            {word}
          </span>
        ))}
      </p>
      <span className="wd-sep wd-sep--wide" style={{ ["--sd" as string]: "3.3s" }} />
      <div className="wd-cta">
        <button className="wd-btn" onClick={onDone}>
          See what happened today <span className="wd-btn-arrow">→</span>
        </button>
      </div>
    </motion.section>
  );
}
