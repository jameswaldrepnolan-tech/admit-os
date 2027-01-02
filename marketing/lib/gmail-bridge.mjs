import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import {
  DATA_DIR,
  HOT_LEADS_FILE,
  assertAllowedAdmitOsInbox,
  atomicWriteJson,
  readJsonSafe,
  addSuppression,
  normalizeEmail,
} from "./autopilot-core.mjs";

/**
 * Strictly isolated email bridge for AdmitOS.
 * Only sends when ADMITOS_GMAIL_ACCOUNT + GMAIL_APP_PASSWORD_ADMITOS are configured
 * and explicitly passes assertAllowedAdmitOsInbox() (never touches other brands or personal inboxes).
 */

export function resolveAdmitOsInbox(override = "") {
  const candidate = normalizeEmail(override || process.env.ADMITOS_GMAIL_ACCOUNT || "");
  if (!candidate) return "";
  return assertAllowedAdmitOsInbox(candidate);
}

export function getAdmitOsAppPassword() {
  return String(process.env.GMAIL_APP_PASSWORD_ADMITOS || "").replace(/\s+/g, "").trim();
}

export function isEmailSendReady(accountOverride = "") {
  const acct = resolveAdmitOsInbox(accountOverride);
  const pass = getAdmitOsAppPassword();
  return Boolean(acct && pass);
}

export function isBounceOrDaemonMessage(senderEmail, subject = "", snippet = "") {
  const from = String(senderEmail || "").toLowerCase();
  const text = `${String(subject || "")} ${String(snippet || "")}`;
  return (
    /(mailer-daemon|postmaster|mail-delivery|bounce)/i.test(from) ||
    /(delivery status notification|undeliverable|address not found|mail delivery subsystem|message not delivered|recipient address rejected)/i.test(text)
  );
}

export function extractBouncedEmail(text = "") {
  const s = String(text || "");
  const patterns = [
    /wasn't delivered to\s+([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,10})/i,
    /delivering your message to\s+([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,10})/i,
    /could not be delivered to\s+([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,10})/i,
    /failed to deliver to\s+([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,10})/i,
  ];
  for (const rx of patterns) {
    const m = s.match(rx);
    if (m && m[1]) return m[1].toLowerCase().trim();
  }
  return "";
}

