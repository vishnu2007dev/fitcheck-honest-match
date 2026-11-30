// Honest Match Protocol scoring engine.
// Deterministic: verifies receipts, then weighs evidence. Shared by the API and the UI.

export const PROTOCOL_VERSION = '1.2';
export const WEIGHTS = { required: 3, preferred: 1, implied: 1 };
export const LEVEL_VALUE = [0, 0.35, 0.7, 1];
export const LEVEL_NAME = ['None', 'Mentioned', 'Applied', 'Demonstrated'];

export function norm(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[‘’`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^a-z0-9+#%$' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// A quote counts as verified if it appears in the source, allowing for the
// model trimming punctuation or joining real pieces with "...", bullets or semicolons.
export function verifyQuote(quote, source) {
  if (!quote) return false;
  const src = norm(source);
  const parts = String(quote).split(/\.{3}|\u2026|\s*[\u2022\u00b7|]\s*|;\s+/).map(norm).filter((p) => p.length >= 3);
  if (!parts.length) return false;
  const srcC = src.replace(/ /g, '');
  // v1.2: tolerate odd spacing copied from the posting (e.g. "Nove mber").
  if (parts.every((p) => src.includes(p) || (p.length >= 6 && srcC.includes(p.replace(/ /g, ''))))) return true;
  // Fallback: 90% of the quote's words appear, in order, inside one window of the source.
  const words = norm(quote).split(' ').filter(Boolean);
  if (words.length < 4) return false;
  const srcWords = src.split(' ');
  for (let start = 0; start < srcWords.length; start++) {
    if (srcWords[start] !== words[0]) continue;
    let i = 0, j = start, hits = 0;
    const limit = Math.min(srcWords.length, start + words.length * 2);
    while (i < words.length && j < limit) {
      if (srcWords[j] === words[i]) { hits++; i++; j++; }
      else if (srcWords[j + 1] === words[i]) { j++; }
      else { i++; }
    }
    if (hits / words.length >= 0.9) return true;
  }
  return false;
}

export function band(score) {
  if (score >= 80) return { label: 'Strong', tone: 'good' };
  if (score >= 60) return { label: 'Competitive', tone: 'good' };
  if (score >= 40) return { label: 'Stretch', tone: 'warn' };
  return { label: 'Long shot', tone: 'bad' };
}

// v1.2: where in the resume did a quote come from? Evidence that only sits in a skills list is capped at level 1.
const SKILL_HEAD_RE = /skill|technolog|tools|languages|proficienc|competenc|tech stack/i;
const SKILL_LABEL_RE = /^\s*(core|skills?|technical skills|languages?|tools?|technologies|frameworks?( & platforms)?|platforms?|libraries|software|programming)\s*[:\-\u2013]/i;
function isHeading(line) {
  const t = line.trim(); if (!t || t.length > 48) return false;
  const letters = t.replace(/[^A-Za-z]/g, ''); if (letters.length < 3) return false;
  return letters === letters.toUpperCase() || /:$/.test(t);
}
export function quoteSection(quote, resume) {
  const lines = String(resume || '').split(/\r?\n/);
  const parts = String(quote || '').split(/\.{3}|\u2026|\s*[\u2022\u00b7|]\s*|;\s+/).map(norm).filter((p) => p.length >= 3);
  if (!parts.length) return 'unknown';
  const kinds = parts.map((p) => {
    const re = new RegExp('(^| )' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($| )');
    const i = lines.findIndex((l) => re.test(norm(l)));
    if (i < 0) return 'unknown';
    if (SKILL_LABEL_RE.test(lines[i])) return 'skills';
    for (let j = i - 1; j >= 0 && j >= i - 40; j--) {
      if (isHeading(lines[j])) return SKILL_HEAD_RE.test(lines[j]) ? 'skills' : 'body';
    }
    return 'body';
  });
  if (kinds.every((k) => k === 'skills')) return 'skills';
  return kinds.includes('body') ? 'body' : 'unknown';
}
const DURATION_RE = /\b\d+\s*\+?\s*(years?|yrs?|months?)\b/i;

const IMPORTANCE = ['required', 'preferred', 'implied'];
// Eligibility belongs in gates, never in the score (protocol rule 5). Catch models that slip it in.
const LOCATION_RE = /\b(relocat\w*|location|on-?site|hybrid|in[- ]office|commut\w*|office)\b/i;
const AUTH_RE = /\b(authori[sz]ed to work|work authori[sz]ation|sponsor\w*|visa|citizenship|security clearance)\b/i;
const EEO_RE = /without regard to|equal opportunity|equal employment/i;
const AVAIL_RE = /\b(available|availability|start date|weeks? during|full[- ]time (during|for)|able to work (for|during))\b/i;
const GRAD_RE = /\b(graduat(e|ion|ing) (date|between|by|window|in)|expected graduation|class of 20\d\d)\b/i;
const GATE_STATUS = ['pass', 'fail', 'unclear'];

export function processResult(raw, posting, resume) {
  const reqs = Array.isArray(raw?.requirements) ? raw.requirements : [];
  const audit = { posting_quotes_checked: 0, posting_quotes_unverified: 0, resume_quotes_checked: 0, resume_quotes_rejected: 0, levels_capped: 0 };

  const moved = [];
  const kept = reqs.slice(0, 25).filter((r) => {
    const t = String(r?.text || '');
    const tq = t + ' ' + String(r?.posting_quote || '');
    if (LOCATION_RE.test(t)) { moved.push({ type: 'location', r }); return false; }
    if (AUTH_RE.test(t)) { moved.push({ type: 'work_authorization', r }); return false; }
    if (GRAD_RE.test(tq)) { moved.push({ type: 'graduation_window', r }); return false; }
    if (AVAIL_RE.test(tq)) { moved.push({ type: 'availability', r }); return false; }
    return true;
  });
  audit.moved_to_eligibility = moved.length;

  let requirements = kept.map((r, idx) => {
    const importance = IMPORTANCE.includes(r?.importance) ? r.importance : 'implied';
    let level = Math.max(0, Math.min(3, parseInt(r?.level, 10) || 0));
    const claimedLevel = level;
    const postingQuote = r?.posting_quote ? String(r.posting_quote) : '';
    let resumeQuote = r?.resume_quote ? String(r.resume_quote) : null;

    audit.posting_quotes_checked++;
    const postingVerified = verifyQuote(postingQuote, posting);
    if (!postingVerified) audit.posting_quotes_unverified++;

    let receipt = 'none';
    let capped = null;
    let note = r?.note ? String(r.note) : '';
    if (resumeQuote) {
      audit.resume_quotes_checked++;
      if (verifyQuote(resumeQuote, resume)) receipt = 'verified';
      else { receipt = 'rejected'; audit.resume_quotes_rejected++; level = 0; }
    } else if (level > 0) {
      receipt = 'missing';
      level = 0;
    }
    // v1.2 caps: a skills-list mention is level 1 at most; an unstated duration is level 2 at most.
    if (receipt === 'verified' && level > 1 && quoteSection(resumeQuote, resume) === 'skills') {
      level = 1; capped = 'skills_list'; audit.levels_capped++;
      const m1 = ' Only listed under skills, so FitCheck counts it as Mentioned.'; if (!note.includes(m1.trim())) note = (note + m1).trim();
    }
    if (receipt === 'verified' && level > 2 && DURATION_RE.test(String(r?.text || '') + ' ' + postingQuote) && !DURATION_RE.test(resumeQuote)) {
      level = 2; capped = capped || 'duration'; audit.levels_capped++;
      const m2 = ' The posting asks for a length of time the resume does not state, so FitCheck counts it as Applied.'; if (!note.includes(m2.trim())) note = (note + m2).trim();
    }

    const weight = WEIGHTS[importance];
    const value = LEVEL_VALUE[level];
    return {
      id: r?.id || `R${idx + 1}`,
      text: String(r?.text || 'Requirement'),
      posting_quote: postingQuote,
      posting_verified: postingVerified,
      importance,
      category: r?.category || 'technical_skill',
      level,
      claimed_level: claimedLevel,
      resume_quote: resumeQuote,
      receipt,
      capped,
      note,
      gap_action: level <= 1 ? (r?.gap_action ? String(r.gap_action) : 'Build one small, real project that uses this, then describe it in one honest resume line.') : null,
      weight,
      points: weight * value,
    };
  });

  // One posting line counts once: keep the strongest reading of a duplicated quote.
  const best = new Map();
  for (const r of requirements) {
    const k = norm(r.posting_quote) || r.id;
    const prev = best.get(k);
    if (!prev || r.level > prev.level || (r.level === prev.level && r.weight > prev.weight)) best.set(k, r);
  }
  audit.duplicates_merged = requirements.length - best.size;
  requirements = requirements.filter((r) => best.get(norm(r.posting_quote) || r.id) === r);

  const totalWeight = requirements.reduce((s, r) => s + r.weight, 0);
  const earned = requirements.reduce((s, r) => s + r.points, 0);
  const score = totalWeight ? Math.round((100 * earned) / totalWeight) : 0;

  const rawGates = (Array.isArray(raw?.gates) ? raw.gates : []).slice(0, 6)
    // An equal-opportunity statement is not an authorization rule.
    .filter((g) => !(g?.type === 'work_authorization' && EEO_RE.test(String(g?.posting_quote || ''))));
  for (const m of moved) {
    if (!rawGates.some((g) => g?.type === m.type)) {
      rawGates.push({ type: m.type, status: 'unclear', posting_quote: m.r?.posting_quote || '', candidate_fact: 'See your profile answers', note: 'The model listed this as a skill; FitCheck moved it to eligibility so it does not change your score.' });
    }
  }
  const gates = rawGates.map((g) => ({
    type: g?.type || 'other',
    status: GATE_STATUS.includes(g?.status) ? g.status : 'unclear',
    posting_quote: g?.posting_quote ? String(g.posting_quote) : '',
    posting_verified: verifyQuote(g?.posting_quote, posting),
    candidate_fact: g?.candidate_fact ? String(g.candidate_fact) : '',
    note: g?.note ? String(g.note) : '',
  }));
  // v1.2: a gate must quote a real rule from the posting, whatever its status. If it does not, it can neither block nor clear the candidate.
  gates.forEach((g) => {
    if (!g.posting_verified && g.status !== 'unclear') {
      if (!/word for word in the posting/.test(g.note)) g.note = (g.note + (g.status === 'fail' ? ' The rule could not be found word for word in the posting, so it was not treated as a block.' : ' The rule could not be found word for word in the posting, so check it yourself.')).trim();
      g.status = 'unclear';
    }
  });

  const defend = (Array.isArray(raw?.defend_questions) ? raw.defend_questions : []).slice(0, 6)
    .filter((q) => q && q.question)
    .map((q) => ({ resume_quote: q.resume_quote ? String(q.resume_quote) : '', question: String(q.question), verified: verifyQuote(q.resume_quote, resume) }));

  const by = (imp) => requirements.filter((r) => r.importance === imp);
  const met = (list) => list.filter((r) => r.level >= 2).length;

  return {
    protocol_version: PROTOCOL_VERSION,
    role_title: raw?.role_title ? String(raw.role_title) : 'This role',
    company: raw?.company ? String(raw.company) : null,
    score,
    band: band(score),
    eligible: !gates.some((g) => g.status === 'fail'),
    has_unclear_gate: gates.some((g) => g.status === 'unclear'),
    breakdown: {
      required: { met: met(by('required')), total: by('required').length },
      preferred: { met: met(by('preferred')), total: by('preferred').length },
      implied: { met: met(by('implied')), total: by('implied').length },
    },
    requirements,
    gates,
    defend_questions: defend,
    summary: raw?.summary ? String(raw.summary) : '',
    audit,
  };
}

// Pull the first JSON object out of a model reply, tolerating code fences or stray text.
export function extractJson(text) {
  if (!text) throw new Error('Empty model reply');
  let t = String(text).trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '');
  try { return JSON.parse(t); } catch (_) { /* fall through */ }
  const start = t.indexOf('{');
  const end = t.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error('No JSON object in model reply');
  return JSON.parse(t.slice(start, end + 1));
}

// Strip email addresses, phone numbers and URLs with personal handles before text leaves the browser.
export function redact(text) {
  return String(text || '')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email removed]')
    .replace(/(\+?\d{1,2}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g, '[phone removed]')
    .replace(/https?:\/\/(www\.)?linkedin\.com\/\S+/gi, '[link removed]');
}
