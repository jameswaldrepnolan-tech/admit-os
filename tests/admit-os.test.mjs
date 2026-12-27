import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { StoreSchema, createEmptyStore } from "../src/schema/store.schema.mjs";
import { loadStore, saveStore, updateStore } from "../src/io/atomic-store.mjs";
import { renderMemoryMarkdown, computeDeadlineAlerts } from "../src/core/render-memory.mjs";
import { buildScorecardUrl, normalizeScorecardSchool, searchScorecard } from "../src/core/scorecard.mjs";
import { auditEssayText, buildCowenCritiquePrompt, findStoryOverlaps, KNOWN_AI_POLICIES, lookupAiPolicy } from "../src/core/essay-audit.mjs";
import { applyKnownZeroFeeSchools, buildWaiverHuntPlan } from "../src/core/waiver-hunter.mjs";
import { scanDirectoryForPii } from "../scripts/check-pii.mjs";

test("createEmptyStore produces a valid v1 store", () => {
  const empty = createEmptyStore();
  assert.equal(empty.schemaVersion, 1);
  assert.deepEqual(empty.schools, []);
  assert.equal(StoreSchema.parse(empty).student.gradYear, 2027);
});

test("atomic-store saves, updates, and auto-generates CORE_MEMORY.md", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "admit-os-test-"));
  const storePath = path.join(tmpDir, "private", "store.json");
  const memoryPath = path.join(tmpDir, "CORE_MEMORY.md");

  try {
    const initial = await loadStore(storePath, memoryPath);
    assert.equal(initial.schools.length, 0);

    const updated = await updateStore(
      (draft) => {
        draft.student.name = "Alex Rivera";
        draft.modules.athletics = true;
        draft.goals.push({
          id: "cost",
          label: "Low Net Cost",
          description: "Under $15k/year",
          weight: 9,
        });
        draft.schools.push({
          id: "sample-u",
          name: "Sample University",
          state: "NC",
          fitScore: 92,
          deadlines: { app: "2027-01-15", merit: null, financialAid: null },
        });
      },
      storePath,
      memoryPath
    );

    assert.equal(updated.student.name, "Alex Rivera");
    assert.equal(updated.modules.athletics, true);

    const md = await fs.readFile(memoryPath, "utf8");
    assert.match(md, /Alex Rivera/);
    assert.match(md, /Sample University/);
    assert.match(md, /92\/100/);

    const alerts = computeDeadlineAlerts(updated, "2027-01-01");
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].daysLeft, 14);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("scorecard builds URLs and normalizes API results offline", async () => {
  const url = buildScorecardUrl({
    apiKey: "TEST_KEY",
    query: "Rhodes",
    state: "tn",
    maxNetPrice: 25000,
    limit: 5,
  });
  assert.match(url, /api_key=TEST_KEY/);
  assert.match(url, /school\.state=TN/);
  assert.match(url, /avg_net_price\.overall__lte=25000/);

  const mockFetch = async () => ({
    ok: true,
    status: 200,
    async json() {
      return {
        metadata: { total: 1 },
        results: [
          {
            id: 221351,
            "school.name": "Rhodes College",
            "school.city": "Memphis",
            "school.state": "TN",
            "school.school_url": "www.rhodes.edu",
            "latest.admissions.admission_rate.overall": 0.49,
            "latest.cost.avg_net_price.overall": 24500,
            "latest.student.size": 2000,
          },
        ],
      };
    },
  });

  const res = await searchScorecard({ query: "Rhodes" }, mockFetch);
  assert.equal(res.total, 1);
  assert.equal(res.schools[0].name, "Rhodes College");
  assert.equal(res.schools[0].scorecard.url, "https://www.rhodes.edu");
});

test("essay-audit catches word limits, em-dashes, AI tells, and story overlaps", () => {
  const badEssay =
    "Because I wanted to delve into a tapestry of ideas—and it's not just effort, just growth—my journey was transformative.";
  const report = auditEssayText(badEssay, { wordLimit: 10 });

  assert.equal(report.passed, false);
  assert.ok(report.issues.some((i) => i.code === "WORD_LIMIT_EXCEEDED"));
  assert.ok(report.issues.some((i) => i.code === "EM_DASH_BAN"));
  assert.ok(report.issues.some((i) => i.code === "BECAUSE_SENTENCE_START"));
  assert.ok(report.issues.some((i) => i.code === "AI_TELL"));

  const cleanEssay = "I spent Tuesday afternoons fixing old bikes at the neighborhood co-op.";
  const cleanReport = auditEssayText(cleanEssay, { wordLimit: 50 });
  assert.equal(cleanReport.passed, true);

  const overlaps = findStoryOverlaps([
    { id: "e1", schoolId: "vanderbilt", storiesUsed: ["Bike Co-op"] },
    { id: "e2", schoolId: "vanderbilt", storiesUsed: ["bike co-op", "Lab"] },
  ]);
  assert.equal(overlaps.length, 1);
  assert.equal(overlaps[0].schoolId, "vanderbilt");
});