function runPythonSmtp(mode, args) {
  const pyBin = process.platform === "win32" ? "python" : "python3";
  const script = `
import argparse, email, imaplib, json, os, smtplib, sys
from email.message import EmailMessage

p = argparse.ArgumentParser()
p.add_argument("mode")
p.add_argument("--account", required=True)
p.add_argument("--to", default="")
p.add_argument("--subject", default="")
p.add_argument("--body-file", default="")
p.add_argument("--max", type=int, default=20)
a = p.parse_args()
pw = os.environ.get("GMAIL_APP_PASSWORD_ADMITOS", "").strip()
if not pw:
    raise SystemExit("Missing GMAIL_APP_PASSWORD_ADMITOS")

if a.mode == "send":
    msg = EmailMessage()
    msg["From"] = a.account
    msg["To"] = a.to
    msg["Subject"] = a.subject
    with open(a.body_file, "r", encoding="utf-8") as fh:
        msg.set_content(fh.read())
    with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=25) as srv:
        srv.login(a.account, pw)
        srv.send_message(msg)
    print(json.dumps({"ok": True, "to": a.to}))
elif a.mode == "scan":
    out = []
    with imaplib.IMAP4_SSL("imap.gmail.com", 993, timeout=25) as imap:
        imap.login(a.account, pw)
        imap.select("INBOX")
        _, data = imap.search(None, "ALL")
        ids = (data[0] or b"").split()[-a.max:]
        for mid in reversed(ids):
            _, fetched = imap.fetch(mid, "(RFC822)")
            raw_bytes = fetched[0][1] if fetched and fetched[0] else b""
            parsed = email.message_from_bytes(raw_bytes)
            snippet = ""
            if parsed.is_multipart():
                for part in parsed.walk():
                    if part.get_content_type() == "text/plain":
                        snippet = (part.get_payload(decode=True) or b"").decode("utf-8", "replace")[:260]
                        break
            else:
                snippet = (parsed.get_payload(decode=True) or b"").decode("utf-8", "replace")[:260]
            out.append({
                "id": parsed.get("Message-ID") or mid.decode(),
                "from": parsed.get("From", ""),
                "subject": parsed.get("Subject", ""),
                "snippet": snippet,
            })
    print(json.dumps(out))
`;
  return execFileSync(pyBin, ["-c", script, mode, ...args], {
    encoding: "utf8",
    timeout: 35000,
    env: process.env,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

export function sendAdmitOsEmail({ to, subject, body, account = "" }) {
  if (!to) throw new Error("Recipient email is required.");
  const acct = resolveAdmitOsInbox(account);
  const pw = getAdmitOsAppPassword();
  if (!acct || !pw) {
    throw new Error("Refusing live email send: dedicated ADMITOS_GMAIL_ACCOUNT and GMAIL_APP_PASSWORD_ADMITOS are not set.");
  }

  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpFile = path.join(DATA_DIR, `.admitos-mail-${process.pid}-${Date.now()}.txt`);
  try {
    fs.writeFileSync(tmpFile, String(body || ""), "utf8");
    const output = runPythonSmtp("send", [
      "--account", acct,
      "--to", String(to).trim(),
      "--subject", String(subject || "").trim(),
      "--body-file", tmpFile,
    ]);
    return { ok: true, account: acct, transport: "smtp", output: output.trim() };
  } finally {
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    } catch (err) {
      if (err && err.code !== "ENOENT") {
        console.warn("[admitos-gmail] Failed to clean up temp file:", err.message);
      }
    }
  }
}

export function scanRepliesForOptOutsAndLeads(messagesOverride = null) {
  const hotLeads = readJsonSafe(HOT_LEADS_FILE, []);
  const existingLeadIds = new Set(hotLeads.map((l) => l.id));
  let optOutsAdded = 0;
  let hotLeadsFound = 0;
  const errors = [];

  let messages = Array.isArray(messagesOverride) ? messagesOverride : [];
  const acct = resolveAdmitOsInbox();

  if (!messagesOverride) {
    if (!isEmailSendReady(acct)) {
      return {
        ok: true,
        mode: "SKIPPED_NO_DEDICATED_INBOX",
        scannedAccounts: [],
        errors: [],
        optOutsAdded: 0,
        hotLeadsFound: 0,
      };
    }
    try {
      const raw = runPythonSmtp("scan", ["--account", acct, "--max", "20"]);
      messages = JSON.parse(raw || "[]");
    } catch (err) {
      errors.push(`${acct}: ${err.message}`);
      return { ok: false, scannedAccounts: [], errors, optOutsAdded: 0, hotLeadsFound: 0 };
    }
  }

  for (const msg of messages) {
    const fromRaw = String(msg.from || msg.sender || "");
    const emailMatch = fromRaw.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,10}/);
    const senderEmail = emailMatch ? emailMatch[0].toLowerCase() : "";
    const snippet = String(msg.snippet || msg.body || "").toLowerCase();
    const subject = String(msg.subject || "");
    if (!senderEmail) continue;

    if (isBounceOrDaemonMessage(senderEmail, subject, snippet)) {
      const bounced = extractBouncedEmail(`${subject}\n${msg.snippet || ""}\n${msg.body || ""}`);
      if (bounced && addSuppression(bounced, "hard_bounce")) optOutsAdded++;
      continue;
    }

    if (acct && senderEmail === acct) continue;
    if (/(noreply|no-reply|google\.com)/i.test(senderEmail)) continue;

    if (/\b(stop|unsubscribe|remove me|remove|opt out|no thanks)\b/i.test(snippet)) {
      if (addSuppression(senderEmail, "reply_opt_out")) optOutsAdded++;
      continue;
    }

    if (/\b(interested|yes|send|link|sure|love to|check it out|share|helpful|students)\b/i.test(snippet)) {
      const msgId = msg.id || `${senderEmail}-${subject}`;
      if (!existingLeadIds.has(msgId)) {
        hotLeads.unshift({
          id: msgId,
          inbox: acct || "isolated-admitos",
          email: senderEmail,
          subject,
          snippet: String(msg.snippet || "").slice(0, 200),
          detectedAt: new Date().toISOString(),
        });
        existingLeadIds.add(msgId);
        hotLeadsFound++;
      }
    }
  }

  if (hotLeadsFound > 0) {
    atomicWriteJson(HOT_LEADS_FILE, hotLeads.slice(0, 50));
  }

  return {
    ok: errors.length === 0,
    scannedAccounts: acct ? [acct] : ["offline-mock"],
    errors,
    optOutsAdded,
    hotLeadsFound,
  };
}
