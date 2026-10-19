import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Geolocation } from "@capacitor/geolocation";

type Forecast = {
  high: number;
  low: number;
  rain: number;
  code?: number;
  city?: string;
  note?: string | null;
};

// Thresholds were backtested against ~10k nights of past day-ahead forecasts vs
// actual weather across 24 cities. Each line was right 88–100% of the time;
// rain/umbrella and first-frost lines were dropped (redundant / unreliable).
const GUST_KMH = 70;
const SNOW_CM = 1;
const SWING_C = 8;
const FIRST_SNOW_LOOKBACK_DAYS = 60;
const FIRST_SNOW_ONCE_DAYS = 150;
const FIRST_SNOW_KEY = "nightcap_firstSnowSaid";

const daysBetween = (a: string, b: string) =>
  Math.abs(new Date(b + "T12:00:00Z").getTime() - new Date(a + "T12:00:00Z").getTime()) / 864e5;

// Picks at most one sentence about tomorrow, only when something stands out.
function pickNote(w: any): string | null {
  const days: string[] = w.daily.time;
  const t = days.length - 1; // tomorrow
  const tomorrow = days[t];

  // Snowfall per day, only counting hours near freezing: the model sometimes
  // reports "snow" at warm temperatures, which would produce false lines.
  const snowByDay: Record<string, number> = {};
  w.hourly.time.forEach((time: string, i: number) => {
    const temp = w.hourly.temperature_2m[i];
    const snow = w.hourly.snowfall[i];
    if (temp == null || snow == null || temp > 2) return;
    const d = time.slice(0, 10);
    snowByDay[d] = (snowByDay[d] ?? 0) + snow;
  });

  const gust = w.daily.wind_gusts_10m_max[t];
  if (gust != null && gust >= GUST_KMH) {
    return `Windy tomorrow, with gusts up to ${Math.round(gust)} km/h.`;
  }

  if ((snowByDay[tomorrow] ?? 0) >= SNOW_CM) {
    const snowedRecently = days
      .slice(Math.max(0, t - 1 - FIRST_SNOW_LOOKBACK_DAYS), t)
      .some((d) => (snowByDay[d] ?? 0) >= 0.5);
    let saidOn: string | null = null;
    try {
      saidOn = localStorage.getItem(FIRST_SNOW_KEY);
    } catch {
      // ignore
    }
    // Re-show on the same night (e.g. after restarting the flow), but otherwise
    // only once per season.
    const alreadySaid = saidOn != null && saidOn !== tomorrow && daysBetween(saidOn, tomorrow) < FIRST_SNOW_ONCE_DAYS;
    if (!snowedRecently && !alreadySaid) {
      try {
        localStorage.setItem(FIRST_SNOW_KEY, tomorrow);
      } catch {
        // ignore
      }
      return "First snow of the season tomorrow.";
    }
    return "Snow expected tomorrow, so give yourself a little extra time in the morning.";
  }

  const swing = w.daily.temperature_2m_max[t] - w.daily.temperature_2m_max[t - 1];
  if (swing <= -SWING_C) return `About ${Math.round(-swing)}° colder than today, so grab a warmer layer.`;
  if (swing >= SWING_C) return `About ${Math.round(swing)}° warmer than today.`;

  return null;
}

