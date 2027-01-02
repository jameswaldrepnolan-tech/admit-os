import { assertBrandIsolation } from "./autopilot-core.mjs";

/**
 * AdmitOS Gear-2 Outreach & Community Draft Engine.
 * Strict guardrails:
 *  - Zero em-dashes or double-hyphens
 *  - Never starts a sentence with "Because"
 *  - Zero AI essay-writing claims (AdmitOS checks limits, AI-policy rules, and $0-fee schools; never writes essays)
 *  - Touch #1 stays <90 words with zero links
 */

const AI_TELL_RX = /\b(delve|tapestry|testament|beacon|multifaceted|underscore|transformative|embark|moreover|furthermore|additionally)\b/i;

export function slugifyName(name) {
  return (
    String(name || "partner")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "partner"
  );
}

export function assertCleanVoice(text, { allowLinks = false } = {}) {
  const str = String(text || "");
  if (/\u2014|--/.test(str)) {
    throw new Error("Voice check failed: em-dash or double-dash detected.");
  }
  if (/(?:^|\n|\.\s+|\?\s+|!\s+)Because\b/.test(str)) {
    throw new Error('Voice check failed: sentence starts with "Because".');
  }
  if (AI_TELL_RX.test(str)) {
    throw new Error("Voice check failed: AI-cliche word detected.");
  }
  if (/(?<!never\s)(?<!not\s)(?<!without\s)\b(?:re)?write(?:s|ing)?\s+(?:(?:an?|your|student|college|full)\s+){0,3}essays?\b/i.test(str)) {
    throw new Error("Product positioning violation: AdmitOS never writes college essays for students.");
  }
  if (!allowLinks && /https?:\/\//i.test(str)) {
    throw new Error("Anti-spam rule failed: Touch #1 / community draft must contain zero URLs.");
  }
  assertBrandIsolation(str, "outreach-draft");
}

