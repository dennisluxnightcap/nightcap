import { motion } from "framer-motion";
import { formatDuration, type AppUsage } from "../utils/screenTime";

const SHOWN = 3;
const FALLBACK = ["#c4b5fd", "#8b5cf6"];

// Lift very dark icon colours so the bar still reads on the night background.
function brighten(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  if (lum < 90) {
    const k = 90 / Math.max(lum, 1);
    r = Math.min(255, Math.round(r * k + 30));
    g = Math.min(255, Math.round(g * k + 30));
    b = Math.min(255, Math.round(b * k + 30));
  }
  return `rgb(${r}, ${g}, ${b})`;
}

// Where today's screen time went: the three apps used most, each with its
// real icon and a bar in its own colours (taken from the icon), scaled to the
// top app. Bars grow in once (transform only).
export default function TopApps({ apps }: { apps: AppUsage[] }) {
  const top = apps.slice(0, SHOWN);
  if (top.length === 0) return null;
  const maxMs = top[0].timeMs || 1;

  return (
    <div className="top-apps">
      <p className="top-apps-label">Most used today</p>
      <ul className="top-apps-list">
        {top.map((app, i) => {
          const [main, alt] = (app.colors?.length ? app.colors : FALLBACK).map(brighten);
          const second = alt ?? main;
          return (
            <li key={app.packageName} className="top-apps-row">
              {app.icon ? (
                <img className="top-apps-icon" src={app.icon} alt="" />
              ) : (
                <span className="top-apps-icon top-apps-icon--blank" aria-hidden />
              )}
              <div className="top-apps-body">
                <div className="top-apps-head">
                  <span className="top-apps-name">{app.appName}</span>
                  <span className="top-apps-time">{formatDuration(app.timeMs)}</span>
                </div>
                <span className="top-apps-bar" aria-hidden>
                  <motion.span
                    className="top-apps-fill"
                    style={{
                      background: `linear-gradient(90deg, ${second}, ${main})`,
                      boxShadow: `0 0 12px ${main.replace("rgb", "rgba").replace(")", ", 0.35)")}`,
                    }}
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: app.timeMs / maxMs }}
                    transition={{ duration: 1.1, delay: 1.2 + i * 0.12, ease: [0.22, 1, 0.36, 1] }}
                  />
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
