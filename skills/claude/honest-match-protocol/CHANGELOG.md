# Changelog

## 1.2 (November 2026)

From real tests of three agents on the same posting and resume:

- Availability and start dates are eligibility gates, not scored requirements.
- Quotes must keep the source's typos and spacing; the verifier tolerates odd spacing.
- Profile answers are never evidence; they only decide gates.
- Every preferred qualification gets its own requirement, so nothing is silently dropped.
- "e.g." examples illustrate a requirement; they are not the requirement.
- Skills-list evidence is capped at level 1, and unstated durations at level 2, enforced in code.
- A gate must quote a real rule from the posting; otherwise it becomes unclear, whatever it claimed.
- New self-check step before output.
- Bundled `scripts/score.py`, a Python port of the FitCheck engine with identical results.

## 1.1

- Cities in the same metro area count as a location match.
- Equal opportunity statements are not authorization rules.
- Location and authorization are kept out of scored requirements.
- One requirement per posting sentence.
- Group projects, hackathon teams and club roles count as teamwork evidence.

## 1.0

- First release: verbatim receipts, eligibility gates, 0–3 evidence levels, honest gap actions, fixed scoring.
