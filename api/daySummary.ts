// /api/daySummary.ts
// @ts-nocheck
/**
 * Day Summary — calm, plain-language overview of today's news.
 * - Pulls Guardian (widened past world-only) + Al Jazeera English RSS +
 *   Wikipedia's editor-curated Current Events portal (a third, non-newsroom
 *   source). BBC was dropped as a source because its articles are paywalled
 *   for readers tapping through from the app.
 * - Dedupes across all three sources so they cross-check each other
 * - Sends the combined list to Claude, which judges what's actually
 *   significant and writes 2-3 calm world sentences plus up to 2 non-gossip
 *   culture / sport / science / tech items, each tagged to the real source
 *   article it's based on and to its topic
 * - Refreshes once, at the user's own local 8pm (evening winddown time) --
 *   one fixed daily moment, like an evening news broadcast, not a rolling
 *   window -- using the IANA timezone the client reports via x-user-tz.
 *   Falls back to UTC if no timezone is sent.
 * - This endpoint is public, so a shared client key (not real security,
 *   just filters out generic bots/scanners) gates whether a request is
 *   allowed to trigger a fresh, paid Claude call. Unrecognized requests
 *   just get back whatever's already cached, never force a new fetch.
 */
import Parser from "rss-parser";
import * as cheerio from "cheerio";

const RESET_HOUR_LOCAL = 20; // 8pm
const CLIENT_KEY = "nightcap-day-summary-2026";

/* ---------- local-midnight-style reset boundary (evening reset, per-user tz) ---------- */
function getUtcOffsetMinutes(timeZone, date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "shortOffset",
  }).formatToParts(date);
  const tzPart = parts.find((p) => p.type === "timeZoneName")?.value || "GMT+0";
  const match = tzPart.match(/GMT([+-]\d+)(?::(\d+))?/);
  if (!match) return 0;
  const hours = parseInt(match[1], 10);
  const minutes = match[2] ? parseInt(match[2], 10) : 0;
  return hours * 60 + (hours < 0 ? -minutes : minutes);
}

function getLocalDateParts(timeZone, date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type)?.value;
  const rawHour = get("hour");
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    hour: rawHour === "24" ? 0 : Number(rawHour),
  };
}

// Most recent past-or-current local RESET_HOUR_LOCAL:00, as a UTC epoch ms.
function mostRecentResetBoundaryMs(timeZone, now) {
  const { year, month, day, hour } = getLocalDateParts(timeZone, now);
  const boundaryDate = new Date(Date.UTC(year, month - 1, day));
  if (hour < RESET_HOUR_LOCAL) {
    boundaryDate.setUTCDate(boundaryDate.getUTCDate() - 1);
  }
  const offsetMinutes = getUtcOffsetMinutes(timeZone, now);
  return (
    Date.UTC(
      boundaryDate.getUTCFullYear(),
      boundaryDate.getUTCMonth(),
      boundaryDate.getUTCDate(),
      RESET_HOUR_LOCAL,
      0,
      0
    ) -
    offsetMinutes * 60000
  );
}

function isCacheStale(lastFetchedTs, timeZone, now = new Date()) {
  // Single fixed daily reset at the user's local evening -- no separate
  // mid-day floor. A winddown app wants one predictable "tonight's summary
  // is ready" moment, not updates at odd hours. This still self-corrects
  // fine if a day (or several) is skipped: it just checks whether the last
  // fetch predates the most recent 8pm, however long ago that was.
  try {
    return lastFetchedTs < mostRecentResetBoundaryMs(timeZone, now);
  } catch {
    return lastFetchedTs < mostRecentResetBoundaryMs("UTC", now);
  }
}

const rssParser = new Parser({
  customFields: {
    item: [
      ["media:content", "mediaContent", { keepArray: false }],
      ["media:thumbnail", "mediaThumbnail", { keepArray: false }],
    ],
  },
});

globalThis._DAYSUMMARY_CACHE = globalThis._DAYSUMMARY_CACHE || { ts: 0, data: null };
let LAST_OK = globalThis._DAYSUMMARY_CACHE;
let ongoingFetch = null;

/* ---------- text helpers (same approach as dailyNews.js) ---------- */
const MAX_TITLE_LEN = 180;

function sanitizeTextForUI(s = "") {
  let t = s.replace(/\r?\n|\r/g, " ").replace(/\s+/g, " ").trim();
  t = t
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");
  return t.length > MAX_TITLE_LEN ? t.slice(0, MAX_TITLE_LEN - 1).trim() + "…" : t;
}

function normalizeTitle(t = "") {
  return t.toLowerCase().replace(/[^a-z0-9\s]/g, "").replace(/\s+/g, " ").trim();
}

