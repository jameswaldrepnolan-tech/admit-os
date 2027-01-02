#!/usr/bin/env node
/**
 * AdmitOS Agent 1: Public Inbound SEO Tools & GitHub Pages Publisher ($0/mo HTTPS)
 * Reads verified data directly from src/core/waiver-hunter.mjs and src/core/essay-audit.mjs
 * (single source of truth, zero duplication) and builds docs/ for GitHub Pages.
 */

import fs from "node:fs";
import path from "node:path";
import {
  ROOT_DIR,
  DOCS_DIR,
  DEFAULT_PUBLIC_BASE_URL,
  assertBrandIsolation,
} from "./lib/autopilot-core.mjs";
import { KNOWN_ZERO_FEE_SCHOOLS } from "../src/core/waiver-hunter.mjs";
import { KNOWN_AI_POLICIES } from "../src/core/essay-audit.mjs";

const REPO_URL = "https://github.com/jameswaldrepnolan-tech/admit-os";

function titleCaseSchool(name) {
  const minor = new Set(["of", "the", "and", "at", "in", "for"]);
  return String(name || "")
    .split(" ")
    .map((w, idx) => {
      if (idx > 0 && minor.has(w)) return w;
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(" ");
}

function buildZeroFeeList() {
  const seen = new Set();
  const list = [];
  for (const [rawName, info] of KNOWN_ZERO_FEE_SCHOOLS.entries()) {
    const clean = titleCaseSchool(rawName);
    if (clean === "Wooster" || clean === "The University of the South") continue;
    if (seen.has(clean)) continue;
    seen.add(clean);
    list.push({ name: clean, note: info.note });
  }
  return list.sort((a, b) => a.name.localeCompare(b.name));
}

export function buildPublicSiteHtml(baseUrl = DEFAULT_PUBLIC_BASE_URL) {
  const zeroFeeSchools = buildZeroFeeList();
  const aiPolicyEntries = Object.entries(KNOWN_AI_POLICIES);
  const cleanBase = String(baseUrl || DEFAULT_PUBLIC_BASE_URL).replace(/\/+$/, "");

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>AdmitOS | Free $0-Fee College Finder, Essay Policy Checker &amp; Net Cost Calculator</title>
  <meta name="description" content="Free, zero-login college admissions tools: 45+ verified $0 application fee schools, official .edu AI policy &amp; essay limit checker, and true 4-year net cost estimator." />
  <meta property="og:title" content="AdmitOS | Free College Admissions Tools (Zero Login, Local-First)" />
  <meta property="og:description" content="Find verified $0-fee colleges, check your essay limits and .edu AI rules without rewriting your prose, and calculate true 4-year net cost." />
  <meta property="og:type" content="website" />
  <meta property="og:url" content="${cleanBase}/" />
  <link rel="icon" type="image/svg+xml" href="./assets/logo.svg" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500;600&display=swap" rel="stylesheet" />
  <style>
    :root {
      --bg: #f8f5ee;
      --surface: #ffffff;
      --surface-alt: #f1ece1;
      --ink: #18222d;
      --muted: #525e6a;
      --border: #dfd7c8;
      --accent: #c85a32;
      --accent-hover: #ad4925;
      --good: #2d6a4f;
      --good-bg: #eef7f2;
      --good-line: #b7dcc9;
      --warn: #9a5b13;
      --warn-bg: #fef7ea;
      --bad: #b91c1c;
      --bad-bg: #fef2f2;
      --radius: 14px;
    }
    * { box-sizing: border-box; }
    html { scroll-behavior: smooth; }
    body {
      margin: 0;
      font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: var(--bg);
      color: var(--ink);
      line-height: 1.55;
      -webkit-font-smoothing: antialiased;
    }
    .wrap { max-width: 1020px; margin: 0 auto; padding: 24px 20px 72px; }
    nav {
      display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px;
      padding-bottom: 18px; border-bottom: 1px solid var(--border);
    }
    .brand { display: flex; align-items: center; gap: 10px; text-decoration: none; color: var(--ink); }
    .brand img { width: 34px; height: 34px; border-radius: 9px; }
    .brand-name { font-weight: 800; font-size: 18px; letter-spacing: -0.025em; }
    .nav-links { display: flex; gap: 8px; flex-wrap: wrap; }
    .nav-link {
      font-size: 13px; font-weight: 600; color: var(--ink); text-decoration: none;
      padding: 7px 12px; border: 1px solid var(--border); border-radius: 9px; background: var(--surface);
      transition: border-color .15s ease;
    }
    .nav-link:hover { border-color: var(--ink); }
    .hero {
      margin-top: 24px; background: var(--ink); color: #f8f5ee;
      border-radius: 20px; padding: 40px 34px;
      border: 1px solid rgba(255,255,255,0.08);
    }
    .eyebrow {
      display: inline-block; font-family: "JetBrains Mono", monospace; font-size: 11px;
      font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase;
      color: #81b29a; margin-bottom: 12px;
    }
    h1 {
      font-size: clamp(28px, 4.2vw, 44px); line-height: 1.1; font-weight: 800;
      letter-spacing: -0.03em; margin: 0 0 14px; max-width: 760px;
    }
    .hero p { color: #d5dde5; font-size: 16.5px; max-width: 650px; margin: 0 0 24px; }
    .cta-row { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
    .btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 8px;
      padding: 12px 20px; border-radius: 10px; font: inherit; font-weight: 700; font-size: 14px;
      text-decoration: none; cursor: pointer; border: 1px solid transparent; transition: background .15s ease;
    }
    .btn-primary { background: var(--accent); color: #ffffff; }
    .btn-primary:hover { background: var(--accent-hover); }
    .btn-secondary { background: rgba(255,255,255,0.08); color: #f8f5ee; border-color: rgba(255,255,255,0.2); }
    .btn-secondary:hover { background: rgba(255,255,255,0.14); }
    .btn-outline { background: var(--surface); color: var(--ink); border-color: var(--border); }
    .btn-outline:hover { border-color: var(--ink); }
    .trust-strip {
      display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin-top: 18px;
    }
    @media (max-width: 760px) { .trust-strip { grid-template-columns: 1fr; } }
    .trust-card {
      background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 18px;
    }
    .trust-card strong { display: block; font-size: 14.5px; margin-bottom: 4px; letter-spacing: -0.01em; }
    .trust-card span { font-size: 13.5px; color: var(--muted); }
    .tool-section {
      margin-top: 26px; background: var(--surface); border: 1px solid var(--border);
      border-radius: 18px; padding: 26px;
    }
    .tool-head { display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 12px; margin-bottom: 16px; }
    .tool-head h2 { margin: 0 0 4px; font-size: 22px; letter-spacing: -0.025em; }
    .tool-head p { margin: 0; font-size: 14px; color: var(--muted); max-width: 660px; }
    .pill-tag {
      font-family: "JetBrains Mono", monospace; font-size: 11px; font-weight: 600;
      padding: 4px 10px; border-radius: 999px; background: var(--good-bg); color: var(--good);
      border: 1px solid var(--good-line); white-space: nowrap;
    }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }
    @media (max-width: 780px) { .grid-2 { grid-template-columns: 1fr; } }
    label {
      display: block; font-size: 11.5px; font-weight: 700; text-transform: uppercase;
      letter-spacing: 0.05em; color: var(--muted); margin: 10px 0 5px;
    }
    input, textarea, select {
      width: 100%; padding: 10px 12px; border: 1px solid var(--border); border-radius: 9px;
      font: inherit; font-size: 14px; background: var(--surface); color: var(--ink);
    }
    textarea { min-height: 118px; resize: vertical; }
    .out-panel {
      background: var(--bg); border: 1px solid var(--border); border-radius: 12px; padding: 16px;
    }
    .kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 12px; }
    .kpi {
      background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 11px; text-align: center;
    }
    .kpi-label { font-size: 11px; font-weight: 700; text-transform: uppercase; color: var(--muted); }
    .kpi-val {
      font-family: "JetBrains Mono", monospace; font-size: 20px; font-weight: 600;
      font-variant-numeric: tabular-nums; margin-top: 2px;
    }
    .school-list {
      max-height: 250px; overflow-y: auto; border: 1px solid var(--border); border-radius: 10px;
      background: var(--surface); margin-top: 10px;
    }
    .school-row {
      display: flex; justify-content: space-between; align-items: center; gap: 10px;
      padding: 9px 12px; border-bottom: 1px solid var(--border); font-size: 13.5px;
    }
    .school-row:last-child { border-bottom: 0; }
    .school-row button {
      padding: 4px 10px; border-radius: 7px; border: 1px solid var(--border);
      background: var(--bg); font: inherit; font-size: 12px; font-weight: 600; cursor: pointer;
    }
    .school-row button.picked { background: var(--good-bg); border-color: var(--good-line); color: var(--good); }
    .issue-list { margin: 8px 0 0; padding: 0; list-style: none; display: grid; gap: 7px; }
    .issue-item {
      padding: 8px 11px; border-radius: 8px; font-size: 13px; border: 1px solid var(--border); background: var(--surface);
    }
    .issue-err { background: var(--bad-bg); border-color: #fecaca; color: var(--bad); }
    .issue-warn { background: var(--warn-bg); border-color: #fde68a; color: var(--warn); }
    .issue-ok { background: var(--good-bg); border-color: var(--good-line); color: var(--good); }
    .policy-box {
      margin-top: 10px; padding: 11px 13px; border-radius: 9px;
      background: var(--surface); border: 1px solid var(--border); font-size: 13px;
    }
    .code-box {
      margin-top: 12px; padding: 14px 16px; border-radius: 10px; background: #141c25; color: #f8f5ee;
      font-family: "JetBrains Mono", monospace; font-size: 12.5px; overflow-x: auto;
      display: flex; justify-content: space-between; align-items: center; gap: 12px;
    }
    .quickstart {
      margin-top: 28px; background: var(--surface-alt); border: 1px solid var(--border);
      border-radius: 18px; padding: 26px;
    }
    .tool-footer {
      margin-top: 14px; padding: 11px 14px; border-radius: 10px;
      background: var(--good-bg); border: 1px solid var(--good-line);
      display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;
      font-size: 13px; color: var(--good);
    }
    .tool-footer a { color: var(--good); font-weight: 700; text-decoration: none; }
    footer { margin-top: 34px; text-align: center; font-size: 13px; color: var(--muted); }
    footer a { color: var(--ink); font-weight: 600; }
  </style>
</head>
<body>
  <div class="wrap">
    <nav>
      <a class="brand" href="./">
        <img src="./assets/logo.svg" alt="AdmitOS logo" />
        <span class="brand-name">AdmitOS</span>
      </a>
      <div class="nav-links">
        <a class="nav-link" href="#waivers">$0 Fee Finder</a>
        <a class="nav-link" href="#essay-check">Essay Policy Check</a>
        <a class="nav-link" href="#cost-calc">Net Cost Calculator</a>
        <a class="nav-link" href="#quickstart">Run Locally (Free)</a>
      </div>
    </nav>

    <section class="hero">
      <div class="eyebrow">Open-Source · Zero Login · 100% Local Privacy</div>
      <h1>Stop guessing college application fees, essay rules, and true net cost.</h1>
      <p>
        AdmitOS gives high school applicants three instant planning tools right here in the browser, plus a free local college tracker powered by U.S. Department of Education Scorecard data. Zero accounts, zero data sold, and zero AI-written essays.
      </p>
      <div class="cta-row">
        <a class="btn btn-primary" href="#waivers">Check $0-Fee Colleges Now</a>
        <a class="btn btn-secondary" href="#quickstart">Get the Full Local App (Free)</a>
      </div>
    </section>

    <section class="trust-strip">
      <div class="trust-card">
        <strong>45+ Verified $0-Fee Colleges</strong>
        <span>Save $300 to $700+ in application fees before submitting a single form.</span>
      </div>
      <div class="trust-card">
        <strong>Strict Human-Essay Integrity</strong>
        <span>Diagnoses word limits, banned em-dashes, AI clichés, and official .edu AI rules without writing your essay.</span>
      </div>
      <div class="trust-card">
        <strong>Your Files Stay On Your Laptop</strong>
        <span>Open-source Node app stores notes and school lists locally in private JSON, never on an external server.</span>
      </div>
    </section>

    <!-- TOOL 1: $0 APPLICATION FEE WAIVER FINDER -->
    <section class="tool-section" id="waivers">
      <div class="tool-head">
        <div>
          <h2>1. Application Fee Waiver &amp; $0-Fee School Finder</h2>
          <p>Search ${zeroFeeSchools.length} verified U.S. colleges with official $0 undergraduate application fees, select schools for your list, and generate a polite admissions waiver request for schools that still charge.</p>
        </div>
        <span class="pill-tag">Tier-1 Verified · $0 Login</span>
      </div>
      <div class="grid-2">
        <div>
          <label for="wfSearch">Filter Verified $0-Fee Schools (${zeroFeeSchools.length} Listed)</label>
          <input id="wfSearch" type="text" placeholder="Search (e.g., Tulane, Colby, Case Western, Rhodes...)" />
          <div id="wfList" class="school-list"></div>
          <label for="wfPaidSchool" style="margin-top:14px;">Need a waiver for a school that charges a fee?</label>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <input id="wfPaidSchool" type="text" value="Vanderbilt University" placeholder="Target college name" />
            <input id="wfGradYear" type="number" value="2027" placeholder="Grad year" />
          </div>
        </div>
        <div class="out-panel">
          <div class="kpis">
            <div class="kpi"><div class="kpi-label">$0 Schools Picked</div><div class="kpi-val" id="wfCount">0</div></div>
            <div class="kpi"><div class="kpi-label">Fees Saved</div><div class="kpi-val" style="color:var(--good);" id="wfSaved">$0</div></div>
            <div class="kpi"><div class="kpi-label">Verified List</div><div class="kpi-val">${zeroFeeSchools.length}</div></div>
          </div>
          <label for="wfEmailOut">Ready-to-Send Waiver Inquiry (Zero Fluff)</label>
          <textarea id="wfEmailOut" readonly style="min-height:175px;font-size:13px;"></textarea>
          <button type="button" class="btn btn-outline" id="wfCopyBtn" style="margin-top:8px;width:100%;">Copy Waiver Email</button>
        </div>
      </div>
      <div class="tool-footer">
        <span>Want AdmitOS to sort all your deadlines and generate .edu waiver searches automatically?</span>
        <a href="#quickstart">Run npm run hunt-waivers locally &rarr;</a>
      </div>
    </section>

    <!-- TOOL 2: ESSAY LIMIT, AI-TELL & POLICY CHECKER -->
    <section class="tool-section" id="essay-check">
      <div class="tool-head">
        <div>
          <h2>2. Essay Limit, AI-Tell &amp; .edu Policy Checker</h2>
          <p>Checks exact word/character limits, catches em-dashes and cliché patterns that make authentic student writing sound robotic, and flags strict university AI policies. Diagnostic only: never writes or rewrites your essay.</p>
        </div>
        <span class="pill-tag">Zero-Rewrite Diagnostic</span>
      </div>
      <div class="grid-2">
        <div>
          <label for="eaDraft">Paste Your Human Draft (or 150-char Activity)</label>
          <textarea id="eaDraft" placeholder="Paste your draft here...">I spent Tuesday afternoons fixing donated commuter bikes in my neighbor's garage, learning how one seized bottom bracket teaches more patience than a textbook.</textarea>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;">
            <div>
              <label for="eaSchool">Target School</label>
              <select id="eaSchool">
                <option value="">General Check</option>
                ${aiPolicyEntries.map(([key, p]) => `<option value="${key}">${p.school}</option>`).join("")}
              </select>
            </div>
            <div>
              <label for="eaWordLimit">Word Limit</label>
              <input id="eaWordLimit" type="number" value="650" />
            </div>
            <div>
              <label for="eaCharLimit">Char Limit (Opt.)</label>
              <input id="eaCharLimit" type="number" placeholder="150" />
            </div>
          </div>
          <button type="button" class="btn btn-primary" id="eaRunBtn" style="margin-top:12px;width:100%;">Run Diagnostic Check</button>
        </div>
        <div class="out-panel">
          <div class="kpis">
            <div class="kpi"><div class="kpi-label">Words</div><div class="kpi-val" id="eaWords">0</div></div>
            <div class="kpi"><div class="kpi-label">Characters</div><div class="kpi-val" id="eaChars">0</div></div>
            <div class="kpi"><div class="kpi-label">Status</div><div class="kpi-val" id="eaStatus">PASS</div></div>
          </div>
          <ul id="eaIssues" class="issue-list"></ul>
          <div id="eaPolicyBox" class="policy-box">Select a school to view its official .edu admissions AI policy tier.</div>
        </div>
      </div>
      <div class="tool-footer">
        <span>Applying to multiple colleges? AdmitOS also catches repeated stories across essays for the same school.</span>
        <a href="#quickstart">Use the local Essay Tracker &rarr;</a>
      </div>
    </section>

    <!-- TOOL 3: TRUE NET COST & 4-YEAR MERIT AID ESTIMATOR -->
    <section class="tool-section" id="cost-calc">
      <div class="tool-head">
        <div>
          <h2>3. True 4-Year Net Cost &amp; Merit Aid Estimator</h2>
          <p>Compare sticker price against actual annual out-of-pocket cost after institutional merit grants, state aid, and outside scholarships before falling in love with a reach school.</p>
        </div>
        <span class="pill-tag">Financial Fit First</span>
      </div>
      <div class="grid-2">
        <div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div>
              <label for="ncTuition">Annual Tuition + Fees ($)</label>
              <input id="ncTuition" type="number" value="62000" />
            </div>
            <div>
              <label for="ncHousing">Housing &amp; Meals ($/yr)</label>
              <input id="ncHousing" type="number" value="18500" />
            </div>
            <div>
              <label for="ncMerit">College Merit / Aid ($/yr)</label>
              <input id="ncMerit" type="number" value="38000" />
            </div>
            <div>
              <label for="ncState">State Merit Aid ($/yr)</label>
              <input id="ncState" type="number" value="6800" />
            </div>
            <div>
              <label for="ncExternal">External Scholarships ($/yr)</label>
              <input id="ncExternal" type="number" value="2500" />
            </div>
            <div>
              <label for="ncBudget">Family Annual Budget ($/yr)</label>
              <input id="ncBudget" type="number" value="15000" />
            </div>
          </div>
          <button type="button" class="btn btn-primary" id="ncRunBtn" style="margin-top:12px;width:100%;">Calculate True 4-Year Cost</button>
        </div>
        <div class="out-panel">
          <div class="kpis">
            <div class="kpi"><div class="kpi-label">Net / Year</div><div class="kpi-val" id="ncNetYr">$0</div></div>
            <div class="kpi"><div class="kpi-label">4-Year Total</div><div class="kpi-val" id="ncTotal4">$0</div></div>
            <div class="kpi"><div class="kpi-label">Budget Gap/Yr</div><div class="kpi-val" id="ncGap">$0</div></div>
          </div>
          <div id="ncVerdict" class="issue-item issue-ok">Enter numbers to see your true cost breakdown.</div>
          <div id="ncBreakdown" style="margin-top:10px;font-size:13px;color:var(--muted);"></div>
        </div>
      </div>
      <div class="tool-footer">
        <span>Pull real federal net price, admit rate, and graduation rate data for any U.S. college.</span>
        <a href="#quickstart">Run Scorecard Search locally &rarr;</a>
      </div>
    </section>

    <!-- 60-SECOND LOCAL QUICK START -->
    <section class="quickstart" id="quickstart">
      <div class="eyebrow" style="color:var(--accent);">Open-Source · MIT License · Local-First</div>
      <h2 style="margin:0 0 8px;font-size:24px;letter-spacing:-0.025em;">Run the full AdmitOS Voice Studio on your laptop in 60 seconds</h2>
      <p style="margin:0 0 12px;color:var(--muted);font-size:15px;">
        Requires Node.js 18+. All voice transcripts, school lists, and fee waiver queues stay on your machine inside gitignored local storage.
      </p>
      <div class="code-box">
        <code id="qsCmd">git clone ${REPO_URL}.git && cd admit-os && npm install && npm start</code>
        <button type="button" class="btn btn-secondary" id="qsCopyBtn" style="padding:7px 12px;font-size:12px;">Copy</button>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px;">
        <a class="btn btn-primary" href="${REPO_URL}" target="_blank" rel="noopener">View Source on GitHub</a>
        <a class="btn btn-outline" href="${REPO_URL}/issues" target="_blank" rel="noopener">Report a Bug or Missing $0-Fee School</a>
      </div>
    </section>

    <footer>
      AdmitOS &middot; Open-Source College Discovery &amp; Fee Waiver Toolkit &middot; <a href="${REPO_URL}">GitHub Repository</a>
    </footer>
  </div>

  <script>
    (function () {
      var ZERO_FEE_SCHOOLS = ${JSON.stringify(zeroFeeSchools)};
      var AI_POLICIES = ${JSON.stringify(KNOWN_AI_POLICIES)};
      var picked = new Set(["Tulane University", "Colby College"]);

      function esc(str) {
        return String(str || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      }

      function renderWaiverList() {
        var q = (document.getElementById("wfSearch").value || "").trim().toLowerCase();
        var filtered = ZERO_FEE_SCHOOLS.filter(function (s) {
          return !q || s.name.toLowerCase().includes(q);
        });
        var html = filtered.map(function (s) {
          var isPicked = picked.has(s.name);
          return '<div class="school-row"><span><strong>' + esc(s.name) + '</strong></span>' +
            '<button type="button" data-school="' + esc(s.name) + '" class="' + (isPicked ? "picked" : "") + '">' +
            (isPicked ? "Picked ($0)" : "+ Add") + '</button></div>';
        }).join("");
        document.getElementById("wfList").innerHTML = html || '<div class="school-row">No matching $0-fee school found. Try the waiver inquiry generator.</div>';
        document.getElementById("wfCount").textContent = String(picked.size);
        document.getElementById("wfSaved").textContent = "$" + (picked.size * 65).toLocaleString();
      }

      document.getElementById("wfList").addEventListener("click", function (ev) {
        var btn = ev.target.closest("button[data-school]");
        if (!btn) return;
        var name = btn.getAttribute("data-school");
        if (picked.has(name)) picked.delete(name);
        else picked.add(name);
        renderWaiverList();
      });

      function updateWaiverEmail() {
        var school = (document.getElementById("wfPaidSchool").value || "[Target University]").trim();
        var year = (document.getElementById("wfGradYear").value || "2027").trim();
        var text = [
          "Subject: Application Fee Waiver Inquiry - Class of " + year,
          "",
          "Good morning " + school + " Admissions Team,",
          "",
          "I am a high school senior planning to apply to " + school + " this cycle. I am very interested in your program, and I am reaching out to ask if you offer an application fee waiver or promo code for students who attend a virtual info session or request one directly.",
          "",
          "If there is a form or session I should complete to qualify, I would be grateful if you could point me in the right direction.",
          "",
          "Thank you!",
          "[Your Full Name]"
        ].join("\\n");
        document.getElementById("wfEmailOut").value = text;
      }

      document.getElementById("wfSearch").addEventListener("input", renderWaiverList);
      document.getElementById("wfPaidSchool").addEventListener("input", updateWaiverEmail);
      document.getElementById("wfGradYear").addEventListener("input", updateWaiverEmail);
      document.getElementById("wfCopyBtn").addEventListener("click", function () {
        navigator.clipboard?.writeText(document.getElementById("wfEmailOut").value);
        document.getElementById("wfCopyBtn").textContent = "Copied!";
        setTimeout(function () { document.getElementById("wfCopyBtn").textContent = "Copy Waiver Email"; }, 1400);
      });

      function runEssayCheck() {
        var text = String(document.getElementById("eaDraft").value || "");
        var trimmed = text.trim();
        var words = trimmed ? trimmed.split(/\\s+/).length : 0;
        var chars = text.length;
        var wLimit = Number(document.getElementById("eaWordLimit").value || 0);
        var cLimit = Number(document.getElementById("eaCharLimit").value || 0);
        var schoolKey = document.getElementById("eaSchool").value;
        var issues = [];

        if (wLimit > 0 && words > wLimit) {
          issues.push({ cls: "issue-err", msg: "Word count " + words + " exceeds limit of " + wLimit + " (+" + (words - wLimit) + ")." });
        }
        if (cLimit > 0 && chars > cLimit) {
          issues.push({ cls: "issue-err", msg: "Character count " + chars + " exceeds limit of " + cLimit + " (+" + (chars - cLimit) + ")." });
        }
        var dashes = text.match(/\\u2014|--/g);
        if (dashes) {
          issues.push({ cls: "issue-err", msg: "Found " + dashes.length + " em-dash/double-hyphen(s). Replace with commas or periods." });
        }
        var bec = text.match(/(?:^|[.!?]\\s+|\\n+)Because\\b/g);
        if (bec) {
          issues.push({ cls: "issue-warn", msg: "Found " + bec.length + ' sentence(s) starting with "Because". Restructure for tighter pacing.' });
        }
        var buzz = text.match(/\\b(delve|tapestry|testament|beacon|multifaceted|underscore|foster|showcase|transformative|embark)\\b/gi);
        if (buzz) {
          issues.push({ cls: "issue-warn", msg: "Generic AI-associated phrasing found (" + buzz.slice(0, 3).join(", ") + "). Use concrete details instead." });
        }
        var noms = text.match(/\\b[a-z]{5,}(?:tion|sion|ment|ance|ence|ity)\\b/gi) || [];
        if (words >= 40 && noms.length / words > 0.08) {
          issues.push({ cls: "issue-warn", msg: "High abstract noun density (" + noms.length + "/" + words + " words). Swap abstract nouns for active verbs." });
        }

        document.getElementById("eaWords").textContent = String(words);
        document.getElementById("eaChars").textContent = String(chars);
        var hasErr = issues.some(function (i) { return i.cls === "issue-err"; });
        var st = document.getElementById("eaStatus");
        st.textContent = issues.length === 0 ? "PASS" : (hasErr ? "FIX" : "CHECK");
        st.style.color = issues.length === 0 ? "var(--good)" : (hasErr ? "var(--bad)" : "var(--warn)");

        document.getElementById("eaIssues").innerHTML = issues.length
          ? issues.map(function (i) { return '<li class="issue-item ' + i.cls + '">' + esc(i.msg) + "</li>"; }).join("")
          : '<li class="issue-item issue-ok">Clean check: within limits, zero em-dashes, and zero flagged AI clichés.</li>';

        var policy = schoolKey ? AI_POLICIES[schoolKey] : null;
        document.getElementById("eaPolicyBox").innerHTML = policy
          ? "<strong>" + esc(policy.school) + " (" + esc(policy.tier) + "):</strong> " + esc(policy.note) +
            ' <a href="' + esc(policy.url) + '" target="_blank" rel="noopener">Official .edu policy</a>'
          : "Select a school to view its official .edu admissions AI policy tier.";
      }

      document.getElementById("eaRunBtn").addEventListener("click", runEssayCheck);
      document.getElementById("eaSchool").addEventListener("change", runEssayCheck);

      function runNetCost() {
        var tuition = Number(document.getElementById("ncTuition").value || 0);
        var housing = Number(document.getElementById("ncHousing").value || 0);
        var merit = Number(document.getElementById("ncMerit").value || 0);
        var state = Number(document.getElementById("ncState").value || 0);
        var ext = Number(document.getElementById("ncExternal").value || 0);
        var budget = Number(document.getElementById("ncBudget").value || 0);

        var sticker = tuition + housing;
        var netYr = Math.max(0, sticker - merit - state - ext);
        var total4 = netYr * 4;
        var gap = netYr - budget;

        document.getElementById("ncNetYr").textContent = "$" + Math.round(netYr).toLocaleString();
        document.getElementById("ncTotal4").textContent = "$" + Math.round(total4).toLocaleString();
        var gapEl = document.getElementById("ncGap");
        gapEl.textContent = (gap <= 0 ? "$0" : "+$" + Math.round(gap).toLocaleString());
        gapEl.style.color = gap <= 0 ? "var(--good)" : "var(--bad)";

        var v = document.getElementById("ncVerdict");
        if (netYr === 0) {
          v.className = "issue-item issue-ok";
          v.textContent = "Full-ride / $0 net annual cost achieved.";
        } else if (gap <= 0) {
          v.className = "issue-item issue-ok";
          v.textContent = "Within budget by $" + Math.round(Math.abs(gap)).toLocaleString() + "/yr.";
        } else {
          v.className = "issue-item issue-warn";
          v.textContent = "Over budget by $" + Math.round(gap).toLocaleString() + "/yr. Look for automatic merit tiers or external scholarships.";
        }
        document.getElementById("ncBreakdown").textContent =
          "Sticker: $" + Math.round(sticker).toLocaleString() + "/yr | Total Aid: -$" + Math.round(merit + state + ext).toLocaleString() + "/yr";
      }

      document.getElementById("ncRunBtn").addEventListener("click", runNetCost);
      ["ncTuition", "ncHousing", "ncMerit", "ncState", "ncExternal", "ncBudget"].forEach(function (id) {
        document.getElementById(id).addEventListener("input", runNetCost);
      });

      document.getElementById("qsCopyBtn").addEventListener("click", function () {
        navigator.clipboard?.writeText(document.getElementById("qsCmd").textContent);
        document.getElementById("qsCopyBtn").textContent = "Copied!";
        setTimeout(function () { document.getElementById("qsCopyBtn").textContent = "Copy"; }, 1400);
      });

      renderWaiverList();
      updateWaiverEmail();
      runEssayCheck();
      runNetCost();
    })();
  </script>
</body>
</html>
`;

  assertBrandIsolation(html, "public-site-html");
  return html;
}

export function publishDocsSite(baseUrl = DEFAULT_PUBLIC_BASE_URL) {
  fs.mkdirSync(path.join(DOCS_DIR, "assets"), { recursive: true });
  const logoSrc = path.join(ROOT_DIR, "assets", "logo.svg");
  if (fs.existsSync(logoSrc)) {
    fs.copyFileSync(logoSrc, path.join(DOCS_DIR, "assets", "logo.svg"));
  }

  const cleanBase = String(baseUrl || DEFAULT_PUBLIC_BASE_URL).replace(/\/+$/, "");
  const html = buildPublicSiteHtml(cleanBase);
  fs.writeFileSync(path.join(DOCS_DIR, "index.html"), html, "utf8");
  fs.writeFileSync(path.join(DOCS_DIR, ".nojekyll"), "", "utf8");
  fs.writeFileSync(
    path.join(DOCS_DIR, "robots.txt"),
    `User-agent: *\nAllow: /\nSitemap: ${cleanBase}/sitemap.xml\n`,
    "utf8"
  );
  const today = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(
    path.join(DOCS_DIR, "sitemap.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${cleanBase}/</loc><lastmod>${today}</lastmod><priority>1.0</priority></url>\n</urlset>\n`,
    "utf8"
  );

  return {
    ok: true,
    docsDir: DOCS_DIR,
    baseUrl: cleanBase,
    zeroFeeCount: buildZeroFeeList().length,
    policyCount: Object.keys(KNOWN_AI_POLICIES).length,
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.url.replace(/^file:\/\/\//, "").replace(/^([A-Za-z]:)/, "$1"));
if (process.argv[1]?.endsWith("publish-site.mjs")) {
  const res = publishDocsSite();
  console.log(JSON.stringify(res, null, 2));
}
