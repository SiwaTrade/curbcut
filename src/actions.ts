import { CRITERIA_BY_ID } from './core/criteria';
import { SAMPLE_LABEL } from './core/sample';
import { StoryAnalysis } from './core/types';
import { getVersions, isPlatformError, JiraError, searchIssues } from './jira/client';
import {
  addAcceptanceCriteria,
  encodeScope,
  explainCriterion,
  publishAcr,
  recordResult,
  Scope,
  scopeReport,
  viewStory,
} from './services';

// Rovo agent actions. Inputs come from an LLM, so every value is validated and
// every Jira call runs as the user who is chatting with the agent.

type Payload = Record<string, unknown> & {
  context?: { accountId?: string; jira?: { issueKey?: string; projectKey?: string } };
};

const ISSUE_KEY = /^[A-Z][A-Z0-9_]{0,30}-\d{1,9}$/i;
const PROJECT_KEY = /^[A-Z][A-Z0-9_]{0,30}$/i;

const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

function issueKeyFrom(p: Payload): string {
  const raw = str(p.issueKey) ?? p.context?.jira?.issueKey;
  const m = raw?.toUpperCase().match(/[A-Z][A-Z0-9_]{0,30}-\d{1,9}/);
  if (!m || !ISSUE_KEY.test(m[0])) {
    throw new Error('Tell me which work item to check, for example "SHOP-12", or open the chat from the work item.');
  }
  return m[0];
}

function projectKeyFrom(p: Payload): string {
  const raw = str(p.projectKey)?.toUpperCase() ?? p.context?.jira?.projectKey ?? p.context?.jira?.issueKey?.split('-')[0];
  if (!raw || !PROJECT_KEY.test(raw)) throw new Error('Tell me which Jira space to use, by its key, for example "SHOP".');
  return raw.toUpperCase();
}

const fail = (e: unknown) => {
  if (isPlatformError(e)) throw e; // lets Rovo and Forge handle consent
  if (e instanceof JiraError && e.status === 403) return { error: 'The current user does not have permission for this in Jira.' };
  if (e instanceof JiraError && e.status === 404) return { error: 'That work item or space was not found, or you cannot see it.' };
  return { error: e instanceof Error ? e.message : String(e) };
};

const compactStory = (a: StoryAnalysis, canEdit: boolean) => ({
  issueKey: a.issueKey,
  summary: a.summary,
  changesUserInterface: a.uiImpact,
  why: a.uiReason,
  detectedPatterns: a.patterns.map((p) => ({ pattern: p.label, matchedWords: p.terms, signal: p.strength })),
  status: a.status,
  counts: a.counts,
  criteria: a.criteria.map((c) => ({
    id: c.id,
    name: c.name,
    level: c.level,
    because: c.because,
    acceptanceCriterion: c.acceptance[0],
    howToTest: c.tests[0],
    result: c.result ? { result: c.result.r, method: c.result.m, note: c.result.n, date: c.result.at } : 'not tested yet',
    w3c: c.url,
  })),
  alsoWorthChecking: a.consider.map((c) => ({ id: c.id, name: c.name, level: c.level, because: c.because })),
  userCanRecordResults: canEdit,
});

export async function analyzeStoryAction(payload: Payload) {
  try {
    const view = await viewStory(issueKeyFrom(payload));
    return compactStory(view.analysis, view.canEdit);
  } catch (e) {
    return fail(e);
  }
}

