# AdmitOS

**Voice-first college discovery and application autopilot.**

Ramble for two minutes about what you actually want in a college, and AdmitOS extracts your custom goals, matches you with real-data best-fit schools (using the U.S. Department of Education College Scorecard API + live research), calibrates to your real writing voice, and walks you through essays, scholarships, and applications with hard safety gates before final submit, payment, or email send.

---

## 60-Second Quick Start

### Option A: Starter Workspace (Recommended)
1. Clone or download this folder and install the single dependency:
   ```bash
   npm install
   npm start
   ```
2. Open `http://127.0.0.1:3456` in your browser.
3. Click **Start Rambling** (live mic dictation uses browser SpeechRecognition in Chrome/Edge) or drop a phone voice memo (saved to `data/private/intake/` for review, not auto-transcribed yet), and talk about what you want: majors, budget, campus vibe, sports, arts, or international schools.
4. Click **Save Ramble & Copy Antigravity Kickoff**, then open this folder in **Antigravity** and paste the prompt (or run `/admit-os`).

### Option B: Antigravity Plugin
Install this folder as an Antigravity plugin (`~/.gemini/config/plugins/admit-os/`) and run `/admit-os` in any workspace.

---

## What's Inside
- **Voice Ramble Studio (`src/ui/`)**: 1-click browser mic with live SpeechRecognition dictation (Chrome/Edge) + audio file uploads saved to `data/private/intake/` for review (not auto-transcribed yet).
- **Smart Auto-Modules**: Automatically activates only what you need (`Athletics`, `Merit Scholarships`, `Need-Based Aid`, `Arts Portfolio`, `International`, `External Scholarships`).
- **Real College Scorecard Search (`npm run match`)**: Works out of the box with `DEMO_KEY` (or set a free key from `api.data.gov` in `.env`).
- **Essay & Voice Checker (`npm run audit-essay`)**: Checks exact word/char limits, bans em-dashes and AI clichés, and catches story overlap across essays for the same school.
- **Tireless Fee Waiver Hunter (`npm run hunt-waivers`)**: Instantly flags known `$0`-fee colleges, prioritizes remaining schools by deadline, and preps official `.edu` waiver searches and admissions outreach.
- **Privacy First (`npm run check-pii`)**: All personal data stays local in `data/private/` (gitignored).

---

## Useful Commands
```bash
npm start                                    # Launch local Voice Studio & Dashboard
npm run match -- --state FL --max-net-price 20000  # Query U.S. College Scorecard
npm run hunt-waivers -- --apply-known        # Auto-mark $0-fee schools & build waiver hunt queue
npm run audit-essay -- draft.txt --word-limit 650  # Check essay limits & AI tells
npm run sync                                 # Regenerate CORE_MEMORY.md
npm run check                                # Run all tests + PII safety check
```
