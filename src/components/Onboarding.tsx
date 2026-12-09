import React, { useEffect, useState } from "react";
import { motion, type Variants } from "framer-motion";
import DayAtAGlance from "./DayAtAGlance";

const container: Variants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.55, delayChildren: 0.4 },
  },
};

// Start near the bottom of the screen and rise up into place
const item: Variants = {
  hidden: { opacity: 0, y: 160 },
  show: { opacity: 1, y: 0, transition: { duration: 2.2, ease: "easeOut" } },
};

const windDown: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.7 } },
};

const dividerGrow: Variants = {
  hidden: { opacity: 0, scaleX: 0 },
  show: { opacity: 1, scaleX: 1, transition: { duration: 1.4, ease: "easeOut" } },
};

const windDownItem: Variants = {
  hidden: { opacity: 0, y: 18 },
  show: { opacity: 1, y: 0, transition: { duration: 1.2, ease: "easeOut" } },
};

// "Time to wind down" reveals letter by letter out of a soft blur.
const WIND_DOWN_TITLE = "Time to wind down";

const letterGroup: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.055, delayChildren: 0.1 } },
};

const letter: Variants = {
  hidden: { opacity: 0, y: 10, filter: "blur(8px)" },
  show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.9, ease: "easeOut" } },
};

// A few small stars around the title that fade in, then twinkle (CSS).
const STARS = [
  { left: "4%", top: "8%", size: 3, delay: 0 },
  { left: "16%", top: "88%", size: 2, delay: 1.3 },
  { left: "38%", top: "-14%", size: 2, delay: 2.1 },
  { left: "63%", top: "104%", size: 3, delay: 0.7 },
  { left: "86%", top: "2%", size: 2, delay: 1.8 },
  { left: "96%", top: "70%", size: 3, delay: 0.4 },
];

const starIn: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: 1.2, delay: 1.2, ease: "easeOut" } },
};

export default function Onboarding({ onDone }: { onDone: () => void }) {
  // Keep the content unmounted for a couple seconds so any early layout
  // settling happens while the screen is just a plain dark background,
  // before the text exists to visibly jump.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setReady(true), 1800);
    return () => clearTimeout(t);
  }, []);

  return (
    <motion.div
      className="onboarding-overlay"
      initial={{ opacity: 1 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 1.0, ease: "easeInOut" }}
    >
      <div className="onboarding-content">
        {ready && (
          <motion.div variants={container} initial="hidden" animate="show">
            <motion.span className="onboarding-moon" variants={item}>🌙</motion.span>

            <motion.h1 className="onboarding-title" variants={item}>
              Good evening
            </motion.h1>

            <motion.hr className="onboarding-divider" variants={item} />

            <motion.p className="onboarding-sub" variants={item}>
              Let's start with your day
            </motion.p>

            <motion.div variants={item}>
              <DayAtAGlance />
            </motion.div>

            {/* Wind-down close: plays line by line once scrolled into view */}
            <motion.div
              className="wind-down"
              variants={windDown}
              initial="hidden"
              whileInView="show"
              viewport={{ once: true, amount: 0.5 }}
            >
              <motion.hr className="wind-down-divider" variants={dividerGrow} />
              <motion.p className="wind-down-eyebrow" variants={windDownItem}>
                Today's done
              </motion.p>
              <div className="wind-down-title-wrap">
                <motion.p className="onboarding-sub wind-down-title" variants={letterGroup}>
                  {WIND_DOWN_TITLE.split(" ").map((word, wi) => (
                    <span key={wi} className="wind-down-word">
                      {[...word].map((ch, ci) => (
                        <motion.span key={ci} className="wind-down-letter" variants={letter}>
                          {ch}
                        </motion.span>
                      ))}
                    </span>
                  ))}
                </motion.p>
                {STARS.map((st, i) => (
                  <motion.span
                    key={i}
                    className="wind-down-star"
                    style={{ left: st.left, top: st.top, width: st.size, height: st.size, animationDelay: `${st.delay}s` }}
                    variants={starIn}
                  />
                ))}
              </div>
              <motion.p className="onboarding-bridge" variants={windDownItem}>
                Let's see what happened in the world today
              </motion.p>
              <motion.div variants={windDownItem}>
                <button className="onboarding-btn" onClick={onDone}>
                  Let's go
                </button>
              </motion.div>
            </motion.div>
          </motion.div>
        )}
      </div>
    </motion.div>
  );
}
