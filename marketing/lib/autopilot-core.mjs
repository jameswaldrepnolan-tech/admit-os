import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, "..", "..");
export const MARKETING_DIR = path.resolve(__dirname, "..");
export const DATA_DIR = path.join(ROOT_DIR, "data", "marketing");
export const DOCS_DIR = path.join(ROOT_DIR, "docs");
export const ADS_DIR = path.join(ROOT_DIR, "ads", "ready-to-post");
export const LOGS_DIR = path.join(ROOT_DIR, "logs", "marketing");
export const LOCKS_DIR = path.join(LOGS_DIR, "locks");

export const CONFIG_FILE = path.join(DATA_DIR, "autopilot-config.json");
export const SUPPRESSION_FILE = path.join(DATA_DIR, "suppression.json");
export const SENT_HISTORY_FILE = path.join(DATA_DIR, "sent-history.json");
export const FOLLOWUP_FILE = path.join(DATA_DIR, "followup-history.json");
export const HOT_LEADS_FILE = path.join(DATA_DIR, "hot-leads.json");
export const REPORT_FILE = path.join(DATA_DIR, "autopilot-report.json");
export const AUTOPILOT_LOG_FILE = path.join(LOGS_DIR, "autopilot.jsonl");

export const DEFAULT_MAX_DAILY_SENDS = 12;
export const DEFAULT_PUBLIC_BASE_URL = "https://jameswaldrepnolan-tech.github.io/admit-os";

const BLOCKED_INBOX_LOCALS = new Set([
  ["james.", "sell", "through"].join(""),
  ["daily", "tech.finds.hq"].join(""),
  ["memory", "revivet"].join(""),
  ["james", "waldrep", "nolan"].join(""),
]);

const FORBIDDEN_BRAND_TOKENS = [
  ["sell", "through"].join(""),
  ["rich", "scan"].join(""),
  ["memory", "revive"].join(""),
  ["dial", "floor"].join(""),
  ["cue", "line"].join(""),
  ["game", "plan"].join(""),
  ["daily", "tech"].join(""),
];

export function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

export function assertAllowedAdmitOsInbox(email) {
  const norm = normalizeEmail(email);
  if (!norm) return norm;
  const local = norm.split("@")[0] || "";
  if (BLOCKED_INBOX_LOCALS.has(local)) {
    throw new Error(`Brand isolation violation: inbox "${norm}" belongs to another brand or personal account.`);
  }
  return norm;
}

export function findBrandContamination(text) {
  const lower = String(text || "").toLowerCase();
  const hits = [];
  for (const token of FORBIDDEN_BRAND_TOKENS) {
    if (lower.includes(token)) hits.push(token);
  }
  for (const local of BLOCKED_INBOX_LOCALS) {
    if (lower.includes(`${local}@`)) hits.push(`${local}@`);
  }
  return hits;
}

export function assertBrandIsolation(text, label = "output") {
  const hits = findBrandContamination(text);
  if (hits.length > 0) {
    throw new Error(`Brand isolation violation in ${label}: found [${hits.join(", ")}]`);
  }
}

export function atomicWriteJson(filePath, data) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", "utf8");
  fs.renameSync(tmp, filePath);
}

export function readJsonSafe(filePath, fallback) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, "utf8"));
    }
  } catch (err) {
    console.error(`[admitos-core] Failed to parse ${filePath}:`, err?.message || err);
  }
  return fallback;
}

export function isPidAlive(pid) {
  const num = Number(pid);
  if (!Number.isInteger(num) || num <= 0) return false;
  try {
    process.kill(num, 0);
    return true;
  } catch (err) {
    return err && err.code === "EPERM";
  }
}

export function acquireLock(lockName = "admitos-marketing", locksDir = LOCKS_DIR) {
  fs.mkdirSync(locksDir, { recursive: true });
  const lockPath = path.join(locksDir, `${lockName}.lock`);
  const payload = `${process.pid}\n${new Date().toISOString()}\n`;

  try {
    fs.writeFileSync(lockPath, payload, { encoding: "utf8", flag: "wx" });
    return { ok: true, lockPath, pid: process.pid, reclaimedDeadPid: null };
  } catch (err) {
    if (err.code !== "EEXIST") throw err;
    let existingPid = null;
    try {
      const raw = fs.readFileSync(lockPath, "utf8").trim().split(/\r?\n/)[0];
      existingPid = Number(raw);
    } catch (readErr) {
      if (readErr && readErr.code !== "ENOENT") {
        console.warn(`[admitos-core] Failed to read lock PID from ${lockPath}:`, readErr.code || readErr.message);
      }
    }

    if (isPidAlive(existingPid)) {
      return { ok: false, lockPath, lockedByPid: existingPid };
    }

    try {
      fs.unlinkSync(lockPath);
    } catch (unlinkErr) {
      if (unlinkErr && unlinkErr.code !== "ENOENT") {
        console.warn(`[admitos-core] Failed to remove stale lock ${lockPath}:`, unlinkErr.code || unlinkErr.message);
      }
    }
    try {
      fs.writeFileSync(lockPath, payload, { encoding: "utf8", flag: "wx" });
      return { ok: true, lockPath, pid: process.pid, reclaimedDeadPid: existingPid };
    } catch {
      return { ok: false, lockPath, lockedByPid: existingPid || "concurrent" };
    }
  }
}

