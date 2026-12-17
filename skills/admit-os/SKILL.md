---
name: admit-os
description: Voice-first college discovery and application autopilot. Takes a student's unstructured voice ramble, extracts custom goals, matches real-data best-fit colleges via College Scorecard and live research, calibrates to their real writing voice, and walks them through essays, scholarships, and browser applications with hard pause gates before final submit, payment, or email send.
---

# AdmitOS — Voice-to-Application Autopilot

Follow this 4-phase workflow whenever a student asks to find best-fit colleges, set up their application plan, or work through applications.

## Phase 1: Voice Ramble Intake
1. Read `CORE_MEMORY.md` and `data/private/store.json` (if missing, run `npm run sync` or `npm start` to initialize).
2. Check `student.rambleTranscript` and any audio files in `data/private/intake/`. If an audio file is present and no transcript exists, inspect it directly with `read_file`.
3. From the ramble, extract and save to `data/private/store.json`:
   - **Student profile**: name, gradYear, location, GPA, test scores (or test-optional), intended majors, annual budget target, and `financialAidType` (`merit_only`, `need_based`, `mixed`, or `self_pay`).
   - **3–5 Custom Goals (`goals[]`)**: weighted 1–10 based on what the student actually cares about (e.g., affordability, research access, campus vibe, city vs. outdoors, athletics, arts).
   - **Smart Modules (`modules`)**: enable ONLY what applies (`athletics`, `meritScholarships`, `needBasedAid`, `artsPortfolio`, `international`, `externalScholarships`).
4. If critical hard facts are missing (GPA, approximate budget, or grad year), ask **at most 2–3 quick questions** in plain English. Otherwise move straight to Phase 2.

## Phase 2: Real-Data College Matching
1. Run deterministic queries against the U.S. Department of Education College Scorecard API:
   ```bash
   node scripts/scorecard-match.mjs --state <ST> --max-net-price <BUDGET> --limit 15
   ```
2. Complement Scorecard data with live web verification for:
   - Full-tuition / full-ride competitive merit scholarships (if `modules.meritScholarships` is true) — read `references/aid-and-scholarships.md`.
   - Varsity roster times/standards and coach contacts (if `modules.athletics` is true) — read `references/athletics-recruiting.md`.
   - Portfolio deadlines (if `modules.artsPortfolio` is true) or international English-taught programs (if `modules.international` is true).
3. Score every candidate school against each custom goal (`goalScores`), compute an overall `fitScore` (0–100), assign `tier` (`Reach`, `Target`, `Safety`, `Wildcard`), and save to `data/private/store.json` (which auto-updates `CORE_MEMORY.md`).
4. Present a clean, plain-English shortlist grouped by tier with net cost and why each school fits their ramble.

## Phase 3: Voice Calibration & Essay Engine
Read `references/essay-craft-and-voice.md` before drafting or coaching any essay.
1. Ask the student for 1–2 real writing samples they already wrote (school essay, journal, or message) and save voice notes in `student.voiceStyleNotes`.
2. Build a **Zero-Overlap Story Map** so the same activity or anecdote is never repeated across essays for the same school.
3. For every essay:
   - If `strictZeroAi: true`, provide an outline, prompt breakdown, and line-by-line feedback only (never ghostwrite).
   - Otherwise, draft/revise in their calibrated voice, run `npm run audit-essay -- <file> --word-limit <N>`, and run a 3-role review (Admissions Reader, Voice Critic, Fact Checker).

## Phase 4: Tireless Fee Waiver Hunt (Before Any Application Payment)
Read `references/fee-waiver-hunter.md` and run:
```bash
npm run hunt-waivers -- --apply-known --json
```
1. Auto-mark all known `$0`-application-fee schools in `store.json`.
2. Batch-search official `.edu` admissions pages for every remaining `unknown` school (earliest deadline first) for priority-date waivers, virtual info-session waivers, state free-app weeks, or official promo codes.
3. For any school still without a waiver, prepare the polite 3-sentence admissions inquiry email from `huntQueue` and **pause for student approval before sending**.

## Phase 5: Autopilot Application Execution (With Safety Gates)
1. Use the browser subagent to open Common App, college portals, or scholarship forms and pre-fill verified profile fields, activity lists, and approved essay text.
2. **Hard Pause Gate**: Always stop right before clicking **Submit**, **Pay**, or **Send Email**, show the student a concise summary of what is ready, and wait for their explicit "Go ahead".
3. Update `status` in `data/private/store.json` as each school, essay, or scholarship advances.
4. If the student later wants automated daily deadline email reminders, guide them through `references/optional-cloud-alerts.md`.
