import { AdfDoc, AdfNode, bulletList, doc, heading, link, panel, paragraph, rule, strong, table, text } from './adf';
import { CRITERIA, understandingUrl } from './criteria';
import { Conformance, CriterionRollup, EvidenceItem, ReleaseReport, StoryAnalysis } from './types';

export type RollupState = 'supports' | 'partial' | 'fails' | 'na' | 'pending' | 'none';

const STATE_TO_CONFORMANCE: Record<RollupState, Conformance> = {
  supports: 'Supports',
  partial: 'Partially Supports',
  fails: 'Does Not Support',
  na: 'Not Applicable',
  pending: 'Not Evaluated',
  none: 'Not Evaluated',
};

export interface RollupRow extends CriterionRollup {
  state: RollupState;
}

export interface Report extends ReleaseReport {
  rows: RollupRow[];
  byState: Record<RollupState, number>;
}

const listKeys = (items: EvidenceItem[], max = 4): string => {
  const keys = items.map((e) => (e.method ? `${e.key} (${e.method})` : e.key));
  return keys.length > max ? `${keys.slice(0, max).join(', ')} and ${keys.length - max} more` : keys.join(', ');
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function rollupState(c: { pass: number; fail: number; na: number; untested: number }): RollupState {
  const total = c.pass + c.fail + c.na + c.untested;
  if (total === 0) return 'none';
  if (c.fail > 0) return c.pass > 0 ? 'partial' : 'fails';
  if (c.untested > 0) return 'pending';
  if (c.pass > 0) return 'supports';
  return 'na';
}

function remarksFor(state: RollupState, ev: EvidenceItem[]): string {
  const pass = ev.filter((e) => e.result === 'pass');
  const fail = ev.filter((e) => e.result === 'fail');
  const na = ev.filter((e) => e.result === 'na');
  const untested = ev.filter((e) => e.result === 'untested');
  const issues = fail.map((e) => `${e.key}${e.note ? ` (${e.note})` : ''}`).join('; ');
  switch (state) {
    case 'none':
      return 'No work item in this scope changes UI covered by this criterion. Carry forward the result of your last full evaluation.';
    case 'supports':
      return `Verified on ${plural(pass.length, 'work item')}: ${listKeys(pass)}.`;
    case 'partial':
      return `Verified on ${plural(pass.length, 'work item')} (${listKeys(pass, 3)}). Known ${fail.length === 1 ? 'issue' : 'issues'}: ${issues}.`;
    case 'fails':
      return `Known ${fail.length === 1 ? 'issue' : 'issues'}: ${issues}.`;
    case 'na':
      return `Not applicable to the changes in scope${na[0]?.note ? ` (${na[0].note})` : ''}.`;
    case 'pending':
      return `Evidence incomplete: ${pass.length} of ${ev.length - na.length} work items verified; still to test: ${untested.map((e) => e.key).join(', ')}.`;
  }
}

export function buildReport(analyses: StoryAnalysis[], scopeLabel: string, now = new Date()): Report {
  const evidence = new Map<string, EvidenceItem[]>();
  const blockers: Report['blockers'] = [];
  const untestedStories: Report['untestedStories'] = [];
  const instances = { applicable: 0, pass: 0, fail: 0, na: 0, untested: 0 };
  let uiStories = 0;

  for (const a of analyses) {
    if (!a.uiImpact || a.criteria.length === 0) continue;
    uiStories++;
    if (a.counts.untested > 0) untestedStories.push({ key: a.issueKey, summary: a.summary, untested: a.counts.untested });
    for (const c of a.criteria) {
      const r = c.result?.r ?? 'untested';
      instances.applicable++;
      if (r === 'untested') instances.untested++;
      else instances[r]++;
      const item: EvidenceItem = { key: a.issueKey, summary: a.summary, result: r, method: c.result?.m, note: c.result?.n };
      const list = evidence.get(c.id) ?? [];
      list.push(item);
      evidence.set(c.id, list);
      if (r === 'fail') blockers.push({ id: c.id, name: c.name, key: a.issueKey, summary: a.summary, note: c.result?.n });
    }
  }

  const byConformance: Record<Conformance, number> = {
    Supports: 0,
    'Partially Supports': 0,
    'Does Not Support': 0,
    'Not Applicable': 0,
    'Not Evaluated': 0,
  };

  const rows: RollupRow[] = CRITERIA.map((crit) => {
    const ev = evidence.get(crit.id) ?? [];
    const counts = {
      pass: ev.filter((e) => e.result === 'pass').length,
      fail: ev.filter((e) => e.result === 'fail').length,
      na: ev.filter((e) => e.result === 'na').length,
      untested: ev.filter((e) => e.result === 'untested').length,
    };
    const state = rollupState(counts);
    const conformance = STATE_TO_CONFORMANCE[state];
    byConformance[conformance]++;
    return {
      id: crit.id,
      name: crit.name,
      level: crit.level,
      principle: crit.principle,
      url: understandingUrl(crit),
      conformance,
      state,
      remarks: remarksFor(state, ev),
      evidence: ev,
      counts,
    };
  });

  untestedStories.sort((a, b) => b.untested - a.untested);
  const byState: Record<RollupState, number> = { supports: 0, partial: 0, fails: 0, na: 0, pending: 0, none: 0 };
  for (const row of rows) byState[row.state]++;
  const recorded = instances.pass + instances.fail + instances.na;
  return {
    scopeLabel,
    generatedAt: now.toISOString(),
    stories: analyses.length,
    uiStories,
    notUiStories: analyses.length - uiStories,
    instances,
    readiness: instances.applicable ? Math.round((recorded / instances.applicable) * 100) : 0,
    rows,
    byConformance,
    byState,
    blockers,
    untestedStories,
  };
}

// ---------- change tracking between reports ----------

export interface Snapshot {
  generatedAt: string;
  scopeLabel: string;
  conformance: Record<string, Conformance>;
  workItemKey?: string;
}

export interface Change {
  id: string;
  name: string;
  from: Conformance;
  to: Conformance;
}

export const snapshotOf = (r: Report, workItemKey?: string): Snapshot => ({
  generatedAt: r.generatedAt,
  scopeLabel: r.scopeLabel,
  conformance: Object.fromEntries(r.rows.map((row) => [row.id, row.conformance])),
  workItemKey,
});

export function diffReports(prev: Snapshot | null | undefined, r: Report): Change[] {
  if (!prev) return [];
  return r.rows
    .filter((row) => prev.conformance[row.id] && prev.conformance[row.id] !== row.conformance)
    .map((row) => ({ id: row.id, name: row.name, from: prev.conformance[row.id], to: row.conformance }));
}

// ---------- Readiness verdict and change summary (shown at the top of the space page) ----------

export type VerdictTone = 'empty' | 'blocked' | 'testing' | 'ready';
export interface Verdict {
  tone: VerdictTone;
  title: string;
  detail: string;
}

/** One sentence a release manager can act on, from the same numbers as the tiles below it. */
export function readinessVerdict(r: Pick<ReleaseReport, 'uiStories' | 'instances' | 'readiness' | 'blockers'>): Verdict {
  const { fail, untested } = r.instances;
  if (r.uiStories === 0) {
    return { tone: 'empty', title: 'No UI changes in this scope', detail: 'Nothing here needs accessibility evidence yet.' };
  }
  const items = new Set(r.blockers.map((b) => b.key)).size;
  if (fail > 0) {
    return {
      tone: 'blocked',
      title: `Not ready: ${plural(fail, 'failing check')} ${fail === 1 ? 'blocks' : 'block'} this release`,
      detail: `${plural(items, 'work item')} ${items === 1 ? 'needs' : 'need'} a fix${untested ? ` and ${plural(untested, 'check')} still ${untested === 1 ? 'needs' : 'need'} testing` : ''} before you can publish a clean conformance report.`,
    };
  }
  if (untested > 0) {
    return {
      tone: 'testing',
      title: `Almost there: ${plural(untested, 'check')} still ${untested === 1 ? 'needs' : 'need'} testing`,
      detail: 'Nothing is failing. Record the remaining results to complete the evidence for this release.',
    };
  }
  return { tone: 'ready', title: 'Ready for a conformance report', detail: 'Every applicable check has evidence and nothing is failing.' };
}

const RANK: Partial<Record<string, number>> = { 'Does Not Support': 0, 'Partially Supports': 1, Supports: 2 };
export type ChangeKind = 'improved' | 'regressed' | 'changed';

/** Direction of a criterion's change between two reports. */
export function changeKind(c: { from: string; to: string }): ChangeKind {
  const a = RANK[c.from];
  const b = RANK[c.to];
  if (a !== undefined && b !== undefined) return b > a ? 'improved' : b < a ? 'regressed' : 'changed';
  if (c.to === 'Supports') return 'improved';
  if (a !== undefined && a < 2 && c.to === 'Not Evaluated') return 'improved'; // the known issue is gone, evidence still incomplete
  if (b !== undefined) return 'regressed'; // a new known issue where there was no evidence before
  return 'changed';
}

export function summarizeChanges(changes: { from: string; to: string }[]): Record<ChangeKind, number> {
  const out: Record<ChangeKind, number> = { improved: 0, regressed: 0, changed: 0 };
  for (const c of changes) out[changeKind(c)]++;
  return out;
}

// ---------- ACR document ----------

export interface AcrMeta {
  productName: string;
  scopeLabel: string;
  methods: string;
  contact?: string;
  siteUrl?: string; // e.g. https://acme.atlassian.net
}

const DISCLAIMER =
  'Draft generated by CurbCut from accessibility evidence recorded on Jira work items. It is not a certification. Review it with a qualified accessibility specialist and complete every "Not Evaluated" row before sharing it with customers.';

const TERMS: [Conformance, string][] = [
  ['Supports', 'The functionality meets the criterion without known defects, based on recorded evidence.'],
  ['Partially Supports', 'Some functionality does not meet the criterion.'],
  ['Does Not Support', 'The majority of the functionality in scope does not meet the criterion.'],
  ['Not Applicable', 'The criterion is not relevant to the changes in scope.'],
  ['Not Evaluated', 'Evidence is missing or incomplete for this scope. Must be resolved before publishing.'],
];

const md = (s: string) => s.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');

export function toMarkdown(r: Report, meta: AcrMeta, changes: Change[] = []): string {
  const date = r.generatedAt.slice(0, 10);
  const lines: string[] = [];
  lines.push(`# Accessibility Conformance Report (draft): ${meta.productName}`);
  lines.push('');
  lines.push('Based on the VPAT® 2.5 INT structure. Standard: WCAG 2.2 Level A and AA.');
  lines.push('');
  lines.push(`- **Scope:** ${meta.scopeLabel}`);
  lines.push(`- **Report date:** ${date}`);
  if (meta.contact) lines.push(`- **Contact:** ${meta.contact}`);
  lines.push(`- **Evidence coverage:** ${r.readiness}% of ${r.instances.applicable} applicable checks recorded across ${r.uiStories} UI work items`);
  lines.push('');
  lines.push(`> ${DISCLAIMER}`);
  lines.push('');
  lines.push('## Evaluation methods');
  lines.push('');
  lines.push(meta.methods);
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push('| Conformance level | Criteria |');
  lines.push('| --- | --- |');
  for (const [term] of TERMS) lines.push(`| ${term} | ${r.byConformance[term]} |`);
  lines.push('');
  if (changes.length) {
    lines.push('## Changes since the previous report');
    lines.push('');
    for (const c of changes) lines.push(`- ${c.id} ${c.name}: ${c.from} → ${c.to}`);
    lines.push('');
  }
  for (const level of ['A', 'AA'] as const) {
    lines.push(`## Table ${level === 'A' ? 1 : 2}: Success Criteria, Level ${level}`);
    lines.push('');
    lines.push('| Criteria | Conformance Level | Remarks and Explanations |');
    lines.push('| --- | --- | --- |');
    for (const row of r.rows.filter((x) => x.level === level)) {
      lines.push(`| ${row.id} ${md(row.name)} (Level ${row.level}) | ${row.conformance} | ${md(row.remarks)} |`);
    }
    lines.push('');
  }
  lines.push('## Terms');
  lines.push('');
  for (const [term, def] of TERMS) lines.push(`- **${term}:** ${def}`);
  lines.push('');
  lines.push('## Legal disclaimer');
  lines.push('');
  lines.push(DISCLAIMER);
  lines.push('');
  return lines.join('\n');
}

export function toAdf(r: Report, meta: AcrMeta, changes: Change[] = [], opts: { compact?: boolean } = {}): AdfDoc {
  const EVIDENCE_CAP = opts.compact ? 0 : 60;
  const date = r.generatedAt.slice(0, 10);
  const browse = (key: string) => (meta.siteUrl ? `${meta.siteUrl.replace(/\/$/, '')}/browse/${key}` : undefined);
  const blocks: AdfNode[] = [];
  blocks.push(paragraph(text('Based on the VPAT® 2.5 INT structure. Standard: WCAG 2.2 Level A and AA.')));
  blocks.push(
    bulletList([
      [strong('Product: '), text(meta.productName)].filter(Boolean) as AdfNode[],
      [strong('Scope: '), text(meta.scopeLabel)].filter(Boolean) as AdfNode[],
      [strong('Report date: '), text(date)].filter(Boolean) as AdfNode[],
      [strong('Evidence coverage: '), text(`${r.readiness}% of ${r.instances.applicable} applicable checks recorded across ${r.uiStories} UI work items`)].filter(Boolean) as AdfNode[],
      ...(meta.contact ? [[strong('Contact: '), text(meta.contact)].filter(Boolean) as AdfNode[]] : []),
    ]),
  );
  blocks.push(panel('warning', paragraph(DISCLAIMER)));
  blocks.push(heading(2, 'Evaluation methods'));
  blocks.push(paragraph(meta.methods));
  blocks.push(heading(2, 'Summary'));
  blocks.push(table(['Conformance level', 'Criteria'], TERMS.map(([term]) => [term, String(r.byConformance[term])])));
  if (changes.length) {
    blocks.push(heading(2, 'Changes since the previous report'));
    blocks.push(bulletList(changes.map((c) => [strong(`${c.id} ${c.name}: `), text(`${c.from} → ${c.to}`)].filter(Boolean) as AdfNode[])));
  }
  for (const level of ['A', 'AA'] as const) {
    blocks.push(heading(2, `Table ${level === 'A' ? 1 : 2}: Success Criteria, Level ${level}`));
    blocks.push(
      table(
        ['Criteria', 'Conformance Level', 'Remarks and Explanations'],
        r.rows
          .filter((x) => x.level === level)
          .map((row) => [
            [link(`${row.id} ${row.name}`, row.url), text(` (Level ${row.level})`)].filter(Boolean) as AdfNode[],
            row.conformance,
            opts.compact && row.remarks.length > 160 ? `${row.remarks.slice(0, 157)}...` : row.remarks,
          ]),
      ),
    );
  }
  const allEvidence = r.rows.flatMap((row) => row.evidence.filter((e) => e.result !== 'untested').map((e) => ({ row, e })));
  const evidenceRows = allEvidence.slice(0, EVIDENCE_CAP).map(({ row, e }) => {
    const href = browse(e.key);
    const keyNode = href ? link(e.key, href) : text(e.key);
    return [[keyNode].filter(Boolean) as AdfNode[], `${row.id} ${row.name}`, e.result.toUpperCase(), e.method ?? '-', e.note ?? '-'];
  });
  if (evidenceRows.length) {
    blocks.push(heading(2, 'Evidence log'));
    blocks.push(table(['Work item', 'Criterion', 'Result', 'Method', 'Note'], evidenceRows));
    if (allEvidence.length > evidenceRows.length) {
      blocks.push(paragraph(text(`${allEvidence.length - evidenceRows.length} more results are recorded on the work items themselves (search JQL: a11yStatus is not EMPTY).`)));
    }
  }
  blocks.push(heading(2, 'Terms'));
  blocks.push(bulletList(TERMS.map(([term, def]) => [strong(`${term}: `), text(def)].filter(Boolean) as AdfNode[])));
  blocks.push(rule());
  blocks.push(paragraph(text('Generated by CurbCut for Jira. Accessibility from story to conformance report.')));
  return doc(...blocks);
}
