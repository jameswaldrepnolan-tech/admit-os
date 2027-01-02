#!/usr/bin/env node
/**
 * AdmitOS Outside-In Content Strategy & Manifest Scheduler (Strictly $0 Ad Spend)
 * Mix enforced:
 *   - 35% Zoom-Out (Outside-In, zero pitch): relatable student/parent stress & curiosity hooks
 *   - 50% Bridge & Proof: real before/after proof, real objections answered, persistent curiosity banner
 *   - 15% Zoom-In ($0 organic promo video): clear honest CTA converting followers into free-tool users
 */

import path from "node:path";
import { DATA_DIR, atomicWriteJson, assertBrandIsolation } from "./lib/autopilot-core.mjs";

export const MANIFEST_FILE = path.join(DATA_DIR, "content-manifest.json");

export const OUTSIDE_IN_SCENARIOS = [
  // --- 1. ZOOM-OUT (35% target: 7/20 slots, ZERO pitch, ZERO product mention) ---
  {
    id: "zoom-out-90s-reader-lines",
    layer: "zoom_out",
    curiosity_banner: "What tired admissions readers skip in 90 seconds",
    kicker_before: "Skipped At 11 PM",
    kicker_after: "Read Word For Word",
    headline: "The 1 opening sentence that makes admissions officers skim",
    pill_before: "OPENING CLICHE · SKIMMED",
    pill_after: "REAL MOMENT · HOOKED",
    score_label: "Hold",
    score_before: "12s",
    score_after: "4m+",
    field_label_before: "Generic Warm-Up Line",
    field_label_after: "Drop Into Tuesday",
    main_before: "Since I was eight years old, I have always been deeply passionate about helping my community.",
    main_after: "Tuesday afternoon, my bike chain snapped two miles from practice with rain starting.",
    metric_val_before: "45 Files",
    metric_sub_before: "Read per night at 11 PM",
    metric_val_after: "1 Moment",
    metric_sub_after: "Only you could write it",
    rows_before: [
      "Another student could put their name on sentence one",
      "Reads like a warm-up paragraph before the real story",
    ],
    rows_after: [
      "Starts inside a specific place, problem, and detail",
      "Earns genuine curiosity without sounding rehearsed",
    ],
    note_before: "Cut your first three warm-up sentences before sending any draft.",
    note_after: "Save this before starting your next draft, or send to a friend stuck on line one.",
    caption: "Admissions readers go through 40+ files a night. Start where the real moment actually begins.",
    pinnedComment: "Which cliché opening line are you cutting from your draft first?",
    vo_text:
      "Admissions officers read forty five files a night at eleven PM, and one opening line makes them drop straight into skimming mode. " +
      "When a personal statement starts with Since I was young I have always been passionate about, another applicant could swap their name onto the top and nobody would notice. " +
      "Delete your first three warm up sentences and start inside an actual moment from a random Tuesday. " +
      "Save this before your next draft or send it to a friend staring at a blank page.",
  },
  {
    id: "zoom-out-sticker-price-trap",
    layer: "zoom_out",
    curiosity_banner: "Why an $80K college can cost less than $35K",
    kicker_before: "Sticker Shock",
    kicker_after: "True Net Cost",
    headline: "The college sticker price trap families miss every fall",
    pill_before: "$82,000 STICKER · RULED OUT",
    pill_after: "$14,200 NET · MERIT MATCHED",
    score_label: "4-Yr Diff",
    score_before: "$328K",
    score_after: "$56.8K",
    field_label_before: "What Families Look At",
    field_label_after: "What Families Actually Pay",
    main_before: "Crossing off colleges purely on tuition sticker price without checking institutional merit tiers",
    main_after: "Comparing guaranteed merit awards plus state aid against total tuition and housing",
    metric_val_before: "$82,000",
    metric_sub_before: "Published sticker price",
    metric_val_after: "$14,200",
    metric_sub_after: "Real annual out-of-pocket",
    rows_before: [
      "Assumed a $38K public school was automatically cheaper",
      "Missed automatic GPA/test merit grids published by colleges",
    ],
    rows_after: [
      "Checked real federal average net price before applying",
      "Stacked state merit scholarships with institutional aid",
    ],
    note_before: "Sticker price is a starting menu, not the bill most families pay.",
    note_after: "Send this to a parent or senior comparing college lists this week.",
    caption: "Sticker price hides more than half the picture when merit grants and state aid kick in.",
    pinnedComment: "Have you run the real net cost numbers on your top 3 schools yet?",
    vo_text:
      "Most families cross colleges off their list in five seconds just by staring at an eighty thousand dollar sticker price. " +
      "Here is the catch. A thirty eight thousand dollar out of state school with zero merit aid often ends up costing way more than an eighty two thousand dollar private college with automatic merit tiers. " +
      "Always compare real net cost after institutional grants and state aid before ruling a school out. " +
      "Send this to a parent or senior building their college list this month.",
  },

  // --- 2. BRIDGE & PROOF (50% target: 10/20 slots, before/after proof + objections + banner) ---
  {
    id: "fee-waiver-rescue",
    layer: "bridge_proof",
    curiosity_banner: "45 colleges charge $0 to apply right now",
    kicker_before: "Before · Application Fees",
    kicker_after: "After · AdmitOS Waiver Hunter",
    headline: "Why applying to 12 colleges quietly costs $780",
    pill_before: "12 APPS · $780 IN FEES",
    pill_after: "45 VERIFIED $0-FEE SCHOOLS",
    score_label: "Savings",
    score_before: "$0",
    score_after: "$585+",
    field_label_before: "Common Mistake",
    field_label_after: "Zero-Fee + Waiver Plan",
    main_before: "Paying $65 to $85 per portal without checking zero-fee lists or info-session waivers",
    main_after: "Tulane, Colby, Grinnell, Wellesley & Case Western charge $0 plus instant waiver scripts",
    metric_val_before: "$780",
    metric_sub_before: "Out-of-pocket fees",
    metric_val_after: "$195",
    metric_sub_after: "Saved $585 before submit",
    rows_before: [
      "4 schools on your list already have a $0 application fee",
      "Missed virtual info-session waiver codes worth $65 each",
    ],
    rows_after: [
      "Auto-matched 45 verified $0-fee U.S. colleges in 2 seconds",
      "Polite admissions waiver inquiry queued by earliest deadline",
    ],
    note_before: "Most seniors pay full sticker fees across reach and safety apps out of habit.",
    note_after: "Save this fee breakdown. Free zero-login checker is linked on our page.",
    caption: "Before paying $65+ per college portal, check which schools already charge $0 and request info-session waivers first.",
    pinnedComment: "We put all 45 verified $0-fee colleges plus the waiver inquiry template in our free web tool (link in bio).",
    vo_text:
      "Applying to twelve colleges quietly costs nearly eight hundred dollars in application fees alone. " +
      "Most seniors pay sixty five dollars per portal without realizing four schools on their list already charge zero dollars, " +
      "and others hand out waiver codes just for attending an online info session. " +
      "AdmitOS checks forty five verified zero fee schools instantly and queues clean waiver requests by your earliest deadline. " +
      "Save this before you pay a single portal fee.",
  },
  {
    id: "edu-ai-policy-trap",
    layer: "bridge_proof",
    curiosity_banner: "Why human essays still trigger AI suspicion",
    kicker_before: "Before · Essay Risk",
    kicker_after: "After · AdmitOS Policy Guard",
    headline: "Why authentic student essays still get flagged as robotic",
    pill_before: "GENERIC TELLS · UNCHECKED",
    pill_after: "100% HUMAN · POLICY SAFE",
    score_label: "Clarity",
    score_before: "38/100",
    score_after: "94/100",
    field_label_before: "Flagged Patterns",
    field_label_after: "Zero-Rewrite Diagnostic",
    main_before: "Overused em-dashes, abstract -tion nouns, and zero check against Brown/Yale/UC rules",
    main_after: "Flags robotic phrasing and official .edu AI limits while keeping 100% of the writing yours",
    metric_val_before: "6 Tells",
    metric_sub_before: "Skimmed in 45 seconds",
    metric_val_after: "0 Tells",
    metric_sub_after: "Your real voice kept intact",
    rows_before: [
      "Em-dashes and abstract nouns make a real story feel stiff",
      "Missed strict L4 zero-AI rules at Brown, Yale, and UC",
    ],
    rows_after: [
      "Catches word overages, banned dashes, and repeated stories",
      "Shows exact .edu AI rules while keeping 100% human authorship",
    ],
    note_before: "Never hand your personal statement over to a generic AI rewriter.",
    note_after: "Diagnostic only, 100% local on your machine. Authorship stays strictly yours.",
    caption: "Brown, Yale, and UC require 100% student-written prose. Check your draft for stiffness and policy rules without touching an AI writer.",
    pinnedComment: "You can test your draft against official .edu AI rules for free with our zero-rewrite checker (link in bio).",
    vo_text:
      "Most selective colleges including Brown, Yale, and the UC system ban AI essay edits completely. " +
      "Even when you write every word yourself, too many em dashes and heavy abstract nouns make admissions readers skim past your opening. " +
      "AdmitOS runs a local diagnostic on your draft for word limits, robotic clichés, and repeated stories across supplements while keeping authorship 100% human. " +
      "Keep your voice strictly yours and catch the mistakes readers notice first.",
  },
  {
    id: "activity-150-char-fix",
    layer: "bridge_proof",
    curiosity_banner: "Stop wasting 60 of your 150 Common App characters",
    kicker_before: "Before · Common App Box",
    kicker_after: "After · 150-Char Compression",
    headline: "Why your Common App activities read like a blank roster",
    pill_before: "149/150 · VAGUE FILLER",
    pill_after: "136/150 · CONCRETE IMPACT",
    score_label: "Impact",
    score_before: "41/100",
    score_after: "95/100",
    field_label_before: "Wasted Space",
    field_label_after: "Tightened Bullet",
    main_before: "I was the captain of the varsity team and helped organize practices and helped younger runners",
    main_after: "Led 28 varsity runners through 6am summer workouts; cut freshman 5K avg by 48s across 9 meets",
    metric_val_before: "0 Metrics",
    metric_sub_before: "Reads like a roster note",
    metric_val_after: "3 Numbers",
    metric_sub_after: "Proves real scope fast",
    rows_before: [
      "Repeated the position title inside the 150-char description",
      "Filler verbs hid real numbers, hours, and outcomes",
    ],
    rows_after: [
      "Starts with action verb + exact group size + measurable result",
      "Fits cleanly inside Common App's strict 150-char box",
    ],
    note_before: "Admissions readers spend seconds scanning ten activity boxes.",
    note_after: "Save this formula before locking your 10 Common App activity slots.",
    caption: "Every character in the 150-character Common App box has to carry real numbers and outcomes.",
    pinnedComment: "Check your exact character limits and essay health free on our page.",
    vo_text:
      "You only get one hundred and fifty characters per Common App activity box, and most students burn sixty of them repeating their job title and writing filler words. " +
      "Swap vague sentences for an active verb, exact group size, and one real measurable outcome. " +
      "Admissions readers scan your ten activities in seconds, so every character has to carry proof. " +
      "Save this formula before finalizing your ten activities.",
  },

  // --- 3. ZOOM-IN (15% target: 3/20 slots, $0 organic promo video with clear honest CTA) ---
  {
    id: "zoom-in-free-local-toolkit",
    layer: "zoom_in",
    curiosity_banner: "100% free, zero login, zero data sold",
    kicker_before: "Old Paid Portals",
    kicker_after: "AdmitOS Free Toolkit",
    headline: "Three free college tools you can run with zero login",
    pill_before: "$99/MO PAYWALLS · DATA SOLD",
    pill_after: "$0 OPEN-SOURCE · LOCAL-FIRST",
    score_label: "Cost",
    score_before: "$99/mo",
    score_after: "$0",
    field_label_before: "What Other Sites Do",
    field_label_after: "What AdmitOS Gives You Free",
    main_before: "Locking fee waiver lists and cost calculators behind accounts and monthly fees",
    main_after: "Instant $0-Fee School Finder, Essay Policy Checker & 4-Year Net Cost Estimator in one page",
    metric_val_before: "Account",
    metric_sub_before: "Emails & data collected",
    metric_val_after: "0 Login",
    metric_sub_after: "Runs right in your browser",
    rows_before: [
      "Paid counseling tools charge hundreds before showing real net price",
      "Generic AI writers risk violating strict university integrity rules",
    ],
    rows_after: [
      "45 verified $0-fee schools + instant waiver email templates",
      "Checks word limits & .edu AI policies without touching your privacy",
    ],
    note_before: "Students should never have to pay just to figure out true college costs.",
    note_after: "Try all 3 free tools right now via the link in bio or clone AdmitOS on GitHub.",
    caption: "We built 3 free, zero-login college tools (Fee Waiver Finder, Essay Policy Check, 4-Year Net Cost Estimator) + an open-source local app. Zero paywalls.",
    pinnedComment: "Direct link to all 3 free tools + the open-source AdmitOS GitHub repo is in our bio.",
    vo_text:
      "Most college prep websites lock basic fee waiver lists and cost calculators behind paywalls or collect your email before showing a single number. " +
      "AdmitOS is completely free and open source, with zero logins and zero data sold. " +
      "Right in your browser you can search forty five verified zero fee schools, check your essay limits against official college AI policies without any AI writing, and calculate your real four year net cost. " +
      "Try all three free tools right now using the link in bio.",
  },
];

