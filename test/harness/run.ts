// Offline end-to-end harness: runs the real UI Kit frontends (real @forge/react
// and @forge/bridge) against the real resolvers and Rovo actions, with Jira and
// KVS replaced by in-memory fakes. Emulates the host bridge that Atlassian
// provides in the browser.
import assert from 'node:assert/strict';
import path from 'node:path';
import { jira } from './fake-jira';
import { SAMPLE_LABEL, SAMPLE_STORIES } from '../../src/core/sample';
import * as backend from '../../src/index';

type Node = { type: string; props: Record<string, any>; children: Node[] };

const UI_DIR = process.env.HARNESS_UI_DIR!;
let tree: Node | null = null;
const flags: any[] = [];
const opened: any[] = [];
const errors: any[] = [];
let context: any = {};

(globalThis as any).self = globalThis;
(globalThis as any).__bridge = {
  callBridge: async (cmd: string, data: any) => {
    switch (cmd) {
      case 'reconcile':
        tree = data.forgeDoc;
        return;
      case 'getContext':
        return JSON.parse(JSON.stringify(context));
      case 'invoke': {
        const res = await (backend as any).handler(
          { call: { functionKey: data.functionKey, payload: data.payload }, context: JSON.parse(JSON.stringify(context)) },
          { principal: { accountId: 'user-1' } },
        );
        return JSON.parse(JSON.stringify(res));
      }
      case 'isRovoEnabled':
        return true;
      case 'showFlag':
        flags.push(data);
        return;
      case 'onError':
        errors.push(data);
        return;
      default:
        opened.push({ cmd, data });
        return undefined;
    }
  },
};

const settle = async (ms = 60) => {
  for (let i = 0; i < ms; i++) await new Promise((r) => setTimeout(r, 2));
};

const PROP_TEXT = ['title', 'header', 'description', 'text'];
const textOf = (n: Node | null): string => {
  if (!n) return '';
  if (n.type === 'String') return String(n.props.text ?? '');
  const own = n.type === 'CodeBlock' ? [] : PROP_TEXT.map((k) => n.props?.[k]).filter((v) => typeof v === 'string');
  return [...own, ...(n.children ?? []).map(textOf)].join(['Inline', 'Text', 'Heading', 'Lozenge', 'Link', 'Button'].includes(n.type) ? '' : ' ');
};

const findAll = (n: Node | null, pred: (n: Node) => boolean, acc: Node[] = []): Node[] => {
  if (!n) return acc;
  if (pred(n)) acc.push(n);
  (n.children ?? []).forEach((c) => findAll(c, pred, acc));
  return acc;
};

const button = (label: string | RegExp, within: Node | null = tree): Node => {
  const all = findAll(within, (n) => n.type === 'Button');
  const hit = all.find((b) => (typeof label === 'string' ? textOf(b).trim() === label : label.test(textOf(b))));
  if (!hit) throw new Error(`Button "${label}" not found. Buttons: ${all.map((b) => textOf(b).trim()).join(' | ')}`);
  return hit;
};

const click = async (label: string | RegExp, within: Node | null = tree) => {
  const b = button(label, within);
  assert.ok(!b.props.isDisabled, `Button "${label}" is disabled`);
  await b.props.onClick?.();
  await settle();
};

const waitFor = async (pred: () => boolean, what: string) => {
  for (let i = 0; i < 400; i++) {
    if (pred()) return;
    await new Promise((r) => setTimeout(r, 5));
  }
  throw new Error(`Timed out waiting for ${what}. Screen:\n${textOf(tree).slice(0, 1500)}`);
};

const mount = async (bundle: string, ctx: any) => {
  context = ctx;
  tree = null;
  const file = path.join(UI_DIR, bundle);
  delete require.cache[require.resolve(file)];
  require(file);
  await settle();
};

const cardFor = (id: string): Node => {
  const boxes = findAll(tree, (n) => n.type === 'Box' && textOf(n).includes(`${id} `) && findAll(n, (x) => x.type === 'ButtonGroup').length > 0);
  if (!boxes.length) throw new Error(`No card for ${id}`);
  return boxes[boxes.length - 1];
};

const projectCtx = { extension: { type: 'jira:projectPage', project: { key: 'SHOP', id: '10000', name: 'Acme Shop' } }, siteUrl: 'https://acme.atlassian.net', accountId: 'user-1', localId: 'p1', moduleKey: 'curbcut-project-page' };
const issueCtx = (key: string) => ({ extension: { type: 'jira:issuePanel', issue: { key, id: '1', type: 'Story' }, project: { key: 'SHOP', id: '10000' } }, siteUrl: 'https://acme.atlassian.net', accountId: 'user-1', localId: 'i1', moduleKey: 'curbcut-issue-panel' });

