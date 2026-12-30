const state = {
  store: null,
  alerts: [],
  activeTab: "intake",
  recording: false,
  mediaRecorder: null,
  recognition: null,
  recordedChunks: [],
  pendingAudioFile: null,
  timerInterval: null,
  secondsElapsed: 0,
};

const MODULE_LABELS = {
  athletics: "Athletics & Coaches",
  meritScholarships: "Merit Scholarships",
  needBasedAid: "Need-Based Aid",
  artsPortfolio: "Arts Portfolio",
  international: "International Schools",
  externalScholarships: "External Scholarships",
};

const $ = (id) => document.getElementById(id);

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtMoney(n) {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return "TBD";
  return `$${Number(n).toLocaleString("en-US")}`;
}

function fmtPct(n) {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return "TBD";
  return `${Math.round(Number(n) * 100)}%`;
}

async function fetchState() {
  const res = await fetch("/api/state");
  const data = await res.json();
  state.store = data.store;
  state.alerts = data.alerts || [];
  renderAll();
}

async function saveFullStore(nextStore) {
  const res = await fetch("/api/state", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(nextStore),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Failed to save state");
  state.store = data.store;
  state.alerts = data.alerts || [];
  renderAll();
}

function renderTabs() {
  const mods = state.store?.modules || {};
  const tabs = [
    { id: "intake", label: "Voice Intake" },
    { id: "schools", label: "Best-Fit Schools" },
    { id: "essays", label: "Essays & Stories" },
    { id: "deadlines", label: "Deadlines" },
  ];
  if (mods.athletics) tabs.push({ id: "athletics", label: "Athletics" });
  if (mods.externalScholarships || mods.meritScholarships) {
    tabs.push({ id: "scholarships", label: "Scholarships" });
  }
  if (mods.artsPortfolio) tabs.push({ id: "arts", label: "Arts Portfolio" });
  if (mods.international) tabs.push({ id: "international", label: "International" });

  if (!tabs.some((t) => t.id === state.activeTab)) {
    state.activeTab = "intake";
  }

  $("tabBar").innerHTML = tabs
    .map(
      (t) =>
        `<button class="tab-btn ${t.id === state.activeTab ? "active" : ""}" data-tab="${t.id}" type="button">${esc(t.label)}</button>`
    )
    .join("");

  for (const btn of $("tabBar").querySelectorAll(".tab-btn")) {
    btn.addEventListener("click", () => {
      state.activeTab = btn.dataset.tab;
      renderTabs();
      renderPanels();
    });
  }
}

function renderPanels() {
  const allPanels = [
    "intake",
    "schools",
    "essays",
    "deadlines",
    "athletics",
    "scholarships",
    "arts",
    "international",
  ];
  for (const id of allPanels) {
    const el = $(`panel-${id}`);
    if (el) el.classList.toggle("hidden", id !== state.activeTab);
  }
}

function renderModulesDrawer() {
  const mods = state.store?.modules || {};
  $("modulesGrid").innerHTML = Object.entries(MODULE_LABELS)
    .map(
      ([key, label]) => `
      <label class="module-toggle">
        <input type="checkbox" data-mod="${key}" ${mods[key] ? "checked" : ""} />
        <span>${esc(label)}</span>
      </label>
    `
    )
    .join("");

  for (const cb of $("modulesGrid").querySelectorAll("input[data-mod]")) {
    cb.addEventListener("change", async () => {
      const next = structuredClone(state.store);
      next.modules[cb.dataset.mod] = cb.checked;
      await saveFullStore(next);
    });
  }
}

function renderIntake() {
  const { student, goals } = state.store;
  $("studentBadge").textContent = student.name
    ? `${student.name} · Class of ${student.gradYear}`
    : `New Student · Class of ${student.gradYear}`;

  const textarea = $("rambleTranscript");
  if (!state.recording && textarea.value !== student.rambleTranscript && !textarea.dataset.dirty) {
    textarea.value = student.rambleTranscript || "";
  }

  if (student.rambleAudioFiles?.length) {
    const latest = student.rambleAudioFiles[student.rambleAudioFiles.length - 1];
    $("uploadedAudioStatus").textContent = `Saved audio (${student.rambleAudioFiles.length}): ${latest} (in data/private/intake/ for review, not auto-transcribed yet)`;
  }

  $("goalsList").innerHTML = goals.length
    ? goals
        .map(
          (g) =>
            `<div class="pill-row"><strong>${esc(g.label)}</strong> (weight ${g.weight}/10) — ${esc(g.description)}</div>`
        )
        .join("")
    : `<p class="hint">No goals extracted yet. Save your ramble and run <code>/admit-os</code> in Antigravity.</p>`;
}

function formatWaiverLabel(fw) {
  const w = fw || {};
  switch (w.status) {
    case "free_for_all":
      return "$0 Free";
    case "waiver_found":
      return w.code ? `Waiver: ${w.code}` : "Waiver Found";
    case "requested":
      return "Requested";
    case "no_waiver":
      return w.appFee ? `No Waiver ($${w.appFee})` : "No Waiver";
    case "paid":
      return w.appFee ? `Paid ($${w.appFee})` : "Paid";
    default:
      return "Hunt Waiver";
  }
}

function renderSchools() {
  const schools = state.store.schools || [];
  $("schoolCountBadge").textContent = `${schools.length} school${schools.length === 1 ? "" : "s"}`;

  const freeOrWaived = schools.filter(
    (s) => s.tier !== "Archived" && (s.feeWaiver?.status === "free_for_all" || s.feeWaiver?.status === "waiver_found")
  ).length;
  const needsHunt = schools.filter(
    (s) => s.tier !== "Archived" && (!s.feeWaiver || s.feeWaiver.status === "unknown")
  ).length;
  const estSaved = freeOrWaived * 65;
  if ($("waiverStatsText")) {
    $("waiverStatsText").textContent = `${freeOrWaived} free/waived (~$${estSaved} saved) · ${needsHunt} school(s) need waiver hunting`;
  }

  if (!schools.length) {
    $("schoolsTableWrap").innerHTML = `<p class="hint">Search above to add schools, or let <code>/admit-os</code> build your best-fit list from your voice ramble.</p>`;
    return;
  }

  const rows = [...schools]
    .sort((a, b) => (b.fitScore || 0) - (a.fitScore || 0))
    .map(
      (s) => `
      <tr>
        <td><strong>${esc(s.name)}</strong><br><span class="hint">${esc(s.state || s.country)}</span></td>
        <td>${esc(s.tier)}</td>
        <td>${esc(s.decisionPlan)}</td>
        <td>${fmtPct(s.scorecard?.admitRate)}</td>
        <td>${fmtMoney(s.scorecard?.avgNetPrice)}</td>
        <td><span class="badge">${esc(formatWaiverLabel(s.feeWaiver))}</span></td>
        <td><strong>${s.fitScore}/100</strong></td>
        <td>
          <select class="input status-select" data-school-id="${esc(s.id)}">
            ${["researching", "in_progress", "ready_for_review", "submitted", "admitted", "waitlisted", "denied"]
              .map((st) => `<option value="${st}" ${s.status === st ? "selected" : ""}>${st}</option>`)
              .join("")}
          </select>
        </td>
      </tr>
    `
    )
    .join("");

  $("schoolsTableWrap").innerHTML = `
    <table>
      <thead>
        <tr>
          <th>School</th>
          <th>Tier</th>
          <th>Plan</th>
          <th>Admit Rate</th>
          <th>Avg Net Price</th>
          <th>Fee Waiver</th>
          <th>Fit</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;

  for (const sel of $("schoolsTableWrap").querySelectorAll(".status-select")) {
    sel.addEventListener("change", async () => {
      const next = structuredClone(state.store);
      const target = next.schools.find((x) => x.id === sel.dataset.schoolId);
      if (target) {
        target.status = sel.value;
        await saveFullStore(next);
      }
    });
  }
}

function renderEssays() {
  const essays = state.store.essays || [];
  $("essaysList").innerHTML = essays.length
    ? essays
        .map(
          (e) =>
            `<div class="pill-row"><strong>${esc(e.schoolId)}</strong> (${esc(e.status)}) — ${esc(e.prompt)}</div>`
        )
        .join("")
    : `<p class="hint">No essays tracked yet.</p>`;
}

function renderDeadlines() {
  const alerts = state.alerts || [];
  $("deadlinesList").innerHTML = alerts.length
    ? alerts
        .map((a) => {
          const badge =
            a.daysLeft < 0
              ? `${Math.abs(a.daysLeft)}d overdue`
              : a.daysLeft === 0
              ? "DUE TODAY"
              : `in ${a.daysLeft}d`;
          return `<div class="pill-row"><strong>${esc(a.date)}</strong> (${badge}) — ${esc(a.title)} [${esc(a.status)}]</div>`;
        })
        .join("")
    : `<p class="hint">No urgent deadlines in the next 30 days.</p>`;
}

function renderConditionalPanels() {
  const { contacts, scholarships, schools } = state.store;

  const coaches = contacts.filter((c) => c.role === "coach");
  $("athleticsContent").innerHTML = coaches.length
    ? coaches
        .map(
          (c) =>
            `<div class="pill-row"><strong>${esc(c.name)}</strong> (${esc(c.schoolId)}) — ${esc(c.status)} | Next: ${esc(c.nextFollowUp || "None")}</div>`
        )
        .join("")
    : `<p class="hint">No coaches added yet. Mention your sport/PRs in your ramble and <code>/admit-os</code> will populate roster targets.</p>`;

  $("scholarshipsContent").innerHTML = scholarships.length
    ? scholarships
        .map(
          (s) =>
            `<div class="pill-row"><strong>${esc(s.name)}</strong> (${esc(s.amount || "TBD")}) — ${esc(s.status)} | Due: ${esc(s.deadline || "TBD")}</div>`
        )
        .join("")
    : `<p class="hint">No scholarships tracked yet.</p>`;

  const artsSchools = schools.filter((s) => s.portfolioReq);
  $("artsContent").innerHTML = artsSchools.length
    ? artsSchools
        .map((s) => `<div class="pill-row"><strong>${esc(s.name)}</strong> — ${esc(s.portfolioReq)}</div>`)
        .join("")
    : `<p class="hint">No portfolio requirements tracked yet.</p>`;

  const intlSchools = schools.filter((s) => s.country && s.country !== "US");
  $("internationalContent").innerHTML = intlSchools.length
    ? intlSchools
        .map((s) => `<div class="pill-row"><strong>${esc(s.name)}</strong> (${esc(s.country)}) — ${esc(s.status)}</div>`)
        .join("")
    : `<p class="hint">No international schools added yet.</p>`;
}

function renderAll() {
  if (!state.store) return;
  renderTabs();
  renderPanels();
  renderModulesDrawer();
  renderIntake();
  renderSchools();
  renderEssays();
  renderDeadlines();
  renderConditionalPanels();
}

// Voice Recording (MediaRecorder + Web Speech API)
function updateTimerDisplay() {
  const mins = String(Math.floor(state.secondsElapsed / 60)).padStart(2, "0");
  const secs = String(state.secondsElapsed % 60).padStart(2, "0");
  $("recordTimer").textContent = `${mins}:${secs}`;
}

async function toggleRecording() {
  if (state.recording) {
    state.recording = false;
    $("recordBtn").classList.remove("recording");
    $("recordBtnLabel").textContent = "Start Rambling";
    clearInterval(state.timerInterval);
    try {
      state.recognition?.stop();
    } catch (err) {
      console.warn("[admit-os] Speech recognition stop failed:", err?.message || err);
    }
    if (state.mediaRecorder && state.mediaRecorder.state !== "inactive") {
      state.mediaRecorder.stop();
    }
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    state.recordedChunks = [];
    const mr = new MediaRecorder(stream);
    mr.ondataavailable = (ev) => {
      if (ev.data.size > 0) state.recordedChunks.push(ev.data);
    };
    mr.onstop = () => {
      for (const track of stream.getTracks()) track.stop();
      if (state.recordedChunks.length > 0) {
        const blob = new Blob(state.recordedChunks, { type: mr.mimeType || "audio/webm" });
        state.pendingAudioFile = new File([blob], "live-ramble.webm", { type: blob.type });
        $("uploadedAudioStatus").textContent = `Recorded ${Math.round(blob.size / 1024)} KB audio. Click Save below to store it in your intake folder for review (live text uses browser SpeechRecognition only).`;
      }
    };
    mr.start();
    state.mediaRecorder = mr;

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRec) {
      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "en-US";
      let finalText = $("rambleTranscript").value ? $("rambleTranscript").value + " " : "";
      rec.onresult = (event) => {
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalText += piece + " ";
          } else {
            interim += piece;
          }
        }
        $("rambleTranscript").value = (finalText + interim).trim();
        $("rambleTranscript").dataset.dirty = "1";
      };
      rec.start();
      state.recognition = rec;
    }

    state.recording = true;
    state.secondsElapsed = 0;
    updateTimerDisplay();
    state.timerInterval = setInterval(() => {
      state.secondsElapsed += 1;
      updateTimerDisplay();
    }, 1000);
    $("recordBtn").classList.add("recording");
    $("recordBtnLabel").textContent = "Stop Recording";
  } catch (err) {
    $("saveStatus").textContent = `Mic error: ${err.message}. You can drop a voice memo or type below.`;
  }
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function saveRamble() {
  const transcript = $("rambleTranscript").value.trim();
  let audioBase64 = null;
  let fileName = null;
  if (state.pendingAudioFile) {
    audioBase64 = await fileToBase64(state.pendingAudioFile);
    fileName = state.pendingAudioFile.name;
  }

  const res = await fetch("/api/intake/ramble", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ transcript, audioBase64, fileName }),
  });
  const data = await res.json();
  if (!res.ok) {
    $("saveStatus").textContent = data.error || "Save failed";
    return;
  }
  state.store = data.store;
  state.pendingAudioFile = null;
  delete $("rambleTranscript").dataset.dirty;
  renderAll();

  const kickoff =
    "Read my saved AdmitOS voice ramble in CORE_MEMORY.md (and any audio in data/private/intake/), extract my custom goals, activate only the modules I need, match me with best-fit colleges using real data, and walk me through my next steps.";
  try {
    await navigator.clipboard.writeText(kickoff);
    $("saveStatus").textContent = "Saved! Antigravity kickoff prompt copied to clipboard.";
  } catch {
    $("saveStatus").textContent = "Saved! Now run /admit-os in Antigravity.";
  }
}

async function runScorecardSearch(e) {
  e.preventDefault();
  const q = $("scQuery").value.trim();
  const st = $("scState").value.trim();
  const maxPrice = $("scMaxPrice").value.trim();
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (st) params.set("state", st);
  if (maxPrice) params.set("maxPrice", maxPrice);

  $("scorecardResults").innerHTML = `<p class="hint">Searching U.S. College Scorecard...</p>`;
  const res = await fetch(`/api/scorecard/search?${params.toString()}`);
  const data = await res.json();
  if (!res.ok) {
    $("scorecardResults").innerHTML = `<p class="hint">${esc(data.error || "Search failed")}</p>`;
    return;
  }

  if (!data.schools?.length) {
    $("scorecardResults").innerHTML = `<p class="hint">No schools matched those filters.</p>`;
    return;
  }

  $("scorecardResults").innerHTML = data.schools
    .map(
      (s, idx) => `
      <div class="result-item">
        <div>
          <strong>${esc(s.name)}</strong> (${esc(s.city)}, ${esc(s.state)})<br>
          <span class="hint">Admit: ${fmtPct(s.scorecard.admitRate)} · Avg Net: ${fmtMoney(s.scorecard.avgNetPrice)} · SAT Mid: ${s.scorecard.satMid || "N/A"} · Size: ${s.scorecard.undergradSize ? s.scorecard.undergradSize.toLocaleString() : "N/A"}</span>
        </div>
        <button class="btn add-school-btn" data-idx="${idx}" type="button">+ Add to Pipeline</button>
      </div>
    `
    )
    .join("");

  for (const btn of $("scorecardResults").querySelectorAll(".add-school-btn")) {
    btn.addEventListener("click", async () => {
      const chosen = data.schools[Number(btn.dataset.idx)];
      const next = structuredClone(state.store);
      if (!next.schools.some((x) => x.id === chosen.id)) {
        next.schools.push({
          id: chosen.id,
          name: chosen.name,
          country: "US",
          state: chosen.state,
          tier: "Target",
          decisionPlan: "Regular Decision",
          isBinding: false,
          status: "researching",
          deadlines: { app: null, merit: null, financialAid: null },
          scorecard: chosen.scorecard,
          goalScores: {},
          fitScore: 50,
          fitSummary: "Added from College Scorecard search",
          athleticFit: null,
          portfolioReq: null,
          notes: "",
        });
        await saveFullStore(next);
      }
      btn.textContent = "Added";
      btn.disabled = true;
    });
  }
}

async function runEssayAudit() {
  const text = $("auditText").value;
  const wordLimit = $("auditWordLimit").value ? Number($("auditWordLimit").value) : null;
  const charLimit = $("auditCharLimit").value ? Number($("auditCharLimit").value) : null;

  const res = await fetch("/api/essay/audit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, wordLimit, charLimit }),
  });
  const data = await res.json();
  const summary = `<div class="pill-row ${data.passed ? "issue-ok" : "issue-warn"}"><strong>${data.words} words · ${data.chars} characters</strong> — ${data.passed ? "Clean pass!" : `${data.errorCount} error(s), ${data.warnCount} warning(s)`}</div>`;
  const list = (data.issues || [])
    .map(
      (i) =>
        `<div class="pill-row ${i.severity === "error" ? "issue-error" : "issue-warn"}">${esc(i.message)}</div>`
    )
    .join("");
  $("auditOutput").innerHTML = summary + list;
}

function initEvents() {
  if (!(window.SpeechRecognition || window.webkitSpeechRecognition)) {
    $("speechSupportNote").textContent = "Live mic dictation uses browser SpeechRecognition (Chrome/Edge). Audio still records and saves to your intake folder for review (not auto-transcribed yet).";
  } else {
    $("speechSupportNote").textContent = "Live mic dictation uses browser SpeechRecognition (Chrome/Edge).";
  }

  $("toggleModulesBtn").addEventListener("click", () => {
    $("modulesDrawer").classList.toggle("hidden");
  });
  $("recordBtn").addEventListener("click", toggleRecording);
  $("saveRambleBtn").addEventListener("click", saveRamble);
  $("scorecardForm").addEventListener("submit", runScorecardSearch);
  $("runAuditBtn").addEventListener("click", runEssayAudit);

  $("autoFreeWaiversBtn").addEventListener("click", async () => {
    const res = await fetch("/api/waivers/apply-known", { method: "POST" });
    const data = await res.json();
    if (res.ok) {
      state.store = data.store;
      renderAll();
      $("waiverActionStatus").textContent = data.updatedCount
        ? `Marked ${data.updatedCount} official $0-fee school(s): ${data.updatedSchools.map((s) => s.name).join(", ")}`
        : "No new Tier-1 $0-fee matches found; use the Tireless Waiver Hunt prompt for Tier 2 & 3.";
    }
  });

  $("copyWaiverHuntBtn").addEventListener("click", async () => {
    const prompt =
      "Run the AdmitOS tireless application fee waiver hunt (`npm run hunt-waivers -- --apply-known --json`), search official .edu admissions pages for fee waivers/info-session codes on all remaining unknown schools by earliest deadline, draft polite waiver-request emails for any without public codes (pausing before sending), and update data/private/store.json.";
    try {
      await navigator.clipboard.writeText(prompt);
      $("waiverActionStatus").textContent = "Tireless Waiver Hunt prompt copied! Paste it into Antigravity.";
    } catch {
      $("waiverActionStatus").textContent = "Run: npm run hunt-waivers -- --apply-known in Antigravity.";
    }
  });

  const dropZone = $("dropZone");
  const fileInput = $("audioFileInput");
  $("browseAudioBtn").addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", () => {
    if (fileInput.files?.[0]) {
      state.pendingAudioFile = fileInput.files[0];
      $("uploadedAudioStatus").textContent = `Ready to save to intake folder for review (not auto-transcribed yet): ${fileInput.files[0].name}`;
    }
  });
  dropZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropZone.classList.add("dragover");
  });
  dropZone.addEventListener("dragleave", () => dropZone.classList.remove("dragover"));
  dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.classList.remove("dragover");
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      state.pendingAudioFile = file;
      $("uploadedAudioStatus").textContent = `Ready to save to intake folder for review (not auto-transcribed yet): ${file.name}`;
    }
  });
}

initEvents();
fetchState();