export async function recordResultAction(payload: Payload) {
  try {
    const key = issueKeyFrom(payload);
    const criterion = str(payload.criterion);
    const raw = str(payload.result)?.toLowerCase();
    const result = raw === 'passed' ? 'pass' : raw === 'failed' ? 'fail' : raw === 'n/a' || raw === 'not applicable' ? 'na' : raw;
    if (!criterion) return { error: 'Which WCAG criterion? For example "2.1.1".' };
    if (!result || !['pass', 'fail', 'na', 'clear'].includes(result)) return { error: 'Result must be pass, fail, na (not applicable) or clear.' };
    if (result === 'fail' && !str(payload.note)) return { error: 'Please describe the failure in a short note so the team can fix it.' };
    const view = await recordResult(key, criterion, result as 'pass' | 'fail' | 'na' | 'clear', payload.context?.accountId, str(payload.method), str(payload.note));
    return {
      saved: true,
      issueKey: key,
      criterion,
      result,
      storyStatus: view.analysis.status,
      counts: view.analysis.counts,
    };
  } catch (e) {
    return fail(e);
  }
}

export async function addAcceptanceCriteriaAction(payload: Payload) {
  try {
    const key = issueKeyFrom(payload);
    const r = await addAcceptanceCriteria(key);
    return { updated: true, issueKey: key, criteriaAdded: r.count, note: 'Added an "Accessibility acceptance criteria" section to the description. Running it again replaces the section.' };
  } catch (e) {
    return fail(e);
  }
}

async function resolveScope(projectKey: string, payload: Payload): Promise<Scope> {
  const release = str(payload.release);
  const label = str(payload.label);
  if (release) {
    const versions = await getVersions(projectKey);
    const needle = release.toLowerCase();
    const v = versions.find((x) => x.name.toLowerCase() === needle) ?? versions.find((x) => x.name.toLowerCase().includes(needle));
    if (!v) throw new Error(`No release named "${release}" in ${projectKey}. Available: ${versions.map((x) => x.name).join(', ') || 'none'}.`);
    return { kind: 'version', id: v.id, name: v.name };
  }
  if (label) return { kind: 'label', label };
  const samples = await searchIssues(`project = "${projectKey}" AND labels = "${SAMPLE_LABEL}"`, 1).catch(() => []);
  if (samples.length) return { kind: 'label', label: SAMPLE_LABEL };
  return { kind: 'recent' };
}

export async function releaseReadinessAction(payload: Payload) {
  try {
    const projectKey = projectKeyFrom(payload);
    const scope = await resolveScope(projectKey, payload);
    const data = await scopeReport(projectKey, encodeScope(scope));
    const r = data.report;
    return {
      scope: data.scopeLabel,
      workItems: r.stories,
      uiWorkItems: r.uiStories,
      evidenceCoveragePercent: r.readiness,
      checks: r.instances,
      criteriaByConformance: r.byConformance,
      blockers: r.blockers.map((b) => ({ criterion: `${b.id} ${b.name}`, issueKey: b.key, summary: b.summary, note: b.note })),
      workItemsStillToTest: r.untestedStories.slice(0, 10),
      changesSinceLastReport: data.changes,
      lastReport: data.previous ? { date: data.previous.generatedAt.slice(0, 10), workItem: data.previous.workItemKey } : null,
    };
  } catch (e) {
    return fail(e);
  }
}

export async function explainCriterionAction(payload: Payload) {
  const raw = str(payload.criterion);
  const info = explainCriterion(raw ?? '');
  if (!info) {
    return { error: `I could not match "${raw ?? ''}" to a WCAG 2.2 Level A or AA success criterion. Try an id like 2.4.11.`, knownCriteria: Object.keys(CRITERIA_BY_ID).length };
  }
  return info;
}

export async function draftAcrAction(payload: Payload) {
  try {
    const projectKey = projectKeyFrom(payload);
    const scope = await resolveScope(projectKey, payload);
    const r = await publishAcr(projectKey, encodeScope(scope));
    return {
      created: true,
      workItem: r.key,
      scope: scope.kind === 'version' ? `Release ${scope.name}` : scope.kind === 'label' ? `Label ${scope.label}` : 'Open work items',
      changesSinceLastReport: r.changes,
      reminder: 'This is a draft built from evidence in Jira. A qualified accessibility specialist must review it before it is shared.',
    };
  } catch (e) {
    return fail(e);
  }
}
