# Optional Bonus: 24/7 Cloud Daily Deadline Digest

AdmitOS works 100% locally with zero API keys or cloud setup. If a student later wants a daily email summarizing upcoming 30-day deadlines:

1. Create a **private** GitHub repository (never push `data/private/` to a public repo).
2. Copy `templates/daily-digest.yml.example` to `.github/workflows/daily-digest.yml`.
3. Add repository secrets in GitHub (`Settings -> Secrets and variables -> Actions`):
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `DIGEST_TO_EMAIL`
4. The workflow runs `npm run sync` and emails a clean plain-English summary of upcoming deadlines from `CORE_MEMORY.md` without exposing any credentials.
