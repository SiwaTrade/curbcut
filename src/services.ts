import { kvs } from '@forge/kvs';
import { analyzeStory, emptyState, toStoredState } from './core/analyze';
import { buildReport, diffReports, Report, snapshotOf, Snapshot, toAdf, toMarkdown, Change } from './core/acr';
import { withAcceptanceCriteria } from './core/acceptance';
import { doc, paragraph } from './core/adf';
import { CRITERIA_BY_ID, findCriterion, understandingUrl } from './core/criteria';
import { SAMPLE_LABEL, SAMPLE_STORIES } from './core/sample';
import { Result, StoredState, StoryAnalysis } from './core/types';
import {
  createIssue,
  getIssue,
  getProject,
  getVersions,
  IssueRecord,
  VersionInfo,
  JiraError,
  mapWithLimit,
  pickIssueType,
  putState,
  searchIssues,
  updateDescription,
} from './jira/client';

// Timing notes for slow loads, visible under Logs in the Developer Console.
async function timed<T>(label: string, marks: string[], work: Promise<T>): Promise<T> {
  const started = Date.now();
  try {
    return await work;
  } finally {
    marks.push(`${label}=${Date.now() - started}ms`);
  }
}

// ---------- story level ----------

export interface StoryView {
  analysis: StoryAnalysis;
  canEdit: boolean;
  issueType?: string;
}

const sameSummary = (a: StoredState | null, b: StoredState) =>
  !!a &&
  a.status === b.status &&
  a.applicable === b.applicable &&
  a.verified === b.verified &&
  a.failed === b.failed &&
  a.gaps === b.gaps &&
  a.patterns.join() === b.patterns.join();

// Analyze a story and keep its indexed summary (status, gaps...) up to date so
// JQL like `a11yStatus = gaps` stays accurate. Viewers who cannot edit the
// issue still get the analysis; the write is skipped for them.
export async function viewStory(issueKey: string): Promise<StoryView> {
  const issue = await getIssue(issueKey);
  const analysis = analyzeStory(issue);
  const next = toStoredState(analysis, issue.state);
  let canEdit = true;
  if (!sameSummary(issue.state ?? null, next) && (analysis.uiImpact || issue.state)) {
    try {
      await putState(issueKey, next);
    } catch (e) {
      if (e instanceof JiraError && (e.status === 403 || e.status === 401)) canEdit = false;
      else throw e;
    }
  }
  return { analysis, canEdit, issueType: issue.issueType };
}

async function mutate(issueKey: string, change: (s: StoredState) => void): Promise<StoryView> {
  const issue = await getIssue(issueKey);
  const state: StoredState = issue.state ? { ...issue.state, results: { ...issue.state.results } } : emptyState();
  change(state);
  const analysis = analyzeStory({ ...issue, state });
  const next = toStoredState(analysis, state);
  await putState(issueKey, next);
  return { analysis, canEdit: true, issueType: issue.issueType };
}

export function recordResult(
  issueKey: string,
  criterionId: string,
  result: Result | 'clear',
  method?: string,
  note?: string,
): Promise<StoryView> {
  const crit = findCriterion(criterionId);
  if (!crit) throw new Error(`Unknown WCAG 2.2 criterion "${criterionId}". Use an id such as 2.1.1.`);
  return mutate(issueKey, (s) => {
    if (result === 'clear') {
      delete s.results[crit.id];
      return;
    }
    s.results[crit.id] = {
      r: result,
      ...(method ? { m: method.slice(0, 80) } : {}),
      ...(note ? { n: note.slice(0, 300) } : {}),
      at: new Date().toISOString().slice(0, 10),
    };
    // Recording a result on a suggested criterion makes it part of the story.
    if (s.removed?.includes(crit.id)) s.removed = s.removed.filter((x) => x !== crit.id);
  });
}

