import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  Code,
  CodeBlock,
  DonutChart,
  DynamicTable,
  EmptyState,
  Heading,
  Inline,
  Label,
  Link,
  List,
  ListItem,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  ModalTransition,
  ProgressBar,
  SectionMessage,
  Select,
  Spinner,
  Stack,
  Strong,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text,
  TextArea,
  Textfield,
  useProductContext,
  xcss,
} from '@forge/react';
import { router } from '@forge/bridge';
import { changeKind, readinessVerdict, summarizeChanges } from '../core/acr';
import type { ChangeKind, Report, RollupState, VerdictTone } from '../core/acr';
import type { StoryStatus } from '../core/types';
import { call, ConformanceLozenge, flag, LevelLozenge, StatusLozenge } from './shared';

type ScopeOption = { value: string; label: string };
type Change = { id: string; name: string; from: string; to: string };
type ScopeReport = {
  scope: string;
  scopeLabel: string;
  jql: string;
  report: Report;
  stories: { key: string; summary: string; status: StoryStatus; applicable: number; verified: number; failed: number; untested: number }[];
  previous?: { generatedAt: string; workItemKey?: string } | null;
  changes: Change[];
  truncated: boolean;
};
type Settings = { productName: string; methods: string; contact: string };
type SampleProgress = { total: number; ready: number; missing: number[]; needsData: number };
type PageData = { scopes: { options: ScopeOption[]; suggested: string }; settings: Settings; samples: SampleProgress; scope: string; report: ScopeReport };

const tile = xcss({
  borderColor: 'color.border',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  borderRadius: 'border.radius',
  padding: 'space.200',
  backgroundColor: 'elevation.surface.raised',
  minWidth: '170px',
});

const heroBase = {
  borderStyle: 'solid',
  borderWidth: 'border.width',
  borderRadius: 'border.radius.200',
  padding: 'space.300',
} as const;
const HERO: Record<VerdictTone, ReturnType<typeof xcss>> = {
  blocked: xcss({ ...heroBase, backgroundColor: 'color.background.danger', borderColor: 'color.border.danger' }),
  testing: xcss({ ...heroBase, backgroundColor: 'color.background.warning', borderColor: 'color.border.warning' }),
  ready: xcss({ ...heroBase, backgroundColor: 'color.background.success', borderColor: 'color.border.success' }),
  empty: xcss({ ...heroBase, backgroundColor: 'color.background.neutral', borderColor: 'color.border' }),
};
const heroText = xcss({ minWidth: '280px', maxWidth: '680px' });

const CHANGE_LABEL: Record<ChangeKind, string> = { improved: 'Improved', regressed: 'Regressed', changed: 'Changed' };

const STATE_LABEL: Record<RollupState, string> = {
  supports: 'Supports',
  partial: 'Partially supports',
  fails: 'Does not support',
  na: 'Not applicable',
  pending: 'Evidence incomplete',
  none: 'Not touched in this scope',
};

// Semantic colours so the chart reads at a glance (the legend and tables carry the same
// information as text): green supports, amber partial, red fails, blue still being tested.
const STATE_COLOR: Record<RollupState, string> = {
  supports: '#22A06B',
  partial: '#E2B203',
  fails: '#C9372C',
  na: '#8590A2',
  pending: '#1D7AFC',
  none: '#DCDFE4',
};

const Tile = ({ value, label, hint }: { value: string; label: string; hint?: string }) => (
  <Box xcss={tile}>
    <Stack space="space.050">
      <Heading size="large" as="div">
        {value}
      </Heading>
      <Text weight="semibold">{label}</Text>
      {hint && (
        <Text size="small" color="color.text.subtlest">
          {hint}
        </Text>
      )}
    </Stack>
  </Box>
);

