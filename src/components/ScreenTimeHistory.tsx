import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { formatDuration, type AppUsage } from "../utils/screenTime";
import { getUsualScreenTimeMs, type ScreenTimeLog } from "../utils/screenTimeTracker";
import ScreenTimeTrends from "./ScreenTimeTrends";
import ScreenTimeCompare from "./ScreenTimeCompare";
import TopApps from "./TopApps";
import TrendAlertBanner from "./TrendAlertBanner";
import { getScreenTimeTrendAlert, markScreenTimeTrendAlertShown } from "../utils/trendAlert";

export default function ScreenTimeHistory({
  todayMs,
  logs,
  apps = [],
}: {
  todayMs: number;
  logs: ScreenTimeLog[];
  apps?: AppUsage[];
}) {
  const ascendingLogs = [...logs].sort((a, b) => a.date.localeCompare(b.date));
  const screenTimeTrend = getScreenTimeTrendAlert(ascendingLogs);
  const usualMs = getUsualScreenTimeMs(logs);
  const [infoOpen, setInfoOpen] = useState(false);

  return (
    <motion.div
      className="bedtime-history screentime-history"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 1.0, delay: 0.4, ease: "easeOut" }}
    >
      <p className="history-label">
        Screen time today
        <button
          className="st-info-btn"
          onClick={() => setInfoOpen((o) => !o)}
          aria-expanded={infoOpen}
          aria-label="How screen time is counted"
        >
          ⓘ
        </button>
      </p>

      <AnimatePresence initial={false}>
        {infoOpen && (
          <motion.p
            className="st-info"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
            onClick={() => setInfoOpen(false)}
          >
            Counted from midnight until now, only while your screen is on. Android Auto, your
            home screen, notifications and Settings aren't counted, so this can be a little lower
            than your phone's Digital Wellbeing.
          </motion.p>
        )}
      </AnimatePresence>
      <p className="screentime-total" style={{ fontSize: "clamp(28px, 7vw, 40px)", margin: "4px 0 0" }}>
        {formatDuration(todayMs)}
      </p>

      {usualMs != null && <ScreenTimeCompare todayMs={todayMs} usualMs={usualMs} />}

      <TopApps apps={apps} />

      {screenTimeTrend && (
        <TrendAlertBanner
          message="Been on your phone a bit more before bed lately."
          onShown={() => markScreenTimeTrendAlertShown(screenTimeTrend, ascendingLogs.length)}
        />
      )}

      <hr className="mood-trends-divider" />
      <ScreenTimeTrends logs={logs} />
    </motion.div>
  );
}
