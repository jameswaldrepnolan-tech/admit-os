import fs from "node:fs/promises";
import path from "node:path";

const IGNORE_DIRS = new Set(["node_modules", ".git", "data", "backups"]);
const IGNORE_FILES = new Set([".env", "CORE_MEMORY.md"]);

const SECRET_OR_PII_PATTERNS = [
  { label: "Email address", regex: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g },
  { label: "US Phone number", regex: /\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/g },
  { label: "SSN pattern", regex: /\b\d{3}-\d{2}-\d{4}\b/g },
  { label: "API Key / Secret", regex: /\b(?:sk-[a-zA-Z0-9]{20,}|ghp_[a-zA-Z0-9]{20,}|AIza[0-9A-Za-z_-]{25,})\b/g },
];

export async function scanDirectoryForPii(rootDir = ".") {
  const findings = [];

  async function walk(dir) {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (IGNORE_DIRS.has(entry.name)) continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
        continue;
      }
      if (IGNORE_FILES.has(entry.name)) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (![".mjs", ".js", ".json", ".md", ".html", ".css", ".yml", ".yaml", ".txt"].includes(ext)) {
        continue;
      }

      const content = await fs.readFile(fullPath, "utf8");
      for (const pat of SECRET_OR_PII_PATTERNS) {
        const matches = content.match(pat.regex);
        if (matches) {
          // Allow obvious example placeholders
          const realMatches = matches.filter((m) => !/example\.com|your_|DEMO_KEY/i.test(m));
          if (realMatches.length > 0) {
            findings.push({
              file: fullPath,
              type: pat.label,
              sample: realMatches[0],
            });
          }
        }
      }
    }
  }

  await walk(path.resolve(rootDir));
  return findings;
}

import { fileURLToPath } from "node:url";

const SCRIPT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const findings = await scanDirectoryForPii(SCRIPT_ROOT);
  if (findings.length > 0) {
    console.error("PII / Secret check FAILED:");
    for (const f of findings) {
      console.error(`- ${f.file}: ${f.type} (${f.sample})`);
    }
    process.exit(1);
  }
  console.log("PII / Secret check passed: 0 findings in tracked source files.");
}
