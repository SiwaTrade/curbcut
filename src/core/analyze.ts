import { CRITERIA_BY_ID, compareIds, understandingUrl } from './criteria';
import { BACKEND_CUES, BASELINE, NO_UI_PHRASES, PATTERNS, PATTERNS_BY_ID, UI_CUES } from './patterns';
import {
  ApplicableCriterion,
  MatchedPattern,
  ResultRecord,
  StoredState,
  StoryAnalysis,
  StoryInput,
  StoryStatus,
} from './types';

// ---------- keyword matching ----------

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// "date picker" also matches "date-picker" and "datepicker"; a trailing plural
// "s"/"es" is allowed. Matching respects word boundaries in any script.
const compile = (keyword: string): RegExp => {
  const parts = keyword
    .trim()
    .toLowerCase()
    .split(/[\s-]+/)
    .map(escape);
  const body = parts.join('[\\s\\-]?');
  return new RegExp(`(?<![\\p{L}\\p{N}])${body}(?:s|es)?(?![\\p{L}\\p{N}])`, 'iu');
};

const cache = new Map<string, RegExp>();
const rx = (keyword: string): RegExp => {
  let r = cache.get(keyword);
  if (!r) {
    r = compile(keyword);
    cache.set(keyword, r);
  }
  return r;
};

const findTerms = (haystack: string, keywords: string[] | undefined, limit = 4): string[] => {
  if (!keywords) return [];
  const found: string[] = [];
  for (const k of keywords) {
    const m = haystack.match(rx(k));
    if (m) {
      const term = m[0].trim();
      if (!found.some((f) => f.toLowerCase() === term.toLowerCase())) found.push(term);
      if (found.length >= limit) break;
    }
  }
  return found;
};

