#!/usr/bin/env node
/**
 * AdmitOS Agent 3: Parameterized Short-Form Teardown Producer
 * Pulls Outside-In (35% Zoom-Out / 50% Bridge & Proof / 15% Zoom-In) scenarios
 * from content-scheduler.mjs, renders 1080x1920 Retina MP4s via Chromium + edge-tts + FFmpeg,
 * and verifies video, audio, and duration via ffprobe.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import {
  ADS_DIR,
  MARKETING_DIR,
  assertBrandIsolation,
} from "./lib/autopilot-core.mjs";
import { writeContentManifest } from "./content-scheduler.mjs";

const RENDER_SCRIPT = path.join(MARKETING_DIR, "render_short.py");

export function probeVideo(mp4Path) {
  const out = execFileSync(
    "ffprobe",
    ["-v", "error", "-show_entries", "stream=codec_type,width,height", "-show_entries", "format=duration", "-of", "json", mp4Path],
    { encoding: "utf8", timeout: 20000 }
  );
  const data = JSON.parse(out);
  const streams = data.streams || [];
  const video = streams.find((s) => s.codec_type === "video");
  const audio = streams.find((s) => s.codec_type === "audio");
  const duration = Number(data.format?.duration || 0);
  return {
    ok: Boolean(video && audio && video.width === 1080 && video.height === 1920 && duration >= 10 && duration <= 60),
    width: video?.width || 0,
    height: video?.height || 0,
    hasAudio: Boolean(audio),
    duration: Number(duration.toFixed(2)),
    bytes: fs.statSync(mp4Path).size,
  };
}

export async function produceTeardowns({ limit = 1, previewPng = "" } = {}) {
  fs.mkdirSync(ADS_DIR, { recursive: true });
  const manifest = writeContentManifest();
  const scenarios = manifest.scenarios.slice(0, Math.max(1, limit));
  const pyBin = process.platform === "win32" ? "python" : "python3";
  const produced = [];

  for (let i = 0; i < scenarios.length; i++) {
    const sc = scenarios[i];
    assertBrandIsolation(JSON.stringify(sc), `scenario-${sc.id}`);
    const outMp4 = path.join(ADS_DIR, `admitos-${sc.id}.mp4`);
    const tmpJson = path.join(os.tmpdir(), `admitos-sc-${process.pid}-${i}.json`);
    fs.writeFileSync(tmpJson, JSON.stringify(sc), "utf8");
    try {
      const cmdArgs = [RENDER_SCRIPT, "--scenario-json", tmpJson, "--out", outMp4];
      if (i === 0 && previewPng) {
        cmdArgs.push("--preview-png", previewPng);
      }
      execFileSync(pyBin, cmdArgs, { encoding: "utf8", timeout: 180000, stdio: "inherit" });
    } finally {
      try {
        if (fs.existsSync(tmpJson)) fs.unlinkSync(tmpJson);
      } catch {}
    }
    const qa = probeVideo(outMp4);
    if (!qa.ok) {
      throw new Error(`Video QA failed for ${outMp4}: ${JSON.stringify(qa)}`);
    }
    produced.push({ id: sc.id, layer: sc.layer, path: outMp4, qa });
  }

  return { ok: true, count: produced.length, produced };
}

if (process.argv[1]?.endsWith("produce-teardowns.mjs")) {
  const args = process.argv.slice(2);
  const idx = args.indexOf("--limit");
  const limit = idx !== -1 ? Math.max(1, Number(args[idx + 1] || 1)) : 1;
  const pIdx = args.indexOf("--preview-png");
  const previewPng = pIdx !== -1 ? String(args[pIdx + 1] || "") : "";
  produceTeardowns({ limit, previewPng })
    .then((res) => console.log(JSON.stringify(res, null, 2)))
    .catch((err) => {
      console.error("PRODUCE TEARDOWNS ERROR:", err.message);
      process.exit(1);
    });
}
