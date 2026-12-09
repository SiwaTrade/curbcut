import React from 'react';
import { Lozenge } from '@forge/react';
import { invoke, showFlag } from '@forge/bridge';
import type { Conformance, StoryStatus } from '../core/types';

export const AGENT_KEY = 'curbcut-coach';
export const AGENT_NAME = 'CurbCut Accessibility Coach';

type Envelope<T> = { ok: true; data: T } | { ok: false; error: string; status?: number };

export class CallError extends Error {
  constructor(
    message: string,
    public status?: number,
  ) {
    super(message);
  }
}

// Calls a resolver and unwraps the { ok, data | error } envelope.
export async function call<T>(name: string, payload?: Record<string, unknown>): Promise<T> {
  const res = (await invoke(name, payload ?? {})) as Envelope<T>;
  if (!res || typeof res !== 'object') throw new CallError('No response from CurbCut. Try again.');
  if (!res.ok) throw new CallError(res.error, res.status);
  return res.data;
}

export const flag = (title: string, type: 'success' | 'error' | 'info' | 'warning' = 'success', description?: string) => {
  try {
    showFlag({ id: `curbcut-${Date.now()}`, title, description, type, appearance: type === 'error' ? 'error' : undefined, isAutoDismiss: type !== 'error' });
  } catch {
    /* flags are best effort */
  }
};

export const STATUS_TEXT: Record<StoryStatus, string> = {
  'not-ui': 'No UI impact',
  untested: 'Not tested',
  'in-progress': 'Testing in progress',
  gaps: 'Failing checks',
  verified: 'Verified',
};

export const StatusLozenge = ({ status }: { status: StoryStatus }) => {
  const appearance = status === 'verified' ? 'success' : status === 'gaps' ? 'removed' : status === 'in-progress' ? 'inprogress' : status === 'untested' ? 'new' : 'default';
  return (
    <Lozenge appearance={appearance} isBold={status === 'gaps' || status === 'verified'}>
      {STATUS_TEXT[status]}
    </Lozenge>
  );
};

export const conformanceAppearance = (c: Conformance | string) =>
  c === 'Supports' ? 'success' : c === 'Partially Supports' ? 'moved' : c === 'Does Not Support' ? 'removed' : c === 'Not Applicable' ? 'default' : 'new';

export const ConformanceLozenge = ({ value, pending }: { value: Conformance; pending?: boolean }) => (
  <Lozenge appearance={conformanceAppearance(value)} isBold={value === 'Does Not Support' || value === 'Supports'}>
    {value === 'Not Evaluated' && pending ? 'Evidence incomplete' : value}
  </Lozenge>
);

export const LevelLozenge = ({ level }: { level: 'A' | 'AA' }) => <Lozenge appearance={level === 'A' ? 'accent-purple' : 'accent-blue'}>{level}</Lozenge>;

export const METHODS = ['Keyboard', 'Screen reader', 'Automated scan (axe)', 'Contrast checker', 'Zoom / reflow', 'Design review', 'Manual review'];