export function setCriterionIncluded(issueKey: string, criterionId: string, include: boolean): Promise<StoryView> {
  const crit = findCriterion(criterionId);
  if (!crit) throw new Error(`Unknown WCAG 2.2 criterion "${criterionId}".`);
  return mutate(issueKey, (s) => {
    const added = new Set(s.added ?? []);
    const removed = new Set(s.removed ?? []);
    if (include) {
      removed.delete(crit.id);
      added.add(crit.id);
    } else {
      added.delete(crit.id);
      removed.add(crit.id);
      delete s.results[crit.id];
    }
    s.added = [...added];
    s.removed = [...removed];
  });
}

export function setUiOverride(issueKey: string, value: 'ui' | 'not-ui' | null): Promise<StoryView> {
  return mutate(issueKey, (s) => {
    if (value) s.uiOverride = value;
    else delete s.uiOverride;
  });
}

export function resetStory(issueKey: string): Promise<StoryView> {
  return mutate(issueKey, (s) => {
    s.added = [];
    s.removed = [];
    delete s.uiOverride;
  });
}

export async function addAcceptanceCriteria(issueKey: string): Promise<{ count: number }> {
  const issue = await getIssue(issueKey);
  const analysis = analyzeStory(issue);
  if (!analysis.uiImpact) throw new Error('This work item has no UI impact, so there are no accessibility acceptance criteria to add.');
  const description = withAcceptanceCriteria(issue.descriptionAdf ?? doc(paragraph(issue.description ?? '')), analysis);
  await updateDescription(issueKey, description);
  return { count: analysis.criteria.length };
}

// ---------- scopes ----------

export type Scope = { kind: 'version'; id: string; name: string } | { kind: 'label'; label: string } | { kind: 'recent' } | { kind: 'jql'; jql: string };

export const encodeScope = (s: Scope): string =>
  s.kind === 'version' ? `version:${s.id}:${s.name}` : s.kind === 'label' ? `label:${s.label}` : s.kind === 'jql' ? `jql:${s.jql}` : 'recent';

export function decodeScope(raw: string | undefined | null): Scope {
  if (!raw) return { kind: 'recent' };
  if (raw.startsWith('version:')) {
    const [, id, ...name] = raw.split(':');
    return { kind: 'version', id, name: name.join(':') || id };
  }
  if (raw.startsWith('label:')) return { kind: 'label', label: raw.slice(6) };
  if (raw.startsWith('jql:')) return { kind: 'jql', jql: raw.slice(4) };
  return { kind: 'recent' };
}

const q = (s: string) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

export function scopeJql(projectKey: string, s: Scope): string {
  const p = `project = ${q(projectKey)}`;
  switch (s.kind) {
    case 'version':
      return `${p} AND fixVersion = ${s.id} ORDER BY key ASC`;
    case 'label':
      return `${p} AND labels = ${q(s.label)} ORDER BY key ASC`;
    case 'jql':
      return s.jql;
    default:
      return `${p} AND statusCategory != Done ORDER BY updated DESC`;
  }
}

export const scopeLabel = (s: Scope): string =>
  s.kind === 'version' ? `Release ${s.name}` : s.kind === 'label' ? (s.label === SAMPLE_LABEL ? 'CurbCut sample stories' : `Label "${s.label}"`) : s.kind === 'jql' ? `JQL: ${s.jql}` : 'Open work items (most recently updated)';

export interface ScopeOption {
  value: string;
  label: string;
}

function scopeOptions(versions: VersionInfo[], hasSamples: boolean): { options: ScopeOption[]; suggested: string } {
  const options: ScopeOption[] = [];
  const unreleased = versions.filter((v) => !v.released);
  const released = versions.filter((v) => v.released).slice(-5).reverse();
  for (const v of [...unreleased, ...released]) {
    options.push({ value: encodeScope({ kind: 'version', id: v.id, name: v.name }), label: `Release: ${v.name}${v.released ? ' (released)' : ''}` });
  }
  if (hasSamples) options.push({ value: encodeScope({ kind: 'label', label: SAMPLE_LABEL }), label: 'CurbCut sample stories' });
  options.push({ value: 'recent', label: 'Open work items (latest 150)' });
  const suggested = hasSamples ? encodeScope({ kind: 'label', label: SAMPLE_LABEL }) : options[0].value;
  return { options, suggested };
}

