#!/usr/bin/env node
/**
 * AdmitOS Agent 6: 6-Agent Marketing Fleet Coordinator
 * Coordinates:
 *  1. Inbound SEO Tools Hub (docs/)
 *  2. Admissions YouTube Micro-Creator Finder
 *  3. Short-Form Teardown Video Producer (ads/ready-to-post/)
 *  4. Community Value-First Distribution Scout (Reddit/Bing)
 *  5. Isolated Outbox & Reply Watcher
 *  6. Brand Hygiene & Strict Isolation Auditor
 */

import fs from "node:fs";
import path from "node:path";
import {
  ADS_DIR,
  DATA_DIR,
  DOCS_DIR,
  MARKETING_DIR,
  ROOT_DIR,
  atomicWriteJson,
  findBrandContamination,
  getSentTodayCount,
  loadConfig,
  readJsonSafe,
} from "./lib/autopilot-core.mjs";
import { scanRepliesForOptOutsAndLeads } from "./lib/gmail-bridge.mjs";

const FLEET_STATE_FILE = path.join(DATA_DIR, "fleet-state.json");

function agent1SeoToolsHub() {
  const indexHtml = path.join(DOCS_DIR, "index.html");
  const sitemap = path.join(DOCS_DIR, "sitemap.xml");
  const exists = fs.existsSync(indexHtml) && fs.existsSync(sitemap);
  return {
    agent: "inbound_seo_hub",
    ok: exists,
    publicUrl: loadConfig().publicBaseUrl,
    indexBytes: exists ? fs.statSync(indexHtml).size : 0,
  };
}

function agent2CreatorPipeline() {
  const raw = readJsonSafe(path.join(DATA_DIR, "admissions_creators.json"), { creators: [] });
  const creators = Array.isArray(raw) ? raw : (raw.creators || []);
  const withEmail = creators.filter((c) => c.publicEmailInVideo || c.email);
  return {
    agent: "creator_affiliate_scout",
    ok: creators.length > 0,
    totalCreators: creators.length,
    withPublicEmail: withEmail.length,
  };
}

function agent3VideoPipeline() {
  const mp4s = fs.existsSync(ADS_DIR)
    ? fs.readdirSync(ADS_DIR).filter((f) => f.endsWith(".mp4"))
    : [];
  return {
    agent: "teardown_video_producer",
    ok: mp4s.length > 0,
    stagedVideos: mp4s,
  };
}

function agent4CommunityScout() {
  const q = readJsonSafe(path.join(DATA_DIR, "community-queue.json"), { queue: [] });
  return {
    agent: "community_distribution_scout",
    ok: Array.isArray(q.queue) && q.queue.length > 0,
    queuedReplies: (q.queue || []).length,
    updatedAt: q.updatedAt || null,
  };
}

function agent5OutboxAndReplies() {
  const cfg = loadConfig();
  const replyScan = scanRepliesForOptOutsAndLeads();
  return {
    agent: "isolated_outbox_closer",
    ok: replyScan.ok,
    outreachAccount: cfg.outreachAccount || "draft-only",
    sentToday: getSentTodayCount(cfg.outreachAccount),
    dailyCap: cfg.maxDailySends,
    replyScan,
  };
}

function agent6BrandHygieneAuditor() {
  const contaminated = [];
  const scanTargets = [MARKETING_DIR, DOCS_DIR, path.join(ROOT_DIR, "scripts")];
  for (const dir of scanTargets) {
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir, { recursive: true })) {
      const full = path.join(dir, entry);
      if (!fs.statSync(full).isFile()) continue;
      if (!/\.(mjs|js|py|html|md|json|txt|xml)$/i.test(full)) continue;
      const content = fs.readFileSync(full, "utf8");
      const hits = findBrandContamination(content);
      if (hits.length > 0) {
        contaminated.push({ file: path.relative(ROOT_DIR, full), hits });
      }
    }
  }
  return {
    agent: "brand_hygiene_auditor",
    ok: contaminated.length === 0,
    contaminatedCount: contaminated.length,
    contaminated,
  };
}

export async function runCoordinator() {
  const report = {
    ranAt: new Date().toISOString(),
    agents: {
      seoHub: agent1SeoToolsHub(),
      creators: agent2CreatorPipeline(),
      videos: agent3VideoPipeline(),
      community: agent4CommunityScout(),
      outbox: agent5OutboxAndReplies(),
      hygiene: agent6BrandHygieneAuditor(),
    },
  };
  atomicWriteJson(FLEET_STATE_FILE, report);
  return report;
}

if (process.argv[1]?.endsWith("coordinator.mjs")) {
  runCoordinator()
    .then((report) => console.log(JSON.stringify(report, null, 2)))
    .catch((err) => {
      console.error("COORDINATOR ERROR:", err.message);
      process.exit(1);
    });
}
