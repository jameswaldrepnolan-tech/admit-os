#!/usr/bin/env python3
"""
AdmitOS Agent 3: Linear & Apple Keynote Chromium Motion Engine (1080x1920 Retina, 24fps)

Zero Pillow boxes, zero AI-essay-writing pitches, zero generic SaaS slides.
Renders in real Headless Chromium (Playwright) with:
  - Precision dark editorial card aesthetic (1px hairlines, subtle radial studio light)
  - Real Inter + JetBrains Mono typography with tabular-nums animated Score / Savings counter
  - Crisp Before vs After admissions diagnostic morph
  - Real neural voiceover (edge-tts AndrewMultilingualNeural, $0) + Liquid Glass subtitles
"""

from __future__ import annotations

import argparse
import asyncio
import html as html_lib
import json
import subprocess
import tempfile
import wave
from pathlib import Path

import edge_tts
import numpy as np
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
READY_DIR = ROOT / "ads" / "ready-to-post"
READY_DIR.mkdir(parents=True, exist_ok=True)

W, H = 540, 960  # device_scale_factor=2 -> 1080x1920 Retina
FPS = 24
VOICE = "en-US-AndrewMultilingualNeural"

DEFAULT_SCENARIO = {
    "layer": "bridge_proof",
    "curiosity_banner": "45 colleges charge $0 to apply right now",
    "kicker_before": "Before · Application Fees",
    "kicker_after": "After · AdmitOS Waiver Hunter",
    "headline": "Why applying to 12 colleges quietly costs $780",
    "pill_before": "12 APPS · $780 IN FEES",
    "pill_after": "45 VERIFIED $0-FEE SCHOOLS",
    "score_label": "Savings",
    "score_before": "$0",
    "score_after": "$520+",
    "field_label_before": "Common Mistakes",
    "field_label_after": "Zero-Fee + Waiver Plan",
    "main_before": "Paying $65 to $85 per portal without checking zero-fee lists or info-session waivers",
    "main_after": "Tulane, Colby, Grinnell, Wellesley & Case Western charge $0 plus instant waiver scripts",
    "metric_val_before": "$780",
    "metric_sub_before": "Out-of-pocket fees",
    "metric_val_after": "$195",
    "metric_sub_after": "Saved $585 before submit",
    "rows_before": [
      "4 schools on your list already have a $0 application fee",
      "Missed virtual info-session waiver codes worth $65 each"
    ],
    "rows_after": [
      "Auto-matched 45 verified $0-fee U.S. colleges in 2 seconds",
      "Polite admissions waiver inquiry queued by earliest deadline"
    ],
    "note_before": "Most seniors pay full sticker fees across reach and safety apps out of habit.",
    "note_after": "Open-source AdmitOS runs locally on your laptop. Free link in bio.",
    "vo_text": (
      "Applying to twelve colleges quietly costs nearly eight hundred dollars in application fees alone. "
      "Most seniors pay sixty five dollars per portal without realizing four schools on their list already charge zero dollars, "
      "and others hand out waiver codes just for attending an online info session. "
      "AdmitOS checks forty five verified zero fee schools instantly and queues clean waiver requests by your earliest deadline. "
      "Keep that money in your pocket before you submit a single form."
    ),
}


async def _make_vo(text: str, out_mp3: Path) -> tuple[float, list[dict]]:
    words, chunks = [], []
    for attempt in range(4):
        try:
            words, chunks = [], []
            comm = edge_tts.Communicate(text, VOICE, rate="+6%", boundary="WordBoundary")
            async for ch in comm.stream():
                if ch.get("type") == "audio":
                    chunks.append(ch["data"])
                elif ch.get("type") == "WordBoundary":
                    s = ch["offset"] / 10_000_000.0
                    d = ch["duration"] / 10_000_000.0
                    words.append({"text": ch["text"], "start": s + 0.15, "end": s + d + 0.15})
            if chunks:
                break
        except Exception:
            await asyncio.sleep(2.0 * (attempt + 1))
    if not chunks:
        raise RuntimeError("edge-tts returned no audio chunks.")
    out_mp3.write_bytes(b"".join(chunks))
    dur = float(
        subprocess.check_output(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(out_mp3)],
            text=True,
        ).strip()
    )
    return dur, words


