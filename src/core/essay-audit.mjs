/**
 * Deterministic essay validator: word/char limits, hard bans, AI pattern tells,
 * and cross-essay story overlap detection.
 */

const AI_CLICHE_PATTERNS = [
  { label: "AI buzzword: delve", regex: /\bdelve(?:s|d|ing)?\b/gi },
  { label: "AI buzzword: tapestry", regex: /\btapestry\b/gi },
  { label: "AI buzzword: testament", regex: /\btestament\b/gi },
  { label: "AI buzzword: beacon", regex: /\bbeacon\b/gi },
  { label: "AI buzzword: multifaceted", regex: /\bmultifaceted\b/gi },
  { label: "AI buzzword: underscore", regex: /\bunderscore(?:s|d|ing)?\b/gi },
  { label: "AI buzzword: foster", regex: /\bfoster(?:s|ed|ing)?\b/gi },
  { label: "AI buzzword: showcase", regex: /\bshowcase(?:s|d|ing)?\b/gi },
  { label: "AI buzzword: transformative", regex: /\btransformative\b/gi },
  { label: "AI buzzword: embark", regex: /\bembark(?:s|ed|ing)?\b/gi },
  { label: "AI phrasing: Not X, just Y / It's not X, it's Y", regex: /\b(?:it['’]s\s+not|not)\s+[^.!?\n]{2,40},\s+(?:just|it['’]s|but\s+rather)\b/gi },
  { label: "AI phrasing: Moreover / Furthermore", regex: /(?:^|[.!?]\s+)(?:Moreover|Furthermore|Additionally),/g },
];

export function countWords(text) {
  const cleaned = String(text || "").trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).length;
}

export function auditEssayText(text, options = {}) {
  const raw = String(text || "");
  const words = countWords(raw);
  const chars = raw.length;
  const issues = [];

  if (options.wordLimit && words > options.wordLimit) {
    issues.push({
      severity: "error",
      code: "WORD_LIMIT_EXCEEDED",
      message: `Word count ${words} exceeds limit of ${options.wordLimit} (+${words - options.wordLimit}).`,
    });
  }

  if (options.charLimit && chars > options.charLimit) {
    issues.push({
      severity: "error",
      code: "CHAR_LIMIT_EXCEEDED",
      message: `Character count ${chars} exceeds limit of ${options.charLimit} (+${chars - options.charLimit}).`,
    });
  }

  // Hard ban: em-dashes and double-hyphens
  const emDashMatches = raw.match(/—|--/g);
  if (emDashMatches) {
    issues.push({
      severity: "error",
      code: "EM_DASH_BAN",
      message: `Found ${emDashMatches.length} em-dash/double-hyphen(s) (— or --). Replace with commas, periods, or parentheses.`,
    });
  }

  // Hard ban: starting a sentence with "Because"
  const becauseStarts = raw.match(/(?:^|[.!?]\s+|\n+)Because\b/g);
  if (becauseStarts) {
    issues.push({
      severity: "warn",
      code: "BECAUSE_SENTENCE_START",
      message: `Found ${becauseStarts.length} sentence(s) starting with "Because". Use "Since", "As", or restructure.`,
    });
  }

  // AI cliche & staging scan
  for (const pattern of AI_CLICHE_PATTERNS) {
    const hits = raw.match(pattern.regex);
    if (hits && hits.length > 0) {
      issues.push({
        severity: "warn",
        code: "AI_TELL",
        message: `${pattern.label} (${hits.length}x): "${hits[0].trim()}"`,
      });
    }
  }

  const errorCount = issues.filter((i) => i.severity === "error").length;
  const warnCount = issues.filter((i) => i.severity === "warn").length;

  return {
    words,
    chars,
    passed: errorCount === 0 && warnCount === 0,
    errorCount,
    warnCount,
    issues,
  };
}

/**
 * Checks if any two essays for the same school reuse the same story tag.
 */
export function findStoryOverlaps(essays = []) {
  const bySchool = new Map();
  for (const e of essays) {
    if (!e.schoolId || !Array.isArray(e.storiesUsed)) continue;
    if (!bySchool.has(e.schoolId)) bySchool.set(e.schoolId, []);
    bySchool.get(e.schoolId).push(e);
  }

  const overlaps = [];
  for (const [schoolId, list] of bySchool.entries()) {
    const seen = new Map();
    for (const essay of list) {
      for (const story of essay.storiesUsed) {
        const key = story.trim().toLowerCase();
        if (!key) continue;
        if (seen.has(key)) {
          overlaps.push({
            schoolId,
            story,
            essayIds: [seen.get(key), essay.id],
          });
        } else {
          seen.set(key, essay.id);
        }
      }
    }
  }
  return overlaps;
}
