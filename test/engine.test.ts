import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CRITERIA, CRITERIA_BY_ID, compareIds, findCriterion } from '../src/core/criteria';
import { BASELINE, PATTERNS } from '../src/core/patterns';
import { analyzeStory, detect, toStoredState } from '../src/core/analyze';
import { buildReport, diffReports, snapshotOf, toAdf, toMarkdown } from '../src/core/acr';
import { SAMPLE_STORIES } from '../src/core/sample';
import { StoredState, StoryInput } from '../src/core/types';
import { adfToText, doc, heading, paragraph, upsertSection } from '../src/core/adf';
import { withAcceptanceCriteria, AC_MARKER } from '../src/core/acceptance';

const story = (summary: string, description = '', state: StoredState | null = null): StoryInput => ({ key: 'T-1', summary, description, state });

test('knowledge base has the 55 WCAG 2.2 A/AA criteria', () => {
  assert.equal(CRITERIA.length, 55);
  assert.equal(CRITERIA.filter((c) => c.level === 'A').length, 31);
  assert.equal(CRITERIA.filter((c) => c.level === 'AA').length, 24);
  assert.equal(new Set(CRITERIA.map((c) => c.id)).size, 55);
  assert.ok(!CRITERIA_BY_ID['4.1.1'], '4.1.1 Parsing is obsolete in WCAG 2.2');
  assert.equal(CRITERIA_BY_ID['2.4.7'].level, 'AA');
  assert.equal(CRITERIA_BY_ID['3.2.6'].level, 'A');
  for (const c of CRITERIA) {
    assert.match(c.slug, /^[a-z0-9-]+$/);
    assert.ok(c.summary.length > 30 && c.test.length > 20 && c.benefits.length > 5, c.id);
  }
});

test('every pattern and baseline references real criteria', () => {
  for (const p of PATTERNS) {
    assert.ok(p.criteria.length > 0, p.id);
    for (const pc of p.criteria) assert.ok(CRITERIA_BY_ID[pc.id], `${p.id} -> ${pc.id}`);
  }
  for (const b of BASELINE) assert.ok(CRITERIA_BY_ID[b.id]);
  assert.equal(new Set(PATTERNS.map((p) => p.id)).size, PATTERNS.length);
});

test('criterion lookup and ordering are lenient and numeric', () => {
  assert.equal(findCriterion('SC 2.4.11 Focus Not Obscured')?.id, '2.4.11');
  assert.equal(findCriterion('wcag-1.4.3')?.id, '1.4.3');
  assert.equal(findCriterion('Target Size (Minimum)')?.id, '2.5.8');
  assert.equal(findCriterion('nonsense'), undefined);
  assert.ok(compareIds('1.4.10', '1.4.5') > 0);
  assert.ok(compareIds('2.4.11', '2.4.7') > 0);
});

const ids = (s: StoryInput) => detect(`${s.summary}\n${s.description}`).patterns.map((p) => p.id);

test('detects UI patterns in sample stories', () => {
  const expect: Record<number, string[]> = {
    0: ['datepicker'],
    1: ['modal', 'validation', 'status'],
    2: ['motion'],
    3: ['media'],
    4: ['timeout'],
    5: ['drag'],
    6: ['auth'],
    7: ['visual', 'toggle'],
  };
  SAMPLE_STORIES.forEach((s, i) => {
    const d = detect(`${s.summary}\n${s.description.join('\n')}`);
    if (i === 8) {
      assert.equal(d.uiImpact, false, 'migration story must not be UI');
      return;
    }
    assert.equal(d.uiImpact, true, s.summary);
    for (const id of expect[i]) assert.ok(d.patterns.some((p) => p.id === id), `${s.summary} should match ${id}, got ${d.patterns.map((p) => p.id)}`);
  });
});

test('ignores back-end work that reuses UI-ish words', () => {
  const backend = [
    'Bump the Helm chart version for the payment service',
    'Add pagination to the orders API endpoint',
    'Rotate the database password for the reporting replica',
    'Increase request timeout for the search service',
    'Register a webhook for payment events',
    'Add an index to the invoices table',
    'Feature toggle cleanup in the backend',
    'Docker image size reduction for the worker',
  ];
  for (const s of backend) assert.equal(detect(s).uiImpact, false, s);
});