export function buildWeeklyContentManifest() {
  const byLayer = {
    zoom_out: OUTSIDE_IN_SCENARIOS.filter((s) => s.layer === "zoom_out"),
    bridge_proof: OUTSIDE_IN_SCENARIOS.filter((s) => s.layer === "bridge_proof"),
    zoom_in: OUTSIDE_IN_SCENARIOS.filter((s) => s.layer === "zoom_in"),
  };

  // Exact 20-slot organic rotation: 7 zoom_out (35%) + 10 bridge_proof (50%) + 3 zoom_in (15%)
  const pattern = [
    "zoom_out", "bridge_proof", "bridge_proof", "zoom_out", "zoom_in",
    "bridge_proof", "zoom_out", "bridge_proof", "bridge_proof", "zoom_out",
    "bridge_proof", "zoom_in", "zoom_out", "bridge_proof", "bridge_proof",
    "zoom_out", "bridge_proof", "zoom_in", "zoom_out", "bridge_proof",
  ];

  const counters = { zoom_out: 0, bridge_proof: 0, zoom_in: 0 };
  const slots = pattern.map((layer, idx) => {
    const pool = byLayer[layer];
    const item = pool[counters[layer] % pool.length];
    counters[layer]++;
    return {
      slot: idx + 1,
      layer,
      scenarioId: item.id,
      curiosityBanner: item.curiosity_banner,
      headline: item.headline,
      caption: item.caption,
      pinnedComment: item.pinnedComment,
    };
  });

  const manifest = {
    updatedAt: new Date().toISOString(),
    strategy: "Outside-In (Zoom-Out 35% / Bridge & Proof 50% / Zoom-In 15%)",
    adSpendUsd: 0,
    fakeImsgBanners: false,
    mixCounts: {
      zoom_out: slots.filter((s) => s.layer === "zoom_out").length,
      bridge_proof: slots.filter((s) => s.layer === "bridge_proof").length,
      zoom_in: slots.filter((s) => s.layer === "zoom_in").length,
      total: slots.length,
    },
    mixPct: {
      zoom_out: Math.round((slots.filter((s) => s.layer === "zoom_out").length / slots.length) * 100),
      bridge_proof: Math.round((slots.filter((s) => s.layer === "bridge_proof").length / slots.length) * 100),
      zoom_in: Math.round((slots.filter((s) => s.layer === "zoom_in").length / slots.length) * 100),
    },
    scenarios: OUTSIDE_IN_SCENARIOS,
    slots,
  };

  assertValidContentManifest(manifest);
  return manifest;
}

