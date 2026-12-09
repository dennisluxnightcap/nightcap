import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import LightsOut from "./LightsOut";
import DoNotDisturb, { getDndPref, setDndPref, type DndPref } from "../utils/dnd";

type Sheet = null | "ask" | "access";

// The last button of the night. Optionally (opt-in, asked once) turns on
// Do Not Disturb -- something that actually keeps working after the app
// closes -- then fades the screen to black. DND stays on until the user
// switches it off themselves, whenever they wake up.
export default function GoodnightButton() {
  const [pref, setPref] = useState<DndPref | null>(getDndPref());
  const [sheet, setSheet] = useState<Sheet>(null);
  // "change" opens the same prompt but just saves the choice afterwards
  const [settingsOnly, setSettingsOnly] = useState(false);
  const [overlay, setOverlay] = useState<{ message: string | null } | null>(null);
  const waitingForAccess = useRef(false);

  const fadeOut = (message: string | null) => {
    setSheet(null);
    setOverlay({ message });
  };

  const tryEnable = async () => {
    try {
      const { result } = await DoNotDisturb.enable();
      if (result === "no-access") {
        setSheet("access");
        return;
      }
      fadeOut(result === "enabled" ? "Do Not Disturb is on." : null);
    } catch {
      // not on Android (web preview) or plugin unavailable: just say goodnight
      fadeOut(null);
    }
  };

  // Coming back from Android's "Do Not Disturb access" screen
  useEffect(() => {
    const onVisible = async () => {
      if (document.visibilityState !== "visible" || !waitingForAccess.current) return;
      waitingForAccess.current = false;
      try {
        const { access } = await DoNotDisturb.status();
        if (!access) return; // keep the sheet up so they can try again or skip
        if (settingsOnly) setSheet(null);
        else await tryEnable();
      } catch {
        /* ignore */
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsOnly]);

  const onGoodnight = () => {
    setSettingsOnly(false);
    if (pref === null) setSheet("ask");
    else if (pref === "on") void tryEnable();
    else fadeOut(null);
  };

  const onChange = () => {
    setSettingsOnly(true);
    setSheet("ask");
  };

  const chooseYes = async () => {
    setDndPref("on");
    setPref("on");
    if (!settingsOnly) {
      await tryEnable();
      return;
    }
    // From "change": set up access now, so goodnight later just works
    try {
      const { access } = await DoNotDisturb.status();
      if (!access) {
        setSheet("access");
        return;
      }
    } catch {
      /* ignore */
    }
    setSheet(null);
  };

  const chooseNo = () => {
    setDndPref("off");
    setPref("off");
    if (settingsOnly) setSheet(null);
    else fadeOut(null);
  };

  const skipAccess = () => {
    if (settingsOnly) setSheet(null);
    else fadeOut(null);
  };

  return (
    <>
      <button className="onboarding-btn lights-out-btn" onClick={onGoodnight}>
        Goodnight
      </button>

      {pref !== null && (
        <p className="dnd-status">
          {pref === "on" ? "Also turns on Do Not Disturb" : "Do Not Disturb: off"}
          <span aria-hidden> · </span>
          <button className="dnd-status-change" onClick={onChange}>
            change
          </button>
        </p>
      )}

      {createPortal(
        <AnimatePresence>
          {sheet && (
            <motion.div
              key="dnd-backdrop"
              className="dnd-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.4 }}
              onClick={sheet === "ask" ? () => setSheet(null) : undefined}
            >
              <motion.div
                className="dnd-sheet"
                role="dialog"
                aria-modal="true"
                aria-labelledby="dnd-sheet-title"
                initial={{ y: 40, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 40, opacity: 0 }}
                transition={{ type: "spring", stiffness: 140, damping: 20 }}
                onClick={(e) => e.stopPropagation()}
              >
                {sheet === "ask" ? (
                  <>
                    <span className="dnd-sheet-icon" aria-hidden>🔕</span>
                    <h3 id="dnd-sheet-title" className="dnd-sheet-title">
                      Silence your phone for the night?
                    </h3>
                    <p className="dnd-sheet-text">
                      When you say goodnight, Nightcap can turn on Do Not Disturb for you.
                    </p>

                    <div className="dnd-sheet-note">
                      <p>
                        <strong>Still comes through:</strong> your alarms, and anything you've allowed
                        in your phone's Do Not Disturb settings (like favourite contacts or repeat
                        callers).
                      </p>
                      <p>
                        <strong>Stays silent:</strong> calls, messages and notifications from everyone
                        else.
                      </p>
                      <p>
                        <strong>Heads up:</strong> it stays on until you switch it off yourself, e.g.
                        from your quick settings when you wake up.
                      </p>
                    </div>

                    <div className="dnd-sheet-actions">
                      <button className="onboarding-btn dnd-yes" onClick={chooseYes}>
                        Yes, silence my phone
                      </button>
                      <button className="dnd-no" onClick={chooseNo}>
                        No thanks
                      </button>
                    </div>
                    <p className="dnd-sheet-foot">You can change this any time under the Goodnight button.</p>
                  </>
                ) : (
                  <>
                    <span className="dnd-sheet-icon" aria-hidden>⚙️</span>
                    <h3 id="dnd-sheet-title" className="dnd-sheet-title">
                      One quick step
                    </h3>
                    <p className="dnd-sheet-text">
                      Android needs you to allow Nightcap under <em>Do Not Disturb access</em>. We'll
                      open that screen: switch Nightcap on, then come back here.
                    </p>
                    <div className="dnd-sheet-actions">
                      <button
                        className="onboarding-btn dnd-yes"
                        onClick={() => {
                          waitingForAccess.current = true;
                          DoNotDisturb.openAccessSettings().catch(() => {
                            waitingForAccess.current = false;
                          });
                        }}
                      >
                        Open settings
                      </button>
                      <button className="dnd-no" onClick={skipAccess}>
                        {settingsOnly ? "Later" : "Not tonight"}
                      </button>
                    </div>
                  </>
                )}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {overlay && <LightsOut message={overlay.message} onWake={() => setOverlay(null)} />}
    </>
  );
}
