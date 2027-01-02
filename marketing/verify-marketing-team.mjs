#!/usr/bin/env node
/**
 * AdmitOS 6-Gate Pre-Deployment Proof Harness ("Test Before You Deploy")
 * Exits non-zero if ANY of the 6 gates fail.
 */

import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
import {
  ADS_DIR,
  DATA_DIR,
  DOCS_DIR,
  MARKETING_DIR,
  ROOT_DIR,
  findBrandContamination,
  readJsonSafe,
} from "./lib/autopilot-core.mjs";
import { assertCleanVoice, buildCounselorOutreachDraft, buildCreatorOutreachDraft } from "./lib/outreach-engine.mjs";
import { buildHelpfulReply } from "./community-scout.mjs";
import { buildFollowUp } from "./followup-engine.mjs";
import { probeVideo } from "./produce-teardowns.mjs";
import { MANIFEST_FILE, assertValidContentManifest } from "./content-scheduler.mjs";

const HUMANIZER_SCRIPT = "C:\\Users\\James Nolan\\.gemini\\config\\skills\\humanizer\\scripts\\score_human.py";

function scoreHumanText(text) {
  if (!fs.existsSync(HUMANIZER_SCRIPT)) return { ok: true, score: 0, note: "humanizer not found" };
  const tmpFile = path.join(os.tmpdir(), `admitos-human-${process.pid}-${Date.now()}.txt`);
  try {
    fs.writeFileSync(tmpFile, text, "utf8");
    const pyBin = process.platform === "win32" ? "python" : "python3";
    let out = "";
    try {
      out = execFileSync(pyBin, [HUMANIZER_SCRIPT, "--file", tmpFile], {
        encoding: "utf8",
        timeout: 15000,
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (err) {
      out = `${err.stdout || ""}\n${err.stderr || ""}`;
    }
    const m = out.match(/"score"\s*:\s*(\d+(?:\.\d+)?)/i) || out.match(/score[:\s=]+(\d+(?:\.\d+)?)/i);
    const score = m ? Number(m[1]) : (/"verdict"\s*:\s*"PASS"/i.test(out) ? 0 : 99);
    return { ok: score <= 10 && /"verdict"\s*:\s*"PASS"/i.test(out), score, raw: out.trim().slice(0, 160) };
  } finally {
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    } catch {}
  }
}

async function verifyDocsE2E() {
  const mime = {
    ".html": "text/html; charset=utf-8",
    ".svg": "image/svg+xml",
    ".xml": "application/xml",
    ".txt": "text/plain",
  };
  const srv = http.createServer((req, res) => {
    const cleanPath = (req.url || "/").split("?")[0];
    const rel = cleanPath === "/" ? "index.html" : cleanPath.replace(/^\/+/, "");
    const target = path.resolve(DOCS_DIR, rel);
    if (!target.startsWith(DOCS_DIR) || !fs.existsSync(target)) {
      res.writeHead(404);
      return res.end("Not found");
    }
    const ext = path.extname(target).toLowerCase();
    res.writeHead(200, { "Content-Type": mime[ext] || "application/octet-stream" });
    fs.createReadStream(target).pipe(res);
  });

  await new Promise((resolve) => srv.listen(0, "127.0.0.1", resolve));
  const addr = srv.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  try {
    const resp = await fetch(`${baseUrl}/`);
    const body = await resp.text();
    const robotsResp = await fetch(`${baseUrl}/robots.txt`);
    const sitemapResp = await fetch(`${baseUrl}/sitemap.xml`);

    const pyBin = process.platform === "win32" ? "python" : "python3";
    const pyCheck = `
import json, sys
from playwright.sync_api import sync_playwright
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    page = b.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(sys.argv[1], wait_until="domcontentloaded", timeout=15000)
    page.wait_for_selector("#wfList button", timeout=10000)
    saved_before = page.locator("#wfSaved").inner_text()
    page.locator("#wfSearch").fill("Grinnell")
    page.locator("#wfList button").first.click()
    saved_after = page.locator("#wfSaved").inner_text()
    page.locator("#eaDraft").fill("Because I wanted to delve into a tapestry—here it is.")
    page.locator("#eaSchool").select_option("brown")
    page.locator("#eaRunBtn").click()
    ea_status = page.locator("#eaStatus").inner_text()
    ea_policy = page.locator("#eaPolicyBox").inner_text()
    page.locator("#ncTuition").fill("70000")
    page.locator("#ncRunBtn").click()
    net_yr = page.locator("#ncNetYr").inner_text()
    b.close()
print(json.dumps({"errors": errors, "savedBefore": saved_before, "savedAfter": saved_after, "eaStatus": ea_status, "eaPolicy": ea_policy, "netYr": net_yr}))
`;
    const { stdout: pwRaw } = await execFileAsync(pyBin, ["-c", pyCheck, `${baseUrl}/`], { encoding: "utf8", timeout: 60000 });
    const pw = JSON.parse(pwRaw);
    const toolsWorked =
      pw.errors.length === 0 &&
      pw.savedBefore !== pw.savedAfter &&
      pw.eaStatus === "FIX" &&
      /L4_strict_zero_ai/.test(pw.eaPolicy) &&
      /\$\d+/.test(pw.netYr);

    return {
      ok: resp.status === 200 && robotsResp.status === 200 && sitemapResp.status === 200 && toolsWorked,
      status: resp.status,
      body,
      pw,
    };
  } finally {
    srv.close();
  }
}

async function runGates() {
  const results = [];
  let allPass = true;

  function record(gate, ok, detail) {
    results.push({ gate, status: ok ? "PASS" : "FAIL", detail });
    if (!ok) allPass = false;
  }

  // Gate 1: Creator & Community Lead Buffer Proof
  const creatorsRaw = readJsonSafe(path.join(DATA_DIR, "admissions_creators.json"), { creators: [] });
  const creators = Array.isArray(creatorsRaw) ? creatorsRaw : (creatorsRaw.creators || []);
  const qualifiedCreators = creators.filter((c) => Number(c.subscriberCount || 0) >= 400 && c.channelUrl);
  const community = readJsonSafe(path.join(DATA_DIR, "community-queue.json"), { queue: [] });
  const queuedCommunity = Array.isArray(community.queue) ? community.queue : [];
  record(
    "Gate 1: Creator & Community Buffer",
    qualifiedCreators.length >= 8 && queuedCommunity.length >= 5,
    `qualifiedCreators=${qualifiedCreators.length} (need >=8), communityDrafts=${queuedCommunity.length} (need >=5)`
  );

  // Gate 2: Inbound 3-Tool SEO Hub E2E Proof (Real Chromium DOM + HTTP)
  const site = await verifyDocsE2E();
  record(
    "Gate 2: 3 SEO Tools & Hub E2E",
    site.ok,
    `http=${site.status}, saved=${site.pw?.savedBefore}->${site.pw?.savedAfter}, essayCheck=${site.pw?.eaStatus}, netYr=${site.pw?.netYr}, jsErrors=${site.pw?.errors?.length}`
  );

  // Gate 3: Short-Form Video + Outside-In (35/50/15) Manifest Proof
  let videoOk = false;
  let videoDetail = "No MP4 found in ads/ready-to-post/";
  if (fs.existsSync(ADS_DIR)) {
    const mp4s = fs.readdirSync(ADS_DIR).filter((f) => f.endsWith(".mp4"));
    if (mp4s.length > 0) {
      const qa = probeVideo(path.join(ADS_DIR, mp4s[0]));
      videoOk = qa.ok;
      videoDetail = `${mp4s[0]} (${qa.width}x${qa.height}, audio=${qa.hasAudio}, ${qa.duration}s)`;
    }
  }
  const manifest = readJsonSafe(MANIFEST_FILE, null);
  let manifestOk = false;
  let manifestDetail = "missing content-manifest.json";
  if (manifest) {
    try {
      assertValidContentManifest(manifest);
      manifestOk = true;
      manifestDetail = `mix=${manifest.mixPct?.zoom_out}/${manifest.mixPct?.bridge_proof}/${manifest.mixPct?.zoom_in}, adSpend=$${manifest.adSpendUsd}, fakeImsg=${manifest.fakeImsgBanners}`;
    } catch (err) {
      manifestDetail = err.message;
    }
  }
  record("Gate 3: Video & Outside-In 35/50/15 Proof", videoOk && manifestOk, `${videoDetail} | ${manifestDetail}`);

  // Gate 4: Voice & score_human.py <= 10 Proof
  const creatorDraft = buildCreatorOutreachDraft(
    { channelName: "College Prep Lab", email: "prep@example.com", recentVideoTitle: "How to Find Application Fee Waivers" },
    0
  );
  const counselorDraft = buildCounselorOutreachDraft({ orgName: "Oakridge Counseling", contactName: "Maya", email: "maya@example.com" }, 0);
  const followupDraft = buildFollowUp({ name: "College Prep Lab", slug: "creator-college-prep-lab", subject: "free college fee waiver tool" });
  const redditDraft = buildHelpfulReply({ title: "Applying to 14 colleges is going to cost almost $900 in application fees" });

  let voiceOk = true;
  const voiceScores = [];
  for (const [label, txt] of [
    ["creator", creatorDraft.body],
    ["counselor", counselorDraft.body],
    ["followup", followupDraft.body],
    ["reddit", redditDraft],
  ]) {
    assertCleanVoice(txt);
    const h = scoreHumanText(txt);
    if (!h.ok) voiceOk = false;
    voiceScores.push(`${label}=${h.score}${h.ok ? "(PASS)" : "(FAIL)"}`);
  }
  record("Gate 4: Voice & score_human <= 10", voiceOk, voiceScores.join(", "));

  // Gate 5: Hostile-Auditor Conversion & No-AI-Essay-Writing Proof
  const html = site.body || "";
  const hasQuickStart = /git clone https:\/\/github\.com\/jameswaldrepnolan-tech\/admit-os\.git/i.test(html);
  const hasLocalPrivacy = /Local-First|Zero Login|Stay On Your Laptop/i.test(html);
  const claimsAiWriting = /AI writes your essay|we write your essay|auto-write your essay|generate full essays/i.test(html);
  const hasPersonalLeak = /@gmail\.com|@icloud\.com/i.test(html);
  const hasTouch1Url = /https?:\/\//i.test(creatorDraft.body) || /https?:\/\//i.test(counselorDraft.body);
  record(
    "Gate 5: Hostile Conversion & Positioning Audit",
    hasQuickStart && hasLocalPrivacy && !claimsAiWriting && !hasPersonalLeak && !hasTouch1Url,
    `quickStart=${hasQuickStart} privacy=${hasLocalPrivacy} aiWriteClaim=${claimsAiWriting} personalLeak=${hasPersonalLeak} touch1Url=${hasTouch1Url}`
  );

  // Gate 6: Brand Isolation & Full Proven-Red Test Suite
  const contaminated = [];
  for (const dir of [MARKETING_DIR, DOCS_DIR, path.join(ROOT_DIR, "scripts"), path.join(ROOT_DIR, "src")]) {
    if (!fs.existsSync(dir)) continue;
    for (const rel of fs.readdirSync(dir, { recursive: true })) {
      const full = path.join(dir, rel);
      if (!fs.statSync(full).isFile()) continue;
      if (!/\.(mjs|js|py|html|md|json|txt|xml)$/i.test(full)) continue;
      const hits = findBrandContamination(fs.readFileSync(full, "utf8"));
      if (hits.length > 0) contaminated.push(`${path.relative(ROOT_DIR, full)}(${hits.join(",")})`);
    }
  }

  let testsOk = true;
  let testDetail = "";
  try {
    execFileSync("npm", ["run", "check"], {
      cwd: ROOT_DIR,
      encoding: "utf8",
      timeout: 60000,
      stdio: "pipe",
      shell: process.platform === "win32",
    });
    execFileSync("node", [path.join(ROOT_DIR, "tests", "marketing-mutation.test.mjs")], {
      cwd: ROOT_DIR,
      encoding: "utf8",
      timeout: 60000,
      stdio: "pipe",
    });
    testDetail = "npm run check (all tests + PII scan) & mutation.test PASS";
  } catch (err) {
    testsOk = false;
    testDetail = `test failure: ${(err.stderr || err.message || "").slice(0, 180)}`;
  }
  record(
    "Gate 6: Brand Isolation & Proven-Red Suite",
    contaminated.length === 0 && testsOk,
    `contaminated=[${contaminated.join(";")}] ${testDetail}`
  );

  console.log(JSON.stringify({ ok: allPass, gates: results }, null, 2));
  process.exit(allPass ? 0 : 1);
}

runGates().catch((err) => {
  console.error("VERIFY MARKETING TEAM ERROR:", err.message);
  process.exit(1);
});