export async function listScopes(projectKey: string): Promise<{ options: ScopeOption[]; suggested: string }> {
  const [versions, samples] = await Promise.all([
    getVersions(projectKey).catch(() => [] as VersionInfo[]),
    searchIssues(`project = ${q(projectKey)} AND labels = ${q(SAMPLE_LABEL)}`, 1).catch(() => []),
  ]);
  return scopeOptions(versions, samples.length > 0);
}

// ---------- reports ----------

export interface Settings {
  productName: string;
  methods: string;
  contact: string;
}

const DEFAULT_METHODS =
  'Each work item that changes the user interface was checked against the WCAG 2.2 success criteria CurbCut identified for it. Results were recorded in Jira by the team, with the method used: keyboard-only testing, screen readers (NVDA, VoiceOver), automated scans (axe DevTools), contrast checks and design review.';

export async function getSettings(projectKey: string, projectName?: string): Promise<Settings> {
  const saved = (await kvs.get<Partial<Settings>>(`settings:${projectKey}`)) ?? {};
  return {
    productName: saved.productName || projectName || projectKey,
    methods: saved.methods || DEFAULT_METHODS,
    contact: saved.contact ?? '',
  };
}

export async function saveSettings(projectKey: string, s: Partial<Settings>): Promise<Settings> {
  const current = await getSettings(projectKey);
  const next: Settings = {
    productName: (s.productName ?? current.productName).slice(0, 120),
    methods: (s.methods ?? current.methods).slice(0, 2000),
    contact: (s.contact ?? current.contact).slice(0, 200),
  };
  await kvs.set(`settings:${projectKey}`, next);
  return next;
}

const snapshotKey = (projectKey: string, scope: Scope) =>
  `acr:${projectKey}:${encodeScope(scope).replace(/[^A-Za-z0-9:_.-]/g, '_').slice(0, 180)}`;

export interface ScopeReport {
  scope: string;
  scopeLabel: string;
  jql: string;
  report: Report;
  stories: { key: string; summary: string; status: StoryAnalysis['status']; applicable: number; verified: number; failed: number; untested: number }[];
  previous?: Snapshot | null;
  changes: Change[];
  truncated: boolean;
}

const MAX_ISSUES = 150;

export async function scopeReport(projectKey: string, rawScope: string): Promise<ScopeReport> {
  const scope = decodeScope(rawScope);
  const jql = scopeJql(projectKey, scope);
  const marks: string[] = [];
  const [issues, stored] = await Promise.all([
    timed('search', marks, searchIssues(jql, MAX_ISSUES)),
    timed('snapshot', marks, kvs.get<Snapshot>(snapshotKey(projectKey, scope))),
  ]);
  const analyses = issues.map((i) => analyzeStory(i));
  const label = scopeLabel(scope);
  const report = buildReport(analyses, label);
  const previous = stored ?? null;
  if (marks.some((m) => Number(m.split('=')[1].replace('ms', '')) > 2500)) console.warn(`[curbcut] scopeReport ${issues.length} work items: ${marks.join(' ')}`);
  return {
    scope: encodeScope(scope),
    scopeLabel: label,
    jql,
    report,
    stories: analyses.map((a) => ({
      key: a.issueKey,
      summary: a.summary,
      status: a.status,
      applicable: a.counts.applicable,
      verified: a.counts.verified,
      failed: a.counts.failed,
      untested: a.counts.untested,
    })),
    previous,
    changes: diffReports(previous, report),
    truncated: issues.length >= MAX_ISSUES,
  };
}