test('finds UI work, including Bahasa Indonesia stories', () => {
  assert.ok(ids(story('Tambah formulir pendaftaran dengan kolom alamat')).includes('form'));
  assert.ok(ids(story('Halaman login dengan kode OTP')).includes('auth'));
  assert.ok(ids(story('Add a datepicker to the booking form')).includes('datepicker'));
  assert.ok(ids(story('Add a date-picker')).includes('datepicker'));
  assert.ok(ids(story('Show a toast when settings are saved')).includes('status'));
  assert.equal(detect('As a user I can see my order total on the receipt').uiImpact, true);
  assert.equal(detect('Payment page redesign: new card form', 'No UI changes').uiImpact, true, 'strong UI words win over a stray phrase');
  assert.equal(detect('Clean up logging', 'backend-only change').uiImpact, false);
});

test('overrides and manual criteria are respected', () => {
  const notUi = analyzeStory(story('Add a modal', '', { v: 1, status: 'untested', applicable: 0, verified: 0, failed: 0, gaps: 0, patterns: [], uiOverride: 'not-ui', results: {} }));
  assert.equal(notUi.uiImpact, false);
  assert.equal(notUi.status, 'not-ui');
  const added = analyzeStory(story('Refactor the cache', '', { v: 1, status: 'untested', applicable: 0, verified: 0, failed: 0, gaps: 0, patterns: [], added: ['1.4.3'], results: {} }));
  assert.equal(added.uiImpact, true);
  assert.deepEqual(added.criteria.map((c) => c.id), ['1.4.3']);
  const removed = analyzeStory(story('Add a modal dialog', '', { v: 1, status: 'untested', applicable: 0, verified: 0, failed: 0, gaps: 0, patterns: [], removed: ['2.5.8'], results: {} }));
  assert.ok(!removed.criteria.some((c) => c.id === '2.5.8'));
});

const sampleAnalyses = () =>
  SAMPLE_STORIES.map((s, i) => {
    const state: StoredState = {
      v: 1,
      status: 'untested',
      applicable: 0,
      verified: 0,
      failed: 0,
      gaps: 0,
      patterns: [],
      results: Object.fromEntries(Object.entries(s.results).map(([id, r]) => [id, { ...r }])),
    };
    return analyzeStory({ key: `SHOP-${i + 1}`, summary: s.summary, description: s.description.join('\n'), state });
  });

test('story status reflects recorded results', () => {
  const a = sampleAnalyses();
  assert.equal(a[0].status, 'gaps');
  assert.equal(a[1].status, 'verified', `promo dialog should be fully verified, untested: ${a[1].criteria.filter((c) => !c.result).map((c) => c.id)}`);
  assert.equal(a[5].status, 'untested');
  assert.equal(a[8].status, 'not-ui');
  const stored = toStoredState(a[0], null);
  assert.equal(stored.failed, 2);
  assert.equal(stored.status, 'gaps');
  assert.equal(stored.gaps, a[0].counts.failed + a[0].counts.untested);
});

test('release report rolls evidence up per criterion', () => {
  const a = sampleAnalyses();
  const r = buildReport(a, 'Release Checkout 2.4', new Date('2026-12-10T00:00:00Z'));
  assert.equal(r.rows.length, 55);
  assert.equal(r.stories, 9);
  assert.equal(r.uiStories, 8);
  const row = (id: string) => r.rows.find((x) => x.id === id)!;
  assert.equal(row('2.1.1').state, 'partial');
  assert.equal(row('2.2.2').conformance, 'Does Not Support');
  assert.equal(row('3.3.8').conformance, 'Does Not Support');
  assert.equal(row('2.1.2').state, 'supports');
  assert.equal(row('1.2.4').state, 'none');
  assert.equal(row('1.2.5').state, 'na');
  assert.ok(r.blockers.length >= 5);
  assert.ok(r.readiness > 0 && r.readiness < 100);
  const total = Object.values(r.byConformance).reduce((x, y) => x + y, 0);
  assert.equal(total, 55);

  const md = toMarkdown(r, { productName: 'Acme Shop', scopeLabel: r.scopeLabel, methods: 'Manual keyboard and screen reader testing.' });
  assert.match(md, /Table 1: Success Criteria, Level A/);
  assert.match(md, /Table 2: Success Criteria, Level AA/);
  assert.match(md, /\| 2\.2\.2 Pause, Stop, Hide \(Level A\) \| Does Not Support \|/);
});

const walk = (n: any, f: (n: any) => void) => {
  if (!n || typeof n !== 'object') return;
  f(n);
  (n.content ?? []).forEach((c: any) => walk(c, f));
};

