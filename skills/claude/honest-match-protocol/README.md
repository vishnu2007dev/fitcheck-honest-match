# Honest Match Protocol

**A resume-to-job fit check that can't make things up.** Your AI agent reads the posting and the resume and must quote its evidence word for word. A bundled script then checks every quote, throws out anything that isn't really in the resume, and computes the score with fixed weights. The same inputs give results that mean the same thing in any agent.

Built by Vishnu Uppalapati. Live demo: https://fitcheck-honest-match.vercel.app

## What you get

- **Requirement-by-requirement evidence:** every qualification in the posting, each with the posting's exact line, the resume's exact line, and a 0–3 rating.
- **Eligibility checked first:** graduation window, class year, work authorization, location and availability, each quoted from the posting. Rules it can't find are marked unclear instead of guessed.
- **Receipt verification:** made-up or stitched-together quotes are rejected and score zero.
- **Built-in honesty caps:** a skill that only appears in a skills list counts as "mentioned", and an unstated "1+ years" can't be rated as fully demonstrated.
- **Honest next steps** for every gap, never "just add it to your resume".
- **Interview prep:** questions a recruiter would ask about the boldest claims.
- **A fixed, published score:** required = 3, preferred = 1, implied = 1; levels 0 / 0.35 / 0.7 / 1.0; bands Strong, Competitive, Stretch and Long shot.

## Why it's different

In real tests on the same internship posting and resume:

| Run | Result |
|---|---|
| Agent A, no protocol | 62, no checkable evidence, graduation logic backwards |
| Agent B, no protocol | 68 on one run, no score on another |
| Agent A + protocol | 46 (Stretch), every quote verified |
| Agent B + protocol | 52 (Stretch), every quote verified |
| Website model + protocol | 40 (Stretch), one made-up quote caught and zeroed |

Without the protocol, answers swing and can't be checked. With it, every agent lands in the same band, and every claim can be traced to a line in the resume.

## Install

**Claude (claude.ai, desktop, Claude Code):** upload the `honest-match-protocol` folder as a ZIP under Customize → Skills, and turn on code execution so the scoring script can run. Then attach a posting and a resume and ask Claude to "check my fit using the honest match protocol".

**Other agents (Cursor, Copilot and any tool that reads SKILL.md):** add the folder to the agent's skills directory. The agent follows `SKILL.md`, which points to `references/protocol.md` and runs `scripts/score.py`.

**Any chat assistant:** paste `references/protocol.md` at the top of a chat, then the posting, resume and profile answers. Run its JSON through `scripts/score.py` for a verified score.

## Files

| File | Purpose |
|---|---|
| `SKILL.md` | Agent workflow: inputs, matching, verification, reporting |
| `references/protocol.md` | The full matching rules and JSON schema |
| `scripts/score.py` | Quote verifier and scorer (Python 3, standard library only) |
| `examples/` | A fictional posting, resume, protocol output and report |

## Requirements

Python 3.8 or newer for the scoring script. No packages, no network access, no API keys.

## Limits

- The verifier proves a quote exists in the resume. It can't prove the rating is perfectly fair, so a few caps are enforced in code and the rest are protocol rules.
- Eligibility depends on the posting's wording and the profile answers given. Always confirm work authorization and dates on the official posting.
- It assesses the resume as written, not the person. A strong candidate with a thin resume will score low; that is the point of the gap actions.
