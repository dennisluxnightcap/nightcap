import { useEffect, useMemo, useRef, useState } from "react";

const TITLE = "Time to wind down";
const STAR_COUNT = 26;

// The close of the opening screen: the day ending. When it scrolls into view
// (once), the sky turns from sunset to night, stars come out one by one and
// a moon rises, while the text arc plays in: "Today's done" -> "Time to wind
// down" -> the way on to the news. All timing lives in CSS (.wd.night ...).
export default function WindDownClose({ onDone }: { onDone: () => void }) {
  const [night, setNight] = useState(false);
  const ref = useRef<HTMLElement>(null);

  // Start only once the user has actually scrolled down to it. (Plain
  // in-view detection fired at mount: before "your day" loads, the page is
  // short and this section is briefly on screen, so it played unseen.)
  useEffect(() => {
    if (night) return;
    const el = ref.current;
    const scroller = el?.closest(".onboarding-overlay");
    if (!el || !scroller) return;

    const check = () => {
      const top = el.getBoundingClientRect().top;
      if (scroller.scrollTop > 40 && top < window.innerHeight * 0.6) setNight(true);
    };
    scroller.addEventListener("scroll", check, { passive: true });

    // Fallback for a screen too short to scroll: play once it's settled and visible.
    const t = setTimeout(() => {
      const fits = scroller.scrollHeight <= scroller.clientHeight + 4;
      if (fits && el.getBoundingClientRect().top < window.innerHeight * 0.8) setNight(true);
    }, 6000);

    return () => {
      scroller.removeEventListener("scroll", check);
      clearTimeout(t);
    };
  }, [night]);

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
    <section ref={ref} className={`wd${night ? " night" : ""}`}>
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
    </section>
  );
}
