#!/usr/bin/env python3
"""Honest Match Protocol v1.2: deterministic receipt checker and scorer.

Usage:
    python3 score.py result.json posting.txt resume.txt [--markdown]

result.json is the protocol JSON written by the agent. The script verifies every quote
against the real posting and resume, applies the v1.2 caps and gate rules, and prints the
scored report as JSON (or a readable summary with --markdown). Standard library only.
This is a line-for-line port of the FitCheck engine (lib/engine.js), so scores match the website.
"""
import json, math, re, sys

PROTOCOL_VERSION = '1.2'
WEIGHTS = {'required': 3, 'preferred': 1, 'implied': 1}
LEVEL_VALUE = [0, 0.35, 0.7, 1]
LEVEL_NAME = ['None', 'Mentioned', 'Applied', 'Demonstrated']
SPLIT_RE = re.compile(r'\.{3}|…|\s*[•·|]\s*|;\s+')


def norm(s):
    s = str(s or '').lower()
    s = re.sub(r"[‘’`]", "'", s)
    s = re.sub(r'[“”]', '"', s)
    s = re.sub(r"[^a-z0-9+#%$' ]+", ' ', s)
    return re.sub(r'\s+', ' ', s).strip()


def verify_quote(quote, source):
    if not quote:
        return False
    src = norm(source)
    src_c = src.replace(' ', '')
    parts = [p for p in (norm(x) for x in SPLIT_RE.split(str(quote))) if len(p) >= 3]
    if not parts:
        return False
    if all(p in src or (len(p) >= 6 and p.replace(' ', '') in src_c) for p in parts):
        return True
    # Fallback: 90% of the quote's words appear, in order, inside one window of the source.
    words = [w for w in norm(quote).split(' ') if w]
    if len(words) < 4:
        return False
    sw = src.split(' ')
    for start in range(len(sw)):
        if sw[start] != words[0]:
            continue
        i, j, hits = 0, start, 0
        limit = min(len(sw), start + len(words) * 2)
        while i < len(words) and j < limit:
            if sw[j] == words[i]:
                hits += 1; i += 1; j += 1
            elif j + 1 < len(sw) and sw[j + 1] == words[i]:
                j += 1
            else:
                i += 1
        if hits / len(words) >= 0.9:
            return True
    return False


def band(score):
    if score >= 80: return {'label': 'Strong', 'tone': 'good'}
    if score >= 60: return {'label': 'Competitive', 'tone': 'good'}
    if score >= 40: return {'label': 'Stretch', 'tone': 'warn'}
    return {'label': 'Long shot', 'tone': 'bad'}


SKILL_HEAD_RE = re.compile(r'skill|technolog|tools|languages|proficienc|competenc|tech stack', re.I)
SKILL_LABEL_RE = re.compile(r'^\s*(core|skills?|technical skills|languages?|tools?|technologies|frameworks?( & platforms)?|platforms?|libraries|software|programming)\s*[:\-–]', re.I)


def is_heading(line):
    t = line.strip()
    if not t or len(t) > 48:
        return False
    letters = re.sub(r'[^A-Za-z]', '', t)
    if len(letters) < 3:
        return False
    return letters == letters.upper() or t.endswith(':')


def quote_section(quote, resume):
    lines = re.split(r'\r?\n', str(resume or ''))
    parts = [p for p in (norm(x) for x in SPLIT_RE.split(str(quote or ''))) if len(p) >= 3]
    if not parts:
        return 'unknown'
    kinds = []
    for p in parts:
        rx = re.compile(r'(^| )' + re.escape(p) + r'($| )')
        idx = next((k for k, l in enumerate(lines) if rx.search(norm(l))), -1)
        if idx < 0:
            kinds.append('unknown'); continue
        if SKILL_LABEL_RE.search(lines[idx]):
            kinds.append('skills'); continue
        kind = 'body'
        for j in range(idx - 1, max(-1, idx - 41), -1):
            if is_heading(lines[j]):
                kind = 'skills' if SKILL_HEAD_RE.search(lines[j]) else 'body'
                break
        kinds.append(kind)
    if all(k == 'skills' for k in kinds):
        return 'skills'
    return 'body' if 'body' in kinds else 'unknown'


DURATION_RE = re.compile(r'\b\d+\s*\+?\s*(years?|yrs?|months?)\b', re.I)
IMPORTANCE = ['required', 'preferred', 'implied']
LOCATION_RE = re.compile(r'\b(relocat\w*|location|on-?site|hybrid|in[- ]office|commut\w*|office)\b', re.I)
AUTH_RE = re.compile(r'\b(authori[sz]ed to work|work authori[sz]ation|sponsor\w*|visa|citizenship|security clearance)\b', re.I)
EEO_RE = re.compile(r'without regard to|equal opportunity|equal employment', re.I)
AVAIL_RE = re.compile(r'\b(available|availability|start date|weeks? during|full[- ]time (during|for)|able to work (for|during))\b', re.I)
GRAD_RE = re.compile(r'\b(graduat(e|ion|ing) (date|between|by|window|in)|expected graduation|class of 20\d\d)\b', re.I)
GATE_STATUS = ['pass', 'fail', 'unclear']


