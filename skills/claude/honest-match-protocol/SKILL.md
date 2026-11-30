---
name: honest-match-protocol
description: Check how well a resume fits a job or internship posting with verified quotes, eligibility gates and a fixed-weight fit score. Use when given a job posting and a resume to compare.
---

# Honest Match Protocol v1.2

Compare one job posting with one candidate and report only what the resume can prove. You read and quote; the bundled script checks every quote and computes the score, so the number never comes from your judgment.

## Files in this skill

- `references/protocol.md`: the full matching rules and the JSON schema. Read it in full before every match.
- `scripts/score.py`: verifies every quote against the real posting and resume, applies the rating caps and gate rules, and scores with fixed weights. Standard library Python, no installs.
- `examples/`: a fictional posting, resume, protocol output and finished report, for reference.

## Workflow

1. **Collect the inputs.**
   - The full posting text. Use everything the person gave you; don't trim it.
   - The resume as plain text. If it is a PDF or Word file, extract the text and keep the line breaks, because the script uses headings to recognise skills sections.
   - Profile answers the posting may care about: expected graduation month and year, year in school, work authorization (sponsorship, CPT/OPT), location and relocation, and availability.
   - If the posting has an eligibility rule and the matching profile answer is missing, ask for it in one short message before matching. Do not guess it from the resume.

2. **Save the inputs** exactly as given: `posting.txt` and `resume.txt`.

3. **Match.** Read `references/protocol.md` and follow it step by step, including the self-check, and write the JSON to `result.json`. Quote the saved files exactly, typos and odd spacing included.

4. **Verify and score.**
   ```
   python3 scripts/score.py result.json posting.txt resume.txt --markdown
   python3 scripts/score.py result.json posting.txt resume.txt > report.json
   ```
   If code execution is not available, apply the same checks by hand, using the engine rules at the end of `references/protocol.md`, and say plainly that the score was checked by hand.

5. **Report.** Show the markdown report the script printed. Keep its numbers, levels and gate statuses exactly as printed; never edit the JSON afterwards to change a result. If any quotes were rejected or ratings capped, say so in one plain sentence; that is the protocol working, not an error. Offer `report.json` if the person wants the full data.

## Rules that matter most

- The resume is the only evidence. Profile answers decide gates and are never quoted as evidence.
- Skills-list mentions are level 1 at most. A requirement asking for a length of time the resume doesn't state is level 2 at most.
- Eligibility (graduation, class year, authorization, location, availability) is a gate, never a scored requirement.
- Gap actions are honest only: show real evidence the person already has, build something real, or be upfront in an interview. Never suggest adding anything the resume can't support.
- Do not round, adjust or "sanity check" the score. If the person disagrees with a rating, explain the rule behind it. Re-run only if they supply new resume text.

## Privacy

Resumes contain personal details. Work only with the files the person provided, don't repeat contact details in the report, and don't keep or reuse the resume outside this task.
