#!/usr/bin/env node
/**
 * AdmitOS Master 24/7 Marketing Autopilot
 * Modes:
 *   --preflight                  Check readiness and exit non-zero on hard failures
 *   --dry-run (default)          Refresh SEO hub, community scout, creator drafts, and outreach queue
 *   --discover                   Run YouTube micro-creator discovery (yt-dlp)
 *   --videos                     Render/refresh teardown short-form video(s)
 *   --send-live --confirm-live   Send from isolated ADMITOS_GMAIL_ACCOUNT only (never touches other brands)
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import {
  DATA_DIR,
  MARKETING_DIR,
  REPORT_FILE,
  acquireLock,
  appendAutopilotLog,
  atomicWriteJson,
  getSentTodayCount,
  hasAlreadySent,
  isSuppressed,
  loadConfig,
  normalizeEmail,
  readJsonSafe,
  recordSent,
  releaseLock,
  runPreflightChecks,
} from "./lib/autopilot-core.mjs";
import { isEmailSendReady, resolveAdmitOsInbox, scanRepliesForOptOutsAndLeads, sendAdmitOsEmail } from "./lib/gmail-bridge.mjs";
import { buildCounselorOutreachDraft, buildCreatorOutreachDraft, slugifyName } from "./lib/outreach-engine.mjs";
import { rankCreatorsByWinningPatterns, updateWinningPatterns } from "./lib/winning-patterns.mjs";
import { publishDocsSite } from "./publish-site.mjs";
import { runScout } from "./community-scout.mjs";
import { produceTeardowns } from "./produce-teardowns.mjs";
import { writeContentManifest } from "./content-scheduler.mjs";

const CREATORS_FILE = path.join(DATA_DIR, "admissions_creators.json");
const COUNSELORS_FILE = path.join(DATA_DIR, "counselor_prospects.json");
const OUTREACH_QUEUE_FILE = path.join(DATA_DIR, "outreach-queue.json");

function loadCreators() {
  const raw = readJsonSafe(CREATORS_FILE, { creators: [] });
  return Array.isArray(raw) ? raw : (raw.creators || []);
}

export async function runAutopilotCycle(opts = {}) {
  const lock = acquireLock("admitos-marketing");
  if (!lock.ok) {
    throw new Error(`Another AdmitOS marketing cycle is already active (PID ${lock.lockedByPid}).`);
  }

  try {
    const preflight = runPreflightChecks();
    if (!preflight.ok) {
      throw new Error("Preflight hard check failed: " + JSON.stringify(preflight.checks));
    }

    const dryRun = opts.dryRun !== undefined ? Boolean(opts.dryRun) : true;
    const doDiscover = Boolean(opts.discover);
    const doVideos = Boolean(opts.videos);
    const cfg = loadConfig();

    if (!dryRun && !isEmailSendReady()) {
      throw new Error("Refusing live email send without dedicated ADMITOS_GMAIL_ACCOUNT and GMAIL_APP_PASSWORD_ADMITOS.");
    }

    // 1. Rebuild 3-tool SEO hub in docs/ & refresh Outside-In 35/50/15 content manifest
    const siteResult = publishDocsSite(cfg.publicBaseUrl);
    const manifest = writeContentManifest();

    // 2. Refresh community value-first distribution queue
    const scoutResult = await runScout();

    // 3. Optional live YouTube micro-creator discovery
    let discoveryResult = { ran: false };
    if (doDiscover) {
      const pyBin = process.platform === "win32" ? "python" : "python3";
      try {
        const out = execFileSync(pyBin, [path.join(MARKETING_DIR, "creator_finder.py"), "--per-query", "8", "--max-results", "20", "--workers", "8"], {
          encoding: "utf8",
          timeout: 300000,
        });
        discoveryResult = { ran: true, ok: true, summary: JSON.parse(out) };
      } catch (err) {
        discoveryResult = { ran: true, ok: false, error: err.message };
      }
    }

    // 4. Optional short-form teardown render
    let videoResult = { ran: false };
    if (doVideos) {
      videoResult = { ran: true, ...(await produceTeardowns({ limit: 1 })) };
    }

    // 5. Reply scan + winning-patterns ranker + outreach draft queue
    const replyScan = scanRepliesForOptOutsAndLeads();
    const patterns = updateWinningPatterns();
    const creators = rankCreatorsByWinningPatterns(loadCreators(), patterns);
    const counselors = readJsonSafe(COUNSELORS_FILE, []);

    const queue = [];
    const skipped = [];
    const outbox = resolveAdmitOsInbox();
    const capRemaining = Math.max(0, cfg.maxDailySends - getSentTodayCount(outbox));
    let sentLive = 0;

    for (let i = 0; i < creators.length; i++) {
      const c = creators[i];
      const name = String(c.channelName || "Admissions Creator").trim();
      const email = normalizeEmail(c.publicEmailInVideo || c.email || "");
      const slug = `creator-${slugifyName(name)}`;

      if (email && isSuppressed(email)) {
        skipped.push({ name, email, reason: "suppressed_opt_out", type: "creator" });
        continue;
      }
      if (hasAlreadySent(email, slug)) {
        skipped.push({ name, email, reason: "already_sent", type: "creator" });
        continue;
      }

      const draft = buildCreatorOutreachDraft(c, i);
      let status = "DRY_RUN_READY_FOR_APPROVAL";
      const isRealEmail = Boolean(email && !email.endsWith("@example.com"));

      if (!dryRun && isRealEmail && sentLive < capRemaining) {
        sendAdmitOsEmail({ to: email, subject: draft.subject, body: draft.body, account: outbox });
        recordSent({ email, slug, name, subject: draft.subject, fromAccount: outbox });
        sentLive++;
        status = "SENT_LIVE";
      }

      queue.push({ ...draft, status });
    }

    for (let i = 0; i < counselors.length; i++) {
      const org = counselors[i];
      const name = String(org.orgName || "Counseling Team").trim();
      const email = normalizeEmail(org.email || "");
      const slug = `counselor-${slugifyName(name)}`;

      if (email && isSuppressed(email)) {
        skipped.push({ name, email, reason: "suppressed_opt_out", type: "counselor" });
        continue;
      }
      if (hasAlreadySent(email, slug)) {
        skipped.push({ name, email, reason: "already_sent", type: "counselor" });
        continue;
      }

      const draft = buildCounselorOutreachDraft(org, i);
      let status = "DRY_RUN_READY_FOR_APPROVAL";
      const isRealEmail = Boolean(email && !email.endsWith("@example.com"));

      if (!dryRun && isRealEmail && sentLive < capRemaining) {
        sendAdmitOsEmail({ to: email, subject: draft.subject, body: draft.body, account: outbox });
        recordSent({ email, slug, name, subject: draft.subject, fromAccount: outbox });
        sentLive++;
        status = "SENT_LIVE";
      }

      queue.push({ ...draft, status });
    }

    atomicWriteJson(OUTREACH_QUEUE_FILE, {
      mode: dryRun ? "DRY_RUN" : "LIVE",
      updatedAt: new Date().toISOString(),
      count: queue.length,
      drafts: queue,
    });

    const summary = {
      ok: true,
      mode: dryRun ? "DRY_RUN" : "LIVE",
      ranAt: new Date().toISOString(),
      reclaimedDeadPid: lock.reclaimedDeadPid,
      siteResult,
      contentMix: manifest.mixPct,
      adSpendUsd: manifest.adSpendUsd,
      scoutResult: { ok: scoutResult.ok, foundCount: scoutResult.foundCount },
      discoveryResult,
      videoResult,
      replyScan,
      topLane: patterns.topLane,
      queuedDrafts: queue.length,
      sentLive,
      skippedCount: skipped.length,
    };

    atomicWriteJson(REPORT_FILE, summary);
    appendAutopilotLog({
      mode: summary.mode,
      queuedDrafts: summary.queuedDrafts,
      sentLive: summary.sentLive,
      communityQueued: scoutResult.foundCount,
      topLane: patterns.topLane,
    });

    return summary;
  } finally {
    releaseLock(lock.lockPath);
  }
}

if (process.argv[1]?.endsWith("autopilot.mjs")) {
  const args = new Set(process.argv.slice(2));
  if (args.has("--preflight")) {
    const pre = runPreflightChecks();
    console.log(JSON.stringify(pre, null, 2));
    process.exit(pre.ok ? 0 : 1);
  }
  const wantLive = args.has("--send-live");
  const confirmLive = args.has("--confirm-live");
  if (wantLive && !confirmLive) {
    console.error("Refusing --send-live without --confirm-live.");
    process.exit(1);
  }
  runAutopilotCycle({
    dryRun: !(wantLive && confirmLive),
    discover: args.has("--discover"),
    videos: args.has("--videos"),
  })
    .then((res) => console.log(JSON.stringify(res, null, 2)))
    .catch((err) => {
      console.error("ADMITOS AUTOPILOT ERROR:", err.message);
      process.exit(1);
    });
}
