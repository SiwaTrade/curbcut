import api, { route } from '@forge/api';
import { adfToText, AdfDoc, removeSection } from '../core/adf';
import { AC_MARKER } from '../core/acceptance';
import { StoredState, StoryInput } from '../core/types';

// Thin wrapper over the Jira REST API. Every call runs as the current user, so
// CurbCut never shows or changes anything the user could not already see or
// change in Jira.

export const PROPERTY_KEY = 'curbcut';

// Forge platform errors (for example NEEDS_AUTHENTICATION_ERR when the user has
// not granted CurbCut access yet) must reach the platform untouched, so it can
// show the "Allow access" consent screen.
const PLATFORM_ERRORS = new Set(['NEEDS_AUTHENTICATION_ERR', 'REQUEST_EGRESS_ALLOWLIST_ERR', 'FUNCTION_FETCH_ERR', 'PROXY_ERR', 'API_NOT_READY_ERR']);
export const isPlatformError = (e: unknown): boolean => !!e && typeof e === 'object' && PLATFORM_ERRORS.has(String((e as { name?: unknown }).name));

export class JiraError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

type Init = { method?: string; body?: unknown };

async function call<T>(path: ReturnType<typeof route>, init: Init = {}): Promise<T> {
  const started = Date.now();
  const res = await api.asUser().requestJira(path, {
    method: init.method ?? 'GET',
    headers: { Accept: 'application/json', ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const ms = Date.now() - started;
  if (ms > 1500) console.warn(`[curbcut] slow Jira call ${init.method ?? 'GET'} ${String((path as { value?: string }).value ?? '').split('?')[0]} -> ${res.status} in ${ms} ms`);
  if (res.status === 204) return undefined as T;
  const raw = await res.text();
  if (!res.ok) {
    let msg = raw;
    try {
      const j = JSON.parse(raw);
      msg = [...(j.errorMessages ?? []), ...Object.values(j.errors ?? {})].join(' ') || raw;
    } catch {
      /* keep raw */
    }
    throw new JiraError(res.status, msg || `Jira returned ${res.status}`);
  }
  return (raw ? JSON.parse(raw) : undefined) as T;
}

const FIELDS = ['summary', 'description', 'labels', 'components', 'issuetype', 'status', 'project'];

interface RawIssue {
  id: string;
  key: string;
  fields: {
    summary?: string;
    description?: AdfDoc | null;
    labels?: string[];
    components?: { name: string }[];
    issuetype?: { name: string; subtask?: boolean };
    status?: { name: string; statusCategory?: { key: string } };
    project?: { id: string; key: string; name: string };
  };
  properties?: Record<string, unknown>;
}

export interface IssueRecord extends StoryInput {
  id: string;
  descriptionAdf: AdfDoc | null;
  projectKey?: string;
  projectId?: string;
}

const toRecord = (i: RawIssue, state: StoredState | null): IssueRecord => ({
  id: i.id,
  key: i.key,
  summary: i.fields.summary ?? '',
  // CurbCut's own acceptance-criteria section is left out: its wording would trigger more patterns.
  description: adfToText(removeSection(i.fields.description ?? null, AC_MARKER)),
  descriptionAdf: (i.fields.description as AdfDoc) ?? null,
  labels: i.fields.labels ?? [],
  components: (i.fields.components ?? []).map((c) => c.name),
  issueType: i.fields.issuetype?.name,
  status: i.fields.status?.name,
  projectKey: i.fields.project?.key,
  projectId: i.fields.project?.id,
  state,
});

const asState = (v: unknown): StoredState | null => (v && typeof v === 'object' && (v as StoredState).v === 1 ? (v as StoredState) : null);

export async function getState(issueKey: string): Promise<StoredState | null> {
  try {
    const p = await call<{ value: unknown }>(route`/rest/api/3/issue/${issueKey}/properties/${PROPERTY_KEY}`);
    return asState(p?.value);
  } catch (e) {
    if (e instanceof JiraError && e.status === 404) return null;
    throw e;
  }
}

export async function putState(issueKey: string, state: StoredState): Promise<void> {
  await call(route`/rest/api/3/issue/${issueKey}/properties/${PROPERTY_KEY}`, { method: 'PUT', body: state });
}

export async function getIssue(issueKey: string): Promise<IssueRecord> {
  const [issue, state] = await Promise.all([
    call<RawIssue>(route`/rest/api/3/issue/${issueKey}?fields=${FIELDS.join(',')}`),
    getState(issueKey),
  ]);
  return toRecord(issue, state);
}

export async function updateDescription(issueKey: string, description: AdfDoc): Promise<void> {
  await call(route`/rest/api/3/issue/${issueKey}`, { method: 'PUT', body: { fields: { description } } });
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return out;
}

// Enhanced JQL search. Asks for the CurbCut property inline; if the property
// is not returned, fetches it per issue (bounded concurrency).
export async function searchIssues(jql: string, max = 100): Promise<IssueRecord[]> {
  const raw: RawIssue[] = [];
  let nextPageToken: string | undefined;
  let withProperties = true;
  while (raw.length < max) {
    const body: Record<string, unknown> = { jql, maxResults: Math.min(100, max - raw.length), fields: FIELDS };
    if (withProperties) body.properties = [PROPERTY_KEY];
    if (nextPageToken) body.nextPageToken = nextPageToken;
    let page: { issues?: RawIssue[]; nextPageToken?: string; isLast?: boolean };
    try {
      page = await call(route`/rest/api/3/search/jql`, { method: 'POST', body });
    } catch (e) {
      if (withProperties && e instanceof JiraError && e.status === 400 && !/jql|field|does not exist|not exist/i.test(e.message)) {
        withProperties = false;
        continue;
      }
      throw e;
    }
    raw.push(...(page.issues ?? []));
    if (page.isLast || !page.nextPageToken || !(page.issues ?? []).length) break;
    nextPageToken = page.nextPageToken;
  }
  // Jira returns a properties object (empty when the property is not set) for every issue
  // when properties are requested, so one search is enough. Only fall back to one request
  // per issue if this Jira refused or ignored the properties parameter.
  const inline = withProperties && raw.some((i) => i.properties && typeof i.properties === 'object');
  if (inline || raw.length === 0) return raw.map((i) => toRecord(i, asState(i.properties?.[PROPERTY_KEY])));
  const states = await mapLimit(raw, 8, (i) => getState(i.key).catch(() => null));
  return raw.map((i, idx) => toRecord(i, states[idx]));
}

export interface ProjectInfo {
  id: string;
  key: string;
  name: string;
  issueTypes: { id: string; name: string; subtask: boolean; hierarchyLevel?: number }[];
}

export async function getProject(projectKey: string): Promise<ProjectInfo> {
  const p = await call<any>(route`/rest/api/3/project/${projectKey}`);
  return {
    id: p.id,
    key: p.key,
    name: p.name,
    issueTypes: (p.issueTypes ?? []).map((t: any) => ({ id: t.id, name: t.name, subtask: !!t.subtask, hierarchyLevel: t.hierarchyLevel })),
  };
}

export interface VersionInfo {
  id: string;
  name: string;
  released: boolean;
  archived: boolean;
  releaseDate?: string;
}

export async function getVersions(projectKey: string): Promise<VersionInfo[]> {
  const list = await call<any[]>(route`/rest/api/3/project/${projectKey}/versions`);
  return (list ?? [])
    .filter((v) => !v.archived)
    .map((v) => ({ id: String(v.id), name: v.name, released: !!v.released, archived: !!v.archived, releaseDate: v.releaseDate }));
}

export async function createIssue(fields: Record<string, unknown>): Promise<{ id: string; key: string }> {
  return call(route`/rest/api/3/issue`, { method: 'POST', body: { fields } });
}

export async function mapWithLimit<T, R>(items: T[], limit: number, fn: (t: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return out;
}

// Picks the most sensible issue type for new stories / reports in a project.
export function pickIssueType(p: ProjectInfo, prefer: string[]): string | undefined {
  const standard = p.issueTypes.filter((t) => !t.subtask && (t.hierarchyLevel === undefined || t.hierarchyLevel === 0));
  for (const name of prefer) {
    const hit = standard.find((t) => t.name.toLowerCase() === name.toLowerCase());
    if (hit) return hit.id;
  }
  return standard[0]?.id;
}