export function assertValidContentManifest(manifest) {
  if (!manifest || !Array.isArray(manifest.slots) || manifest.slots.length === 0) {
    throw new Error("Content manifest has no slots.");
  }
  if (manifest.adSpendUsd !== 0) {
    throw new Error(`Paid ad spend violation: adSpendUsd=${manifest.adSpendUsd} (must be 0).`);
  }
  if (manifest.fakeImsgBanners !== false) {
    throw new Error("Visual rule violation: fake iMessage banners must be false.");
  }

  const total = manifest.slots.length;
  const counts = { zoom_out: 0, bridge_proof: 0, zoom_in: 0 };
  for (const slot of manifest.slots) {
    if (slot.layer in counts) counts[slot.layer]++;
  }
  const pctOut = (counts.zoom_out / total) * 100;
  const pctBridge = (counts.bridge_proof / total) * 100;
  const pctIn = (counts.zoom_in / total) * 100;

  if (Math.abs(pctOut - 35) > 5 || Math.abs(pctBridge - 50) > 5 || Math.abs(pctIn - 15) > 5) {
    throw new Error(`Outside-In mix out of target bounds (got ${pctOut}%/${pctBridge}%/${pctIn}%, expected 35%/50%/15%).`);
  }

  for (const sc of manifest.scenarios || []) {
    const combined = `${sc.headline} ${sc.main_before} ${sc.main_after} ${sc.note_after} ${sc.vo_text}`;
    assertBrandIsolation(combined, `scenario-${sc.id}`);
    if (/(?<!never\s)(?<!not\s)(?<!without\s)\b(?:re)?write(?:s|ing)?\s+(?:(?:an?|your|student|college|full)\s+){0,3}essays?\b/i.test(combined)) {
      throw new Error(`Scenario ${sc.id} violates no-AI-essay-writing rule.`);
    }
    if (sc.layer === "zoom_out" && /\b(admitos|link in bio|github)\b/i.test(`${sc.vo_text} ${sc.note_after} ${sc.caption} ${sc.pinnedComment} ${sc.kicker_after}`)) {
      throw new Error(`Zoom-Out scenario ${sc.id} must have zero product pitch or link-in-bio CTA.`);
    }
    if (sc.layer === "zoom_in" && !/\b(free|link in bio|github|tools)\b/i.test(`${sc.vo_text} ${sc.note_after}`)) {
      throw new Error(`Zoom-In scenario ${sc.id} must include a clear free-tool CTA.`);
    }
  }
  return true;
}

export function writeContentManifest() {
  const manifest = buildWeeklyContentManifest();
  atomicWriteJson(MANIFEST_FILE, manifest);
  return manifest;
}

if (process.argv[1]?.endsWith("content-scheduler.mjs")) {
  const res = writeContentManifest();
  console.log(JSON.stringify({ ok: true, adSpendUsd: res.adSpendUsd, mixPct: res.mixPct, totalSlots: res.slots.length, scenarios: res.scenarios.length }, null, 2));
}
