import { getBedtimeLogs, getPreviousBedtimeLog } from "../utils/bedtimeTracker";
import { nightcapDateKey } from "../utils/nightcapDay";
import BedtimeClock from "./BedtimeClock";

const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export default function BedtimeHistory() {
  const logs = getBedtimeLogs();
  const tonight = logs.find((e) => e.date === nightcapDateKey());
  const previous = getPreviousBedtimeLog(logs);

  return (
    <div className="bedtime-history">
      <div className="bedtime-compare">
        {tonight && (
          <div>
            <p className="history-label">Bedtime tonight</p>
            <p className="bedtime-headline">{formatTime(tonight.bedtime)}</p>
          </div>
        )}
        {previous && (
          <div className="bedtime-compare-prev">
            <p className="history-label">Last night</p>
            <p className="bedtime-headline">{formatTime(previous.bedtime)}</p>
          </div>
        )}
      </div>

      {previous ? (
        <>
          <hr className="mood-trends-divider" />
          <BedtimeClock logs={logs} />
        </>
      ) : (
        <p className="history-label" style={{ opacity: 0.5, textAlign: "center", marginTop: 20 }}>
          This was your first tracked night — check back tomorrow to see how it went.
        </p>
      )}
    </div>
  );
}