export const normalizeText = (s: string): string => s.replace(/[_*`#>~]+/g, ' ').replace(/\s+/g, ' ').trim();

// ---------- detection ----------

export interface Detection {
  uiImpact: boolean;
  uiReason: string;
  patterns: MatchedPattern[]; // strong first, then weak
}

export function detect(text: string, override?: 'ui' | 'not-ui'): Detection {
  const haystack = normalizeText(text);
  const strong: MatchedPattern[] = [];
  const weak: MatchedPattern[] = [];
  for (const p of PATTERNS) {
    const s = findTerms(haystack, p.strong);
    if (s.length) {
      strong.push({ id: p.id, label: p.label, terms: [...s, ...findTerms(haystack, p.weak, 2)].slice(0, 4), strength: 'strong' });
      continue;
    }
    const w = findTerms(haystack, p.weak);
    if (w.length) weak.push({ id: p.id, label: p.label, terms: w, strength: 'weak' });
  }
  const uiCues = findTerms(haystack, UI_CUES, 3);
  const backendCues = findTerms(haystack, BACKEND_CUES, 3);
  const saysNoUi = NO_UI_PHRASES.some((r) => r.test(haystack));
  const weakAllowed = uiCues.length > 0 || backendCues.length === 0;
  const active = [...strong, ...(weakAllowed ? weak : [])];
  const labels = (list: MatchedPattern[]) => list.slice(0, 3).map((m) => m.label.toLowerCase()).join(', ');

  if (override === 'ui') return { uiImpact: true, uiReason: 'Marked as UI-impacting by your team.', patterns: active };
  if (override === 'not-ui') return { uiImpact: false, uiReason: 'Marked as having no UI impact by your team.', patterns: [] };
  if (saysNoUi && strong.length === 0) return { uiImpact: false, uiReason: 'The story says it has no UI changes.', patterns: [] };
  if (strong.length > 0) return { uiImpact: true, uiReason: `Mentions ${labels(strong)}.`, patterns: active };
  if (weak.length > 0 && weakAllowed) return { uiImpact: true, uiReason: `Mentions ${labels(weak)}.`, patterns: active };
  if (uiCues.length > 0 && backendCues.length === 0) {
    return { uiImpact: true, uiReason: `Describes a user-facing change ("${uiCues[0]}").`, patterns: [] };
  }
  if (backendCues.length > 0) {
    return { uiImpact: false, uiReason: `Looks like back-end work (mentions "${backendCues.join('", "')}").`, patterns: [] };
  }
  return { uiImpact: false, uiReason: 'No user interface changes detected in the summary or description.', patterns: [] };
}

// ---------- analysis ----------

export const storyText = (s: Pick<StoryInput, 'summary' | 'description' | 'labels' | 'components'>): string =>
  [s.summary, s.description ?? '', (s.labels ?? []).join(' '), (s.components ?? []).join(' ')].join('\n');

const BASELINE_LABEL = 'Any UI change';
const MANUAL_LABEL = 'Added by your team';

export function analyzeStory(story: StoryInput): StoryAnalysis {
  const state = story.state ?? null;
  const added = state?.added ?? [];
  const removed = new Set(state?.removed ?? []);
  const results: Record<string, ResultRecord> = state?.results ?? {};
  const det = detect(storyText(story), state?.uiOverride);

  // When the story has strong signals, weak-only patterns become suggestions.
  // When it only has weak signals, those are the best we have, so they count.
  const hasStrong = det.patterns.some((p) => p.strength === 'strong');
  const corePatterns = det.patterns.filter((p) => !hasStrong || p.strength === 'strong');
  const considerPatterns = hasStrong ? det.patterns.filter((p) => p.strength === 'weak') : [];

  const byId = new Map<string, ApplicableCriterion>();
  const push = (id: string, because: string, priority: 'core' | 'consider', ac?: string, test?: string) => {
    if (removed.has(id)) return;
    const crit = CRITERIA_BY_ID[id];
    if (!crit) return;
    let entry = byId.get(id);
    if (!entry) {
      entry = {
        id,
        name: crit.name,
        level: crit.level,
        principle: crit.principle,
        url: understandingUrl(crit),
        because: [],
        priority,
        acceptance: [],
        tests: [],
      };
      byId.set(id, entry);
    }
    if (priority === 'core') entry.priority = 'core';
    if (!entry.because.includes(because)) entry.because.push(because);
    if (ac && !entry.acceptance.includes(ac)) entry.acceptance.push(ac);
    if (test && !entry.tests.includes(test)) entry.tests.push(test);
  };

  if (det.uiImpact) {
    for (const m of corePatterns) PATTERNS_BY_ID[m.id]?.criteria.forEach((pc) => push(pc.id, m.label, 'core', pc.ac, pc.test));
    BASELINE.forEach((pc) => push(pc.id, BASELINE_LABEL, 'core', pc.ac, pc.test));
    for (const m of considerPatterns) PATTERNS_BY_ID[m.id]?.criteria.forEach((pc) => push(pc.id, m.label, 'consider', pc.ac, pc.test));
  }
  for (const id of added) {
    const crit = CRITERIA_BY_ID[id];
    if (crit) push(id, MANUAL_LABEL, 'core', crit.summary);
  }
  // A suggestion with a recorded result is clearly relevant: promote it.
  for (const entry of byId.values()) if (results[entry.id]) entry.priority = 'core';

  const all = [...byId.values()]
    .map((c) => {
      const crit = CRITERIA_BY_ID[c.id];
      const tests = c.tests.includes(crit.test) ? c.tests : [...c.tests, crit.test];
      return { ...c, tests, result: results[c.id] };
    })
    .sort((a, b) => compareIds(a.id, b.id));
  const criteria = all.filter((c) => c.priority === 'core');
  const consider = all.filter((c) => c.priority === 'consider');

  const counts = { applicable: criteria.length, verified: 0, failed: 0, na: 0, untested: 0 };
  for (const c of criteria) {
    if (!c.result) counts.untested++;
    else if (c.result.r === 'pass') counts.verified++;
    else if (c.result.r === 'fail') counts.failed++;
    else counts.na++;
  }
  const uiImpact = criteria.length > 0;
  const uiReason = det.uiImpact ? det.uiReason : added.length ? 'Criteria were added manually by your team.' : det.uiReason;

  return {
    issueKey: story.key,
    summary: story.summary,
    uiImpact,
    uiReason,
    patterns: det.uiImpact ? det.patterns : [],
    criteria,
    consider,
    counts,
    status: statusFor(uiImpact, counts),
  };
}

export function statusFor(ui: boolean, c: StoryAnalysis['counts']): StoryStatus {
  if (!ui || c.applicable === 0) return 'not-ui';
  if (c.failed > 0) return 'gaps';
  if (c.untested === c.applicable) return 'untested';
  if (c.untested > 0) return 'in-progress';
  return 'verified';
}

// Build the compact state that is stored on the Jira issue. Indexed fields
// (status, gaps, failed, applicable) power JQL such as `a11yStatus = gaps`.
export function toStoredState(analysis: StoryAnalysis, prev: StoredState | null | undefined): StoredState {
  const applicableIds = new Set(analysis.criteria.map((c) => c.id));
  const results: Record<string, ResultRecord> = {};
  // Keep results for criteria that are still applicable, plus any results that
  // were recorded before (so dismissing and re-adding a criterion keeps history).
  for (const [id, r] of Object.entries(prev?.results ?? {})) results[id] = r;
  return {
    v: 1,
    status: analysis.status,
    applicable: analysis.counts.applicable,
    verified: analysis.counts.verified,
    failed: analysis.counts.failed,
    gaps: analysis.counts.failed + analysis.counts.untested,
    patterns: analysis.patterns.map((p) => p.id),
    uiOverride: prev?.uiOverride,
    added: (prev?.added ?? []).filter((id) => applicableIds.has(id)),
    removed: prev?.removed ?? [],
    results,
    updated: new Date().toISOString(),
  };
}

export const emptyState = (): StoredState => ({
  v: 1,
  status: 'untested',
  applicable: 0,
  verified: 0,
  failed: 0,
  gaps: 0,
  patterns: [],
  results: {},
});
