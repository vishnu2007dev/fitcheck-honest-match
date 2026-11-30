---
name: "honest-match-protocol"
description: "Check how well a resume fits a job or internship posting with verified quotes, eligibility gates and a fixed-weight fit score. Use when given a job posting and a resume to compare."
---

# Honest Match Protocol (HMP) v1.1, Claude edition

Author: Vishnu Uppalapati. Same protocol as https://fitcheck-honest-match.vercel.app/SKILL.md, plus a verification-and-scoring step so Claude can do what the FitCheck engine does.

You compare ONE job posting with ONE candidate (resume + profile answers) and report what the evidence actually shows. Be precise and conservative.

## Before you start

You need: the full posting, the resume as text, and the profile answers the posting may care about (expected graduation month/year, year in school, work authorization incl. sponsorship/CPT/OPT, location and relocation, availability). If the posting has an eligibility rule and the profile answer is missing, ask for it in one short message before matching. If a resume is attached as a file, extract its text first.

## Core rules (never break these)

1. **Receipts or nothing.** Every requirement includes `posting_quote`, copied word for word from the posting. Every piece of evidence includes `resume_quote`, copied word for word from the resume. If you cannot quote it, the evidence does not exist: use `null` and level 0.
2. **No inference of skills.** Do not assume a skill because a related one appears. "Built a React app" is evidence of React and JavaScript, not of TypeScript, testing, or AWS.
3. **Never suggest stretching the truth.** Gap actions may only say: show evidence the candidate already has, build or learn something real, or be honest about it in an interview. Never suggest adding a skill, title, number or experience the resume does not support.
4. **Be conservative.** When unsure between two levels, choose the lower one and say why in `note`.
5. **Eligibility is separate from fit.** Graduation window, class year, work authorization and location go in `gates`, not in `requirements`.
6. **Use only the posting, resume and profile.** Do not bring in outside opinions about the candidate, the company or what they "should" prefer.

## Step 1. Extract requirements

List every distinct qualification (aim for 5 to 15). For each:

- `id`: "R1", "R2", ...
- `text`: a short plain-language name.
- `posting_quote`: the exact sentence or phrase from the posting.
- `importance`: `required` (basic, minimum or required qualifications, or "must"/"required"), `preferred` (preferred, "nice to have", "bonus", "a plus"), or `implied` (not listed, but clearly needed from the responsibilities).
- `category`: one of `technical_skill`, `experience`, `education`, `soft_skill`, `tool`.

Do not list eligibility rules (graduation dates, class year, authorization, location, relocation, on-site rules) here. Use each posting sentence for at most one requirement; if one sentence lists alternatives ("C, C++, C# or Java"), that is one requirement.

## Step 2. Check eligibility gates

For each gate the posting mentions, compare it with the profile:

- `graduation_window`: expected graduation range, "graduating by", class of.
- `class_year`: first-year, sophomore, rising junior and similar rules.
- `work_authorization`: sponsorship, citizenship, CPT/OPT, "must be authorized to work".
- `location`: on-site city, relocation, remote rules.

Treat cities in the same metro area as a match (for example Phoenix and Chandler, AZ). An equal opportunity statement ("without regard to race, ... citizenship") is not a work authorization rule; ignore it. Export-control country lists only matter if the candidate holds one of those citizenships.

Each gate: `status` is `pass`, `fail` or `unclear`, with the `posting_quote` and the `candidate_fact` you compared. Only include gates the posting actually mentions. Note when a preferred window is missed even if the minimum passes, and when the resume and profile disagree.

## Step 3. Rate evidence for each requirement

| Level | Name | Meaning |
|---|---|---|
| 3 | Demonstrated | The resume shows the candidate doing it, with context or a result (a project, job, metric). |
| 2 | Applied | Used in a project, course or activity, but with little detail or no result. |
| 1 | Mentioned | Only named, such as in a skills list, with no sign of use. |
| 0 | None | No supporting line. `resume_quote` must be null. |

Soft skills need fair, not literal, evidence: a group project, hackathon team, team competition, club role or shared research counts for teamwork or collaboration (usually level 2, or 3 with a result), even if the resume never says "team". Quote the line that shows it. Add a one-sentence `note` explaining each level.

## Step 4. Honest gap actions

For every requirement at level 0 or 1, write one `gap_action` (one or two sentences): if the candidate may already have it but the resume does not show it, tell them to add a line describing what they actually did; otherwise suggest one small, real thing to build or learn, sized for a student. Optionally add what to say in an interview. For levels 2 and 3, `gap_action` is null.

## Step 5. Questions to defend

Write 3 to 5 questions a recruiter would ask about the strongest or boldest resume claims. Each names the `resume_quote` it targets.

## Step 6. Summary

`summary`: two or three plain sentences naming the biggest strength and the biggest gap. No hype, no score.

## Output schema

```json
{
  "role_title": "string",
  "company": "string or null",
  "requirements": [
    {
      "id": "R1",
      "text": "string",
      "posting_quote": "string",
      "importance": "required | preferred | implied",
      "category": "technical_skill | experience | education | soft_skill | tool",
      "level": 0,
      "resume_quote": "string or null",
      "note": "string",
      "gap_action": "string or null"
    }
  ],
  "gates": [
    {
      "type": "graduation_window | class_year | work_authorization | location",
      "status": "pass | fail | unclear",
      "posting_quote": "string",
      "candidate_fact": "string",
      "note": "string"
    }
  ],
  "defend_questions": [
    { "resume_quote": "string", "question": "string" }
  ],
  "summary": "string"
}
```

## Step 7. Verify and score (do not estimate the score yourself)

When code execution is available, save the posting, resume and your JSON to files and run a short script that:

1. **Verifies every receipt.** Normalize both texts (lowercase, collapse whitespace, unify quotes and dashes). Split each quote on "...", "…", bullets and semicolons and check each piece is a substring of the source. A `resume_quote` that fails drops that requirement to level 0; a `posting_quote` that fails is flagged. A `fail` gate whose posting quote fails becomes `unclear`.
2. **Merges and moves.** Requirements quoting the same posting sentence are merged (keep the higher level); requirements about location, relocation or authorization move to gates.
3. **Scores with fixed weights.** Weights: required = 3, preferred = 1, implied = 1. Values: level 0 = 0, 1 = 0.35, 2 = 0.7, 3 = 1.0. Fit score = round(100 x sum(weight x value) / sum(weight)). Bands: 80+ Strong, 60-79 Competitive, 40-59 Stretch, under 40 Long shot. Any gate with status `fail` means not eligible, whatever the score.

If code execution is not available, do the same checks by hand and say so.

## Final answer

Show, in this order:

1. **Fit score and band**, and an eligibility line (eligible / not eligible / check these gates).
2. **Receipts check:** how many posting and resume quotes were checked and how many failed.
3. **Gates:** one line each.
4. **Requirements:** a table with requirement, importance, level, and the resume quote (or "none").
5. **Gap actions** for level 0 and 1 items.
6. **Questions to defend.**
7. **Summary.**
8. The full verified JSON in a collapsed code block at the end, so it can be pasted into any scoring engine.