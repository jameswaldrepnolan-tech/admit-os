import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  loadStore,
  saveStore,
  updateStore,
  DEFAULT_STORE_PATH,
  MEMORY_OUTPUT_PATH,
} from "../io/atomic-store.mjs";
import { computeDeadlineAlerts } from "../core/render-memory.mjs";
import { searchScorecard } from "../core/scorecard.mjs";
import { auditEssayText, findStoryOverlaps } from "../core/essay-audit.mjs";
import { applyKnownZeroFeeSchools, buildWaiverHuntPlan } from "../core/waiver-hunter.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UI_DIR = path.resolve(__dirname, "../ui");
const MAX_BODY_BYTES = 25 * 1024 * 1024; // 25 MB for voice memo uploads

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

async function readJsonBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > MAX_BODY_BYTES) {
      throw new Error("Request body exceeds 25 MB limit.");
    }
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? JSON.parse(text) : {};
}

function sanitizeFilename(name) {
  const base = path.basename(String(name || "ramble.webm"));
  return base.replace(/[^a-zA-Z0-9._-]/g, "_");
}

export function createAppServer(options = {}) {
  const storePath = options.storePath || DEFAULT_STORE_PATH;
  const memoryPath = options.memoryPath || MEMORY_OUTPUT_PATH;

  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || "/", `http://${req.headers.host || "127.0.0.1"}`);
      const pathname = url.pathname;

      // API Routes
      if (pathname === "/api/state" && req.method === "GET") {
        const store = await loadStore(storePath, memoryPath);
        const alerts = computeDeadlineAlerts(store);
        return sendJson(res, 200, { store, alerts });
      }

      if (pathname === "/api/state" && req.method === "PUT") {
        const body = await readJsonBody(req);
        const nextStore = await saveStore(body, storePath, memoryPath);
        const alerts = computeDeadlineAlerts(nextStore);
        return sendJson(res, 200, { store: nextStore, alerts });
      }

      if (pathname === "/api/intake/ramble" && req.method === "POST") {
        const body = await readJsonBody(req);
        const transcript = String(body.transcript || "").trim();
        let savedAudioRelPath = null;

        if (body.audioBase64 && typeof body.audioBase64 === "string") {
          const cleanB64 = body.audioBase64.replace(/^data:[^;]+;base64,/, "");
          const buf = Buffer.from(cleanB64, "base64");
          const intakeDir = path.resolve(path.dirname(storePath), "intake");
          await fs.mkdir(intakeDir, { recursive: true });
          const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
          const safeName = `${stamp}-${sanitizeFilename(body.fileName || "ramble.webm")}`;
          const dest = path.join(intakeDir, safeName);
          await fs.writeFile(dest, buf);
          savedAudioRelPath = `data/private/intake/${safeName}`;
        }

        const updated = await updateStore(
          (draft) => {
            if (transcript) {
              draft.student.rambleTranscript = transcript;
            }
            if (savedAudioRelPath) {
              draft.student.rambleAudioFiles.push(savedAudioRelPath);
            }
            return draft;
          },
          storePath,
          memoryPath
        );

        return sendJson(res, 200, {
          store: updated,
          savedAudioPath: savedAudioRelPath,
        });
      }

      if (pathname === "/api/scorecard/search" && req.method === "GET") {
        const q = url.searchParams.get("q") || "";
        const state = url.searchParams.get("state") || "";
        const maxPrice = url.searchParams.get("maxPrice") || "";
        const limit = url.searchParams.get("limit") || "12";
        const data = await searchScorecard({
          query: q,
          state,
          maxNetPrice: maxPrice ? Number(maxPrice) : undefined,
          limit: Number(limit),
        });
        return sendJson(res, 200, data);
      }

      if (pathname === "/api/waivers/hunt" && req.method === "GET") {
        const store = await loadStore(storePath, memoryPath);
        return sendJson(res, 200, buildWaiverHuntPlan(store));
      }

      if (pathname === "/api/waivers/apply-known" && req.method === "POST") {
        let applied = { updatedCount: 0, updatedSchools: [] };
        const updatedStore = await updateStore(
          (draft) => {
            applied = applyKnownZeroFeeSchools(draft);
            return draft;
          },
          storePath,
          memoryPath
        );
        return sendJson(res, 200, {
          ...applied,
          store: updatedStore,
          plan: buildWaiverHuntPlan(updatedStore),
        });
      }

      if (pathname === "/api/essay/audit" && req.method === "POST") {
        const body = await readJsonBody(req);
        const result = auditEssayText(body.text || "", {
          wordLimit: body.wordLimit ? Number(body.wordLimit) : null,
          charLimit: body.charLimit ? Number(body.charLimit) : null,
        });
        const store = await loadStore(storePath, memoryPath);
        const overlaps = findStoryOverlaps(store.essays);
        return sendJson(res, 200, { ...result, overlaps });
      }

      // Static UI files
      const reqRel = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
      const targetFile = path.resolve(UI_DIR, reqRel);
      if (!targetFile.startsWith(UI_DIR)) {
        res.writeHead(403);
        return res.end("Forbidden");
      }

      try {
        const content = await fs.readFile(targetFile);
        const ext = path.extname(targetFile).toLowerCase();
        res.writeHead(200, {
          "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
        });
        return res.end(content);
      } catch (err) {
        if (err?.code === "ENOENT") {
          res.writeHead(404);
          return res.end("Not found");
        }
        throw err;
      }
    } catch (err) {
      return sendJson(res, 500, { error: err?.message || "Internal server error" });
    }
  });
}

const isMain =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  const port = Number(process.env.PORT || 3456);
  const server = createAppServer();
  server.listen(port, "127.0.0.1", () => {
    console.log(`AdmitOS dashboard running at http://127.0.0.1:${port}`);
  });
}