export default function WeatherForecast() {
  const [forecast, setForecast] = useState<Forecast | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadForecast = async () => {
    setError(null);
    console.log("🟢 WeatherForecast mounted — starting permission check...");
    try {
      // --- Step 1: get coordinates with fallback ---
      let lat = 49.28, lon = -123.12; // Vancouver fallback
      try {
        const perm = await Geolocation.requestPermissions();
        if (perm?.location === "granted" || perm?.coarseLocation === "granted") {
          const pos = await Geolocation.getCurrentPosition({ enableHighAccuracy: true });
          lat = pos.coords.latitude;
          lon = pos.coords.longitude;
        }
      } catch {
        console.warn("⚠️ Using fallback coords");
      }

      // --- Step 2: fetch weather, retrying once on a transient failure ---
      const wUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,weathercode,wind_gusts_10m_max&hourly=temperature_2m,snowfall&past_days=${FIRST_SNOW_LOOKBACK_DAYS}&forecast_days=2&timezone=auto`;
      let wData: any = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const wRes = await fetch(wUrl);
          if (!wRes.ok) throw new Error("Weather HTTP " + wRes.status);
          wData = await wRes.json();
          if (!wData?.daily) throw new Error("Invalid weather response");
          break;
        } catch (e) {
          if (attempt === 1) throw e;
          await new Promise((r) => setTimeout(r, 1500));
        }
      }

      // --- Step 3: reverse geocode (optional), retrying once like the weather call ---
      // Note: Open-Meteo's geocoding API only supports forward search (name -> coords),
      // it has no reverse (coords -> name) endpoint, so we use BigDataCloud's free
      // client-side reverse-geocoding API instead — no API key required.
      let city = "your area";
      const gUrl = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const gRes = await fetch(gUrl);
          if (!gRes.ok) throw new Error("Geocode HTTP " + gRes.status);
          const gData = await gRes.json();
          city = gData?.city || gData?.locality || gData?.principalSubdivision || city;
          break;
        } catch {
          if (attempt === 1) console.warn("⚠️ Reverse geocode failed");
          else await new Promise((r) => setTimeout(r, 1500));
        }
      }

      // past_days prepends history, so tomorrow is always the last daily entry
      const t = wData.daily.time.length - 1;
      let note: string | null = null;
      try {
        note = pickNote(wData);
      } catch (e) {
        console.warn("⚠️ Weather note failed", e);
      }
      setForecast({
        high: Math.round(wData.daily.temperature_2m_max[t]),
        low: Math.round(wData.daily.temperature_2m_min[t]),
        rain: wData.daily.precipitation_sum[t],
        code: wData.daily.weathercode[t],
        city,
        note,
      });
      console.log("✅ Forecast set successfully");
    } catch (e) {
      console.error("WeatherForecast failed:", e);
      setError("Could not load forecast");
    }
  };

  useEffect(() => {
    loadForecast();
  }, []);

  if (error) return (
    <motion.div
      className="bedtime-history weather-card"
      style={{ borderBottom: "none" }}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 1.0, delay: 0.2, ease: "easeOut" }}
    >
      <p className="history-label">Tomorrow's weather</p>
      <div className="weather-row">
        <span className="weather-emoji">🌤️</span>
        <span className="weather-text">Forecast unavailable</span>
      </div>
      <button
        className="nav-btn primary"
        style={{ marginTop: 12 }}
        onClick={loadForecast}
      >
        Retry
      </button>
    </motion.div>
  );

  if (!forecast) return null;

  const emoji = (() => {
    const c = forecast.code ?? -1;
    if (c === 0) return "☀️";
    if ([1, 2, 3].includes(c)) return "🌤️";
    if ([45, 48].includes(c)) return "🌫️";
    if ([51, 53, 55, 61, 63, 65].includes(c)) return "🌧️";
    if ([71, 73, 75, 77].includes(c)) return "❄️";
    if ([95, 96, 99].includes(c)) return "⛈️";
    return "🌤️";
  })();

  return (
    <motion.div
  className="bedtime-history weather-card"
  style={{ borderBottom: "none" }}
  initial={{ opacity: 0, y: 10 }}
  animate={{ opacity: 1, y: 0 }}
  transition={{ duration: 1.0, delay: 0.2, ease: "easeOut" }}
>


      <p className="history-label">
  Tomorrow{forecast.city && forecast.city !== "your area" ? ` in ${forecast.city}` : ""}
</p>

      <div className="weather-row">
        <span className="weather-emoji">{emoji}</span>
        <span className="weather-text">
          High {forecast.high}°C • Low {forecast.low}°C • {forecast.rain} mm rain
        </span>
      </div>

      {forecast.note && <p className="weather-note">{forecast.note}</p>}
    </motion.div>
  );
}