/**
 * Everything the space page needs on first load, in one server call: Forge calls have a
 * fixed cost (and a cold start after a quiet period), so one call instead of four makes
 * the first screen noticeably faster.
 */
export async function pageData(projectKey: string, projectName?: string, requestedScope?: string) {
  const started = Date.now();
  const marks: string[] = [];
  // The sample search also decides whether to offer the sample scope, so it is not repeated.
  const [versions, settings, samples] = await Promise.all([
    timed('versions', marks, getVersions(projectKey).catch(() => [] as VersionInfo[])),
    timed('settings', marks, getSettings(projectKey, projectName)),
    timed('samples', marks, sampleProgress(projectKey)),
  ]);
  const scopes = scopeOptions(versions, samples.ready + samples.needsData > 0);
  const scope = requestedScope && scopes.options.some((o) => o.value === requestedScope) ? requestedScope : scopes.suggested;
  const report = await timed('report', marks, scopeReport(projectKey, scope));
  const total = Date.now() - started;
  if (total > 4000) console.warn(`[curbcut] pageData ${total} ms: ${marks.join(' ')}`);
  return { scopes, settings, samples, scope, report };
}

export async function acrMarkdown(projectKey: string, rawScope: string): Promise<{ markdown: string }> {
  const [data, project] = await Promise.all([scopeReport(projectKey, rawScope), getProject(projectKey)]);
  const settings = await getSettings(projectKey, project.name);
  return {
    markdown: toMarkdown(data.report, { productName: settings.productName, scopeLabel: data.scopeLabel, methods: settings.methods, contact: settings.contact || undefined }, data.changes),
  };
}

// Creates a Jira work item that holds the ACR draft (tables, evidence, terms)
// and remembers the result so the next report can show what changed.
const SITE_URL = /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.(atlassian\.net|jira\.com|jira-dev\.com)\/?$/i;

export async function publishAcr(projectKey: string, rawScope: string, siteUrl?: string): Promise<{ key: string; markdown: string; changes: Change[] }> {
  const scope = decodeScope(rawScope);
  const baseUrl = siteUrl && SITE_URL.test(siteUrl) ? siteUrl.replace(/\/$/, '') : undefined;
  const [data, project] = await Promise.all([scopeReport(projectKey, rawScope), getProject(projectKey)]);
  if (data.report.uiStories === 0) throw new Error('No work item in this scope changes the user interface yet, so there is nothing to report.');
  const settings = await getSettings(projectKey, project.name);
  const meta = { productName: settings.productName, scopeLabel: data.scopeLabel, methods: settings.methods, contact: settings.contact || undefined, siteUrl: baseUrl };
  const issueTypeId = pickIssueType(project, ['Task', 'Story', 'Document']);
  if (!issueTypeId) throw new Error('Could not find an issue type to hold the report in this space.');
  const date = data.report.generatedAt.slice(0, 10);
  const fields = (compact: boolean) => ({
    project: { id: project.id },
    issuetype: { id: issueTypeId },
    summary: `Accessibility Conformance Report (draft): ${settings.productName}, ${data.scopeLabel}, ${date}`.slice(0, 250),
    labels: ['accessibility', 'curbcut-acr'],
    description: toAdf(data.report, meta, data.changes, { compact }),
  });
  let created: { id: string; key: string };
  try {
    created = await createIssue(fields(false));
  } catch (e) {
    // Very large releases can exceed Jira's description size limit: retry
    // with a compact report (shorter remarks, no evidence log).
    if (e instanceof JiraError && e.status === 400) created = await createIssue(fields(true));
    else throw e;
  }
  await kvs.set(snapshotKey(projectKey, scope), snapshotOf(data.report, created.key));
  return { key: created.key, markdown: toMarkdown(data.report, meta, data.changes), changes: data.changes };
}

