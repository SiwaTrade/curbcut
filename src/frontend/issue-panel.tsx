import React, { useCallback, useEffect, useMemo, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  ButtonGroup,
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
  Tag,
  TagGroup,
  Text,
  TextArea,
  useProductContext,
  xcss,
} from '@forge/react';
import { rovo } from '@forge/bridge';
import { CRITERIA } from '../core/criteria';
import type { ApplicableCriterion, Result, StoryAnalysis } from '../core/types';
import { AGENT_KEY, AGENT_NAME, call, CallError, flag, LevelLozenge, METHODS, StatusLozenge } from './shared';

type StoryView = { analysis: StoryAnalysis; canEdit: boolean; issueType?: string };

const card = xcss({
  borderColor: 'color.border',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  borderRadius: 'border.radius',
  padding: 'space.150',
  backgroundColor: 'elevation.surface',
});

const failCard = xcss({
  borderColor: 'color.border.danger',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  borderRadius: 'border.radius',
  padding: 'space.150',
  backgroundColor: 'color.background.danger',
});

const passCard = xcss({
  borderColor: 'color.border.success',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  borderRadius: 'border.radius',
  padding: 'space.150',
  backgroundColor: 'elevation.surface',
});

const rank = (c: ApplicableCriterion) => (c.result?.r === 'fail' ? 0 : !c.result ? 1 : c.result.r === 'pass' ? 2 : 3);

const RESULT_LABEL: Record<Result, string> = { pass: 'Pass', fail: 'Fail', na: 'N/A' };