const App = () => {
  const context = useProductContext();
  const [scopes, setScopes] = useState<ScopeOption[] | null>(null);
  const [scope, setScope] = useState<string>('recent');
  const [data, setData] = useState<ScopeReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [markdown, setMarkdown] = useState<string | null>(null);
  const [lastAcr, setLastAcr] = useState<string | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [samples, setSamples] = useState<SampleProgress | null>(null);
  const [sampleStep, setSampleStep] = useState<string | null>(null);

  const loadReport = useCallback(async (s: string) => {
    setLoading(true);
    setError(null);
    try {
      setData(await call<ScopeReport>('scopeReport', { scope: s }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  // First load (and reload after the samples are added) in a single server call.
  const init = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const d = await call<PageData>('pageData');
      setScopes(d.scopes.options);
      setSettings(d.settings);
      setSamples(d.samples);
      setScope(d.scope);
      setData(d.report);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    init();
  }, [init]);

  // One small server call per work item keeps every call far below Forge's time limit,
  // shows progress, and lets the button resume an interrupted load.
  const loadSamples = async () => {
    setBusy('samples');
    try {
      const p = await call<SampleProgress>('sampleProgress');
      let done = p.ready;
      if (p.needsData) {
        setSampleStep(`Preparing sample work items: ${done} of ${p.total} ready`);
        await call('repairSamples');
        done += p.needsData;
      }
      for (const index of p.missing) {
        setSampleStep(`Creating sample work items: ${done} of ${p.total} ready`);
        await call('createSample', { index });
        done++;
      }
      flag(
        done === p.ready ? 'Sample work items are already loaded' : `${p.total} sample work items are ready`,
        'success',
        'They use the label curbcut-demo. Open any of them to see the CurbCut panel.',
      );
      await init();
    } catch (e) {
      flag('Could not finish loading the sample work items', 'error', `${(e as Error).message} Click the button again to continue where it stopped.`);
      try {
        setSamples(await call<SampleProgress>('sampleProgress'));
      } catch {
        /* keep the previous status */
      }
    } finally {
      setBusy(null);
      setSampleStep(null);
    }
  };

  const publish = async () => {
    setBusy('publish');
    try {
      const r = await call<{ key: string; markdown: string; changes: Change[] }>('publishAcr', { scope, siteUrl: (context as any)?.siteUrl });
      setLastAcr(r.key);
      flag(`Created ${r.key}: Accessibility Conformance Report draft`, 'success', r.changes.length ? `${r.changes.length} criteria changed since the previous report.` : undefined);
      await loadReport(scope);
    } catch (e) {
      flag('Could not create the report', 'error', (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const showMarkdown = async () => {
    setBusy('md');
    try {
      const r = await call<{ markdown: string }>('acrMarkdown', { scope });
      setMarkdown(r.markdown);
    } catch (e) {
      flag('Could not build the Markdown report', 'error', (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const saveSettings = async () => {
    if (!settings) return;
    setBusy('settings');
    try {
      setSettings(await call<Settings>('saveSettings', settings));
      flag('Report settings saved');
    } catch (e) {
      flag('Could not save settings', 'error', (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const r = data?.report;
  const donutData = r
    ? (Object.keys(STATE_LABEL) as RollupState[]).filter((k) => r.byState[k] > 0).map((k) => ({ state: STATE_LABEL[k], criteria: r.byState[k] }))
    : [];

  const header = (
    <Stack space="space.100">
      <Heading size="large" as="h1">
        Accessibility conformance
      </Heading>
      <Text color="color.text.subtle">WCAG 2.2 Level A and AA, built from the checks your team records on Jira work items.</Text>
      <Inline space="space.150" alignBlock="end" shouldWrap>
        <Box xcss={xcss({ width: '380px' })}>
          <Stack space="space.050">
            <Label labelFor="curbcut-scope">Scope</Label>
            <Select
              inputId="curbcut-scope"
              options={scopes ?? []}
              isLoading={!scopes}
              value={(scopes ?? []).find((o) => o.value === scope) ?? null}
              onChange={(o: any) => {
                if (!o?.value) return;
                setScope(o.value);
                loadReport(o.value);
              }}
            />
          </Stack>
        </Box>
        <Button iconBefore="refresh" isDisabled={loading} onClick={() => loadReport(scope)}>
          Refresh
        </Button>
      </Inline>
    </Stack>
  );

  const samplesStarted = !!samples && samples.missing.length < samples.total;
  const samplesComplete = !!samples && samples.ready === samples.total;
  const sampleButtonLabel = busy === 'samples' ? sampleStep ?? 'Loading sample work items...' : samplesStarted ? 'Finish loading the samples' : 'Load sample work items';
  const sampleBanner =
    samples && !samplesComplete ? (
      <SectionMessage appearance="discovery" title={samplesStarted ? 'Finish loading the sample work items' : 'New to CurbCut? Try it on sample work items'}>
        <Text>
          {samplesStarted
            ? `${samples.ready} of ${samples.total} sample work items are ready. Continue to create the rest and add their sample test results.`
            : `Create ${samples.total} stories from a sample web shop (label curbcut-demo): UI changes with a mix of passing, failing and untested accessibility checks, and one back-end change CurbCut should ignore.`}
        </Text>
        <Button appearance="primary" isDisabled={busy === 'samples'} onClick={loadSamples}>
          {sampleButtonLabel}
        </Button>
      </SectionMessage>
    ) : null;

  const verdict = r ? readinessVerdict(r) : null;
  const overview = r && verdict ? (
    <Stack space="space.300">
      <Box xcss={HERO[verdict.tone]}>
        <Inline space="space.400" alignBlock="center" shouldWrap>
          <Stack space="space.050">
            <Heading size="xxlarge" as="div">
              {`${r.readiness}%`}
            </Heading>
            <Text size="small" color="color.text.subtle">
              Release readiness
            </Text>
          </Stack>
          <Box xcss={heroText}>
            <Stack space="space.100">
              <Heading size="medium" as="h2">
                {verdict.title}
              </Heading>
              <Text>{verdict.detail}</Text>
              <ProgressBar value={r.readiness / 100} appearance={verdict.tone === 'ready' ? 'success' : 'default'} ariaLabel={`Release readiness: ${r.readiness}% of checks have evidence`} />
            </Stack>
          </Box>
        </Inline>
      </Box>
      <Inline space="space.200" shouldWrap>
        <Tile value={`${r.readiness}%`} label="Evidence coverage" hint={`${r.instances.pass + r.instances.fail + r.instances.na} of ${r.instances.applicable} checks recorded`} />
        <Tile value={`${r.uiStories}`} label="Work items change UI" hint={`of ${r.stories} in scope (${r.notUiStories} without UI impact)`} />
        <Tile value={`${r.instances.fail}`} label="Failing checks" hint={r.instances.fail ? 'Fix before release' : 'Nothing failing'} />
        <Tile value={`${r.byConformance['Supports']}`} label="Criteria fully supported" hint={`${r.byConformance['Does Not Support'] + r.byConformance['Partially Supports']} with known issues`} />
      </Inline>
      {r.uiStories > 0 && (
        <Box xcss={xcss({ maxWidth: '560px' })}>
          <DonutChart
            data={donutData}
            colorAccessor="state"
            valueAccessor="criteria"
            labelAccessor="state"
            colorPalette={(Object.keys(STATE_LABEL) as RollupState[]).map((k) => ({ key: STATE_LABEL[k], value: STATE_COLOR[k] }))}
            title="WCAG 2.2 A/AA criteria in this scope"
            subtitle="55 success criteria"
          />
        </Box>
      )}
      <Stack space="space.100">
        <Heading size="small" as="h2">
          Blocking issues ({r.blockers.length})
        </Heading>
        {r.blockers.length ? (
          <DynamicTable
            head={{
              cells: [
                { key: 'c', content: 'Criterion' },
                { key: 'w', content: 'Work item' },
                { key: 'n', content: 'What fails' },
              ],
            }}
            rows={r.blockers.map((b, i) => ({
              key: `${b.key}-${b.id}-${i}`,
              cells: [
                { key: 'c', content: <Text weight="semibold">{`${b.id} ${b.name}`}</Text> },
                {
                  key: 'w',
                  content: (
                    <Text>
                      <Link href={`/browse/${b.key}`}>{b.key}</Link> {b.summary}
                    </Text>
                  ),
                },
                { key: 'n', content: b.note ?? '-' },
              ],
            }))}
          />
        ) : (
          <Text>No failing checks recorded in this scope.</Text>
        )}
      </Stack>
      <Stack space="space.100">
        <Heading size="small" as="h2">
          Work items ({data?.stories.length ?? 0})
        </Heading>
        <DynamicTable
          head={{
            cells: [
              { key: 'k', content: 'Work item' },
              { key: 's', content: 'Accessibility status' },
              { key: 'c', content: 'Checks' },
            ],
          }}
          rows={(data?.stories ?? []).map((s) => ({
            key: s.key,
            cells: [
              {
                key: 'k',
                content: (
                  <Text>
                    <Link href={`/browse/${s.key}`}>{s.key}</Link> {s.summary}
                  </Text>
                ),
              },
              { key: 's', content: <StatusLozenge status={s.status} /> },
              { key: 'c', content: s.applicable ? `${s.verified} pass · ${s.failed} fail · ${s.untested} to test` : '-' },
            ],
          }))}
          emptyView={<Text>No work items in this scope.</Text>}
        />
      </Stack>
      {data?.truncated && (
        <SectionMessage appearance="warning" title="Large scope">
          <Text>Only the first 150 work items are included. Pick a release to narrow the scope.</Text>
        </SectionMessage>
      )}
    </Stack>
  ) : null;

  const changeSummary = data && data.changes.length > 0 ? summarizeChanges(data.changes) : null;
  const acr = r ? (
    <Stack space="space.300">
      <SectionMessage appearance="information" title="A draft for your accessibility specialist">
        <Text>
          CurbCut drafts an Accessibility Conformance Report in the VPAT® 2.5 structure from the evidence recorded on each work item. Review it and complete every row marked "Not Evaluated" before you share it with customers.
        </Text>
      </SectionMessage>
      <Inline space="space.100" shouldWrap alignBlock="center">
        <Button appearance="primary" isDisabled={!!busy || r.uiStories === 0} onClick={publish}>
          {busy === 'publish' ? 'Creating report...' : 'Create report work item'}
        </Button>
        <Button isDisabled={!!busy || r.uiStories === 0} onClick={showMarkdown}>
          {busy === 'md' ? 'Building Markdown...' : 'Copy as Markdown'}
        </Button>
        {lastAcr && (
          <Button appearance="subtle" iconBefore="open" onClick={() => router.open({ target: "issue", issueKey: lastAcr })}>
            Open {lastAcr}
          </Button>
        )}
        {!lastAcr && data?.previous?.workItemKey && (
          <Text size="small" color="color.text.subtle">
            Last report: <Link href={`/browse/${data.previous.workItemKey}`}>{data.previous.workItemKey}</Link> on {data.previous.generatedAt.slice(0, 10)}
          </Text>
        )}
      </Inline>
      {changeSummary && data && (
        <SectionMessage
          appearance={changeSummary.regressed ? 'warning' : 'success'}
          title={`Since the last report: ${[
            changeSummary.improved && `${changeSummary.improved} improved`,
            changeSummary.regressed && `${changeSummary.regressed} regressed`,
            changeSummary.changed && `${changeSummary.changed} changed`,
          ]
            .filter(Boolean)
            .join(' · ')}`}
        >
          <List type="unordered">
            {[...data.changes]
              .sort((a, b) => ['regressed', 'improved', 'changed'].indexOf(changeKind(a)) - ['regressed', 'improved', 'changed'].indexOf(changeKind(b)))
              .map((c) => (
                <ListItem key={c.id}>
                  <Text>
                    <Strong>{`${CHANGE_LABEL[changeKind(c)]}:`}</Strong> {c.id} {c.name}, {c.from} → {c.to}
                  </Text>
                </ListItem>
              ))}
          </List>
        </SectionMessage>
      )}
      <DynamicTable
        head={{
          cells: [
            { key: 'id', content: 'Criteria', isSortable: true },
            { key: 'lvl', content: 'Level', isSortable: true },
            { key: 'conf', content: 'Conformance', isSortable: true },
            { key: 'rem', content: 'Remarks and explanations' },
          ],
        }}
        rows={r.rows.map((row) => ({
          key: row.id,
          cells: [
            {
              key: row.id,
              content: (
                <Text>
                  <Link href={row.url} openNewTab>
                    {`${row.id} ${row.name}`}
                  </Link>
                </Text>
              ),
            },
            { key: row.level, content: <LevelLozenge level={row.level} /> },
            { key: row.conformance, content: <ConformanceLozenge value={row.conformance} pending={row.state === 'pending'} /> },
            { key: 'r', content: <Text size="small">{row.remarks}</Text> },
          ],
        }))}
      />
    </Stack>
  ) : null;

  const settingsPanel = settings ? (
    <Stack space="space.200">
      <Text>These details appear at the top of every conformance report for this space.</Text>
      <Stack space="space.050">
        <Label labelFor="curbcut-product">Product name</Label>
        <Textfield id="curbcut-product" value={settings.productName} onChange={(e: any) => setSettings({ ...settings, productName: e.target.value })} />
      </Stack>
      <Stack space="space.050">
        <Label labelFor="curbcut-methods">Evaluation methods</Label>
        <TextArea id="curbcut-methods" value={settings.methods} minimumRows={4} onChange={(e: any) => setSettings({ ...settings, methods: e.target.value })} />
      </Stack>
      <Stack space="space.050">
        <Label labelFor="curbcut-contact">Accessibility contact (optional)</Label>
        <Textfield id="curbcut-contact" value={settings.contact} placeholder="accessibility@example.com" onChange={(e: any) => setSettings({ ...settings, contact: e.target.value })} />
      </Stack>
      <Box>
        <Button appearance="primary" isDisabled={busy === 'settings'} onClick={saveSettings}>
          Save settings
        </Button>
      </Box>
    </Stack>
  ) : (
    <Spinner label="Loading settings" />
  );

  const about = (
    <Stack space="space.200">
      <Heading size="small" as="h2">
        How CurbCut works
      </Heading>
      <List type="ordered">
        <ListItem>
          <Text>When a work item changes the user interface, the CurbCut panel lists the WCAG 2.2 criteria at risk, with acceptance criteria and test steps written for that kind of UI.</Text>
        </ListItem>
        <ListItem>
          <Text>As the team tests, they record Pass, Fail or N/A on each check. Failures need a short note, which becomes evidence.</Text>
        </ListItem>
        <ListItem>
          <Text>This page rolls the evidence up per release. One click drafts an Accessibility Conformance Report in Jira, and the next report shows what changed.</Text>
        </ListItem>
        <ListItem>
          <Text>The CurbCut Accessibility Coach agent in Rovo can review stories, explain criteria in plain language, record results and report release readiness.</Text>
        </ListItem>
      </List>
      <Heading size="small" as="h2">
        Search with JQL
      </Heading>
      <Text>CurbCut indexes its results, so you can build filters and dashboards:</Text>
      <List type="unordered">
        <ListItem>
          <Text>
            <Code>a11yStatus = gaps</Code> work items with failing or untested checks
          </Text>
        </ListItem>
        <ListItem>
          <Text>
            <Code>a11yFailed &gt; 0</Code> work items with at least one failing check
          </Text>
        </ListItem>
        <ListItem>
          <Text>
            <Code>a11yStatus = verified</Code> UI work items with every check recorded
          </Text>
        </ListItem>
      </List>
      {samplesComplete && <Text size="small">Sample work items are loaded in this space (label curbcut-demo).</Text>}
      {samples && !samplesComplete && (
        <Box>
          <Button isDisabled={busy === 'samples'} onClick={loadSamples}>
            {sampleButtonLabel}
          </Button>
        </Box>
      )}
      <SectionMessage appearance="information" title="What CurbCut is not">
        <Text>CurbCut guides and records manual and automated testing. It does not scan your product, and a draft report is not a certification of conformance.</Text>
      </SectionMessage>
    </Stack>
  );

  return (
    <Stack space="space.300">
      {header}
      {sampleBanner}
      {error && (
        <SectionMessage appearance="error" title="CurbCut could not load this scope">
          <Text>{error}</Text>
        </SectionMessage>
      )}
      <Tabs id="curbcut-tabs" selected={tab} onChange={(i: number) => setTab(i)}>
        <TabList>
          <Tab>Overview</Tab>
          <Tab>Conformance report</Tab>
          <Tab>Report settings</Tab>
          <Tab>How it works</Tab>
        </TabList>
        <TabPanel>
          <Box xcss={xcss({ paddingBlock: 'space.200', width: '100%' })}>{loading || (!r && !error) ? <Spinner size="large" label="Building the report" /> : r && r.stories === 0 ? <EmptyState header="No work items in this scope" description="Pick another scope, or load the sample work items to see CurbCut in action." /> : overview}</Box>
        </TabPanel>
        <TabPanel>
          <Box xcss={xcss({ paddingBlock: 'space.200', width: '100%' })}>{loading || (!r && !error) ? <Spinner size="large" label="Building the report" /> : acr}</Box>
        </TabPanel>
        <TabPanel>
          <Box xcss={xcss({ paddingBlock: 'space.200', maxWidth: '720px' })}>{settingsPanel}</Box>
        </TabPanel>
        <TabPanel>
          <Box xcss={xcss({ paddingBlock: 'space.200', maxWidth: '760px' })}>{about}</Box>
        </TabPanel>
      </Tabs>
      <Text size="small" color="color.text.subtlest" align="center">
        CurbCut · Powered by SiwaTrade
      </Text>
      <ModalTransition>
        {markdown !== null && (
          <Modal onClose={() => setMarkdown(null)} width="x-large">
            <ModalHeader>
              <ModalTitle>Conformance report (Markdown)</ModalTitle>
            </ModalHeader>
            <ModalBody>
              <Stack space="space.100">
                <Text>Use the copy button, then paste into Confluence, Google Docs or Word. Tables are preserved in Confluence.</Text>
                <CodeBlock language="markdown" text={markdown} shouldWrapLongLines />
              </Stack>
            </ModalBody>
            <ModalFooter>
              <Button appearance="primary" onClick={() => setMarkdown(null)}>
                Done
              </Button>
            </ModalFooter>
          </Modal>
        )}
      </ModalTransition>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