export function releaseLock(lockPath) {
  if (!lockPath) return;
  try {
    if (fs.existsSync(lockPath)) fs.unlinkSync(lockPath);
  } catch (err) {
    if (err && err.code !== "ENOENT") {
      console.warn(`[admitos-core] Failed to release lock ${lockPath}:`, err.code || err.message);
    }
  }
}

export function appendAutopilotLog(entry, logFile = AUTOPILOT_LOG_FILE) {
  fs.mkdirSync(path.dirname(logFile), { recursive: true });
  const line = JSON.stringify({ ts: new Date().toISOString(), ...entry }) + "\n";
  fs.appendFileSync(logFile, line, "utf8");
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchWithRetry(url, options = {}, retries = 2) {
  const timeoutMs = Number(options.timeoutMs || 10000);
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetch(url, {
        ...options,
        signal: controller.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          ...(options.headers || {}),
        },
      });
      clearTimeout(timer);
      if (resp.status >= 400 && resp.status < 500) {
        return resp;
      }
      if (resp.status >= 500 && attempt < retries) {
        await sleep(600 * Math.pow(2, attempt));
        continue;
      }
      return resp;
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      if (attempt < retries) {
        await sleep(600 * Math.pow(2, attempt));
      }
    }
  }
  throw lastError || new Error(`Fetch failed for ${url}`);
}

export function loadConfig() {
  const saved = readJsonSafe(CONFIG_FILE, {});
  const publicBaseUrl = String(process.env.ADMITOS_PUBLIC_URL || saved.publicBaseUrl || DEFAULT_PUBLIC_BASE_URL).trim();
  const repoUrl = String(process.env.ADMITOS_REPO_URL || saved.repoUrl || "https://github.com/jameswaldrepnolan-tech/admit-os").trim();
  const maxDailySends = Number(process.env.ADMITOS_MAX_DAILY_SENDS || saved.maxDailySends || DEFAULT_MAX_DAILY_SENDS) || DEFAULT_MAX_DAILY_SENDS;
  const outreachAccount = assertAllowedAdmitOsInbox(process.env.ADMITOS_GMAIL_ACCOUNT || saved.outreachAccount || "");
  return {
    publicBaseUrl,
    repoUrl,
    maxDailySends,
    outreachAccount,
    updatedAt: saved.updatedAt || null,
  };
}

export function saveConfig({ publicBaseUrl, repoUrl, maxDailySends, outreachAccount } = {}) {
  const current = readJsonSafe(CONFIG_FILE, {});
  const next = {
    publicBaseUrl: publicBaseUrl !== undefined && String(publicBaseUrl).trim()
      ? String(publicBaseUrl).trim()
      : (current.publicBaseUrl || DEFAULT_PUBLIC_BASE_URL),
    repoUrl: repoUrl !== undefined && String(repoUrl).trim()
      ? String(repoUrl).trim()
      : (current.repoUrl || "https://github.com/jameswaldrepnolan-tech/admit-os"),
    maxDailySends: maxDailySends !== undefined && Number(maxDailySends) > 0
      ? Math.min(20, Math.floor(Number(maxDailySends)))
      : (current.maxDailySends || DEFAULT_MAX_DAILY_SENDS),
    outreachAccount: outreachAccount !== undefined
      ? assertAllowedAdmitOsInbox(outreachAccount)
      : assertAllowedAdmitOsInbox(current.outreachAccount || ""),
    updatedAt: new Date().toISOString(),
  };
  atomicWriteJson(CONFIG_FILE, next);
  return loadConfig();
}

export function adjustCapForDeliverability({ bounceCount = 0, spamWarnings = 0 } = {}) {
  const cfg = loadConfig();
  const currentCap = Number(cfg.maxDailySends || DEFAULT_MAX_DAILY_SENDS);
  if (bounceCount >= 2 || spamWarnings >= 1) {
    let newCap = 5;
    if (currentCap > 8) newCap = 8;
    else if (currentCap > 5) newCap = 5;
    else newCap = Math.max(3, currentCap - 2);
    saveConfig({ maxDailySends: newCap });
    return { adjusted: true, previousCap: currentCap, newCap, reason: `bounces=${bounceCount}, spamWarnings=${spamWarnings}` };
  }
  return { adjusted: false, previousCap: currentCap, newCap: currentCap };
}

export function getSuppressionList() {
  const data = readJsonSafe(SUPPRESSION_FILE, { suppressed: [] });
  return Array.isArray(data.suppressed) ? data.suppressed : [];
}

