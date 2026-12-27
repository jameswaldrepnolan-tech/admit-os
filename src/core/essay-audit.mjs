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

/**
 * Verified .edu admissions AI policy tiers (common-denominator guidance).
 */
export const KNOWN_AI_POLICIES = {
  brown: {
    school: "Brown University",
    tier: "L4_strict_zero_ai",
    url: "https://admission.brown.edu/ask/application-policies",
    note: "Strict human-only authorship required; no AI-generated or AI-edited essay prose.",
  },
  caltech: {
    school: "Caltech",
    tier: "L1_brainstorm_only",
    url: "https://www.admissions.caltech.edu/apply/first-year-applicants/supplemental-application-essays",
    note: "Ethical brainstorming/feedback only; never use AI to draft or rewrite essay text.",
  },
  yale: {
    school: "Yale University",
    tier: "L4_strict_zero_ai",
    url: "https://admissions.yale.edu/advice-putting-together-your-application",
    note: "Essays must be written entirely by the applicant without AI drafting.",
  },
  "georgia tech": {
    school: "Georgia Tech",
    tier: "L1_brainstorm_only",
    url: "https://admission.gatech.edu/first-year/essays",
    note: "Brainstorming/outlining permitted with disclosure mindset; prose must be student-written.",
  },
  princeton: {
    school: "Princeton University",
    tier: "L4_strict_zero_ai",
    url: "https://admission.princeton.edu/apply/application-checklist",
    note: "All essays and graded writing must reflect the applicant's own original work.",
  },
  uc: {
    school: "University of California",
    tier: "L4_strict_zero_ai",
    url: "https://admission.universityofcalifornia.edu/how-to-apply/applying-as-a-freshman/personal-insight-questions.html",
    note: "PIQs must be written solely by the applicant; AI-generated content violates UC integrity rules.",
  },
};

export function lookupAiPolicy(schoolName = "") {
  const q = String(schoolName || "").trim().toLowerCase();
  if (!q) return null;
  for (const [key, policy] of Object.entries(KNOWN_AI_POLICIES)) {
    if (q.includes(key) || policy.school.toLowerCase().includes(q)) return policy;
  }
  return null;
}

/**
 * Tyler Cowen style zero-rewrite diagnostic critique prompt (never writes prose for the student).
 */
export function buildCowenCritiquePrompt(essayText, schoolName = "") {
  const policy = lookupAiPolicy(schoolName);
  const policyLine = policy
    ? `Active AI Policy: ${policy.school} (${policy.tier}) - ${policy.url}`
    : "Active AI Policy: Default strict zero-rewrite diagnostic mode.";
  return [
    "ZERO-REWRITE DIAGNOSTIC CRITIQUE (DO NOT WRITE OR REWRITE ANY SENTENCES)",
    policyLine,
    "Answer these 4 questions in terse bullet points only:",
    "1. What is the single most surprising, specific, non-generic fact in this draft?",
    "2. Which paragraph sounds most like an admissions brochure or committee cliché?",
    "3. What concrete scene, number, or tension is implied but missing?",
    "4. If a tired reader had 45 seconds, what 1 question would they still ask after reading?",
    "--- DRAFT START ---",
    String(essayText || "").trim(),
    "--- DRAFT END ---",
  ].join("\n");
}

const PINKER_NOMINALIZATION_RE = /\b[a-z]{5,}(?:tion|sion|ment|ance|ence|ity)\b/gi;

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

  // Pinker nominalization / metaconcept density check (-sion/-tion/-ment)
  const nomHits = raw.match(PINKER_NOMINALIZATION_RE) || [];
  const nomRatio = words > 0 ? nomHits.length / words : 0;
  if (words >= 40 && nomRatio > 0.08) {
    issues.push({
      severity: "warn",
      code: "PINKER_NOMINALIZATION_DENSITY",
      message: `High abstract noun density (${nomHits.length}/${words} words, ${(nomRatio * 100).toFixed(1)}% -sion/-tion/-ment). Swap abstract nouns for concrete verbs.`,
    });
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
