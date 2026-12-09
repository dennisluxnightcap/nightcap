import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import WeatherForecast from "./WeatherForecast";
import TomorrowCalendarLine from "./TomorrowCalendar";
import ScreenTime, { type AppUsage } from "../utils/screenTime";
import { recordScreenTime, getScreenTimeLogs } from "../utils/screenTimeTracker";
import ScreenTimeHistory from "./ScreenTimeHistory";
import StepCount from "../utils/stepCount";
import { recordSteps, getStepLogs } from "../utils/stepTracker";
import StepHistory from "./StepHistory";

// Opening "your day" block: today's screen time + steps, then tomorrow's
// weather + calendar. Shown on the first screen so the value comes up front.
export default function DayAtAGlance() {
  const [screenTimeMs, setScreenTimeMs] = useState<number | null>(null);
  const [screenPermission, setScreenPermission] = useState<boolean | null>(null);
  const [screenTimeLogs, setScreenTimeLogs] = useState(getScreenTimeLogs());
  const [topApps, setTopApps] = useState<AppUsage[]>([]);
  const [stepsToday, setStepsToday] = useState<number | null>(null);
  const [stepAvailable, setStepAvailable] = useState<boolean | null>(null);
  const [stepPermission, setStepPermission] = useState<boolean | null>(null);
  const [stepLogs, setStepLogs] = useState(getStepLogs());

  const loadScreenTime = async () => {
    try {
      const { granted } = await ScreenTime.hasPermission();
      setScreenPermission(granted);
      if (granted) {
        const result = await ScreenTime.getScreenTime();
        if (result.totalMs != null) {
          setScreenTimeMs(result.totalMs);
          setTopApps(result.apps ?? []);
          recordScreenTime(result.totalMs);
          setScreenTimeLogs(getScreenTimeLogs());
        }
      }
    } catch {
      // silently skip if unavailable
    }
  };

  const loadSteps = async () => {
    try {
      const { available, granted } = await StepCount.hasPermission();
      setStepAvailable(available);
      setStepPermission(granted);
      if (available && granted) {
        const result = await StepCount.getTodaySteps();
        if (result.steps != null) {
          setStepsToday(result.steps);
          recordSteps(result.steps);
          setStepLogs(getStepLogs());
        }
      }
    } catch {
      // silently skip if unavailable
    }
  };

  useEffect(() => {
    void loadScreenTime();
    void loadSteps();
  }, []);

  // Re-check screen time permission when user returns from Settings
  useEffect(() => {
    const handleVisible = () => {
      if (document.visibilityState !== "visible") return;
      if (screenTimeMs == null) void loadScreenTime();
    };
    document.addEventListener("visibilitychange", handleVisible);
    return () => document.removeEventListener("visibilitychange", handleVisible);
  }, [screenTimeMs]);

  return (
    <div className="day-glance">
      <p className="day-glance-heading">Today</p>

      {/* 📱 Screen Time */}
      {screenTimeMs != null ? (
        <ScreenTimeHistory todayMs={screenTimeMs} logs={screenTimeLogs} apps={topApps} />
      ) : screenPermission === false ? (
        <motion.div
          className="bedtime-history"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1.0, delay: 0.4, ease: "easeOut" }}
        >
          <p className="history-label">Screen time</p>
          <p className="breathing-script" style={{ margin: "4px 0 10px" }}>
            Allow access to see your daily total
          </p>
          <button
            className="nav-btn primary"
            onClick={() => ScreenTime.requestPermission()}
          >
            Enable
          </button>
        </motion.div>
      ) : null}

      {/* 👣 Steps */}
      {stepAvailable && (
        <>
          <hr className="insight-divider" />
          <StepHistory
            steps={stepsToday}
            granted={stepPermission}
            logs={stepLogs}
            onRequestPermission={async () => {
              const { granted } = await StepCount.requestPermission();
              setStepPermission(granted);
              if (granted) void loadSteps();
            }}
          />
        </>
      )}

      {/* 🌦 Weather Forecast + 📅 tomorrow's calendar — rises in once scrolled to */}
      <motion.div
        initial={{ opacity: 0, y: 40 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ type: "spring", stiffness: 70, damping: 11 }}
      >
        <p className="day-glance-heading day-glance-heading--tomorrow">
          And tomorrow?
        </p>
        <WeatherForecast />
        <TomorrowCalendarLine />
      </motion.div>
    </div>
  );
}
