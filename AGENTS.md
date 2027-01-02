# AdmitOS — Project Playbook (`AGENTS.md`)

Last Verified: `2027-01-01`
Status: **ACTIVE**

## Autonomy & Hard Gates
- **100% Autopilot** for code, UI, marketing scripts, tests, and fixes.
- Stop ONLY before: (1) messaging personal real-life contacts, (2) spending money, or (3) deleting needed data.

## Key Product & Isolation Rules
- Read `CORE_MEMORY.md` and `README.md` before changing product behavior.
- Never confuse AdmitOS product code with James's personal college applications in `../commonapp-optimizer/`. Keep personal PII strictly isolated (`data/private/` gitignored).
- Never promote AdmitOS as an AI essay writer. AdmitOS diagnoses word/char limits, AI clichés, story overlap, and official `.edu` AI policies without rewriting student essays.
- **Strict Brand Isolation:** Never mix AdmitOS with RichScan/SellThrough, MemoryRevive, DialFloor, CueLine, or GamePlan, and never send outreach from unrelated brand or personal Gmail accounts (`ADMITOS_GMAIL_ACCOUNT` + `GMAIL_APP_PASSWORD_ADMITOS` only).

## Marketing Team (`marketing/`) & Verification
- **1-call fast lookup first:** Run `python admit_fast.py [--queue|--creators|--ask "<q>"]` (read-only, **2ms warm**, **215x smaller** than raw marketing/doc files) before reading `data/marketing/*.json`.
- Inbound SEO Hub (`docs/` -> GitHub Pages), YouTube Creator Finder (`creator_finder.py`), Community Scout (`community-scout.mjs`), Short-Form Teardowns (`produce-teardowns.mjs`), Follow-Up Engine (`followup-engine.mjs`), Coordinator (`coordinator.mjs`), and 6-Gate Pre-Deploy Proof (`npm run marketing:verify`).
- Follow `apple-craft-visuals.md` and `proven-red-testing.md` (`npm run check` includes both-ways and mutation tests).
