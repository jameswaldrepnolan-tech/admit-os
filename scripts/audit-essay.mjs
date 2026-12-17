import fs from "node:fs/promises";
import { auditEssayText } from "../src/core/essay-audit.mjs";

function parseArgs(argv) {
  const opts = { file: null, wordLimit: null, charLimit: null };
  for (let i = 0; i < argv.length; i++) {
    const t = argv[i];
    if (t === "--word-limit") opts.wordLimit = Number(argv[++i]);
    else if (t === "--char-limit") opts.charLimit = Number(argv[++i]);
    else if (!t.startsWith("--") && !opts.file) opts.file = t;
  }
  return opts;
}

const opts = parseArgs(process.argv.slice(2));
if (!opts.file) {
  console.error("Usage: node scripts/audit-essay.mjs <essay-file> [--word-limit 650] [--char-limit 3500]");
  process.exit(1);
}

const text = await fs.readFile(opts.file, "utf8");
const report = auditEssayText(text, opts);

console.log(`Words: ${report.words} | Characters: ${report.chars} | Status: ${report.passed ? "PASS" : "ISSUES FOUND"}`);
for (const issue of report.issues) {
  console.log(`[${issue.severity.toUpperCase()}] ${issue.code}: ${issue.message}`);
}
if (report.errorCount > 0) {
  process.exit(1);
}