def _group(words: list[dict], max_w: int = 5) -> list[dict]:
    groups, cur = [], []
    for w in words:
        cur.append(w)
        if len(cur) >= max_w or (w["text"].strip().endswith((".", "!", "?", ",")) and len(cur) >= 3):
            groups.append({"text": " ".join(x["text"] for x in cur), "start": cur[0]["start"], "end": cur[-1]["end"] + 0.14})
            cur = []
    if cur:
        groups.append({"text": " ".join(x["text"] for x in cur), "start": cur[0]["start"], "end": cur[-1]["end"] + 0.2})
    return groups


def _make_subtle_bed(dur: float, out_wav: Path) -> None:
    sr = 44100
    n = int(sr * dur)
    t = np.linspace(0, dur, n, endpoint=False, dtype=np.float32)
    beat = np.exp(-((t % 0.6) * 9.0)) * np.sin(2 * np.pi * 65.4 * t) * 0.20
    pad = (np.sin(2 * np.pi * 220 * t) + 0.6 * np.sin(2 * np.pi * 261.63 * t) + 0.5 * np.sin(2 * np.pi * 329.63 * t)) * 0.04
    mix = beat + pad
    mix[-int(0.8 * sr):] *= np.linspace(1, 0, int(0.8 * sr), dtype=np.float32)
    pcm16 = (np.clip(mix, -1.0, 1.0) * 14000).astype(np.int16)
    with wave.open(str(out_wav), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm16.tobytes())