def _int(v):
    try:
        return int(float(v))
    except (TypeError, ValueError):
        return 0


def process_result(raw, posting, resume):
    reqs = raw.get('requirements') if isinstance(raw.get('requirements'), list) else []
    audit = {'posting_quotes_checked': 0, 'posting_quotes_unverified': 0, 'resume_quotes_checked': 0,
             'resume_quotes_rejected': 0, 'levels_capped': 0}
    moved, kept = [], []
    for r in reqs[:25]:
        t = str(r.get('text') or ''); tq = t + ' ' + str(r.get('posting_quote') or '')
        if LOCATION_RE.search(t): moved.append(('location', r))
        elif AUTH_RE.search(t): moved.append(('work_authorization', r))
        elif GRAD_RE.search(tq): moved.append(('graduation_window', r))
        elif AVAIL_RE.search(tq): moved.append(('availability', r))
        else: kept.append(r)
    audit['moved_to_eligibility'] = len(moved)

    requirements = []
    for idx, r in enumerate(kept):
        importance = r.get('importance') if r.get('importance') in IMPORTANCE else 'implied'
        level = max(0, min(3, _int(r.get('level'))))
        claimed = level
        pq = str(r.get('posting_quote') or '')
        rq = str(r['resume_quote']) if r.get('resume_quote') else None
        audit['posting_quotes_checked'] += 1
        pv = verify_quote(pq, posting)
        if not pv: audit['posting_quotes_unverified'] += 1
        receipt, capped, note = 'none', None, str(r.get('note') or '')
        if rq:
            audit['resume_quotes_checked'] += 1
            if verify_quote(rq, resume): receipt = 'verified'
            else: receipt = 'rejected'; audit['resume_quotes_rejected'] += 1; level = 0
        elif level > 0:
            receipt = 'missing'; level = 0
        if receipt == 'verified' and level > 1 and quote_section(rq, resume) == 'skills':
            level = 1; capped = 'skills_list'; audit['levels_capped'] += 1
            m = 'Only listed under skills, so FitCheck counts it as Mentioned.'
            if m not in note: note = (note + ' ' + m).strip()
        if receipt == 'verified' and level > 2 and DURATION_RE.search(str(r.get('text') or '') + ' ' + pq) and not DURATION_RE.search(rq):
            level = 2; capped = capped or 'duration'; audit['levels_capped'] += 1
            m = 'The posting asks for a length of time the resume does not state, so FitCheck counts it as Applied.'
            if m not in note: note = (note + ' ' + m).strip()
        weight = WEIGHTS[importance]
        requirements.append({
            'id': r.get('id') or f'R{idx + 1}', 'text': str(r.get('text') or 'Requirement'), 'posting_quote': pq,
            'posting_verified': pv, 'importance': importance, 'category': r.get('category') or 'technical_skill',
            'level': level, 'claimed_level': claimed, 'resume_quote': rq, 'receipt': receipt, 'capped': capped, 'note': note,
            'gap_action': (str(r.get('gap_action')) if r.get('gap_action') else 'Build one small, real project that uses this, then describe it in one honest resume line.') if level <= 1 else None,
            'weight': weight, 'points': weight * LEVEL_VALUE[level]})

    best = {}
    for r in requirements:
        k = norm(r['posting_quote']) or r['id']; prev = best.get(k)
        if not prev or r['level'] > prev['level'] or (r['level'] == prev['level'] and r['weight'] > prev['weight']):
            best[k] = r
    audit['duplicates_merged'] = len(requirements) - len(best)
    requirements = [r for r in requirements if best.get(norm(r['posting_quote']) or r['id']) is r]

    tw = sum(r['weight'] for r in requirements); earned = sum(r['points'] for r in requirements)
    score = math.floor(100 * earned / tw + 0.5) if tw else 0  # JS Math.round

    raw_gates = [g for g in (raw.get('gates') or [])[:6]
                 if not (g.get('type') == 'work_authorization' and EEO_RE.search(str(g.get('posting_quote') or '')))]
    for typ, r in moved:
        if not any(g.get('type') == typ for g in raw_gates):
            raw_gates.append({'type': typ, 'status': 'unclear', 'posting_quote': r.get('posting_quote') or '',
                              'candidate_fact': 'See your profile answers',
                              'note': 'The model listed this as a skill; FitCheck moved it to eligibility so it does not change your score.'})
    gates = []
    for g in raw_gates:
        gate = {'type': g.get('type') or 'other', 'status': g.get('status') if g.get('status') in GATE_STATUS else 'unclear',
                'posting_quote': str(g.get('posting_quote') or ''), 'posting_verified': verify_quote(g.get('posting_quote'), posting),
                'candidate_fact': str(g.get('candidate_fact') or ''), 'note': str(g.get('note') or '')}
        if not gate['posting_verified'] and gate['status'] != 'unclear':
            if 'word for word in the posting' not in gate['note']:
                gate['note'] = (gate['note'] + (' The rule could not be found word for word in the posting, so it was not treated as a block.'
                                                if gate['status'] == 'fail' else ' The rule could not be found word for word in the posting, so check it yourself.')).strip()
            gate['status'] = 'unclear'
        gates.append(gate)

    defend = [{'resume_quote': str(q.get('resume_quote') or ''), 'question': str(q['question']), 'verified': verify_quote(q.get('resume_quote'), resume)}
              for q in (raw.get('defend_questions') or [])[:6] if q and q.get('question')]
    by = lambda imp: [r for r in requirements if r['importance'] == imp]
    met = lambda lst: len([r for r in lst if r['level'] >= 2])
    return {
        'protocol_version': PROTOCOL_VERSION, 'role_title': str(raw.get('role_title') or 'This role'), 'company': raw.get('company'),
        'score': score, 'band': band(score), 'eligible': not any(g['status'] == 'fail' for g in gates),
        'has_unclear_gate': any(g['status'] == 'unclear' for g in gates),
        'breakdown': {k: {'met': met(by(k)), 'total': len(by(k))} for k in IMPORTANCE},
        'requirements': requirements, 'gates': gates, 'defend_questions': defend,
        'summary': str(raw.get('summary') or ''), 'audit': audit}