const App = () => {
  const context = useProductContext();
  const issueKey: string | undefined = (context as any)?.extension?.issue?.key;
  const [view, setView] = useState<StoryView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [method, setMethod] = useState<string>(METHODS[0]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [showConsider, setShowConsider] = useState(false);
  const [failing, setFailing] = useState<ApplicableCriterion | null>(null);
  const [failNote, setFailNote] = useState('');
  const [adding, setAdding] = useState(false);
  const [addChoice, setAddChoice] = useState<{ label: string; value: string } | null>(null);
  const [rovoOn, setRovoOn] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setView(await call<StoryView>('getStory'));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    load();
    rovo
      .isEnabled()
      .then((on) => setRovoOn(!!on))
      .catch(() => setRovoOn(false));
  }, [load]);

  const run = async (key: string, fn: () => Promise<StoryView | void>, success?: string) => {
    setBusy(key);
    try {
      const next = await fn();
      if (next) setView(next);
      if (success) flag(success);
    } catch (e) {
      const msg = (e as Error).message;
      flag(e instanceof CallError && e.status === 403 ? 'You need edit permission on this work item' : 'CurbCut could not save that', 'error', msg);
    } finally {
      setBusy(null);
    }
  };

  const record = (c: ApplicableCriterion, result: Result | 'clear', note?: string) =>
    run(
      c.id,
      () => call<StoryView>('recordResult', { criterionId: c.id, result, method: result === 'clear' ? undefined : method, note }),
      result === 'clear' ? `Cleared ${c.id}` : `${c.id} ${c.name}: ${RESULT_LABEL[result as Result]}`,
    );

  const askCoach = async () => {
    try {
      await rovo.open({
        type: 'forge',
        agentKey: AGENT_KEY,
        agentName: AGENT_NAME,
        prompt: `Review ${issueKey ?? 'this work item'} for accessibility. Which WCAG 2.2 criteria matter most here, and how should we test them?`,
      });
    } catch (e) {
      flag('Could not open Rovo', 'error', (e as Error).message);
    }
  };

  const a = view?.analysis;
  const sorted = useMemo(() => (a ? [...a.criteria].sort((x, y) => rank(x) - rank(y)) : []), [a]);
  const addOptions = useMemo(() => {
    const present = new Set([...(a?.criteria ?? []).map((c) => c.id)]);
    return CRITERIA.filter((c) => !present.has(c.id)).map((c) => ({ label: `${c.id} ${c.name} (${c.level})`, value: c.id }));
  }, [a]);

  if (error) {
    return (
      <SectionMessage appearance="error" title="CurbCut could not load this work item">
        <Text>{error}</Text>
        <Button onClick={load}>Try again</Button>
      </SectionMessage>
    );
  }
  if (!a || !view) {
    return (
      <Inline space="space.100" alignBlock="center">
        <Spinner size="medium" label="Checking accessibility" />
        <Text>Checking which WCAG 2.2 criteria apply...</Text>
      </Inline>
    );
  }

  const failed = a.criteria.filter((c) => c.result?.r === 'fail');
  const done = a.counts.verified + a.counts.failed + a.counts.na;

  const addModal = (
    <ModalTransition>
      {adding && (
        <Modal onClose={() => setAdding(false)}>
          <ModalHeader>
            <ModalTitle>Add a WCAG 2.2 criterion</ModalTitle>
          </ModalHeader>
          <ModalBody>
            <Stack space="space.100">
              <Label labelFor="curbcut-add">Criterion</Label>
              <Select inputId="curbcut-add" options={addOptions} value={addChoice} onChange={(o: any) => setAddChoice(o)} placeholder="Search by number or name" isSearchable />
              <Text size="small">Added criteria count toward this work item's readiness and the release report.</Text>
            </Stack>
          </ModalBody>
          <ModalFooter>
            <Button appearance="subtle" onClick={() => setAdding(false)}>
              Cancel
            </Button>
            <Button
              appearance="primary"
              isDisabled={!addChoice}
              onClick={async () => {
                const id = addChoice?.value;
                setAdding(false);
                setAddChoice(null);
                if (id) await run(`add-${id}`, () => call<StoryView>('setIncluded', { criterionId: id, include: true }), `Added ${id}`);
              }}
            >
              Add criterion
            </Button>
          </ModalFooter>
        </Modal>
      )}
    </ModalTransition>
  );

  if (!a.uiImpact) {
    return (
      <Stack space="space.150">
        <Inline space="space.100" alignBlock="center">
          <StatusLozenge status="not-ui" />
          <Text size="small" color="color.text.subtle">
            {a.uiReason}
          </Text>
        </Inline>
        <Text>CurbCut only asks for accessibility checks when a work item changes what people see or use.</Text>
        {view.canEdit && (
          <Inline space="space.100" shouldWrap>
            <Button
              isDisabled={!!busy}
              onClick={() => run('override', () => call<StoryView>('setUiOverride', { value: 'ui' }), 'Marked as UI-impacting')}
            >
              This work item changes the UI
            </Button>
            <Button appearance="subtle" isDisabled={!!busy} onClick={() => setAdding(true)}>
              Add a criterion manually
            </Button>
          </Inline>
        )}
        {addModal}
      </Stack>
    );
  }

  return (
    <Stack space="space.200">
      <Stack space="space.100">
        <Inline spread="space-between" alignBlock="center" shouldWrap>
          <Inline space="space.100" alignBlock="center">
            <StatusLozenge status={a.status} />
            <Text size="small" color="color.text.subtle">
              {done} of {a.counts.applicable} checks recorded · WCAG 2.2 A/AA
            </Text>
          </Inline>
          {rovoOn && (
            <Button appearance="discovery" spacing="compact" onClick={askCoach}>
              Ask the coach
            </Button>
          )}
        </Inline>
        <ProgressBar value={a.counts.applicable ? done / a.counts.applicable : 0} appearance={failed.length ? 'default' : done === a.counts.applicable ? 'success' : 'default'} ariaLabel="Accessibility checks recorded" />
        <Text size="small">
          <Text weight="semibold">Why: </Text>
          {a.uiReason}
        </Text>
        {a.patterns.length > 0 && (
          <TagGroup>
            {a.patterns.map((p) => (
              <Tag key={p.id} text={p.label} color={p.strength === 'strong' ? 'blueLight' : 'greyLight'} />
            ))}
          </TagGroup>
        )}
      </Stack>

      {failed.length > 0 && (
        <SectionMessage appearance="error" title={`${failed.length} failing ${failed.length === 1 ? 'check' : 'checks'} must be fixed before release`}>
          <List type="unordered">
            {failed.map((c) => (
              <ListItem key={c.id}>
                <Text>
                  <Text weight="semibold">
                    {c.id} {c.name}
                  </Text>
                  {c.result?.n ? `: ${c.result.n}` : ''}
                </Text>
              </ListItem>
            ))}
          </List>
        </SectionMessage>
      )}

      {view.canEdit && (
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Label labelFor="curbcut-method">I tested with</Label>
          <Box xcss={xcss({ width: '220px' })}>
            <Select
              inputId="curbcut-method"
              spacing="compact"
              options={METHODS.map((m) => ({ label: m, value: m }))}
              value={{ label: method, value: method }}
              onChange={(o: any) => o?.value && setMethod(o.value)}
            />
          </Box>
        </Inline>
      )}

      <Stack space="space.100">
        <Heading size="xsmall" as="h3">
          Checks for this work item ({a.criteria.length})
        </Heading>
        {sorted.map((c) => {
          const r = c.result?.r;
          const open = !!expanded[c.id];
          return (
            <Box key={c.id} xcss={r === 'fail' ? failCard : r === 'pass' ? passCard : card}>
              <Stack space="space.075">
                <Inline spread="space-between" alignBlock="start" shouldWrap space="space.100">
                  <Inline space="space.075" alignBlock="center" shouldWrap>
                    <LevelLozenge level={c.level} />
                    <Text weight="semibold">
                      {c.id} {c.name}
                    </Text>
                  </Inline>
                  {view.canEdit ? (
                    <ButtonGroup label={`Result for ${c.id} ${c.name}`}>
                      <Button spacing="compact" isSelected={r === 'pass'} isDisabled={busy === c.id} onClick={() => (r === 'pass' ? record(c, 'clear') : record(c, 'pass'))}>
                        Pass
                      </Button>
                      <Button
                        spacing="compact"
                        isSelected={r === 'fail'}
                        isDisabled={busy === c.id}
                        onClick={() => {
                          if (r === 'fail') return record(c, 'clear');
                          setFailNote('');
                          setFailing(c);
                        }}
                      >
                        Fail
                      </Button>
                      <Button spacing="compact" isSelected={r === 'na'} isDisabled={busy === c.id} onClick={() => (r === 'na' ? record(c, 'clear') : record(c, 'na'))}>
                        N/A
                      </Button>
                    </ButtonGroup>
                  ) : (
                    <Text size="small">{r ? RESULT_LABEL[r] : 'Not tested'}</Text>
                  )}
                </Inline>
                <Text size="small">{c.acceptance[0]}</Text>
                {c.result && (
                  <Text size="small" color={r === 'fail' ? 'color.text.danger' : 'color.text.subtle'}>
                    {RESULT_LABEL[c.result.r]}
                    {c.result.m ? ` · ${c.result.m}` : ''}
                    {c.result.at ? ` · ${c.result.at}` : ''}
                    {c.result.n ? ` · ${c.result.n}` : ''}
                  </Text>
                )}
                {open && (
                  <Stack space="space.050">
                    {c.acceptance.length > 1 && (
                      <List type="unordered">
                        {c.acceptance.slice(1).map((ac) => (
                          <ListItem key={ac}>
                            <Text size="small">{ac}</Text>
                          </ListItem>
                        ))}
                      </List>
                    )}
                    <Text size="small" weight="semibold">
                      How to test
                    </Text>
                    <List type="ordered">
                      {c.tests.map((t) => (
                        <ListItem key={t}>
                          <Text size="small">{t}</Text>
                        </ListItem>
                      ))}
                    </List>
                    <Text size="small">
                      <Link href={c.url} openNewTab>
                        Understanding {c.id} on w3.org
                      </Link>
                    </Text>
                  </Stack>
                )}
                <Inline space="space.100" alignBlock="center" shouldWrap>
                  <Text size="small" color="color.text.subtlest">
                    Because: {c.because.join(', ')}
                  </Text>
                  <Button appearance="subtle" spacing="compact" onClick={() => setExpanded({ ...expanded, [c.id]: !open })}>
                    {open ? 'Hide details' : 'How to test'}
                  </Button>
                  {view.canEdit && (
                    <Button
                      appearance="subtle"
                      spacing="compact"
                      isDisabled={busy === c.id}
                      onClick={() => run(c.id, () => call<StoryView>('setIncluded', { criterionId: c.id, include: false }), `Dismissed ${c.id}`)}
                    >
                      Not relevant
                    </Button>
                  )}
                </Inline>
              </Stack>
            </Box>
          );
        })}
      </Stack>

      {a.consider.length > 0 && (
        <Stack space="space.100">
          <Inline spread="space-between" alignBlock="center">
            <Heading size="xsmall" as="h3">
              Also worth checking ({a.consider.length})
            </Heading>
            <Button appearance="subtle" spacing="compact" onClick={() => setShowConsider(!showConsider)}>
              {showConsider ? 'Hide' : 'Show'}
            </Button>
          </Inline>
          {showConsider &&
            a.consider.map((c) => (
              <Inline key={c.id} spread="space-between" alignBlock="center" shouldWrap space="space.100">
                <Inline space="space.075" alignBlock="center">
                  <LevelLozenge level={c.level} />
                  <Text size="small">
                    {c.id} {c.name} · {c.because.join(', ')}
                  </Text>
                </Inline>
                {view.canEdit && (
                  <Button spacing="compact" isDisabled={busy === `add-${c.id}`} onClick={() => run(`add-${c.id}`, () => call<StoryView>('setIncluded', { criterionId: c.id, include: true }), `Added ${c.id}`)}>
                    Add
                  </Button>
                )}
              </Inline>
            ))}
        </Stack>
      )}

      {view.canEdit && (
        <Inline space="space.100" shouldWrap>
          <Button
            appearance="primary"
            isDisabled={busy === 'ac'}
            onClick={() =>
              run(
                'ac',
                async () => {
                  const r = await call<{ count: number }>('addAcceptance');
                  flag(`Added ${r.count} acceptance criteria to the description`, 'success', 'Reload the work item to see the updated description.');
                },
              )
            }
          >
            Add acceptance criteria to description
          </Button>
          <Button onClick={() => setAdding(true)}>Add criterion</Button>
          <Button appearance="subtle" isDisabled={!!busy} onClick={() => run('override', () => call<StoryView>('setUiOverride', { value: 'not-ui' }), 'Marked as no UI impact')}>
            No UI impact
          </Button>
        </Inline>
      )}

      <ModalTransition>
        {failing && (
          <Modal onClose={() => setFailing(null)}>
            <ModalHeader>
              <ModalTitle appearance="danger">
                {failing.id} {failing.name} fails
              </ModalTitle>
            </ModalHeader>
            <ModalBody>
              <Stack space="space.100">
                <Text>{failing.acceptance[0]}</Text>
                <Label labelFor="curbcut-fail-note">What fails? This note appears in the release report.</Label>
                <TextArea id="curbcut-fail-note" value={failNote} onChange={(e: any) => setFailNote(e.target.value)} placeholder="For example: the calendar grid ignores arrow keys" maxLength={300} />
              </Stack>
            </ModalBody>
            <ModalFooter>
              <Button appearance="subtle" onClick={() => setFailing(null)}>
                Cancel
              </Button>
              <Button
                appearance="danger"
                isDisabled={!failNote.trim()}
                onClick={async () => {
                  const c = failing;
                  setFailing(null);
                  await record(c, 'fail', failNote.trim());
                }}
              >
                Record failure
              </Button>
            </ModalFooter>
          </Modal>
        )}
      </ModalTransition>
      {addModal}
      {a.criteria.length === 0 && <EmptyState header="No checks left" description="Every criterion was dismissed. Add one back, or reset the work item." />}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