test('ADF output is valid-looking: no empty text nodes, tables well formed', () => {
  const a = sampleAnalyses();
  const r = buildReport(a, 'Release Checkout 2.4');
  const prev = snapshotOf({ ...r, rows: r.rows.map((x) => (x.id === '2.1.1' ? { ...x, conformance: 'Supports' as const } : x)) });
  const changes = diffReports(prev, r);
  assert.deepEqual(changes.map((c) => c.id), ['2.1.1']);
  const adf = toAdf(r, { productName: 'Acme Shop', scopeLabel: r.scopeLabel, methods: 'Manual testing.', siteUrl: 'https://example.atlassian.net' }, changes);
  let textNodes = 0;
  walk(adf, (n) => {
    if (n.type === 'text') {
      textNodes++;
      assert.ok(typeof n.text === 'string' && n.text.length > 0, 'empty text node');
    }
    if (n.type === 'tableRow') assert.ok(n.content.every((c: any) => c.type === 'tableCell' || c.type === 'tableHeader'));
    if (n.type === 'tableCell' || n.type === 'tableHeader') assert.equal(n.content[0].type, 'paragraph');
  });
  assert.ok(textNodes > 200);
  assert.ok(JSON.stringify(adf).length < 300_000, 'description must stay well under Jira limits');
});

test('acceptance criteria section is inserted once and replaced on re-run', () => {
  const a = sampleAnalyses()[0];
  const original = doc(paragraph('As a shopper I want a date picker.'), heading(3, 'Out of scope'), paragraph('Gift wrapping.'));
  const once = withAcceptanceCriteria(original, a);
  const twice = withAcceptanceCriteria(once, a);
  const count = (d: any) => d.content.filter((n: any) => n.type === 'heading' && adfToText(n).startsWith(AC_MARKER)).length;
  assert.equal(count(once), 1);
  assert.equal(count(twice), 1);
  assert.equal(JSON.stringify(once), JSON.stringify(twice));
  assert.match(adfToText(twice), /Out of scope/);
  const replaced = upsertSection(doc(heading(3, 'Accessibility acceptance criteria (old)'), paragraph('old'), heading(2, 'Next')), AC_MARKER, [paragraph('new')]);
  assert.equal(adfToText(replaced), 'new\nNext');
});

test('readiness verdict and change summary read like a release manager would', async () => {
  const { readinessVerdict, changeKind, summarizeChanges } = await import('../src/core/acr');
  const base = { uiStories: 3, readiness: 40, blockers: [] as { id: string; name: string; key: string; summary: string }[] };
  assert.equal(readinessVerdict({ ...base, uiStories: 0, instances: { applicable: 0, pass: 0, fail: 0, na: 0, untested: 0 } }).tone, 'empty');
  const blocked = readinessVerdict({
    ...base,
    instances: { applicable: 10, pass: 3, fail: 1, na: 0, untested: 6 },
    blockers: [{ id: '1.4.10', name: 'Reflow', key: 'T-1', summary: 's' }],
  });
  assert.equal(blocked.tone, 'blocked');
  assert.equal(blocked.title, 'Not ready: 1 failing check blocks this release');
  assert.match(blocked.detail, /^1 work item needs a fix and 6 checks still need testing/);
  const testing = readinessVerdict({ ...base, instances: { applicable: 10, pass: 9, fail: 0, na: 0, untested: 1 } });
  assert.equal(testing.title, 'Almost there: 1 check still needs testing');
  assert.equal(readinessVerdict({ ...base, readiness: 100, instances: { applicable: 4, pass: 3, fail: 0, na: 1, untested: 0 } }).tone, 'ready');

  assert.equal(changeKind({ from: 'Does Not Support', to: 'Supports' }), 'improved');
  assert.equal(changeKind({ from: 'Supports', to: 'Partially Supports' }), 'regressed');
  assert.equal(changeKind({ from: 'Not Evaluated', to: 'Supports' }), 'improved');
  assert.equal(changeKind({ from: 'Not Evaluated', to: 'Does Not Support' }), 'regressed');
  assert.equal(changeKind({ from: 'Supports', to: 'Not Evaluated' }), 'changed');
  assert.equal(changeKind({ from: 'Does Not Support', to: 'Not Evaluated' }), 'improved');
  assert.deepEqual(summarizeChanges([{ from: 'Does Not Support', to: 'Supports' }, { from: 'Supports', to: 'Does Not Support' }, { from: 'Supports', to: 'Not Applicable' }]), { improved: 1, regressed: 1, changed: 1 });
});