def extract_json(text):
    t = str(text or '').strip()
    t = re.sub(r'^```(?:json)?\s*', '', t, flags=re.I); t = re.sub(r'```\s*$', '', t)
    try:
        return json.loads(t)
    except ValueError:
        s, e = t.find('{'), t.rfind('}')
        if s < 0 or e <= s:
            raise ValueError('No JSON object found in the agent reply')
        return json.loads(t[s:e + 1])


def markdown(o):
    a = o['audit']; out = []
    elig = 'Not eligible' if not o['eligible'] else ('Eligible, but check the unclear rules below' if o['has_unclear_gate'] else 'Eligible')
    out.append(f"## Fit score: {o['score']}/100 ({o['band']['label']})\n\n{elig}.\n")
    pl = lambda n, w: f"{n} {w}{'' if n == 1 else 's'}"
    out.append(f"**Receipts check:** {pl(a['posting_quotes_checked'], 'posting quote')} and {pl(a['resume_quotes_checked'], 'resume quote')} checked word for word. "
               f"Rejected as not in the resume: {a['resume_quotes_rejected']}. Posting quotes not found: {a['posting_quotes_unverified']}. Ratings capped: {a['levels_capped']}.\n")
    if o['gates']:
        out.append('### Eligibility\n')
        for g in o['gates']:
            out.append(f"- **{g['type'].replace('_', ' ').capitalize()}: {g['status']}.** {g['note']}".rstrip())
        out.append('')
    out.append('### Requirements\n\n| Requirement | Importance | Level | Evidence |\n|---|---|---|---|')
    for r in o['requirements']:
        ev = {'verified': f"“{r['resume_quote']}”", 'rejected': 'rejected: not in the resume', 'missing': 'no quote given'}.get(r['receipt'], 'none')
        out.append(f"| {r['text']} | {r['importance']} | {r['level']} {LEVEL_NAME[r['level']]}{' (capped)' if r['capped'] else ''} | {ev} |")
    gaps = [r for r in o['requirements'] if r['gap_action']]
    if gaps:
        out.append('\n### Honest next steps\n')
        out += [f"- **{r['text']}:** {r['gap_action']}" for r in gaps]
    if o['defend_questions']:
        out.append('\n### Questions to be ready for\n')
        out += [f"- {q['question']}" for q in o['defend_questions']]
    if o['summary']:
        out.append(f"\n### Summary\n\n{o['summary']}")
    return '\n'.join(out)


def main(argv):
    if len(argv) < 4:
        print(__doc__); return 2
    raw = extract_json(open(argv[1], encoding='utf-8').read())
    posting = open(argv[2], encoding='utf-8').read(); resume = open(argv[3], encoding='utf-8').read()
    o = process_result(raw, posting, resume)
    print(markdown(o) if '--markdown' in argv else json.dumps(o, indent=2, ensure_ascii=False))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
