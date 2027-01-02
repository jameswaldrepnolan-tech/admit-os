#!/usr/bin/env node
/**
 * AdmitOS Agent 4: Community Value-First Distribution Scout
 * Watches ApplyingToCollege, chanceme, collegeresults, CollegeEssayReview, Scholarships, SAT
 * via Reddit Atom RSS + Bing RSS fallback + local seed feed.
 *
 * STRICT SAFETY RULE: Drafts genuinely helpful, zero-link replies to data/marketing/community-queue.json.
 * Never auto-posts, never pitches AI essay writing, and never drops unsolicited links.
 */

import fs from "node:fs";
import path from "node:path";
import { DATA_DIR, atomicWriteJson, fetchWithRetry, readJsonSafe } from "./lib/autopilot-core.mjs";
import { assertCleanVoice } from "./lib/outreach-engine.mjs";

export const QUEUE_FILE = path.join(DATA_DIR, "community-queue.json");
export const PAIN_FEED_FILE = path.join(DATA_DIR, "community-pain-seed.json");
export const SUBREDDITS = [
  "ApplyingToCollege",
  "chanceme",
  "collegeresults",
  "CollegeEssayReview",
  "Scholarships",
  "SAT",
];

export const PAIN_RX = /\b(fee waiver|application fee|too expensive|net price|merit aid|ai detector|sound like ai|word limit|150 char|activities list|college list|safeties|deadlines|overwhelmed|supplemental)\b/i;

const UA_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept: "application/atom+xml,application/rss+xml,application/xml,text/xml;q=0.9,*/*;q=0.8",
};

const SEED_THREADS = [
  {
    id: "seed-waiver-cost",
    subreddit: "ApplyingToCollege",
    title: "Applying to 14 colleges is going to cost almost $900 in application fees, any waiver tips?",
    url: "https://www.reddit.com/r/ApplyingToCollege/",
    body: "Looking for colleges with free application fees or info session codes before January deadlines.",
  },
  {
    id: "seed-ai-policy",
    subreddit: "CollegeEssayReview",
    title: "Worried my personal statement sounds stiff or triggers AI detectors even though I wrote it myself",
    url: "https://www.reddit.com/r/CollegeEssayReview/",
    body: "I used too many em-dashes and formal words and want to know what colleges actually check for.",
  },
  {
    id: "seed-activities-limit",
    subreddit: "ApplyingToCollege",
    title: "Struggling to fit my robotics and track leadership into the 150 character Common App activities box",
    url: "https://www.reddit.com/r/ApplyingToCollege/",
    body: "Every time I explain what I did I run out of characters.",
  },
  {
    id: "seed-net-price",
    subreddit: "Scholarships",
    title: "How do I compare merit aid offers when sticker prices are 80k and FAFSA gives zero need aid?",
    url: "https://www.reddit.com/r/Scholarships/",
    body: "Trying to build a college list that hits under 15k net cost per year without loans.",
  },
  {
    id: "seed-list-balance",
    subreddit: "chanceme",
    title: "Overwhelmed building a balanced college list and tracking early deadlines across 12 schools",
    url: "https://www.reddit.com/r/chanceme/",
    body: "Need a clean way to track admit rates, net prices, and supplemental essay overlap.",
  },
];