async function main() {
  const step = (s: string) => console.log(`  ✓ ${s}`);

  // ---------- project page: empty project, load samples ----------
  await mount('project-page.cjs', projectCtx);
  await waitFor(() => textOf(tree).includes('New to CurbCut'), 'sample banner');
  step('project page renders with the "load sample" banner on an empty project');

  // Simulate a load that was cut off after Jira created 3 work items but before
  // CurbCut stored their data (what a function timeout on a slow site looks like).
  for (const s of SAMPLE_STORIES.slice(0, 3)) jira.createIssue({ summary: s.summary, issuetype: { id: '1' }, labels: [SAMPLE_LABEL] });
  await mount('project-page.cjs', projectCtx);
  await waitFor(() => textOf(tree).includes('Finish loading the sample work items'), 'resume banner');
  assert.match(textOf(tree), /0 of 9 sample work items are ready/);
  await click('Finish loading the samples');
  await waitFor(() => jira.issues.size === 9, 'sample issues created');
  await waitFor(() => [...jira.issues.values()].every((i) => 'curbcut' in i.properties), 'sample data stored on every work item');
  assert.ok(!textOf(tree).includes('Finish loading'), 'banner gone once all samples are ready');
  step('an interrupted sample load resumes: 3 existing work items get their data, 6 are created one call at a time');
  await waitFor(() => textOf(tree).includes('Evidence coverage'), 'overview tiles');
  const screen = textOf(tree);
  assert.match(screen, /Work items change UI/);
  assert.match(screen, /Blocking issues \(5\)/, 'five failing checks in sample data');
  assert.ok(findAll(tree, (n) => n.type === 'DonutChart').length === 1, 'donut chart rendered');
  assert.match(screen, /Release readiness/);
  assert.match(screen, /Not ready: \d+ failing checks block this release/);
  assert.ok(findAll(tree, (n) => n.type === 'ProgressBar').length === 1, 'readiness bar rendered');
  step(`loaded 9 sample work items; overview shows the readiness verdict, tiles, donut chart and 5 blockers`);

  // ---------- ACR tab ----------
  const tabs = findAll(tree, (n) => n.type === 'Tabs')[0];
  tabs.props.onChange?.(1);
  await settle();
  await waitFor(() => textOf(tree).includes('Remarks and explanations'), 'ACR table');
  const tables = findAll(tree, (n) => n.type === 'DynamicTable');
  const acrTable = tables.find((t) => findAll(t, (n) => n.type === 'Row').length === 55);
  assert.ok(acrTable, 'ACR table has 55 rows');
  step('conformance report tab lists all 55 WCAG 2.2 A/AA criteria');
  await click('Create report work item');
  await waitFor(() => [...jira.issues.values()].some((i) => i.fields.labels.includes('curbcut-acr')), 'ACR work item');
  const acrIssue = [...jira.issues.values()].find((i) => i.fields.labels.includes('curbcut-acr'))!;
  const acrJson = JSON.stringify(acrIssue.fields.description);
  assert.match(acrIssue.fields.summary, /Accessibility Conformance Report \(draft\): Acme Shop/);
  assert.match(acrJson, /Table 1: Success Criteria, Level A/);
  assert.match(acrJson, /https:\/\/acme\.atlassian\.net\/browse\/SHOP-1/);
  assert.ok(flags.some((f) => /Created SHOP-10/.test(f.title)), 'success flag shown');
  step(`created ${acrIssue.key} with VPAT-style tables, evidence links and a success flag`);
  await click(/Copy as Markdown/);
  await waitFor(() => findAll(tree, (n) => n.type === 'CodeBlock').length === 1, 'markdown modal');
  assert.match(findAll(tree, (n) => n.type === 'CodeBlock')[0].props.text, /# Accessibility Conformance Report \(draft\)/);
  await click('Done');
  step('Markdown export opens in a modal with a copyable code block');

  // A fix recorded after the report: the next report view summarizes what improved.
  const fixed = [...jira.issues.values()].find((i) => /carousel/i.test(i.fields.summary) && Object.values((i.properties as any).curbcut?.results ?? {}).some((x: any) => x.r === 'fail'))!;
  const st = (fixed.properties as any).curbcut;
  const before = JSON.parse(JSON.stringify(st.results));
  for (const [id, res] of Object.entries(st.results as Record<string, any>)) if (res.r === 'fail') st.results[id] = { r: 'pass', m: 'Keyboard' };
  await click('Refresh');
  await waitFor(() => textOf(tree).includes('Since the last report'), 'change summary');
  assert.match(textOf(tree), /Since the last report: \d+ improved/);
  assert.match(textOf(tree), /Improved: /);
  st.results = before; // later steps expect the original sample data
  step('after a fix, the report tab summarizes what improved since the last report');

  // ---------- settings ----------
  findAll(tree, (n) => n.type === 'Tabs')[0].props.onChange?.(2);
  await settle();
  const product = findAll(tree, (n) => n.type === 'Textfield' && String(n.props.id ?? '').includes('curbcut-product'))[0];
  product.props.onChange({ target: { value: 'Acme Storefront' } });
  await settle();
  await click('Save settings');
  assert.ok(flags.some((f) => f.title === 'Report settings saved'));
  step('report settings save');

  // ---------- issue panel: date picker story ----------
  const datePicker = [...jira.issues.values()].find((i) => /date picker/i.test(i.fields.summary))!;
  await mount('issue-panel.cjs', issueCtx(datePicker.key));
  await waitFor(() => textOf(tree).includes('Checks for this work item'), 'issue panel');
  let s = textOf(tree);
  assert.match(s, /Failing checks/);
  assert.match(s, /2 failing checks must be fixed before release/);
  assert.match(s, /Date or time picker/);
  step(`issue panel for ${datePicker.key} shows status, failing checks and the detected date picker pattern`);

  // record a pass on 2.4.7
  await click('Pass', cardFor('2.4.7'));
  await waitFor(() => (jira.issues.get(datePicker.key)!.properties.curbcut as any).results['2.4.7']?.r === 'pass', 'pass recorded');
  assert.equal((jira.issues.get(datePicker.key)!.properties.curbcut as any).results['2.4.7'].m, 'Keyboard');
  step('"Pass" records the result with the selected test method');

  // record a failure with a note via the modal
  await click('Fail', cardFor('1.4.10'));
  await waitFor(() => findAll(tree, (n) => n.type === 'Modal').length === 1, 'fail modal');
  const ta = findAll(tree, (n) => n.type === 'TextArea')[0];
  ta.props.onChange({ target: { value: 'Calendar overflows at 320px' } });
  await settle();
  await click('Record failure');
  await waitFor(() => (jira.issues.get(datePicker.key)!.properties.curbcut as any).results['1.4.10']?.r === 'fail', 'fail recorded');
  assert.match(textOf(tree), /3 failing checks/);
  step('"Fail" asks for a note, records it, and the failing-checks banner updates');

  // toggle off a result
  await click('Pass', cardFor('2.4.7'));
  await waitFor(() => !(jira.issues.get(datePicker.key)!.properties.curbcut as any).results['2.4.7'], 'pass cleared');
  step('clicking the selected result again clears it');

  // add acceptance criteria to the description
  await click('Add acceptance criteria to description');
  const desc = JSON.stringify(jira.issues.get(datePicker.key)!.fields.description);
  assert.match(desc, /Accessibility acceptance criteria \(WCAG 2\.2 AA\)/);
  await click('Add acceptance criteria to description');
  const desc2 = JSON.stringify(jira.issues.get(datePicker.key)!.fields.description);
  assert.equal((desc2.match(/Accessibility acceptance criteria \(WCAG/g) ?? []).length, 1, 'section not duplicated');
  const checksBefore = (textOf(tree).match(/Checks for this work item \((\d+)\)/) ?? [])[1];
  await mount('issue-panel.cjs', issueCtx(datePicker.key));
  await waitFor(() => textOf(tree).includes('Checks for this work item'), 'panel after reload');
  assert.equal((textOf(tree).match(/Checks for this work item \((\d+)\)/) ?? [])[1], checksBefore, 'the added section does not change which checks apply');
  step('acceptance criteria are added to the description once, refreshed on re-run, and never change the detected checks');

  // dismiss and re-add a criterion
  await click('Not relevant', cardFor('2.5.8'));
  await waitFor(() => !textOf(tree).includes('2.5.8 Target Size'), '2.5.8 dismissed');
  await click('Add criterion');
  const sel = findAll(tree, (n) => n.type === 'Select' && String(n.props.inputId ?? '').includes('curbcut-add'))[0];
  sel.props.onChange({ label: '2.5.8 Target Size (Minimum) (AA)', value: '2.5.8' });
  await settle();
  await click('Add criterion', findAll(tree, (n) => n.type === 'ModalFooter')[0]);
  await waitFor(() => textOf(tree).includes('2.5.8 Target Size'), '2.5.8 re-added');
  step('"Not relevant" dismisses a criterion and "Add criterion" brings it back');

  // ask the coach opens Rovo with the right agent
  await click('Ask the coach');
  assert.ok(opened.some((o) => JSON.stringify(o).includes('curbcut-coach')), `rovo.open called with agent: ${JSON.stringify(opened.slice(-2))}`);
  step('"Ask the coach" opens the CurbCut agent in Rovo');

  // ---------- issue panel: back-end story ----------
  const migration = [...jira.issues.values()].find((i) => /PostgreSQL/.test(i.fields.summary))!;
  await mount('issue-panel.cjs', issueCtx(migration.key));
  await waitFor(() => textOf(tree).includes('No UI impact'), 'not-ui state');
  assert.match(textOf(tree), /The story says it has no UI changes/);
  await click('This work item changes the UI');
  await waitFor(() => textOf(tree).includes('Checks for this work item'), 'override to ui');
  step('back-end story shows "No UI impact" and can be overridden');

  // ---------- read-only viewer ----------
  jira.readOnly = true;
  const fresh = jira.createIssue({ summary: 'Add tooltip to the shipping fee', issuetype: { id: '2' }, labels: [] });
  await mount('issue-panel.cjs', issueCtx(fresh.key));
  await waitFor(() => textOf(tree).includes('Checks for this work item'), 'read-only render');
  assert.equal(findAll(tree, (n) => n.type === 'ButtonGroup').length, 0, 'no result buttons for viewers');
  jira.readOnly = false;
  step('viewers without edit permission get a read-only panel');

  // ---------- search fallback when properties are refused ----------
  jira.rejectSearchProperties = true;
  const r = await (backend as any).handler({ call: { functionKey: 'scopeReport', payload: { scope: 'label:curbcut-demo' } }, context: projectCtx }, { principal: { accountId: 'user-1' } });
  assert.ok(r.ok && r.data.report.instances.fail >= 6, 'report still built from per-issue properties');
  jira.rejectSearchProperties = false;
  step('release report falls back to per-issue property reads when search refuses "properties"');

  // ---------- Rovo actions ----------
  const a1 = await (backend as any).analyzeStoryAction({ context: { jira: { issueKey: datePicker.key } } });
  assert.equal(a1.issueKey, datePicker.key);
  assert.ok(a1.criteria.length > 5 && a1.criteria[0].acceptanceCriterion);
  const a2 = await (backend as any).recordResultAction({ issueKey: datePicker.key.toLowerCase(), criterion: 'SC 2.1.1 Keyboard', result: 'passed', method: 'Keyboard', context: {} });
  assert.equal(a2.saved, true, JSON.stringify(a2));
  const a3 = await (backend as any).recordResultAction({ issueKey: datePicker.key, criterion: '2.4.3', result: 'fail', context: {} });
  assert.match(a3.error, /note/);
  const a4 = await (backend as any).releaseReadinessAction({ context: { jira: { issueKey: datePicker.key } } });
  assert.equal(a4.scope, 'CurbCut sample stories');
  assert.ok(a4.blockers.length >= 5);
  const a5 = await (backend as any).explainCriterionAction({ criterion: 'target size' });
  assert.equal(a5.id, '2.5.8');
  const a6 = await (backend as any).draftAcrAction({ release: '2.4', context: { jira: { projectKey: 'SHOP' } } });
  assert.match(a6.error, /No work item in this scope changes the user interface/);
  const a7 = await (backend as any).draftAcrAction({ context: { jira: { projectKey: 'SHOP' } } });
  assert.equal(a7.created, true, JSON.stringify(a7));
  assert.ok(a7.changesSinceLastReport.length > 0, 'second report shows what changed since the first');
  const a8 = await (backend as any).analyzeStoryAction({ issueKey: 'not a key', context: {} });
  assert.match(a8.error, /which work item/i);
  step('all six Rovo actions validate input and return useful results or errors');

  assert.equal(errors.length, 0, `UI reported errors: ${JSON.stringify(errors).slice(0, 500)}`);
  console.log(`\nHarness passed. ${jira.calls.length} fake Jira calls.`);
}

main().catch((e) => {
  console.error('\nHARNESS FAILED:', e?.stack ?? e);
  console.error('Screen:', textOf(tree).slice(0, 2000));
  process.exit(1);
});