HTML_TEMPLATE = r"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600&display=swap" rel="stylesheet">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 540px; height: 960px; overflow: hidden;
    background: #0b1117;
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", sans-serif;
    color: #f8f5ee;
    -webkit-font-smoothing: antialiased;
  }
  .stage {
    position: relative; width: 540px; height: 960px; overflow: hidden;
    background:
      radial-gradient(620px 440px at 50% 18%, rgba(200,90,50,0.14), transparent 72%),
      #0b1117;
  }
  .grid-bg {
    position: absolute; inset: 0; opacity: 0.20;
    background-image:
      linear-gradient(to right, rgba(248,245,238,0.05) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(248,245,238,0.05) 1px, transparent 1px);
    background-size: 45px 45px;
    mask-image: radial-gradient(ellipse 80% 60% at 50% 45%, black 35%, transparent 100%);
  }
  .header { position: absolute; top: 56px; left: 34px; right: 34px; text-align: center; }
  .curiosity-banner {
    display: inline-block; max-width: 472px; padding: 7px 14px; margin-bottom: 12px;
    border-radius: 10px; background: rgba(200, 90, 50, 0.16);
    border: 1px solid rgba(200, 90, 50, 0.42);
    font-size: 12px; font-weight: 700; letter-spacing: 0.02em; color: #fed7aa;
  }
  .kicker {
    display: inline-flex; align-items: center; gap: 7px;
    padding: 5px 12px; border-radius: 999px;
    background: rgba(255,255,255,0.06);
    border: 1px solid rgba(255,255,255,0.12);
    font-size: 11px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase;
    color: #d5dde5; margin-bottom: 10px;
  }
  .dot { width: 6px; height: 6px; border-radius: 999px; background: #ef4444; }
  .h1 {
    font-size: 29px; line-height: 1.14; font-weight: 700; letter-spacing: -0.03em; color: #f8f5ee;
  }
  .card {
    position: absolute; top: 248px; left: 30px; right: 30px;
    border-radius: 24px; padding: 24px;
    background: linear-gradient(180deg, rgba(24,34,45,0.95) 0%, rgba(15,23,31,0.98) 100%);
    border: 1px solid rgba(248,245,238,0.12);
    box-shadow: 0 30px 70px rgba(0,0,0,0.65), inset 0 1px 0 rgba(255,255,255,0.08);
  }
  .card-top {
    display: flex; justify-content: space-between; align-items: center;
    padding-bottom: 16px; margin-bottom: 16px;
    border-bottom: 1px solid rgba(255,255,255,0.09);
  }
  .status-pill {
    padding: 6px 12px; border-radius: 999px;
    font-family: "JetBrains Mono", monospace;
    font-size: 11px; font-weight: 600; letter-spacing: 0.04em;
  }
  .status-bad { background: rgba(239,68,68,0.15); color: #fca5a5; border: 1px solid rgba(239,68,68,0.32); }
  .status-good { background: rgba(45,106,79,0.28); color: #86efac; border: 1px solid rgba(129,178,154,0.4); }
  .score-lbl { font-size: 11px; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.08em; text-align: right; }
  .score-num {
    font-family: "JetBrains Mono", monospace;
    font-size: 24px; font-weight: 600; font-variant-numeric: tabular-nums; text-align: right;
  }
  .field-lbl {
    font-size: 11px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase;
    color: #94a3b8; margin-bottom: 7px;
  }
  .main-wrap { position: relative; margin-bottom: 16px; }
  .main-txt {
    font-size: 18px; line-height: 1.35; font-weight: 600; letter-spacing: -0.02em;
    color: #f8f5ee;
  }
  .slash-svg {
    position: absolute; inset: -4px -6px; width: calc(100% + 12px); height: calc(100% + 8px);
    pointer-events: none;
  }
  .meta-row {
    display: flex; align-items: baseline; justify-content: space-between;
    padding: 14px 16px; border-radius: 14px;
    background: rgba(255,255,255,0.035);
    border: 1px solid rgba(255,255,255,0.08);
    margin-bottom: 16px;
  }
  .metric-val { font-family: "JetBrains Mono", monospace; font-size: 27px; font-weight: 700; font-variant-numeric: tabular-nums; }
  .metric-sub { font-size: 13px; font-weight: 500; }
  .audit-list { display: flex; flex-direction: column; gap: 10px; }
  .audit-row {
    display: flex; align-items: flex-start; gap: 10px;
    padding: 11px 14px; border-radius: 12px;
    font-size: 13px; line-height: 1.38;
  }
  .row-bad { background: rgba(239,68,68,0.09); border: 1px solid rgba(239,68,68,0.22); color: #fecaca; }
  .row-good { background: rgba(45,106,79,0.22); border: 1px solid rgba(129,178,154,0.32); color: #dcfce7; }
  .note-box {
    margin-top: 14px; padding: 12px 14px; border-radius: 12px;
    background: rgba(255,255,255,0.03);
    border: 1px solid rgba(255,255,255,0.07);
    font-size: 12.5px; line-height: 1.45; color: #cbd5e1;
  }
  #captionWrap {
    position: absolute; bottom: 122px; left: 32px; right: 32px;
    display: flex; justify-content: center; opacity: 0;
  }
  #captionPill {
    padding: 10px 18px; border-radius: 14px;
    background: rgba(15, 23, 31, 0.84);
    backdrop-filter: blur(20px);
    border: 1px solid rgba(248,245,238,0.14);
    color: #f8f5ee;
    font-size: 19px; font-weight: 500; line-height: 1.28; letter-spacing: -0.015em;
    text-align: center; max-width: 460px;
    box-shadow: 0 12px 32px rgba(0,0,0,0.45);
  }
</style>
</head>
<body>
<div class="stage">
  <div class="grid-bg"></div>
  <div class="header">
    <div class="curiosity-banner" id="curiosityBanner"></div>
    <div><div class="kicker"><span class="dot" id="kickerDot"></span><span id="kickerTxt">AdmitOS Diagnostic</span></div></div>
    <div class="h1" id="headlineTxt"></div>
  </div>
  <div class="card">
    <div class="card-top">
      <div class="status-pill status-bad" id="statusPill"></div>
      <div>
        <div class="score-lbl" id="scoreLbl"></div>
        <div class="score-num" id="scoreNum"></div>
      </div>
    </div>
    <div class="field-lbl" id="fieldLbl"></div>
    <div class="main-wrap">
      <div class="main-txt" id="mainTxt"></div>
      <svg class="slash-svg" id="slashSvg" viewBox="0 0 420 72" preserveAspectRatio="none">
        <line id="slashLine" x1="8" y1="54" x2="412" y2="18" stroke="#ef4444" stroke-width="4" stroke-linecap="round" stroke-dasharray="430" stroke-dashoffset="430" opacity="0.88" />
      </svg>
    </div>
    <div class="meta-row">
      <div class="metric-val" id="metricVal"></div>
      <div class="metric-sub" id="metricSub"></div>
    </div>
    <div class="audit-list" id="auditList"></div>
    <div class="note-box" id="noteBox"></div>
  </div>
  <div id="captionWrap"><div id="captionPill"></div></div>
</div>
<script>
const SC = __SCENARIO_JSON__;
const CAPS = __CAPS_JSON__;
const MORPH_AT = __MORPH_AT__;

const SVG_X = '<svg width="16" height="16" style="flex-shrink:0;margin-top:2px" viewBox="0 0 24 24" fill="none" stroke="#f87171" stroke-width="2.4" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
const SVG_OK = '<svg width="16" height="16" style="flex-shrink:0;margin-top:2px" viewBox="0 0 24 24" fill="none" stroke="#86efac" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';

document.getElementById('headlineTxt').textContent = SC.headline;
document.getElementById('scoreLbl').textContent = SC.score_label;
const bannerEl = document.getElementById('curiosityBanner');
if (SC.curiosity_banner) { bannerEl.textContent = SC.curiosity_banner; } else { bannerEl.style.display = 'none'; }

window.setFrameTime = function(t) {
  const isAfter = t >= MORPH_AT;
  const cardEl = document.querySelector('.card');
  const introP = Math.min(1, t / 0.42);
  const introEase = 1 - Math.pow(1 - introP, 3);
  cardEl.style.transform = `translateY(${((1 - introEase) * 28).toFixed(1)}px) scale(${(0.96 + 0.04 * introEase).toFixed(4)})`;
  cardEl.style.opacity = `${(0.35 + 0.65 * introEase).toFixed(3)}`;

  const slashSvg = document.getElementById('slashSvg');
  const slashLine = document.getElementById('slashLine');
  const slashP = Math.max(0, Math.min(1, (t - 0.35) / 0.70));
  const slashStep = Math.round(slashP * 8);

  const kDot = document.getElementById('kickerDot');
  const kTxt = document.getElementById('kickerTxt');
  const sp = document.getElementById('statusPill');
  const sn = document.getElementById('scoreNum');
  const fl = document.getElementById('fieldLbl');
  const mt = document.getElementById('mainTxt');
  const mv = document.getElementById('metricVal');
  const ms = document.getElementById('metricSub');
  const al = document.getElementById('auditList');
  const nb = document.getElementById('noteBox');

  if (!isAfter) {
    slashSvg.style.display = 'block';
    slashLine.setAttribute('stroke-dashoffset', String(Math.round(430 * (1 - slashP))));
    kDot.style.background = '#ef4444';
    kTxt.textContent = SC.kicker_before;
    sp.className = 'status-pill status-bad';
    sp.textContent = SC.pill_before;
    sn.style.color = '#fca5a5';
    sn.textContent = SC.score_before;
    fl.textContent = SC.field_label_before;
    mt.textContent = SC.main_before;
    mv.textContent = SC.metric_val_before;
    mv.style.color = '#f8f5ee';
    ms.textContent = SC.metric_sub_before;
    ms.style.color = '#fca5a5';
    al.innerHTML = '';
    SC.rows_before.forEach(r => {
      const row = document.createElement('div');
      row.className = 'audit-row row-bad';
      row.innerHTML = SVG_X;
      const span = document.createElement('span');
      span.textContent = r;
      row.appendChild(span);
      al.appendChild(row);
    });
    nb.textContent = SC.note_before;
  } else {
    slashSvg.style.display = 'none';
    kDot.style.background = '#81b29a';
    kTxt.textContent = SC.kicker_after;
    sp.className = 'status-pill status-good';
    sp.textContent = SC.pill_after;
    sn.style.color = '#86efac';
    sn.textContent = SC.score_after;
    fl.textContent = SC.field_label_after;
    mt.textContent = SC.main_after;
    mv.textContent = SC.metric_val_after;
    mv.style.color = '#86efac';
    ms.textContent = SC.metric_sub_after;
    ms.style.color = '#86efac';
    al.innerHTML = '';
    SC.rows_after.forEach(r => {
      const row = document.createElement('div');
      row.className = 'audit-row row-good';
      row.innerHTML = SVG_OK;
      const span = document.createElement('span');
      span.textContent = r;
      row.appendChild(span);
      al.appendChild(row);
    });
    nb.textContent = SC.note_after;
  }

  const cw = document.getElementById('captionWrap');
  const cp = document.getElementById('captionPill');
  let active = '';
  for (const g of CAPS) {
    if (t >= g.start && t <= g.end) { active = g.text; break; }
  }
  if (active) { cp.textContent = active; cw.style.opacity = '1'; }
  else { cw.style.opacity = '0'; }
  return [isAfter ? 'A' : (introP < 1 ? `I${Math.round(introP * 6)}` : `B${slashStep}`), active].join('|');
};
</script>
</body>
</html>
"""


def render_teardown(scenario: dict, out_mp4: Path, preview_png: Path | None = None) -> dict:
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    vo_text = str(scenario.get("vo_text") or DEFAULT_SCENARIO["vo_text"]).strip()

    with tempfile.TemporaryDirectory(prefix="admitos_reel_") as tmpdir:
        tmp = Path(tmpdir)
        vo_mp3 = tmp / "vo.mp3"
        bed_wav = tmp / "bed.wav"
        mix_m4a = tmp / "mix.m4a"

        vo_dur, words = asyncio.run(_make_vo(vo_text, vo_mp3))
        total_dur = vo_dur + 0.9
        total_frames = int(round(total_dur * FPS))
        caps = _group(words, max_w=5)
        morph_at = round(total_dur * 0.48, 2)

        _make_subtle_bed(total_dur, bed_wav)
        subprocess.run(
            [
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-i", str(vo_mp3), "-i", str(bed_wav),
                "-filter_complex", "[0:a]adelay=150|150,volume=1.35,aresample=48000[v];[1:a]volume=0.16,aresample=48000[b];[v][b]amix=inputs=2:duration=longest,alimiter=limit=0.95[o]",
                "-map", "[o]", "-t", f"{total_dur:.2f}", "-c:a", "aac", "-b:a", "192k", "-ac", "2", str(mix_m4a),
            ],
            check=True,
        )

        safe_sc = {k: v for k, v in scenario.items() if k != "vo_text"}
        html = (
            HTML_TEMPLATE
            .replace("__SCENARIO_JSON__", json.dumps(safe_sc).replace("</", "<\\/"))
            .replace("__CAPS_JSON__", json.dumps(caps).replace("</", "<\\/"))
            .replace("__MORPH_AT__", str(morph_at))
        )
        html_file = tmp / "scene.html"
        html_file.write_text(html, encoding="utf-8")

        frames_dir = tmp / "frames"
        frames_dir.mkdir(exist_ok=True)
        segments: list[tuple[Path, float]] = []

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True, args=["--disable-gpu", "--disable-dev-shm-usage"])
            ctx = browser.new_context(viewport={"width": W, "height": H}, device_scale_factor=2)
            page = ctx.new_page()
            page.goto(html_file.as_uri(), wait_until="networkidle")
            page.evaluate("() => document.fonts.ready")

            last_key = None
            last_path = None
            run_frames = 0
            idx = 0
            for i in range(total_frames):
                key = page.evaluate("(t) => window.setFrameTime(t)", i / FPS)
                if key != last_key:
                    if last_path is not None and run_frames > 0:
                        segments.append((last_path, run_frames / FPS))
                    idx += 1
                    fp = frames_dir / f"f_{idx:04d}.jpg"
                    page.screenshot(path=str(fp), type="jpeg", quality=93, animations="allow")
                    last_key = key
                    last_path = fp
                    run_frames = 1
                else:
                    run_frames += 1
            if last_path is not None and run_frames > 0:
                segments.append((last_path, run_frames / FPS))

            if preview_png is not None:
                preview_png.parent.mkdir(parents=True, exist_ok=True)
                page.evaluate("(t) => window.setFrameTime(t)", morph_at + 0.5)
                page.screenshot(path=str(preview_png), type="png", animations="allow")

            ctx.close()
            browser.close()

        concat_txt = tmp / "concat.txt"
        lines = []
        for fp, dur_s in segments:
            p_str = str(fp).replace("\\", "/")
            lines.append(f"file '{p_str}'")
            lines.append(f"duration {dur_s:.4f}")
        if segments:
            lines.append(f"file '{str(segments[-1][0]).replace(chr(92), '/')}'")
        concat_txt.write_text("\n".join(lines) + "\n", encoding="utf-8")

        subprocess.run(
            [
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-f", "concat", "-safe", "0", "-i", str(concat_txt),
                "-i", str(mix_m4a),
                "-r", str(FPS),
                "-t", f"{total_dur:.2f}",
                "-c:v", "libx264", "-preset", "ultrafast", "-threads", "1", "-crf", "19", "-pix_fmt", "yuv420p",
                "-c:a", "copy", "-movflags", "+faststart", str(out_mp4),
            ],
            check=True,
        )

    return {"ok": True, "out": str(out_mp4), "duration": round(total_dur, 2), "bytes": out_mp4.stat().st_size}


def main() -> int:
    parser = argparse.ArgumentParser(description="Render an AdmitOS vertical teardown Short.")
    parser.add_argument("--scenario-json", default="", help="Path to JSON scenario file")
    parser.add_argument("--out", default=str(READY_DIR / "admitos-fee-waiver-teardown.mp4"))
    parser.add_argument("--preview-png", default="", help="Optional PNG frame capture path")
    args = parser.parse_args()

    scenario = dict(DEFAULT_SCENARIO)
    if args.scenario_json:
        loaded = json.loads(Path(args.scenario_json).read_text(encoding="utf-8"))
        scenario.update(loaded)

    preview = Path(args.preview_png).resolve() if args.preview_png else None
    res = render_teardown(scenario, Path(args.out).resolve(), preview)
    print(json.dumps(res, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
