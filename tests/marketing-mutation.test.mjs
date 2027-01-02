import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

const MUTATIONS = [
  {
    name: "rip_out_brand_inbox_isolation",
    file: "marketing/lib/autopilot-core.mjs",
    find: "if (BLOCKED_INBOX_LOCALS.has(local)) {",
    replace: "if (false) {",
  },
  {
    name: "rip_out_pid_liveness_check",
    file: "marketing/lib/autopilot-core.mjs",
    find: "export function isPidAlive(pid) {",
    replace: "export function isPidAlive(pid) { return true;",
  },
  {
    name: "break_bounce_throttle",
    file: "marketing/lib/autopilot-core.mjs",
    find: "if (bounceCount >= 2 || spamWarnings >= 1) {",
    replace: "if (false) {",
  },
  {
    name: "break_suppression_check",
    file: "marketing/lib/autopilot-core.mjs",
    find: "export function isSuppressed(email) {",
    replace: "export function isSuppressed(email) { return false;",
  },
  {
    name: "break_dedup_check",
    file: "marketing/lib/autopilot-core.mjs",
    find: "export function hasAlreadySent(email, slug) {",
    replace: "export function hasAlreadySent(email, slug) { return false;",
  },
  {
    name: "break_voice_emdash_guard",
    file: "marketing/lib/outreach-engine.mjs",
    find: "if (/\\u2014|--/.test(str)) {",
    replace: "if (false) {",
  },
  {
    name: "break_no_ai_essay_writing_guard",
    file: "marketing/lib/outreach-engine.mjs",
    find: "if (/(?<!never\\s)(?<!not\\s)(?<!without\\s)\\b(?:re)?write(?:s|ing)?\\s+(?:(?:an?|your|student|college|full)\\s+){0,3}essays?\\b/i.test(str)) {",
    replace: "if (false) {",
  },
  {
    name: "break_touch1_zero_links_guard",
    file: "marketing/lib/outreach-engine.mjs",
    find: "if (!allowLinks && /https?:\\/\\//i.test(str)) {",
    replace: "if (false) {",
  },
  {
    name: "break_zero_ad_spend_guard",
    file: "marketing/content-scheduler.mjs",
    find: "if (manifest.adSpendUsd !== 0) {",
    replace: "if (false) {",
  },
];

function runMutations() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "admitos-mut-"));
  try {
    copyDir(path.join(ROOT_DIR, "marketing"), path.join(tmpRoot, "marketing"));
    copyDir(path.join(ROOT_DIR, "src"), path.join(tmpRoot, "src"));
    fs.mkdirSync(path.join(tmpRoot, "tests"), { recursive: true });
    fs.mkdirSync(path.join(tmpRoot, "data", "marketing"), { recursive: true });
    fs.writeFileSync(path.join(tmpRoot, "package.json"), JSON.stringify({ type: "module" }), "utf8");
    fs.copyFileSync(
      path.join(ROOT_DIR, "tests", "marketing-both-ways.test.mjs"),
      path.join(tmpRoot, "tests", "marketing-both-ways.test.mjs")
    );

    const cleanEnv = { ...process.env };
    delete cleanEnv.NODE_TEST_CONTEXT;

    // Baseline must pass cleanly and actually execute all 5 both-ways tests
    const baseOut = execFileSync("node", ["tests/marketing-both-ways.test.mjs"], {
      cwd: tmpRoot,
      env: cleanEnv,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    assert.match(baseOut, /pass 5/, "Baseline must actually execute all 5 both-ways tests");

    for (const mut of MUTATIONS) {
      const target = path.join(tmpRoot, mut.file);
      const original = fs.readFileSync(target, "utf8");
      assert.ok(original.includes(mut.find), `Mutation anchor not found: ${mut.name}`);

      fs.writeFileSync(target, original.replace(mut.find, mut.replace), "utf8");
      let failed = false;
      try {
        execFileSync("node", ["tests/marketing-both-ways.test.mjs"], {
          cwd: tmpRoot,
          env: cleanEnv,
          stdio: "pipe",
        });
      } catch {
        failed = true;
      } finally {
        fs.writeFileSync(target, original, "utf8");
      }
      assert.equal(failed, true, `SURVIVED MUTATION: ${mut.name} was not caught!`);
    }
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

test("proven-red mutation suite catches all 9 injected marketing guard bugs", () => {
  runMutations();
});

if (process.argv[1]?.endsWith("marketing-mutation.test.mjs")) {
  runMutations();
  console.log(`ALL ${MUTATIONS.length}/${MUTATIONS.length} PROVEN-RED MUTATIONS CAUGHT`);
}
