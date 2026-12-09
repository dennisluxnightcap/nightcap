import { motion } from "framer-motion";
import { formatDuration, type AppUsage } from "../utils/screenTime";

const SHOWN = 3;

// Where today's screen time went: the three apps used most, each with a thin
// bar scaled to the top one. Bars grow in once (transform only).
export default function TopApps({ apps }: { apps: AppUsage[] }) {
  const top = apps.slice(0, SHOWN);
  if (top.length === 0) return null;
  const maxMs = top[0].timeMs || 1;

  return (
    <div className="top-apps">
      <p className="top-apps-label">Most used today</p>
      <ul className="top-apps-list">
        {top.map((app, i) => (
          <li key={app.packageName} className="top-apps-row">
            <span className="top-apps-name">{app.appName}</span>
            <span className="top-apps-time">{formatDuration(app.timeMs)}</span>
            <span className="top-apps-bar" aria-hidden>
              <motion.span
                className="top-apps-fill"
                initial={{ scaleX: 0 }}
                animate={{ scaleX: app.timeMs / maxMs }}
                transition={{ duration: 1.1, delay: 1.2 + i * 0.12, ease: [0.22, 1, 0.36, 1] }}
              />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
