import path from "node:path";
import {
  DATA_DIR,
  HOT_LEADS_FILE,
  SENT_HISTORY_FILE,
  SUPPRESSION_FILE,
  atomicWriteJson,
  readJsonSafe,
} from "./autopilot-core.mjs";

const PATTERNS_FILE = path.join(DATA_DIR, "winning-patterns.json");

export function classifyAdmissionsLane(text = "") {
  const s = String(text || "").toLowerCase();
  if (/waiver|fee|financial aid|fafsa|scholarship|net price|merit/.test(s)) return "financial_aid_waivers";
  if (/essay|supplement|personal statement|common app|prompt|activity/.test(s)) return "essays_activities";
  if (/counselor|high school|prep|advisor|nonprofit/.test(s)) return "counselors_access";
  return "general_admissions";
}

export function updateWinningPatterns(opts = {}) {
  const sent = opts.sentHistory || (readJsonSafe(SENT_HISTORY_FILE, { sent: [] }).sent || []);
  const hotLeads = opts.hotLeads || readJsonSafe(HOT_LEADS_FILE, []);
  const suppressions = opts.suppressions || (readJsonSafe(SUPPRESSION_FILE, { suppressed: [] }).suppressed || []);

  const hotEmails = new Set(hotLeads.map((h) => String(h.email || "").toLowerCase()));
  const supEmails = new Set(suppressions.map((s) => String(s.email || "").toLowerCase()));

  const lanes = {
    financial_aid_waivers: { sent: 0, replies: 0, optOuts: 0, weight: 1.2 },
    essays_activities: { sent: 0, replies: 0, optOuts: 0, weight: 1.15 },
    counselors_access: { sent: 0, replies: 0, optOuts: 0, weight: 1.05 },
    general_admissions: { sent: 0, replies: 0, optOuts: 0, weight: 1.0 },
  };

  for (const entry of sent) {
    const lane = classifyAdmissionsLane(`${entry.name || ""} ${entry.subject || ""}`);
    lanes[lane].sent++;
    const email = String(entry.email || "").toLowerCase();
    if (hotEmails.has(email)) lanes[lane].replies++;
    if (supEmails.has(email)) lanes[lane].optOuts++;
  }

  for (const data of Object.values(lanes)) {
    data.weight = Number(Math.max(0.4, data.weight + data.replies * 0.4 - data.optOuts * 0.25).toFixed(2));
  }

  const topLane = Object.entries(lanes).sort((a, b) => b[1].weight - a[1].weight)[0]?.[0] || "financial_aid_waivers";
  const result = { updatedAt: new Date().toISOString(), topLane, lanes };
  if (!opts.skipSave) {
    atomicWriteJson(PATTERNS_FILE, result);
  }
  return result;
}

export function rankCreatorsByWinningPatterns(creators = [], patterns = null) {
  const active = patterns || updateWinningPatterns({ skipSave: true });
  return [...creators].sort((a, b) => {
    const scoreA = scoreCreator(a, active);
    const scoreB = scoreCreator(b, active);
    return scoreB - scoreA;
  });
}

function scoreCreator(c, patterns) {
  const lane = classifyAdmissionsLane(`${c.channelName || ""} ${c.recentVideoTitle || ""} ${c.matchedQuery || ""}`);
  const laneWeight = patterns.lanes?.[lane]?.weight || 1.0;
  const tierBonus = c.sweetSpotTier === "tier_1_prime_sweet_spot" ? 2.0 : 1.0;
  const engagement = Number(c.viewsToSubRatio || 0);
  const emailBonus = c.publicEmailInVideo || c.email ? 1.5 : 0;
  return laneWeight * 10 + tierBonus * 5 + Math.min(5, engagement) + emailBonus;
}