// ---------- sample data ----------
//
// Loading the samples is split into small server calls (one work item each) driven by the
// page, so it stays far below Forge's 25-second limit even on busy Jira sites, shows
// progress, and can resume where it stopped.

export interface SampleProgress {
  total: number;
  ready: number;
  /** Indices into SAMPLE_STORIES that do not exist yet. */
  missing: number[];
  /** Sample work items that exist but have no CurbCut data yet (for example after an interrupted load). */
  needsData: number;
}

async function findSamples(projectKey: string) {
  const list = await searchIssues(`project = ${q(projectKey)} AND labels = ${q(SAMPLE_LABEL)} ORDER BY created ASC`, 50);
  const bySummary = new Map<string, IssueRecord>();
  for (const it of list) if (!bySummary.has(it.summary)) bySummary.set(it.summary, it);
  return SAMPLE_STORIES.map((s, index) => {
    const issue = bySummary.get(s.summary);
    // A sample is ready once it holds CurbCut data. Opening the panel on an unfinished sample
    // stores an empty record, so a sample that should have results but has none is not ready.
    const hasResults = !!issue?.state && Object.keys(issue.state.results ?? {}).length > 0;
    const ready = !!issue?.state && (hasResults || Object.keys(s.results).length === 0);
    return { index, issue, ready };
  });
}

export async function sampleProgress(projectKey: string): Promise<SampleProgress> {
  const found = await findSamples(projectKey);
  return {
    total: SAMPLE_STORIES.length,
    ready: found.filter((f) => f.ready).length,
    missing: found.filter((f) => !f.issue).map((f) => f.index),
    needsData: found.filter((f) => f.issue && !f.ready).length,
  };
}

function sampleState(index: number, issueKey: string): StoredState {
  const s = SAMPLE_STORIES[index];
  const today = new Date().toISOString().slice(0, 10);
  const results: StoredState['results'] = {};
  for (const [id, r] of Object.entries(s.results)) results[id] = { ...r, at: today };
  const state: StoredState = { ...emptyState(), results };
  const analysis = analyzeStory({ key: issueKey, summary: s.summary, description: s.description.join('\n'), state });
  return toStoredState(analysis, state);
}

/** Creates one sample work item and records its sample test results. */
export async function createSampleStory(projectKey: string, index: number): Promise<{ key: string }> {
  const s = SAMPLE_STORIES[index];
  if (!s) throw new Error('Unknown sample work item.');
  const project = await getProject(projectKey);
  const issueTypeId = pickIssueType(project, ['Story', 'Task']);
  if (!issueTypeId) throw new Error('Could not find a Story or Task work type in this space.');
  const created = await createIssue({
    project: { id: project.id },
    issuetype: { id: issueTypeId },
    summary: s.summary,
    labels: [SAMPLE_LABEL],
    description: doc(...s.description.map((line) => paragraph(line))),
  });
  await putState(created.key, sampleState(index, created.key));
  return { key: created.key };
}

/** Adds the CurbCut data to sample work items that exist without it. */
export async function repairSampleStories(projectKey: string): Promise<{ repaired: number }> {
  const todo = (await findSamples(projectKey)).filter((f) => f.issue && !f.ready);
  await mapWithLimit(todo, 4, (f) => putState(f.issue!.key, sampleState(f.index, f.issue!.key)));
  return { repaired: todo.length };
}

// ---------- reference ----------

export function explainCriterion(raw: string) {
  const c = findCriterion(raw);
  if (!c) return null;
  return {
    id: c.id,
    name: c.name,
    level: c.level,
    principle: c.principle,
    plainLanguage: c.summary,
    howToTest: c.test,
    whoBenefits: c.benefits,
    automatedToolsCanHelp: c.automation === 'partial',
    w3cUnderstanding: understandingUrl(c),
  };
}

export const isCriterion = (id: string) => !!CRITERIA_BY_ID[id];
