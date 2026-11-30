// Run with: node tests/engine.test.mjs
// Real runs of the same Qualcomm posting and resume by three agents, plus targeted cases for each v1.2 rule.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { processResult, extractJson, verifyQuote, quoteSection } from '../lib/engine.js';
import { SAMPLE_POSTING, SAMPLE_RESUME, SAMPLE_RAW } from '../src/sample.js';

// The fictional sample ships with the repo. The real Qualcomm runs use a personal resume,
// so they live in tests/fixtures (git-ignored) and are skipped when absent.
const sample = processResult(SAMPLE_RAW, SAMPLE_POSTING, SAMPLE_RESUME);
console.log('ok   sample result scores', sample.score, sample.band.label);
if (!fs.existsSync(new URL('./fixtures/resume-vishnu.txt', import.meta.url))) { console.log('fixtures missing: skipping the real-run tests'); process.exit(0); }

const fx = (f) => fs.readFileSync(new URL('./fixtures/' + f, import.meta.url), 'utf8');
const posting = fx('qualcomm-posting.txt');
const resume = fx('resume-vishnu.txt');
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('ok  ', name); };

// --- receipts ---
test('typo spacing copied from the posting still verifies', () => {
  assert.ok(verifyQuote('Expected graduation date of November 2027 or later', posting));
});
test('a quote that is not in the resume is rejected', () => {
  assert.equal(verifyQuote('Expected graduation: December 2028', resume), false);
  assert.equal(verifyQuote('EPICS at ASU - TackBraille iOS app ... integrating Insforge for user authentication', resume), false);
});
test('skills-list lines are recognised', () => {
  assert.equal(quoteSection('Core: Python, Java, JavaScript, TypeScript, C, SQL', resume), 'skills');
  assert.equal(quoteSection('Developed backend infrastructure for the TackBraille iOS app as part of an 8-person engineering team', resume), 'body');
});

// --- the three real runs ---
const run = (f) => processResult(extractJson(fx(f)), posting, resume);
test('Ajax + protocol: 46, nothing rejected', () => {
  const o = run('ajax-protocol.json'); assert.equal(o.score, 46); assert.equal(o.audit.resume_quotes_rejected, 0);
});
test('Claude + protocol: unstated "1+ years" capped at Applied -> 52', () => {
  const o = run('claude-protocol.json');
  const r = o.requirements.find((x) => /1\+ years/.test(x.text));
  assert.equal(r.level, 2); assert.equal(r.capped, 'duration'); assert.equal(o.score, 52);
});
test('site run: availability moved to eligibility, skills list capped, fake quote rejected -> 40', () => {
  const o = run('site-nemotron.json');
  assert.ok(!o.requirements.some((x) => /Available/.test(x.text)));
  assert.ok(o.gates.some((g) => g.type === 'availability'));
  assert.equal(o.requirements.filter((x) => x.capped === 'skills_list').length, 2);
  assert.equal(o.audit.resume_quotes_rejected, 1);
  assert.equal(o.score, 40);
});
test('a gate that quotes a rule not in the posting becomes unclear, even when it says pass', () => {
  const o = run('site-nemotron.json');
  const g = o.gates.find((x) => x.type === 'work_authorization');
  assert.equal(g.posting_verified, false); assert.equal(g.status, 'unclear');
});
test('every agent lands in the same band', () => {
  const bands = ['ajax-protocol.json', 'claude-protocol.json', 'site-nemotron.json'].map((f) => run(f).band.label);
  assert.deepEqual(new Set(bands), new Set(['Stretch']));
});
console.log(`\n${passed} tests passed`);
