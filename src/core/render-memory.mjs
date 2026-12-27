/**
 * Deterministically renders CORE_MEMORY.md from validated store.json data.
 */
import { buildWaiverHuntPlan, formatWaiverBadge } from "./waiver-hunter.mjs";

export function getLocalTodayIso(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function diffDaysIso(targetIso, fromIso = getLocalTodayIso()) {
  if (!targetIso) return null;
  const [ty, tm, td] = targetIso.split("-").map(Number);
  const [fy, fm, fd] = fromIso.split("-").map(Number);
  const tUtc = Date.UTC(ty, tm - 1, td);
  const fUtc = Date.UTC(fy, fm - 1, fd);
  return Math.round((tUtc - fUtc) / 86_400_000);
}

export function computeDeadlineAlerts(store, todayIso = getLocalTodayIso()) {
  const alerts = [];

  for (const s of store.schools) {
    if (s.tier === "Archived" || s.status === "submitted" || s.status === "admitted" || s.status === "denied") {
      continue;
    }
    for (const [kind, dateStr] of [
      ["App", s.deadlines?.app],
      ["Merit", s.deadlines?.merit],
      ["Aid", s.deadlines?.financialAid],
    ]) {
      if (!dateStr) continue;
      const daysLeft = diffDaysIso(dateStr, todayIso);
      if (daysLeft !== null && daysLeft <= 30) {
        alerts.push({
          category: "school",
          title: `${s.name} (${kind})`,
          date: dateStr,
          daysLeft,
          status: s.status,
        });
      }
    }
  }

  for (const sch of store.scholarships) {
    if (sch.status === "submitted" || sch.status === "awarded" || !sch.deadline) continue;
    const daysLeft = diffDaysIso(sch.deadline, todayIso);
    if (daysLeft !== null && daysLeft <= 30) {
      alerts.push({
        category: "scholarship",
        title: sch.name,
        date: sch.deadline,
        daysLeft,
        status: sch.status,
      });
    }
  }

  for (const c of store.contacts) {
    if (!c.nextFollowUp) continue;
    const daysLeft = diffDaysIso(c.nextFollowUp, todayIso);
    if (daysLeft !== null && daysLeft <= 14) {
      alerts.push({
        category: "contact",
        title: `Follow up: ${c.name} (${c.role})`,
        date: c.nextFollowUp,
        daysLeft,
        status: c.status,
      });
    }
  }

  alerts.sort((a, b) => a.daysLeft - b.daysLeft);
  return alerts;
}

function fmtMoney(val) {
  if (val === null || val === undefined) return "TBD";
  return `$${Number(val).toLocaleString("en-US")}`;
}

export function renderMemoryMarkdown(store, todayIso = getLocalTodayIso()) {
  const { student, goals, modules, schools, essays, scholarships, contacts } = store;
  const lines = [];

  lines.push("<!-- AUTO-GENERATED FROM data/private/store.json — DO NOT EDIT MANUALLY -->");
  lines.push("");
  lines.push("# AdmitOS — Live Student Memory");
  lines.push(`*Snapshot: ${todayIso} | Updated: ${store.updatedAt} | Schema v${store.schemaVersion}*`);
  lines.push("");

  // 1. Student Profile
  lines.push("## 1. Student Profile");
  lines.push(`- **Name:** ${student.name || "(Not set yet — run Voice Intake)"}`);
  lines.push(`- **Grad Year / Location:** ${student.gradYear} | ${student.location || "TBD"} (${student.highSchool || "HS TBD"})`);
  const gpaParts = [];
  if (student.gpaUnweighted !== null) gpaParts.push(`${student.gpaUnweighted} UW`);
  if (student.gpaWeighted !== null) gpaParts.push(`${student.gpaWeighted} W`);
  const testParts = [];
  if (student.testScores?.sat) testParts.push(`SAT ${student.testScores.sat}`);
  if (student.testScores?.act) testParts.push(`ACT ${student.testScores.act}`);
  if (student.testScores?.testOptional) testParts.push("Test-Optional");
  lines.push(`- **Academics:** GPA ${gpaParts.join(" / ") || "TBD"} | Tests: ${testParts.join(", ") || "TBD"}`);
  lines.push(`- **Majors:** ${student.intendedMajors.length ? student.intendedMajors.join(", ") : "Undecided"}`);
  lines.push(`- **Budget & Aid:** Max Net Cost ${fmtMoney(student.budgetTarget)}/yr | Strategy: \`${student.financialAidType}\``);
  if (student.voiceStyleNotes) {
    lines.push(`- **Voice Notes:** ${student.voiceStyleNotes}`);
  }
  if (student.rambleTranscript) {
    const preview = student.rambleTranscript.replace(/\s+/g, " ").trim().slice(0, 280);
    lines.push(`- **Ramble Summary:** "${preview}${student.rambleTranscript.length > 280 ? "..." : ""}"`);
  }
  lines.push("");

  // 2. Custom Goals & Active Modules
  lines.push("## 2. Custom Goals & Active Modules");
  if (goals.length === 0) {
    lines.push("- No custom goals extracted yet.");
  } else {
    for (const g of goals) {
      lines.push(`- **${g.label}** (weight ${g.weight}/10): ${g.description}`);
    }
  }
  const activeMods = Object.entries(modules)
    .filter(([, enabled]) => Boolean(enabled))
    .map(([k]) => `\`${k}\``);
  lines.push(`- **Active Modules:** ${activeMods.length ? activeMods.join(", ") : "None"}`);
  lines.push("");

  // 3. Upcoming Deadlines
  const alerts = computeDeadlineAlerts(store, todayIso);
  lines.push("## 3. Upcoming Deadlines (Next 30 Days)");
  if (alerts.length === 0) {
    lines.push("- No urgent deadlines in the next 30 days.");
  } else {
    for (const a of alerts.slice(0, 12)) {
      const tag = a.daysLeft < 0 ? `${Math.abs(a.daysLeft)}d overdue` : a.daysLeft === 0 ? "DUE TODAY" : `in ${a.daysLeft}d`;
      lines.push(`- **${a.date}** (${tag}) — ${a.title} [${a.status}]`);
    }
  }
  lines.push("");

  // 4. School Pipeline
  lines.push("## 4. Best-Fit School Pipeline");
  const activeSchools = schools.filter((s) => s.tier !== "Archived");
  if (activeSchools.length === 0) {
    lines.push("- No schools added yet. Run `npm run match` or use the Dashboard Search.");
  } else {
    const waiverPlan = buildWaiverHuntPlan(store);
    lines.push(
      `- **App Fee Savings:** ~$${waiverPlan.stats.estimatedFeesSaved.toLocaleString("en-US")} saved (${waiverPlan.stats.freeOrWaivedCount}/${waiverPlan.stats.totalSchools} free or waived) · ${waiverPlan.stats.needsHuntCount} school(s) still need waiver hunting`
    );
    lines.push("");
    lines.push("| School | Tier | Plan | Status | App Deadline | Avg Net Price | Fee Waiver | AI Policy | Fit Score |");
    lines.push("| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |");
    const sorted = [...activeSchools].sort((a, b) => (b.fitScore || 0) - (a.fitScore || 0));
    for (const s of sorted) {
      const net = fmtMoney(s.scorecard?.avgNetPrice);
      const loc = s.state ? `${s.state}, ${s.country}` : s.country;
      const waiver = formatWaiverBadge(s.feeWaiver);
      const aiPolicy = s.aiPolicyTier && s.aiPolicyTier !== "unknown" ? s.aiPolicyTier : "unknown";
      lines.push(
        `| ${s.name} (${loc}) | ${s.tier} | ${s.decisionPlan} | ${s.status} | ${s.deadlines?.app || "TBD"} | ${net} | ${waiver} | ${aiPolicy} | ${s.fitScore}/100 |`
      );
    }
  }
  lines.push("");

  // 5. Essays & Zero-Overlap Story Map
  lines.push("## 5. Essays & Zero-Overlap Story Map");
  if (essays.length === 0) {
    lines.push("- No essays tracked yet.");
  } else {
    for (const e of essays) {
      const limit = e.wordLimit ? `${e.wordLimit}w` : e.charLimit ? `${e.charLimit}c` : "No limit";
      const stories = e.storiesUsed.length ? e.storiesUsed.join(", ") : "None assigned";
      const aiTag = e.strictZeroAi ? " | STRICT ZERO-AI" : "";
      lines.push(`- **${e.schoolId}** (${e.status}, ${limit}${aiTag}): "${e.prompt.slice(0, 70)}" — Stories: ${stories}`);
    }
  }
  lines.push("");

  // 6. Optional Modules Snapshot
  if (modules.externalScholarships || scholarships.length > 0) {
    lines.push("## 6. Scholarships");
    if (scholarships.length === 0) {
      lines.push("- None tracked yet.");
    } else {
      for (const sch of scholarships.slice(0, 20)) {
        lines.push(`- **${sch.name}** (${sch.amount || "TBD"}) — ${sch.status} | Due: ${sch.deadline || "TBD"}`);
      }
    }
    lines.push("");
  }

  if (contacts.length > 0) {
    lines.push("## 7. Contacts & Outreach CRM");
    for (const c of contacts) {
      lines.push(`- **${c.name}** (${c.role}, ${c.schoolId || "General"}) — ${c.status} | Next: ${c.nextFollowUp || "None"}`);
    }
    lines.push("");
  }

  return lines.join("\n");
}