function titleSimilarity(a, b) {
  const wa = normalizeTitle(a).split(" ");
  const wb = normalizeTitle(b).split(" ");
  const setA = new Set(wa);
  const setB = new Set(wb);
  const intersection = [...setA].filter((w) => setB.has(w)).length;
  const minLen = Math.min(setA.size, setB.size);
  return minLen === 0 ? 0 : intersection / minLen;
}

const JUNK_TITLE_PATTERN =
  /briefing:|as it happened|\|\s*letters|europe live|monday briefing|tuesday briefing|wednesday briefing|thursday briefing|friday briefing|answered your questions|\s[–-]\s*live$|\blive:|matchday live|clockwatch|\bquiz\b|podcast|talking points/i;

function dedupe(articles) {
  const out = [];
  for (const a of articles) {
    if (!a.title || !a.url) continue;
    if (JUNK_TITLE_PATTERN.test(a.title)) continue;
    if (out.some((b) => titleSimilarity(a.title, b.title) >= 0.65)) continue;
    out.push(a);
  }
  return out;
}

/* ---------- source fetchers ---------- */
async function fetchGuardian() {
  // Not reading process.env.GUARDIAN_KEY here: something set on Vercel returns
  // a 401 with it, while this key is proven working everywhere else in the app.
  const key = "6047c790-a24b-4dc3-9a9b-ab9fb70f0208";
  const u = new URL("https://content.guardianapis.com/search");
  u.searchParams.set("api-key", key);
  u.searchParams.set("section", "world|business");
  u.searchParams.set("show-fields", "thumbnail");
  u.searchParams.set("order-by", "newest");
  u.searchParams.set("page-size", "40");

  const r = await fetch(u.toString());
  if (!r.ok) throw new Error(`Guardian returned ${r.status}`);
  const j = await r.json();
  const raw = Array.isArray(j?.response?.results) ? j.response.results : [];

  return raw
    .filter((a) => a.type !== "liveblog")
    .map((a) => ({
      source: "Guardian",
      title: sanitizeTextForUI(a?.webTitle || ""),
      url: a?.webUrl || "",
      image: a?.fields?.thumbnail || null,
    }));
}

// Culture / science / tech / sport get their own request: mixed into the
// main one they were crowded out by the volume of world news. tone/news keeps
// it to straight news reports -- no reviews, opinion, interviews or features.
const BEYOND_SECTIONS =
  "film|music|books|games|culture|artanddesign|stage|science|technology|environment|sport|football";

async function fetchGuardianBeyond() {
  const key = "6047c790-a24b-4dc3-9a9b-ab9fb70f0208";
  const u = new URL("https://content.guardianapis.com/search");
  u.searchParams.set("api-key", key);
  u.searchParams.set("section", BEYOND_SECTIONS);
  u.searchParams.set("tag", "tone/news");
  u.searchParams.set("show-fields", "thumbnail");
  u.searchParams.set("order-by", "newest");
  u.searchParams.set("page-size", "50");
  u.searchParams.set("from-date", new Date(Date.now() - 36 * 3600e3).toISOString().slice(0, 10));

  const r = await fetch(u.toString());
  if (!r.ok) throw new Error(`Guardian (beyond) returned ${r.status}`);
  const j = await r.json();
  const raw = Array.isArray(j?.response?.results) ? j.response.results : [];

  return raw
    .filter((a) => a.type !== "liveblog")
    .map((a) => ({
      source: `Guardian ${a?.sectionName || "Culture"}`,
      title: sanitizeTextForUI(a?.webTitle || ""),
      url: a?.webUrl || "",
      image: a?.fields?.thumbnail || null,
    }));
}

async function fetchAlJazeera() {
  const feed = await rssParser.parseURL("https://www.aljazeera.com/xml/rss/all.xml");
  return (feed.items || [])
    // The feed mixes in video/show content and liveblogs alongside real
    // articles -- same kind of non-article noise Guardian's liveblog filter
    // below excludes.
    .filter((item) => {
      const path = (item.link || "").split("aljazeera.com")[1] || "";
      return !path.startsWith("/video/") && !path.includes("/liveblog/");
    })
    .map((item) => ({
      source: "Al Jazeera",
      title: sanitizeTextForUI(item.title || ""),
      url: item.link || "",
      image: item.enclosure?.url || item.mediaThumbnail?.$?.url || item.mediaContent?.$?.url || null,
    }));
}

async function fetchOgImage(url) {
  if (!url) return null;
  try {
    const r = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; Nightcap-App/1.0)" },
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) return null;
    const html = await r.text();
    const $ = cheerio.load(html);
    return $('meta[property="og:image"]').attr("content") || null;
  } catch {
    return null;
  }
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