export function isSuppressed(email) {
  const target = normalizeEmail(email);
  if (!target) return false;
  return getSuppressionList().some((entry) => normalizeEmail(entry.email) === target);
}

export function addSuppression(email, reason = "manual_opt_out") {
  const target = normalizeEmail(email);
  if (!target) return false;
  const list = getSuppressionList();
  if (list.some((entry) => normalizeEmail(entry.email) === target)) {
    return false;
  }
  list.push({
    email: target,
    reason,
    addedAt: new Date().toISOString(),
  });
  atomicWriteJson(SUPPRESSION_FILE, { updatedAt: new Date().toISOString(), suppressed: list });
  return true;
}

export function getSentHistory() {
  const data = readJsonSafe(SENT_HISTORY_FILE, { sent: [] });
  return Array.isArray(data.sent) ? data.sent : [];
}

export function getSentTodayCount(fromAccount = "") {
  const today = new Date().toISOString().slice(0, 10);
  const normAcct = normalizeEmail(fromAccount);
  return getSentHistory().filter((entry) => {
    if (!String(entry.sentAt || "").startsWith(today)) return false;
    if (!normAcct) return true;
    return normalizeEmail(entry.fromAccount) === normAcct;
  }).length;
}

export function hasAlreadySent(email, slug) {
  const normEmail = normalizeEmail(email);
  const normSlug = String(slug || "").trim().toLowerCase();
  return getSentHistory().some((entry) => {
    const emailMatch = normEmail && normalizeEmail(entry.email) === normEmail;
    const slugMatch = normSlug && String(entry.slug || "").trim().toLowerCase() === normSlug;
    return emailMatch || slugMatch;
  });
}

export function recordSent(entry) {
  const fromAccount = entry.fromAccount ? assertAllowedAdmitOsInbox(entry.fromAccount) : "";
  const history = getSentHistory();
  history.unshift({
    email: normalizeEmail(entry.email),
    slug: String(entry.slug || "").trim().toLowerCase(),
    name: String(entry.name || ""),
    subject: String(entry.subject || ""),
    fromAccount,
    sentAt: new Date().toISOString(),
  });
  atomicWriteJson(SENT_HISTORY_FILE, { updatedAt: new Date().toISOString(), sent: history });
}

function checkDirWritable(dirPath) {
  try {
    fs.mkdirSync(dirPath, { recursive: true });
    const probe = path.join(dirPath, `.write-probe-${process.pid}.tmp`);
    fs.writeFileSync(probe, "ok", "utf8");
    fs.unlinkSync(probe);
    return true;
  } catch (err) {
    console.error(`[admitos-core] Directory not writable (${dirPath}):`, err?.code || err?.message);
    return false;
  }
}

export function runPreflightChecks() {
  const checks = [];
  const cfg = loadConfig();

  const nodeMajor = Number(process.versions.node.split(".")[0]);
  checks.push({
    id: "node_version",
    label: "Node.js Runtime (>= 18)",
    status: nodeMajor >= 18 ? "pass" : "fail",
    detail: `v${process.versions.node}`,
  });

  const dataWritable = checkDirWritable(DATA_DIR);
  checks.push({
    id: "data_writable",
    label: "Marketing Data Directory Writable",
    status: dataWritable ? "pass" : "fail",
    detail: DATA_DIR,
  });

  const docsWritable = checkDirWritable(DOCS_DIR);
  checks.push({
    id: "docs_writable",
    label: "GitHub Pages Docs Directory Writable",
    status: docsWritable ? "pass" : "fail",
    detail: DOCS_DIR,
  });

  const hasDedicatedInbox = Boolean(cfg.outreachAccount && String(process.env.GMAIL_APP_PASSWORD_ADMITOS || "").trim());
  checks.push({
    id: "isolated_outbox",
    label: "Isolated AdmitOS Outbox (Draft-Safe Default)",
    status: hasDedicatedInbox ? "pass" : "warn",
    detail: hasDedicatedInbox
      ? `Isolated SMTP ready (${cfg.outreachAccount})`
      : "No dedicated AdmitOS inbox configured (running safe draft-queue mode; never touches other brand or personal inboxes)",
  });

  const sentToday = getSentTodayCount(cfg.outreachAccount);
  const quotaRemaining = Math.max(0, cfg.maxDailySends - sentToday);
  checks.push({
    id: "daily_quota",
    label: "Daily Send Quota",
    status: quotaRemaining > 0 ? "pass" : "warn",
    detail: `${sentToday}/${cfg.maxDailySends} sent today`,
  });

  const hasHardFail = checks.some((c) => c.status === "fail");
  const liveEmailReady = !hasHardFail && hasDedicatedInbox && quotaRemaining > 0;

  return {
    ok: !hasHardFail,
    liveEmailReady,
    sentToday,
    maxDailySends: cfg.maxDailySends,
    suppressedCount: getSuppressionList().length,
    checks,
  };
}