function hashSeed(input) {
  const str = String(input || "seed");
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) - h + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export function cleanVideoTitle(title) {
  let cleaned = String(title || "college admissions video")
    .replace(/[\u2014\u2013]|--/g, "-")
    .replace(/#[A-Za-z0-9_]+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[|\-: ]+|[|\-: ]+$/g, "");
  if (cleaned.length > 64) {
    cleaned = cleaned.slice(0, 61).replace(/\s+\S*$/, "").replace(/[ ,;:-]+$/, "") + "...";
  }
  return cleaned || "college admissions video";
}

const CREATOR_VARIANTS = [
  {
    id: "creator_v1_fee_waiver_tool",
    subject: (channelName) => `free tool for ${channelName.toLowerCase().replace(/[^a-z0-9\s]/g, "").trim().split(/\s+/).slice(0, 2).join(" ") || "your"} students`,
    body: (greeting, videoRef) =>
      [
        greeting,
        "",
        `I watched your "${videoRef}" video and liked how practical you keep the advice for seniors.`,
        "",
        "I built a free open-source college tool called AdmitOS that maps 45 verified zero-fee colleges, checks essays against official school AI rules without writing anything for the student, and pulls real federal net cost numbers.",
        "",
        "Happy to set up a clean link for your viewers with zero ads and zero paywalls. Want to take a quick look?",
        "",
        "Thank you,",
        "James Nolan",
        "AdmitOS",
        "",
        'No worries if your calendar is packed. Reply "stop" and I will not follow up.',
      ].join("\n"),
  },
  {
    id: "creator_v2_policy_checker",
    subject: () => "college essay policy tool",
    body: (greeting, videoRef) =>
      [
        greeting,
        "",
        `Caught your "${videoRef}" upload earlier. A lot of students do not realize how strict schools like Brown, Yale, and UC are on AI edits right now.`,
        "",
        "I put together a free local tool that checks word limits, flags generic phrasing, and shows each school's exact AI policy tier without ever rewriting a student's essay. It also finds zero-fee colleges automatically.",
        "",
        "Open to checking it out for a future resource list?",
        "",
        "Thank you,",
        "James Nolan",
        "AdmitOS",
        "",
        'Reply "no thanks" anytime and I will clear your email.',
      ].join("\n"),
  },
  {
    id: "creator_v3_scorecard_match",
    subject: () => "free college cost tool",
    body: (greeting, videoRef) =>
      [
        greeting,
        "",
        `Enjoyed your "${videoRef}" video. Students always struggle to see real net cost and application fee waivers in one place.`,
        "",
        "I built AdmitOS as a free, local-first toolkit using U.S. Department of Education Scorecard numbers plus an automatic fee waiver finder and activity character counter.",
        "",
        "Mind if I send over the free GitHub page so you can test it with a few students?",
        "",
        "Thank you,",
        "James Nolan",
        "AdmitOS",
        "",
        'Totally fine if not a fit. Reply "opt out" and I will leave you alone.',
      ].join("\n"),
  },
];

const COUNSELOR_VARIANTS = [
  {
    id: "counselor_v1_waiver_list",
    subject: (orgShort) => `free waiver tool for ${orgShort || "seniors"}`,
    body: (greeting, orgName) =>
      [
        greeting,
        "",
        `I saw the college prep work your team at ${orgName} does and wanted to share a free student resource I built.`,
        "",
        "AdmitOS runs locally with zero login and checks 45 verified zero-fee colleges, estimates real net price from federal Scorecard data, and checks essay word limits without touching student privacy.",
        "",
        "Would it help if I sent the free web tools link for your seniors?",
        "",
        "Thank you,",
        "James Nolan",
        "AdmitOS",
        "",
        'Reply "stop" if you prefer no follow-ups.',
      ].join("\n"),
  },
  {
    id: "counselor_v2_privacy_first",
    subject: () => "free senior checklist tool",
    body: (greeting, orgName) =>
      [
        greeting,
        "",
        `Reaching out to ${orgName} with a quick free tool for your college-bound seniors.`,
        "",
        "Instead of a paid portal that collects student data, AdmitOS gives students an instant fee waiver lookup, a true net cost calculator, and an essay limit checker right in the browser.",
        "",
        "Open to taking a quick look for your resource page?",
        "",
        "Thank you,",
        "James Nolan",
        "AdmitOS",
        "",
        'Reply "remove" anytime and I will take you off.',
      ].join("\n"),
  },
];

export function buildCreatorOutreachDraft(creator = {}, variantIdx = null) {
  const channelName = String(creator.channelName || "your channel").trim();
  const email = String(creator.publicEmailInVideo || creator.email || "").trim();
  const slug = `creator-${slugifyName(channelName)}`;
  const videoRef = cleanVideoTitle(creator.recentVideoTitle || "recent admissions video");

  const idx = Number.isInteger(variantIdx)
    ? Math.abs(variantIdx) % CREATOR_VARIANTS.length
    : hashSeed(`${email}|${slug}`) % CREATOR_VARIANTS.length;
  const variant = CREATOR_VARIANTS[idx];

  const greeting = `Good morning ${channelName},`;
  const subject = variant.subject(channelName);
  const body = variant.body(greeting, videoRef);

  assertCleanVoice(subject);
  assertCleanVoice(body);

  return {
    id: `draft-${slug}-${Date.now()}`,
    type: "creator",
    slug,
    name: channelName,
    to: email,
    subject,
    body,
    variantId: variant.id,
    channelUrl: creator.channelUrl || "",
    recentVideoTitle: creator.recentVideoTitle || "",
    status: "DRY_RUN_READY_FOR_APPROVAL",
    createdAt: new Date().toISOString(),
  };
}

export function buildCounselorOutreachDraft(org = {}, variantIdx = null) {
  const orgName = String(org.orgName || "your counseling team").trim();
  const contactName = String(org.contactName || "").trim();
  const email = String(org.email || "").trim();
  const slug = `counselor-${slugifyName(orgName)}`;

  const idx = Number.isInteger(variantIdx)
    ? Math.abs(variantIdx) % COUNSELOR_VARIANTS.length
    : hashSeed(`${email}|${slug}`) % COUNSELOR_VARIANTS.length;
  const variant = COUNSELOR_VARIANTS[idx];

  const greeting = contactName
    ? `Good morning ${contactName.split(/\s+/)[0]},`
    : `Good morning ${orgName} team,`;
  const orgShort = orgName.toLowerCase().replace(/[^a-z0-9\s]/g, "").trim().split(/\s+/).slice(0, 2).join(" ");
  const subject = variant.subject(orgShort);
  const body = variant.body(greeting, orgName);

  assertCleanVoice(subject);
  assertCleanVoice(body);

  return {
    id: `draft-${slug}-${Date.now()}`,
    type: "counselor",
    slug,
    name: orgName,
    to: email,
    subject,
    body,
    variantId: variant.id,
    status: "DRY_RUN_READY_FOR_APPROVAL",
    createdAt: new Date().toISOString(),
  };
}