async function fetchWikipedia() {
  const now = new Date();
  const page = `Portal:Current_events/${now.getUTCFullYear()}_${MONTH_NAMES[now.getUTCMonth()]}_${now.getUTCDate()}`;

  const u = new URL("https://en.wikipedia.org/w/api.php");
  u.searchParams.set("action", "parse");
  u.searchParams.set("page", page);
  u.searchParams.set("format", "json");
  u.searchParams.set("prop", "text");
  u.searchParams.set("formatversion", "2");

  const r = await fetch(u.toString(), {
    headers: { "User-Agent": "Nightcap-App/1.0 (personal winddown app; contact via GitHub)" },
  });
  if (!r.ok) throw new Error(`Wikipedia returned ${r.status}`);
  const j = await r.json();
  if (j.error) throw new Error(`Wikipedia: ${j.error.info || j.error.code}`);

  const $ = cheerio.load(j.parse.text);
  const results = [];

  $(".current-events-content li").each((_, el) => {
    const $el = $(el);
    // Only leaf items -- no nested <ul> of their own -- are actual event
    // descriptions; everything else is just a topic/subtopic grouping.
    if ($el.children("ul").length > 0) return;

    const $clone = $el.clone();
    $clone.find("ul").remove();
    let text = sanitizeTextForUI($clone.text() || "");
    text = text.replace(/(\s*\([^()]{1,40}\))+\s*$/, "").trim(); // trailing "(Reuters) (AP)" citations
    if (!text || text.length < 20) return;

    const href = $el.find("a[href^='/wiki/']").first().attr("href");
    const url = href
      ? `https://en.wikipedia.org${href}`
      : `https://en.wikipedia.org/wiki/${encodeURIComponent(page)}`;

    results.push({ source: "Wikipedia", title: text, url, image: null });
  });

  return results;
}

/* ---------- AI write-up ---------- */
async function writeSummary(articles) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY not set");

  const list = articles.map((a, i) => `${i}. [${a.source}] ${a.title}`).join("\n");

  const prompt = `Here is a list of today's news items from three independent sources -- Guardian (British newsroom; items tagged e.g. "Guardian Film" or "Guardian Sport" come from its culture, science, tech and sport desks), Al Jazeera (Qatari-funded newsroom), and Wikipedia's editor-curated Current Events portal (not a newsroom, globally crowd-curated):

${list}

Write a calm, plain-language overview of what actually happened today, for a bedtime winddown app — the opposite of alarming or sensational news framing.

It has two parts.

PART 1 — WORLD (topic "world"): 2-3 items.
- Each item is one plain sentence (not headline-style) about a genuinely significant event of the day.
- Judge significance yourself from the content — never from how a story got into this list. Multiple sources covering something is A SIGNAL, not proof, of significance. Watch for each source's own lens: Guardian will naturally cover UK-domestic stories more just because it has a British audience, and a story appearing in its "World" section is not proof of global significance either -- that section files all of Guardian's international coverage, including purely single-country domestic news (a national election, a budget, a policy fight) from anywhere. Al Jazeera is funded by Qatar's government, which shows up specifically in coverage of Israel-Gaza (generally more sympathetic to the Palestinian side) and Gulf regional politics (Qatar's own foreign policy, and its neighbors/rivals) -- weigh its framing on those specific topics the same skeptical way, rather than taking it at face value. Only include a domestic story, from any single country, if it has genuine cross-border, global, or human-stakes weight.
- Lead with anything genuinely new. Treat ongoing/continuing situations (a war, a trial, a long-running crisis) as one brief mention rather than dwelling on them — never spend more than one item on the same conflict.

PART 2 — BEYOND THE HEADLINES: 1-2 items, each from a DIFFERENT topic: "culture" (film, TV, music, books, games, art), "sport", "science" or "tech". This part exists so the overview isn't only war, disaster and politics — always include at least one.
- Pick the most broadly interesting real news of the day from these areas: what a lot of people would be glad to hear about or talk about tomorrow. Examples of what fits: a major release, casting or award (a new James Bond actor is named, a hugely anticipated game, film or series launches), a result in a widely followed competition (a big football match or tournament, a Grand Slam, F1, the Olympics), a notable scientific discovery or space mission, a significant tech launch.
- Strictly no gossip: nothing about celebrities' looks, bodies, health rumours, relationships, feuds, social-media spats, rumours or speculation. No reviews or opinion. No transfer rumours or team-selection chatter. No obituaries unless the person was world-famous.
- Prefer sport and culture when they have something worthwhile; a second item should come from a different topic than the first.
- Only if there is genuinely nothing in the list from these areas that isn't gossip, include none.

For every item:
- Set topic to "world", "culture", "sport", "science" or "tech". List the world items first.
- Set sourceIndex to the number of the article (from the list above) it's primarily based on.
- REQUIRED, with no exceptions: wrap exactly one short phrase (a few words, the part a reader would most want to click through to read more about) in double asterisks, e.g. "A **magnitude-7.7 earthquake** struck the coast..." or "The **Ebola outbreak** in the DRC has become...". Every item's text must contain exactly one \`**...**\` marked phrase — do not skip this on any item, and do not mark more than one phrase per item.`;

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: "claude-opus-5",
      max_tokens: 1024,
      output_config: {
        effort: "low",
        format: {
          type: "json_schema",
          schema: {
            type: "object",
            properties: {
              items: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    text: { type: "string" },
                    sourceIndex: { type: "integer" },
                    topic: { type: "string", enum: ["world", "culture", "sport", "science", "tech"] },
                  },
                  required: ["text", "sourceIndex", "topic"],
                  additionalProperties: false,
                },
              },
            },
            required: ["items"],
            additionalProperties: false,
          },
        },
      },
      messages: [{ role: "user", content: prompt }],
    }),
  });

  const data = await res.json();
  if (data.stop_reason === "refusal" || !data.content?.[0]?.text) {
    throw new Error("Claude refused or returned no content");
  }

  const parsed = JSON.parse(data.content[0].text);
  return Array.isArray(parsed.items) ? parsed.items : [];
}

