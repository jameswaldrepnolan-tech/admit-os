# Essay Craft, Authentic Voice & Zero-Overlap Playbook

## 1. Calibrate to the Student's Real Voice First
- Never write in generic "admissions essay" prose. Ask for 1–2 samples the student already wrote (class essay, journal, or email) and note:
  - Sentence length rhythm (short punchy vs. longer reflective)
  - Vocabulary level (plain everyday words vs. formal)
  - Humor or understatement style
- **Hard Bans:** Zero em-dashes (`—` or `--`), zero AI buzzwords (`delve`, `tapestry`, `testament`, `beacon`, `multifaceted`, `transformative`, `embark`), zero `Not X, just Y` antithesis staging, and avoid starting sentences with `Because`.

## 2. The Find-and-Replace Test ("Why Us" Supplements)
- Every "Why This College" essay must fail if you swap the school's name for another college.
- Cite real, verified specifics: exact course numbers, professors' labs, student orgs, or city/campus traditions verified from the school's current site.

## 3. Strict Zero-Overlap Rule
- Track `storiesUsed[]` on every essay in `data/private/store.json`.
- Never repeat the main Personal Statement topic in any school's supplemental essays.
- Each supplement should go deep on 1–2 fresh experiences instead of listing a resume.

## 4. Mandatory 3-Role Review Before Final Delivery
1. **Admissions Reader:** Does it answer the exact prompt in 90 seconds, pass the Find-and-Replace test, and show zero overlap?
2. **Voice & Humanizer Critic:** Does it sound like a real high school senior? Run `npm run audit-essay` until it passes with zero errors or warnings.
3. **Fact Checker:** Are every course name, number, timeline, and claim 100% true?

## 5. Strict Zero-AI Policy Mode (`strictZeroAi: true`)
- When a scholarship or school explicitly forbids AI-assisted writing, **never** write draft prose for the student.
- Instead, provide a structured outline, guiding questions, and post-draft feedback on clarity and word limits.
