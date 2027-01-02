import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  CONFIG_FILE,
  FOLLOWUP_FILE,
  HOT_LEADS_FILE,
  SENT_HISTORY_FILE,
  SUPPRESSION_FILE,
  acquireLock,
  addSuppression,
  adjustCapForDeliverability,
  assertAllowedAdmitOsInbox,
  assertBrandIsolation,
  hasAlreadySent,
  isSuppressed,
  recordSent,
  releaseLock,
  saveConfig,
} from "../marketing/lib/autopilot-core.mjs";
import {
  assertCleanVoice,
  buildCounselorOutreachDraft,
  buildCreatorOutreachDraft,
} from "../marketing/lib/outreach-engine.mjs";
import { scanRepliesForOptOutsAndLeads } from "../marketing/lib/gmail-bridge.mjs";
import { rankCreatorsByWinningPatterns, updateWinningPatterns } from "../marketing/lib/winning-patterns.mjs";
import { buildHelpfulReply } from "../marketing/community-scout.mjs";
import { runFollowUps } from "../marketing/followup-engine.mjs";
import { assertValidContentManifest, buildWeeklyContentManifest } from "../marketing/content-scheduler.mjs";

function backupFile(p) {
  return fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null;
}

function restoreFile(p, content) {
  if (content === null) {
    if (fs.existsSync(p)) fs.unlinkSync(p);
  } else {
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, content, "utf8");
  }
}

test("both-ways: brand isolation blocks unrelated brands/inboxes and allows clean AdmitOS assets", () => {
  assert.throws(() => assertAllowedAdmitOsInbox("james.sellthrough@example.com"), /isolation/i);
  assert.throws(() => assertAllowedAdmitOsInbox("jameswaldrepnolan@example.com"), /isolation/i);
  assert.equal(assertAllowedAdmitOsInbox("team@your_admitos.org"), "team@your_admitos.org");

  const leaked = ["rich", "scan"].join("") + " review";
  assert.throws(() => assertBrandIsolation(leaked, "test"), /isolation/i);
  assert.doesNotThrow(() => assertBrandIsolation("AdmitOS verifies 45 zero-fee colleges locally.", "test"));
});

test("both-ways: PID-safe locking blocks live PID and reclaims dead PID", () => {
  const tmpLocks = fs.mkdtempSync(path.join(os.tmpdir(), "admitos-locks-"));
  try {
    const lock1 = acquireLock("test-lock", tmpLocks);
    assert.equal(lock1.ok, true);
    const lock2 = acquireLock("test-lock", tmpLocks);
    assert.equal(lock2.ok, false);
    releaseLock(lock1.lockPath);

    const stalePath = path.join(tmpLocks, "stale.lock");
    fs.writeFileSync(stalePath, "99999999\n2026-01-01T00:00:00Z\n", "utf8");
    const reclaimed = acquireLock("stale", tmpLocks);
    assert.equal(reclaimed.ok, true);
    assert.equal(reclaimed.reclaimedDeadPid, 99999999);
    releaseLock(reclaimed.lockPath);
  } finally {
    fs.rmSync(tmpLocks, { recursive: true, force: true });
  }
});

test("both-ways: daily cap throttle, suppression, dedup, and 3-day follow-up gating", async () => {
  const origCfg = backupFile(CONFIG_FILE);
  const origSup = backupFile(SUPPRESSION_FILE);
  const origSent = backupFile(SENT_HISTORY_FILE);
  const origFu = backupFile(FOLLOWUP_FILE);
  const origHot = backupFile(HOT_LEADS_FILE);

  try {
    saveConfig({ maxDailySends: 12, outreachAccount: "" });
    const steady = adjustCapForDeliverability({ bounceCount: 0, spamWarnings: 0 });
    assert.equal(steady.adjusted, false);
    assert.equal(steady.newCap, 12);

    const throttled = adjustCapForDeliverability({ bounceCount: 2, spamWarnings: 0 });
    assert.equal(throttled.adjusted, true);
    assert.equal(throttled.newCap, 8);

    addSuppression("optout-creator@example.com", "reply_opt_out");
    assert.equal(isSuppressed("OPTOUT-CREATOR@example.com"), true);
    assert.equal(isSuppressed("fresh-creator@example.com"), false);

    recordSent({ email: "contacted@example.com", slug: "creator-contacted", name: "Contacted", subject: "free college cost tool" });
    assert.equal(hasAlreadySent("contacted@example.com", "other"), true);
    assert.equal(hasAlreadySent("new@example.com", "creator-contacted"), true);
    assert.equal(hasAlreadySent("new@example.com", "creator-fresh"), false);

    // Reply scanner: hard bounce + opt-out suppressed, interested reply recorded
    const scan = scanRepliesForOptOutsAndLeads([
      { id: "m1", from: "mailer-daemon@example.com", subject: "Delivery Status Notification", snippet: "wasn't delivered to bounced@example.com" },
      { id: "m2", from: "stop@example.com", subject: "Re: tool", snippet: "Please remove me from this list" },
      { id: "m3", from: "keen@example.com", subject: "Re: fee waiver tool", snippet: "Yes, very interested! Send the link for my students." },
    ]);
    assert.equal(scan.optOutsAdded, 2);
    assert.equal(scan.hotLeadsFound, 1);
    assert.equal(isSuppressed("bounced@example.com"), true);
    assert.equal(isSuppressed("stop@example.com"), true);

    // Follow-up engine: blocks <72h and hot leads, queues >=72h clean sent record
    const oldDate = new Date(Date.now() - 90 * 3600 * 1000).toISOString();
    const recentDate = new Date(Date.now() - 12 * 3600 * 1000).toISOString();
    fs.writeFileSync(
      SENT_HISTORY_FILE,
      JSON.stringify({
        sent: [
          { email: "due@your_counselor.org", slug: "creator-due", name: "Due Channel", subject: "free college fee waiver tool", sentAt: oldDate },
          { email: "recent@your_counselor.org", slug: "creator-recent", name: "Recent Channel", subject: "free college cost tool", sentAt: recentDate },
          { email: "keen@example.com", slug: "creator-keen", name: "Keen", subject: "free tool", sentAt: oldDate },
        ],
      }),
      "utf8"
    );
    const fu = await runFollowUps({ sendLive: false });
    assert.equal(fu.dueCount, 1);
    assert.equal(fu.sample[0].to, "due@your_counselor.org");
  } finally {
    restoreFile(CONFIG_FILE, origCfg);
    restoreFile(SUPPRESSION_FILE, origSup);
    restoreFile(SENT_HISTORY_FILE, origSent);
    restoreFile(FOLLOWUP_FILE, origFu);
    restoreFile(HOT_LEADS_FILE, origHot);
  }
});

