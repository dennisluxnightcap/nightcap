import { useEffect, useState } from "react";
import { App } from "@capacitor/app";

type DaySummaryItem = {
  text: string;
  keyPhrase: string | null;
  sourceUrl: string;
  image: string | null;
  /** Missing on older cached responses; treated as "world". */
  topic?: "world" | "culture" | "sport" | "science" | "tech";
};

const TOPIC_LABEL: Record<string, string> = {
  world: "World",
  culture: "Culture",
  sport: "Sport",
  science: "Science",
  tech: "Tech",
};

type DaySummaryData = {
  items: DaySummaryItem[];
};

function renderItemText(item: DaySummaryItem) {
  const idx = item.keyPhrase ? item.text.indexOf(item.keyPhrase) : -1;

  if (idx === -1) {
    return <p className="day-summary-row-text">{item.text}</p>;
  }

  const before = item.text.slice(0, idx);
  const after = item.text.slice(idx + (item.keyPhrase as string).length);

  return (
    <p className="day-summary-row-text">
      {before}
      <a
        className="day-summary-link"
        href={item.sourceUrl}
        target="_blank"
        rel="noopener noreferrer"
      >
        {item.keyPhrase}
      </a>
      {after}
    </p>
  );
}

export default function DaySummaryCard() {
  const [data, setData] = useState<DaySummaryData | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const fetchSummary = async () => {
      try {
        setErr(null);
        const res = await fetch("https://nightcap-eta.vercel.app/api/daySummary", {
          headers: {
            "x-client-key": "nightcap-day-summary-2026",
            "x-user-tz": Intl.DateTimeFormat().resolvedOptions().timeZone,
          },
        });
        const json = await res.json();
        if (!cancelled) setData(json);
      } catch (e: any) {
        if (!cancelled) {
          setErr(e?.message || "Failed to load today's summary");
          setData({ items: [] });
        }
      }
    };

    fetchSummary();

    // Backgrounding the app doesn't unmount this component -- Android just
    // pauses the process, so without this it can sit showing a summary from
    // days ago. Re-check on resume; the server's own local-8pm cache means
    // this is a cheap no-op unless the boundary's actually been crossed.
    const listener = App.addListener("resume", fetchSummary);

    return () => {
      cancelled = true;
      listener.then((l) => l.remove());
    };
  }, []);

  // Loading
  if (data === null) {
    return (
      <div className="day-summary-card" aria-busy="true">
        <div className="day-summary-row">
          <p className="day-summary-row-text">Looking back at today…</p>
        </div>
      </div>
    );
  }

  // Error or empty
  if (err || data.items.length === 0) {
    return (
      <div className="day-summary-card">
        <div className="day-summary-row">
          <p className="day-summary-empty">Not much to report from today.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="day-summary-card">
      {data.items.map((item, i) => (
        <div
          className={`day-summary-row ${i % 2 === 1 ? "reverse" : ""}`}
          key={i}
        >
          {item.image && (
            <div className="day-summary-thumb-wrap">
              <img className="day-summary-thumb" src={item.image} alt="" />
            </div>
          )}
          {TOPIC_LABEL[item.topic ?? "world"] ? (
            <div className="day-summary-row-body">
              <span className="day-summary-topic">{TOPIC_LABEL[item.topic ?? "world"]}</span>
              {renderItemText(item)}
            </div>
          ) : (
            renderItemText(item)
          )}
        </div>
      ))}
    </div>
  );
}