test("waiver-hunter auto-marks known $0-fee schools, sorts hunt queue, and keeps email clean", () => {
  const store = createEmptyStore();
  store.student.name = "Jordan Lee";
  store.student.highSchool = "Oakridge High School";
  store.schools.push(
    {
      id: "tulane",
      name: "Tulane University",
      state: "LA",
      deadlines: { app: "2027-01-15", merit: null, financialAid: null },
      feeWaiver: { status: "unknown" },
    },
    {
      id: "late-u",
      name: "Late State University",
      state: "FL",
      deadlines: { app: "2027-02-01", merit: null, financialAid: null },
      feeWaiver: { status: "unknown" },
    },
    {
      id: "early-u",
      name: "Early State University",
      state: "GA",
      deadlines: { app: "2027-01-05", merit: null, financialAid: null },
      feeWaiver: { status: "unknown" },
    }
  );

  const applied = applyKnownZeroFeeSchools(store, "2026-12-16");
  assert.equal(applied.updatedCount, 1);
  assert.equal(applied.updatedSchools[0].name, "Tulane University");
  assert.equal(store.schools[0].feeWaiver.status, "free_for_all");

  const plan = buildWaiverHuntPlan(store);
  assert.equal(plan.stats.freeOrWaivedCount, 1);
  assert.equal(plan.stats.needsHuntCount, 2);
  assert.equal(plan.stats.estimatedFeesSaved, 65);
  assert.equal(plan.huntQueue[0].name, "Early State University");
  assert.equal(plan.huntQueue[1].name, "Late State University");
  assert.doesNotMatch(plan.huntQueue[0].waiverRequestEmail.body, /—|--|\nBecause\b/);

  const md = renderMemoryMarkdown(store, "2026-12-16");
  assert.match(md, /App Fee Savings:/);
  assert.match(md, /\$0 Free/);
});

test("PII scanner reports zero findings in admit-os source", async () => {
  const findings = await scanDirectoryForPii(".");
  assert.deepEqual(findings, []);
});

test("KNOWN_AI_POLICIES covers verified .edu admissions tiers and schema defaults", () => {
  for (const key of ["brown", "caltech", "yale", "georgia tech", "princeton", "uc"]) {
    assert.ok(KNOWN_AI_POLICIES[key], `missing policy for ${key}`);
    assert.match(KNOWN_AI_POLICIES[key].url, /\.edu/);
  }
  assert.equal(lookupAiPolicy("Brown University").tier, "L4_strict_zero_ai");
  const parsed = StoreSchema.parse({
    schools: [{ id: "brown", name: "Brown University", aiPolicyTier: "L4_strict_zero_ai" }],
  });
  const md = renderMemoryMarkdown(parsed, "2026-12-27");
  assert.match(md, /\| AI Policy \|/);
  assert.match(md, /L4_strict_zero_ai/);
});

test("Pinker nominalization density check flags heavy -sion/-tion/-ment prose", () => {
  const heavy =
    "The implementation of communication transformation and collaboration organization created determination realization and dedication motivation across every institution situation foundation administration exploration representation presentation celebration contribution expectation participation examination clarification verification qualification in the modern development environment where management evaluation and coordination improvement remain our central priority for leadership advancement.";
  const report = auditEssayText(heavy);
  assert.ok(report.issues.some((i) => i.code === "PINKER_NOMINALIZATION_DENSITY"));
});

test("buildCowenCritiquePrompt enforces zero-rewrite diagnostic rules", () => {
  const prompt = buildCowenCritiquePrompt("I built a weather station in my garage.", "Brown");
  assert.match(prompt, /ZERO-REWRITE DIAGNOSTIC CRITIQUE/);
  assert.match(prompt, /L4_strict_zero_ai/);
  assert.match(prompt, /weather station/);
});