function decodeXmlEntities(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseAtomEntries(xml, sub) {
  const items = [];
  for (const m of String(xml || "").matchAll(/<entry>([\s\S]*?)<\/entry>/gi)) {
    const block = m[1];
    const title = decodeXmlEntities((block.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "");
    const url = ((block.match(/<link[^>]+href="([^"]+)"/i) || [])[1] || "").trim();
    const id = decodeXmlEntities((block.match(/<id>([\s\S]*?)<\/id>/i) || [])[1] || url);
    const content = decodeXmlEntities((block.match(/<content[^>]*>([\s\S]*?)<\/content>/i) || [])[1] || "");
    if (!title || !url) continue;
    items.push({ id, subreddit: sub, title: title.slice(0, 140), url, body: content.slice(0, 400) });
  }
  return items;
}

export function parseBingRssItems(xml, sub) {
  const items = [];
  for (const m of String(xml || "").matchAll(/<item>([\s\S]*?)<\/item>/gi)) {
    const block = m[1];
    const title = decodeXmlEntities((block.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || "");
    const url = decodeXmlEntities((block.match(/<link>([\s\S]*?)<\/link>/i) || [])[1] || "");
    const desc = decodeXmlEntities((block.match(/<description>([\s\S]*?)<\/description>/i) || [])[1] || "");
    if (!title || !url) continue;
    items.push({ id: url, subreddit: sub, title: title.slice(0, 140), url, body: desc.slice(0, 400) });
  }
  return items;
}

export function buildHelpfulReply(post = {}) {
  const text = `${post.title || ""} ${post.body || ""}`.toLowerCase();
  let advice =
    "Three quick steps usually clear up college list stress fast. First, separate schools by real net price rather than sticker price using federal Scorecard numbers. Second, list every school's earliest merit priority deadline on one sheet so you do not miss automatic scholarships. Third, check which schools on your list already charge zero dollars to apply.";

  if (/\b(150[- ]?char(?:acter)?s?|activities?|extracurriculars?)\b/.test(text)) {
    advice =
      "For the 150-character Common App box, drop filler pronouns and full sentences. Start with a strong past-tense verb, put the exact number or scope right next to it, and leave out any school club name already written in the position title line.";
  } else if (/\b(net price|net cost|merit aid|merit|fafsa|scholarship|scholarships)\b/.test(text)) {
    advice =
      "Sticker price rarely tells the whole story when merit aid is on the table. Compare schools by subtracting guaranteed institutional merit tiers and state aid from total tuition plus housing, then hunt local community scholarships before large national lotteries.";
  } else if (/\b(ai|ai detector|em-dash|stiff|policy)\b/.test(text)) {
    advice =
      "Admissions offices like Brown, Yale, and UC require 100% student-written prose, so keep every draft strictly in your own words. If your human draft still feels stiff, strip out em-dashes, swap heavy abstract nouns ending in tion or ment for active verbs, and anchor paragraph one in a specific moment from your week.";
  } else if (/\b(fee waiver|application fee|application fees|waiver|900|expensive)\b/.test(text)) {
    advice =
      "Dozens of strong colleges like Tulane, Colby, Grinnell, Wellesley, and Case Western charge zero dollars to apply right out of the box. For schools that do charge, attend a virtual info session or send a short polite email to the regional admissions officer asking if a fee waiver code is available. Always check those two options before paying $65 to $90 per portal.";
  }

  const reply = `Good question. ${advice} Happy to break down a specific example if that helps.`;
  assertCleanVoice(reply, { allowLinks: false });
  return reply;
}

export async function runScout() {
  if (!fs.existsSync(PAIN_FEED_FILE)) {
    atomicWriteJson(PAIN_FEED_FILE, SEED_THREADS);
  }

  const matches = [];
  const seenUrls = new Set();
  const errors = [];

  for (const sub of SUBREDDITS) {
    let entries = [];
    try {
      const resp = await fetchWithRetry(`https://www.reddit.com/r/${sub}/new/.rss`, { timeoutMs: 8000, headers: UA_HEADERS }, 1);
      if (resp.ok) {
        entries = parseAtomEntries(await resp.text(), sub);
      } else {
        errors.push(`r/${sub} rss: HTTP ${resp.status}`);
      }
    } catch (err) {
      errors.push(`r/${sub} rss: ${err.message}`);
    }

    if (!entries.length) {
      try {
        const q = `site:reddit.com/r/${sub} ("fee waiver" OR "net price" OR "merit aid" OR "ai detector" OR "150 char")`;
        const bUrl = `https://www.bing.com/search?q=${encodeURIComponent(q)}&format=rss`;
        const bResp = await fetchWithRetry(bUrl, { timeoutMs: 8000, headers: UA_HEADERS }, 1);
        if (bResp.ok) {
          entries = parseBingRssItems(await bResp.text(), sub);
        } else {
          errors.push(`r/${sub} bing fallback: HTTP ${bResp.status}`);
        }
      } catch (err) {
        errors.push(`r/${sub} bing fallback: ${err.message}`);
      }
    }

    for (const item of entries) {
      if (seenUrls.has(item.url)) continue;
      if (!PAIN_RX.test(`${item.title} ${item.body}`)) continue;
      seenUrls.add(item.url);
      matches.push({
        id: item.id,
        subreddit: item.subreddit,
        title: item.title,
        url: item.url,
        draftReply: buildHelpfulReply(item),
        status: "READY_TO_POST_MANUALLY",
      });
    }
  }

  // Always fill up to 5 verified local pain-pattern drafts if Reddit/Bing rate-limited
  if (matches.length < 5) {
    const seeded = readJsonSafe(PAIN_FEED_FILE, SEED_THREADS);
    for (const row of seeded) {
      if (matches.length >= 10) break;
      const key = row.id || row.title;
      if (seenUrls.has(key)) continue;
      seenUrls.add(key);
      matches.push({
        id: row.id,
        subreddit: row.subreddit,
        title: row.title,
        url: row.url,
        draftReply: buildHelpfulReply(row),
        status: "READY_TO_POST_MANUALLY",
      });
    }
  }

  const top = matches.slice(0, 10);
  const payload = {
    updatedAt: new Date().toISOString(),
    checkedSubreddits: SUBREDDITS,
    foundCount: top.length,
    totalMatched: matches.length,
    errors,
    queue: top,
  };
  atomicWriteJson(QUEUE_FILE, payload);
  return { ok: true, foundCount: top.length, totalMatched: matches.length, errors };
}

if (process.argv[1]?.endsWith("community-scout.mjs")) {
  runScout()
    .then((res) => console.log(JSON.stringify(res, null, 2)))
    .catch((err) => {
      console.error("ADMITOS COMMUNITY SCOUT ERROR:", err.message);
      process.exit(1);
    });
}
