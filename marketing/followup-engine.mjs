#!/usr/bin/env node
/**
 * AdmitOS Agent 5b: Gentle 1-Time 3-Day Follow-Up Engine
 * Rules:
 *  - Strictly max 1 follow-up ever per email/slug (tracked in data/marketing/followup-history.json)
 *  - Only eligible >= 72 hours after Touch #1
 *  - Skips anyone in suppression.json or hot-leads.json
 *  - Strictly enforces isolated AdmitOS inbox (never touches other brand or personal inboxes)
 *  - Dry-run by default; requires --send-live --confirm-live + ADMITOS_GMAIL_ACCOUNT + GMAIL_APP_PASSWORD_ADMITOS
 */

import {
  FOLLOWUP_FILE,
  HOT_LEADS_FILE,
  SENT_HISTORY_FILE,
  atomicWriteJson,
  isSuppressed,
  readJsonSafe,
  normalizeEmail,
} from "./lib/autopilot-core.mjs";
import { assertCleanVoice } from "./lib/outreach-engine.mjs";
import { isEmailSendReady, resolveAdmitOsInbox, sendAdmitOsEmail } from "./lib/gmail-bridge.mjs";

const MIN_AGE_MS = 72 * 60 * 60 * 1000;
const MAX_FOLLOWUPS_PER_RUN = 5;

export function buildFollowUp(entry = {}) {
  const isCreator = String(entry.slug || "").startsWith("creator-");
  const name = String(entry.name || "there").trim();
  const baseSubject = String(entry.subject || "free college tool").replace(/^Re:\s*/i, "").trim();
  const subject = `Re: ${baseSubject}`;
  const body = isCreator
    ? [
        `Good morning ${name},`,
        "",
        "Floating this back up in case it got buried. Happy to send over the free AdmitOS zero-fee school list and essay policy checker if you ever want to test it for an upcoming video.",
        "",
        "No pressure at all if your content schedule is full.",
        "",
        "Thank you,",
        "James Nolan",
      ].join("\n")
    : [
        `Good morning ${name} team,`,
        "",
        "Quick nudge in case my first note got buried. Happy to share the free zero-login AdmitOS fee waiver finder and net cost tools whenever useful for your seniors.",
        "",
        "Totally fine if not a priority this week.",
        "",
        "Thank you,",
        "James Nolan",
      ].join("\n");

  assertCleanVoice(subject);
  assertCleanVoice(body);
  return { subject, body };
}

export async function runFollowUps({ sendLive = false, nowMs = Date.now() } = {}) {
  const sent = readJsonSafe(SENT_HISTORY_FILE, { sent: [] }).sent || [];
  const followups = readJsonSafe(FOLLOWUP_FILE, { sent: [] });
  const alreadyFollowed = new Set((followups.sent || []).map((f) => normalizeEmail(f.email)));
  const hotLeads = new Set(readJsonSafe(HOT_LEADS_FILE, []).map((h) => normalizeEmail(h.email)));

  const liveAllowed = Boolean(sendLive && isEmailSendReady());
  const due = [];
  let sentNow = 0;

  for (const entry of sent) {
    const email = normalizeEmail(entry.email);
    if (!email || email.endsWith("@example.com")) continue;
    if (isSuppressed(email) || alreadyFollowed.has(email) || hotLeads.has(email)) continue;

    const sentTs = Date.parse(entry.sentAt || "");
    if (!Number.isFinite(sentTs) || nowMs - sentTs < MIN_AGE_MS) continue;

    const draft = buildFollowUp(entry);
    const fromAccount = resolveAdmitOsInbox(entry.fromAccount || "");
    let status = "DUE_FOR_FOLLOWUP";

    if (liveAllowed && sentNow < MAX_FOLLOWUPS_PER_RUN) {
      if (sentNow > 0 && process.env.ADMITOS_FAST_TEST !== "1") {
        const waitMs = 45000 + Math.floor(Math.random() * 45000);
        await new Promise((r) => setTimeout(r, waitMs));
      }
      sendAdmitOsEmail({ to: email, subject: draft.subject, body: draft.body, account: fromAccount });
      followups.sent.unshift({
        email,
        slug: entry.slug,
        fromAccount,
        subject: draft.subject,
        sentAt: new Date().toISOString(),
      });
      atomicWriteJson(FOLLOWUP_FILE, { updatedAt: new Date().toISOString(), sent: followups.sent });
      alreadyFollowed.add(email);
      sentNow++;
      status = "SENT_LIVE";
    }

    due.push({ name: entry.name, to: email, fromAccount, subject: draft.subject, status });
  }

  return {
    ok: true,
    mode: liveAllowed ? "LIVE" : "DRY_RUN",
    dueCount: due.length,
    sentNow,
    sample: due.slice(0, 5),
  };
}

if (process.argv[1]?.endsWith("followup-engine.mjs")) {
  const args = new Set(process.argv.slice(2));
  const wantLive = args.has("--send-live") && args.has("--confirm-live");
  runFollowUps({ sendLive: wantLive })
    .then((res) => console.log(JSON.stringify(res, null, 2)))
    .catch((err) => {
      console.error("ADMITOS FOLLOWUP ERROR:", err.message);
      process.exit(1);
    });
}
