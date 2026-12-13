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

// The text is split once into words (runs of letters and digits, in any script) and single
// symbols such as "/" or "&"; keywords are then compared against those tokens. This replaces
// one Unicode-aware regular expression per keyword: with ~800 keywords, building those took
// most of a cold Forge function's time on the first analysis.
//
// Matching rules: "date picker" also matches "date-picker" and "datepicker" (parts may be
// joined, or separated by one space or hyphen); a trailing plural "s"/"es" is allowed; a
// keyword only matches whole words; case is ignored.

interface Token {
  lower: string;
  start: number;
  end: number;
}

const TOKEN_RX = /[\p{L}\p{N}]+|[^\p{L}\p{N}\s-]/gu;
const GAP_RX = /^[\s-]?$/;

const tokenize = (text: string): Token[] => {
  const tokens: Token[] = [];
  for (const m of text.matchAll(TOKEN_RX)) {
    const start = m.index ?? 0;
    tokens.push({ lower: m[0].toLowerCase(), start, end: start + m[0].length });
  }
  return tokens;
};

const partsCache = new Map<string, string[]>();
const partsOf = (keyword: string): string[] => {
  let parts = partsCache.get(keyword);
  if (!parts) {
    parts = keyword.trim().toLowerCase().match(TOKEN_RX) ?? [];
    partsCache.set(keyword, parts);
  }
  return parts;
};

// Matches parts[pi..] starting at token ti; returns the index of the last token used, or -1.
const matchFrom = (text: string, tokens: Token[], parts: string[], pi: number, ti: number): number => {
  const tok = tokens[ti].lower;
  let joined = '';
  for (let k = pi; k < parts.length; k++) {
    joined += parts[k];
    if (joined.length > tok.length) return -1;
    if (k === parts.length - 1) {
      return tok === joined || tok === `${joined}s` || tok === `${joined}es` ? ti : -1;
    }
    if (tok === joined) {
      const next = ti + 1;
      if (next < tokens.length && GAP_RX.test(text.slice(tokens[ti].end, tokens[next].start))) {
        const end = matchFrom(text, tokens, parts, k + 1, next);
        if (end >= 0) return end;
      }
    }
    if (!tok.startsWith(joined)) return -1;
  }
  return -1;
};

const findTerms = (text: string, tokens: Token[], keywords: string[] | undefined, limit = 4): string[] => {
  if (!keywords) return [];
  const found: string[] = [];
  for (const k of keywords) {
    const parts = partsOf(k);
    if (!parts.length) continue;
    for (let i = 0; i < tokens.length; i++) {
      if (!tokens[i].lower.startsWith(parts[0])) continue;
      const end = matchFrom(text, tokens, parts, 0, i);
      if (end < 0) continue;
      const term = text.slice(tokens[i].start, tokens[end].end).trim();
      if (!found.some((f) => f.toLowerCase() === term.toLowerCase())) found.push(term);
      break;
    }
    if (found.length >= limit) break;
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
  const tokens = tokenize(haystack);
  const strong: MatchedPattern[] = [];
  const weak: MatchedPattern[] = [];
  for (const p of PATTERNS) {
    const s = findTerms(haystack, tokens, p.strong);
    if (s.length) {
      strong.push({ id: p.id, label: p.label, terms: [...s, ...findTerms(haystack, tokens, p.weak, 2)].slice(0, 4), strength: 'strong' });
      continue;
    }
    const w = findTerms(haystack, tokens, p.weak);
    if (w.length) weak.push({ id: p.id, label: p.label, terms: w, strength: 'weak' });
  }
  const uiCues = findTerms(haystack, tokens, UI_CUES, 3);
  const backendCues = findTerms(haystack, tokens, BACKEND_CUES, 3);
  const saysNoUi = NO_UI_PHRASES.some((r) => r.test(haystack));
  // Weak signals count when nothing says back-end, or when UI cues outnumber back-end cues:
  // "one query per widget on the /api/dashboard endpoint" is back-end work.
  const weakAllowed = backendCues.length === 0 || uiCues.length > backendCues.length;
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
