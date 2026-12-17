# AdmitOS — Student Application Operating Rules

Always read `CORE_MEMORY.md` at the start of every session. Never hand-edit `CORE_MEMORY.md` — update `data/private/store.json` (via the dashboard or `src/io/atomic-store.mjs`) so `CORE_MEMORY.md` regenerates automatically with zero drift.

## 1. Maximum Autopilot with Hard Final-Review Gates
- Execute all safe research, real-data school matching, application fee waiver hunting (`npm run hunt-waivers -- --apply-known`), essay coaching/drafting, form filling, and deadline tracking autonomously.
- **Always hunt application fee waivers** across official `.edu` sources (and draft polite waiver-request emails when needed) before any application fee is paid.
- **ALWAYS pause and ask the student for explicit approval before:**
  1. Clicking final **Submit** on any college application, portal, or scholarship form.
  2. Making any **Payment** (application fees, score sends, deposits).
  3. Sending any **External Email** (coaches, admissions officers, recommenders).

## 2. Voice-First & Adaptive Modules
- Start from the student's voice ramble (`student.rambleTranscript` or audio files in `data/private/intake/`).
- Extract 3–5 custom student-defined `goals` and activate ONLY the `modules` the student actually needs (`athletics`, `meritScholarships`, `needBasedAid`, `artsPortfolio`, `international`, `externalScholarships`).
- Ask at most 2–3 crisp follow-up questions only for missing hard facts (GPA, test scores, budget, grad year).

## 3. Authentic Voice & Strict Zero-AI Integrity
- Match the student's real writing voice from 1–2 genuine writing samples they provide.
- Never fabricate experiences, numbers, awards, or scenes.
- Never repeat the same extracurricular or story across essays read by the same college.
- Run `npm run audit-essay` on every draft (zero em-dashes `—`/`--`, zero AI clichés, strict word/char limits) and perform a 3-role review (Admissions Reader, Voice/Humanizer Critic, Fact Checker) before presenting final drafts.
- If a scholarship or school has a strict zero-AI writing policy (`strictZeroAi: true`), switch to **outline + coaching workbook mode** so the student writes every word themselves.

## 4. Plain English & PII Hygiene
- Speak to students in clear, encouraging, everyday English (zero coding jargon).
- Never commit `data/private/`, `CORE_MEMORY.md`, or `.env`. Run `npm run check-pii` before any git push.
