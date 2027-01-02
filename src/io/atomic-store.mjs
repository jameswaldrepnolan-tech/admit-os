import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import {
  CURRENT_SCHEMA_VERSION,
  StoreSchema,
  createEmptyStore,
} from "../schema/store.schema.mjs";
import { renderMemoryMarkdown } from "../core/render-memory.mjs";

export const DEFAULT_STORE_PATH = "data/private/store.json";
export const MEMORY_OUTPUT_PATH = "CORE_MEMORY.md";

const RETRYABLE_RENAME_CODES = new Set(["EPERM", "EBUSY", "EACCES"]);
const writeQueues = new Map();

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function renameWithRetry(srcPath, destPath, maxAttempts = 5) {
  let lastErr;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await fs.rename(srcPath, destPath);
      return;
    } catch (err) {
      lastErr = err;
      if (!RETRYABLE_RENAME_CODES.has(err?.code) || attempt === maxAttempts) {
        throw err;
      }
      await sleep(25 * 2 ** (attempt - 1));
    }
  }
  throw lastErr;
}

export async function atomicWriteText(targetPath, content) {
  const resolved = path.resolve(targetPath);
  const dir = path.dirname(resolved);
  const base = path.basename(resolved);
  await fs.mkdir(dir, { recursive: true });

  const tmpPath = path.join(
    dir,
    `.tmp-${base}-${process.pid}-${crypto.randomUUID()}`
  );

  let fh;
  try {
    fh = await fs.open(tmpPath, "w");
    await fh.writeFile(content, "utf8");
    await fh.sync();
    await fh.close();
    fh = null;
    await renameWithRetry(tmpPath, resolved);
  } catch (err) {
    if (fh) {
      try {
        await fh.close();
      } catch (closeErr) {
        console.warn("[atomic-store] Failed to close temp file handle:", closeErr?.message || closeErr);
      }
    }
    try {
      await fs.unlink(tmpPath);
    } catch (cleanupErr) {
      if (cleanupErr?.code !== "ENOENT") {
        console.warn("[atomic-store] Failed to remove temp file:", cleanupErr?.message || cleanupErr);
      }
    }
    throw err;
  }
}

function enqueueWrite(targetPath, fn) {
  const key = path.resolve(targetPath);
  const prev = writeQueues.get(key) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  const settled = next.finally(() => {
    if (writeQueues.get(key) === settled) {
      writeQueues.delete(key);
    }
  });
  writeQueues.set(key, settled);
  return next;
}

async function quarantineCorruptFile(storePath, rawText) {
  const resolved = path.resolve(storePath);
  const backupsDir = path.join(path.dirname(resolved), "backups");
  await fs.mkdir(backupsDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const quarantinePath = path.join(
    backupsDir,
    `corrupt-${stamp}-${crypto.randomUUID().slice(0, 6)}.json`
  );
  await atomicWriteText(quarantinePath, rawText);
  return quarantinePath;
}

export async function loadStore(storePath = DEFAULT_STORE_PATH, memoryPath = MEMORY_OUTPUT_PATH) {
  const resolved = path.resolve(storePath);
  try {
    const raw = await fs.readFile(resolved, "utf8");
    let parsedJson;
    try {
      parsedJson = JSON.parse(raw);
    } catch (parseErr) {
      const qPath = await quarantineCorruptFile(resolved, raw);
      throw new Error(`Corrupt JSON in ${storePath} (quarantined to ${qPath}): ${parseErr.message}`);
    }
    return StoreSchema.parse(parsedJson);
  } catch (err) {
    if (err?.code === "ENOENT") {
      const empty = createEmptyStore();
      await saveStore(empty, storePath, memoryPath);
      return empty;
    }
    throw err;
  }
}

export async function saveStore(
  nextData,
  storePath = DEFAULT_STORE_PATH,
  memoryPath = MEMORY_OUTPUT_PATH
) {
  return enqueueWrite(storePath, async () => {
    const normalized = StoreSchema.parse({
      ...nextData,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      updatedAt: new Date().toISOString(),
    });
    const jsonText = JSON.stringify(normalized, null, 2) + "\n";
    await atomicWriteText(storePath, jsonText);
    if (memoryPath) {
      const md = renderMemoryMarkdown(normalized);
      await atomicWriteText(memoryPath, md);
    }
    return normalized;
  });
}

export async function updateStore(
  mutator,
  storePath = DEFAULT_STORE_PATH,
  memoryPath = MEMORY_OUTPUT_PATH
) {
  return enqueueWrite(storePath, async () => {
    const current = await loadStore(storePath, memoryPath);
    const draft = structuredClone(current);
    const updated = (await mutator(draft)) ?? draft;
    const normalized = StoreSchema.parse({
      ...updated,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      updatedAt: new Date().toISOString(),
    });
    const jsonText = JSON.stringify(normalized, null, 2) + "\n";
    await atomicWriteText(storePath, jsonText);
    if (memoryPath) {
      const md = renderMemoryMarkdown(normalized);
      await atomicWriteText(memoryPath, md);
    }
    return normalized;
  });
}