/* ---------- combine + cache ---------- */
async function buildDaySummary() {
  const [guardian, guardianBeyond, aljazeera, wikipedia] = await Promise.all([
    fetchGuardian().catch(() => []),
    fetchGuardianBeyond().catch(() => []),
    fetchAlJazeera().catch(() => []),
    fetchWikipedia().catch(() => []),
  ]);

  const combined = dedupe([...guardian, ...aljazeera, ...wikipedia, ...guardianBeyond]);
  if (combined.length === 0) {
    LAST_OK = globalThis._DAYSUMMARY_CACHE = { ts: Date.now(), data: { items: [] } };
    return;
  }

  const aiItems = await writeSummary(combined);

  const items = (
    await Promise.all(
      aiItems.map(async (it) => {
        const article = combined[it.sourceIndex];
        if (!article) return null;
        // Key phrase is marked inline as **phrase** so it's guaranteed to be a
        // real substring of the text -- no separate field that can drift out
        // of sync with what was actually written.
        const match = it.text?.match(/\*\*(.+?)\*\*/);
        const keyPhrase = match ? match[1] : null;
        const text = it.text?.replace(/\*\*(.+?)\*\*/, "$1") ?? it.text;
        // Al Jazeera's RSS carries no image at all (unlike Guardian), so for
        // just the handful of items that make the final cut, fall back to
        // scraping the article page's og:image -- cheap here since it's only
        // ever a few requests, not run against every candidate article.
        const image = article.image || (await fetchOgImage(article.url));
        const topic = ["culture", "sport", "science", "tech"].includes(it.topic) ? it.topic : "world";
        return { text, keyPhrase, sourceUrl: article.url, image, topic };
      })
    )
  ).filter(Boolean);

  LAST_OK = globalThis._DAYSUMMARY_CACHE = { ts: Date.now(), data: { items } };
}

/* ---------- handler ---------- */
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "x-client-key, x-user-tz, content-type");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");

  // Custom headers (x-client-key, x-user-tz) turn this into a "non-simple"
  // request, so the browser/WebView sends a preflight OPTIONS request first.
  // Without an explicit reply here, that preflight fails and the real
  // request never goes out -- curl doesn't hit this at all since CORS is a
  // browser-only mechanism, which is why it worked in testing but not in-app.
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  const userTz = req.headers["x-user-tz"] || "UTC";
  const ttlExpired = isCacheStale(LAST_OK.ts, userTz);

  if (!ttlExpired && LAST_OK.data) {
    res.setHeader("x-cache", "mem-hit");
    return res.status(200).json(LAST_OK.data);
  }

  // Cache is stale. Only a request carrying the app's own key is allowed to
  // trigger a fresh (paid) fetch -- anything else just gets what's cached,
  // even if stale, so a bot/scanner/monitor hitting this public URL can
  // never itself force a new Claude call.
  if (req.headers["x-client-key"] !== CLIENT_KEY) {
    res.setHeader("x-cache", "stale-unauthorized");
    return res.status(200).json(LAST_OK.data || { items: [] });
  }

  if (!ongoingFetch) {
    ongoingFetch = buildDaySummary().finally(() => {
      ongoingFetch = null;
    });
  }

  try {
    await ongoingFetch;
  } catch (e) {
    console.error("daySummary error:", e);
    return res.status(200).json({ items: [], error: e.message });
  }

  res.status(200).json(LAST_OK.data || { items: [] });
}
