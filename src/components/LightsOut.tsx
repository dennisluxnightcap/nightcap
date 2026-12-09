import { useEffect } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import ScreenBrightness from "../utils/screenBrightness";

// Full-screen fade to black with the display dimmed to its minimum, nudging
// the user to put the phone down. Tapping anywhere restores everything.
// Portaled to <body> because the card it lives in is transformed by
// framer-motion, which would otherwise trap position: fixed inside it.
export default function LightsOut({
  onWake,
  message = null,
}: {
  onWake: () => void;
  /** Optional first line, e.g. confirming Do Not Disturb is on. */
  message?: string | null;
}) {
  useEffect(() => {
    const t = setTimeout(() => {
      ScreenBrightness.set({ value: 0.01 }).catch(() => {});
    }, 2500);
    return () => {
      clearTimeout(t);
      // -1 hands brightness back to the system setting
      ScreenBrightness.set({ value: -1 }).catch(() => {});
    };
  }, []);

  return createPortal(
    <motion.div
      className="lights-out"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 3, ease: "easeInOut" }}
      onClick={onWake}
    >
      <motion.p
        className="lights-out-text"
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 0.6, 0.6, 0] }}
        transition={{ duration: 9, times: [0, 0.25, 0.7, 1], delay: 1.5 }}
      >
        {message && (
          <>
            {message}
            <br />
          </>
        )}
        Put your phone down. Good night.
      </motion.p>
    </motion.div>,
    document.body
  );
}
