import fs from "node:fs/promises";
import path from "node:path";
import {
  loadStore,
  atomicWriteText,
  DEFAULT_STORE_PATH,
  MEMORY_OUTPUT_PATH,
} from "../src/io/atomic-store.mjs";
import { renderMemoryMarkdown } from "../src/core/render-memory.mjs";

const checkOnly = process.argv.includes("--check");
const store = await loadStore(DEFAULT_STORE_PATH, null);
const rendered = renderMemoryMarkdown(store);

if (checkOnly) {
  let existing = "";
  try {
    existing = await fs.readFile(path.resolve(MEMORY_OUTPUT_PATH), "utf8");
  } catch {
    console.error("CORE_MEMORY.md is missing. Run `npm run sync`.");
    process.exit(1);
  }
  if (existing !== rendered) {
    console.error("CORE_MEMORY.md is out of sync with data/private/store.json. Run `npm run sync`.");
    process.exit(1);
  }
  console.log("CORE_MEMORY.md is in sync.");
} else {
  await atomicWriteText(MEMORY_OUTPUT_PATH, rendered);
  console.log(`Synced ${MEMORY_OUTPUT_PATH} from ${DEFAULT_STORE_PATH}.`);
}
