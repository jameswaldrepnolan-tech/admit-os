# Tireless & Efficient Application Fee Waiver Hunter

Never let a student pay an application fee until all 4 tiers below have been checked and logged in `data/private/store.json` (`school.feeWaiver`).

## Tier 1: Instant Zero-Token Check
Run:
```bash
npm run hunt-waivers -- --apply-known --json
```
This immediately marks known `$0`-application-fee colleges (`free_for_all`) and outputs a deadline-sorted `huntQueue` for every remaining `unknown` school.

## Tier 2: Batched Official `.edu` Search (Earliest Deadline First)
For each school in `huntQueue`, search ONLY official `.edu` admissions pages (never spam coupon blogs) using `officialQueries` to check for:
1. **Automatic `$0` Early/Priority Deadlines** (many colleges waive fees if you apply by Nov 1 or Dec 1).
2. **Virtual Info Session / Campus Visit Waivers** (registering or attending a 30-min Zoom info session often triggers an automatic fee waiver).
3. **State Free Application Weeks** (e.g., state-resident free college application weeks).
4. **Standard Waivers** (Common App / NACAC / College Board / QuestBridge / First-Gen / Military / Alumni waivers).
5. **Official Admissions Mailing-List Promo Codes** (often sent after requesting info on the school's official site).

Update `school.feeWaiver` in `data/private/store.json` with `status: "waiver_found"` (plus `code`, `method`, `sourceUrl`, `lastChecked`).

## Tier 3: Direct Admissions Outreach (Approval-Gated)
If Tier 2 finds no public waiver, use `waiverRequestEmail` from `huntQueue` (concise, polite, 3 sentences) to ask the school's admissions office if a fee waiver or info-session code is available.
- **ALWAYS pause and get the student's approval before sending any email.**
- Once sent, set `feeWaiver.status = "requested"` and `lastChecked`.

## Tier 4: Hard Pre-Payment Gate
If `feeWaiver.status` is `"no_waiver"`, pause and confirm with the student before any application fee payment is made.
