import Resolver from '@forge/resolver';
import {
  acrMarkdown,
  addAcceptanceCriteria,
  getSettings,
  listScopes,
  pageData,
  createSampleStory,
  repairSampleStories,
  publishAcr,
  recordResult,
  resetStory,
  sampleProgress,
  saveSettings,
  scopeReport,
  setCriterionIncluded,
  setUiOverride,
  viewStory,
} from './services';
import { isPlatformError, JiraError } from './jira/client';
import { Result } from './core/types';

// UI resolvers. Issue and project keys always come from the Forge context of
// the module the user is looking at, never from the request payload.

export type Envelope<T> = { ok: true; data: T } | { ok: false; error: string; status?: number };

const friendly = (e: unknown): { error: string; status?: number } => {
  if (e instanceof JiraError) {
    if (e.status === 403) return { status: 403, error: "You don't have permission to do that on this work item or space." };
    if (e.status === 401) return { status: 401, error: 'Jira asked CurbCut to re-authorize. Reload the page and allow access.' };
    return { status: e.status, error: e.message };
  }
  return { error: e instanceof Error ? e.message : String(e) };
};

const safe =
  <T>(fn: (req: any) => Promise<T>) =>
  async (req: any): Promise<Envelope<T>> => {
    try {
      return { ok: true, data: await fn(req) };
    } catch (e) {
      if (isPlatformError(e)) throw e; // lets Forge show the consent screen
      console.error('CurbCut resolver error', e);
      return { ok: false, ...friendly(e) };
    }
  };

const issueKeyOf = (req: any): string => {
  const key = req?.context?.extension?.issue?.key;
  if (!key) throw new Error('Open CurbCut from a Jira work item.');
  return key;
};

const projectKeyOf = (req: any): string => {
  const key = req?.context?.extension?.project?.key;
  if (!key) throw new Error('Open CurbCut from a Jira space.');
  return key;
};

const RESULTS = new Set(['pass', 'fail', 'na', 'clear']);

const resolver = new Resolver();

resolver.define('getStory', safe(async (req) => viewStory(issueKeyOf(req))));

resolver.define(
  'recordResult',
  safe(async (req) => {
    const { criterionId, result, method, note } = req.payload ?? {};
    if (!RESULTS.has(result)) throw new Error('Result must be pass, fail, na or clear.');
    return recordResult(issueKeyOf(req), String(criterionId), result as Result | 'clear', req.context?.accountId, method, note);
  }),
);

resolver.define(
  'setIncluded',
  safe(async (req) => setCriterionIncluded(issueKeyOf(req), String(req.payload?.criterionId), !!req.payload?.include)),
);

resolver.define(
  'setUiOverride',
  safe(async (req) => {
    const v = req.payload?.value;
    return setUiOverride(issueKeyOf(req), v === 'ui' || v === 'not-ui' ? v : null);
  }),
);

resolver.define('resetStory', safe(async (req) => resetStory(issueKeyOf(req))));

resolver.define(
  'addAcceptance',
  safe(async (req) => addAcceptanceCriteria(issueKeyOf(req))),
);

resolver.define(
  'pageData',
  safe(async (req) => pageData(projectKeyOf(req), req.context?.extension?.project?.name, req.payload?.scope ? String(req.payload.scope) : undefined)),
);

resolver.define('listScopes', safe(async (req) => listScopes(projectKeyOf(req))));

resolver.define(
  'scopeReport',
  safe(async (req) => scopeReport(projectKeyOf(req), String(req.payload?.scope ?? 'recent'))),
);

resolver.define(
  'acrMarkdown',
  safe(async (req) => acrMarkdown(projectKeyOf(req), String(req.payload?.scope ?? 'recent'))),
);

resolver.define(
  'publishAcr',
  safe(async (req) => publishAcr(projectKeyOf(req), String(req.payload?.scope ?? 'recent'), req.payload?.siteUrl ? String(req.payload.siteUrl) : undefined)),
);

resolver.define('getSettings', safe(async (req) => getSettings(projectKeyOf(req), req.context?.extension?.project?.name)));

resolver.define(
  'saveSettings',
  safe(async (req) => saveSettings(projectKeyOf(req), req.payload ?? {})),
);

resolver.define('sampleProgress', safe(async (req) => sampleProgress(projectKeyOf(req))));

resolver.define(
  'createSample',
  safe(async (req) => {
    const index = Number(req.payload?.index);
    if (!Number.isInteger(index) || index < 0) throw new Error('Unknown sample work item.');
    return createSampleStory(projectKeyOf(req), index, req.context?.accountId);
  }),
);

resolver.define('repairSamples', safe(async (req) => repairSampleStories(projectKeyOf(req), req.context?.accountId)));

const definitions = resolver.getDefinitions();

// Same handler, plus a log line for slow calls (Forge stops a call after 25 seconds),
// visible under Logs in the Developer Console.
export const handler = async (event: any, context: any) => {
  const started = Date.now();
  try {
    return await definitions(event, context);
  } finally {
    const ms = Date.now() - started;
    if (ms > 5000) console.warn(`[curbcut] slow resolver ${event?.call?.functionKey ?? '?'}: ${ms} ms`);
  }
};
