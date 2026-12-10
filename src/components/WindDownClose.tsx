import { useEffect, useMemo, useRef, useState } from "react";

const TITLE = "Time to wind down";
const STAR_COUNT = 26;

// The close of the opening screen: the day ending. A soft sunset grows in as
// you scroll down to it; once you're there, night falls (once): stars come
// out one by one and a moon rises, while the text arc plays in: "Today's
// done" -> "Time to wind down" -> the way on to the news. Night timing lives
// in CSS (.wd.night ...).
export default function WindDownClose({ onDone }: { onDone: () => void }) {
  const [night, setNight] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const duskRef = useRef<HTMLDivElement>(null);

  // Dusk follows the scroll: the sunset colours start invisible and grow as
  // the section rises into view (opacity on one layer, once per frame). Once
  // the user has actually scrolled down to it, night falls on its own timer.
  // (Plain in-view detection fired at mount: before "your day" loads the
  // page is short and this section was briefly on screen, so it played unseen.)
  useEffect(() => {
    if (night) return;
    const el = ref.current;
    const dusk = duskRef.current;
    const scroller = el?.closest(".onboarding-overlay");
    if (!el || !dusk || !scroller) return;

    let frame = 0;
    const update = () => {
      frame = 0;
      const vh = window.innerHeight;
      const top = el.getBoundingClientRect().top;
      // 0 while the section is below the screen, 1 once its top is ~35% up.
      // It sits at the very bottom of the page, so it can't always scroll
      // further than that -- hitting the bottom counts as arriving too.
      const atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 8;
      const progress = atBottom ? 1 : Math.min(1, Math.max(0, (vh - top) / (vh * 0.35)));
      dusk.style.opacity = String(scroller.scrollTop > 40 ? progress : 0);
      if (scroller.scrollTop > 40 && progress >= 1) setNight(true);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });

    // Fallback for a screen too short to scroll: play once it's settled and visible.
    const t = setTimeout(() => {
      const fits = scroller.scrollHeight <= scroller.clientHeight + 4;
      if (fits && el.getBoundingClientRect().top < window.innerHeight * 0.8) {
        dusk.style.opacity = "1";
        setNight(true);
      }
    }, 6000);

    return () => {
      scroller.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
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
      <div ref={duskRef} className="wd-dusk" style={{ opacity: 0 }}>
        <div className="wd-sky wd-sky--dusk" />
        <div className="wd-sky wd-sky--twilight" />
        <div className="wd-horizon" />
      </div>
      <div className="wd-sky wd-sky--night" />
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

      <hr className="wd-horizon-line" />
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