test("both-ways: outreach voice, no-AI-essay-writing guard, and winning-patterns ranker", () => {
  assert.throws(() => assertCleanVoice("Great video — check this out."), /em-dash/i);
  assert.throws(() => assertCleanVoice("Because you help seniors, try this."), /Because/i);
  assert.throws(() => assertCleanVoice("AdmitOS writes your college essays automatically."), /never writes college essays/i);
  assert.throws(() => assertCleanVoice("Check https://example.com right now.", { allowLinks: false }), /zero URLs/i);

  const creatorDraft = buildCreatorOutreachDraft(
    { channelName: "Essay Coach", email: "coach@example.com", recentVideoTitle: "Common App Fee Waivers" },
    0
  );
  assert.doesNotMatch(creatorDraft.subject, /\?/);
  assert.doesNotMatch(creatorDraft.body, /https?:\/\//i);

  const counselorDraft = buildCounselorOutreachDraft({ orgName: "Sunrise High Counseling", contactName: "Elena", email: "elena@example.com" }, 0);
  assert.match(counselorDraft.body, /Good morning Elena,/);

  const replyAi = buildHelpfulReply({ title: "Worried about AI detectors on my college essay" });
  assertCleanVoice(replyAi, { allowLinks: false });
  assert.match(replyAi, /Brown, Yale/i);

  const replyAct = buildHelpfulReply({ title: "Struggling to fit my robotics club in 150 character Common App box" });
  assert.match(replyAct, /150-character Common App box/i);

  const replyCost = buildHelpfulReply({ title: "Compare merit aid offers vs net cost" });
  assert.match(replyCost, /institutional merit tiers/i);

  const patterns = updateWinningPatterns({
    skipSave: true,
    sentHistory: [
      { name: "Fee Waiver Guide", email: "a@example.com", subject: "fee waiver tool" },
      { name: "General Channel", email: "b@example.com", subject: "hello" },
    ],
    hotLeads: [{ email: "a@example.com" }],
    suppressions: [{ email: "b@example.com" }],
  });
  assert.ok(patterns.lanes.financial_aid_waivers.weight > patterns.lanes.general_admissions.weight);

  const ranked = rankCreatorsByWinningPatterns(
    [
      { channelName: "General Channel", recentVideoTitle: "College Vlog", sweetSpotTier: "tier_2_solid_fit", viewsToSubRatio: 0.4 },
      { channelName: "Waiver Guide", recentVideoTitle: "Application Fee Waivers", sweetSpotTier: "tier_1_prime_sweet_spot", viewsToSubRatio: 1.8, publicEmailInVideo: "wg@example.com" },
    ],
    patterns
  );
  assert.equal(ranked[0].channelName, "Waiver Guide");
});

test("both-ways: Outside-In 35/50/15 content manifest blocks paid spend, fake iMsg, and Zoom-Out pitches", () => {
  const valid = buildWeeklyContentManifest();
  assert.equal(assertValidContentManifest(valid), true);
  assert.equal(valid.adSpendUsd, 0);
  assert.deepEqual(valid.mixPct, { zoom_out: 35, bridge_proof: 50, zoom_in: 15 });

  const paidBad = structuredClone(valid);
  paidBad.adSpendUsd = 50;
  assert.throws(() => assertValidContentManifest(paidBad), /Paid ad spend/i);

  const imsgBad = structuredClone(valid);
  imsgBad.fakeImsgBanners = true;
  assert.throws(() => assertValidContentManifest(imsgBad), /iMessage/i);

  const mixBad = structuredClone(valid);
  mixBad.slots = mixBad.slots.map((s) => ({ ...s, layer: "zoom_in" }));
  assert.throws(() => assertValidContentManifest(mixBad), /Outside-In mix/i);

  const pitchInZoomOut = structuredClone(valid);
  pitchInZoomOut.scenarios[0].vo_text = "Download AdmitOS via link in bio today.";
  assert.throws(() => assertValidContentManifest(pitchInZoomOut), /Zoom-Out/i);
});
