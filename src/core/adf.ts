// Minimal helpers for Atlassian Document Format (ADF): read text out of it and
// build the small set of nodes CurbCut writes (headings, paragraphs, lists,
// tables, panels). ADF rejects empty text nodes, so every builder guards them.

export type AdfNode = { type: string; text?: string; attrs?: Record<string, unknown>; marks?: AdfMark[]; content?: AdfNode[] };
export type AdfMark = { type: string; attrs?: Record<string, unknown> };
export type AdfDoc = { type: 'doc'; version: 1; content: AdfNode[] };

const BLOCK_TYPES = new Set(['paragraph', 'heading', 'listItem', 'tableRow', 'codeBlock', 'blockquote', 'panel', 'taskItem', 'decisionItem', 'rule']);

export function adfToText(node: unknown): string {
  if (!node) return '';
  if (typeof node === 'string') return node;
  const out: string[] = [];
  const walk = (n: any) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) {
      n.forEach(walk);
      return;
    }
    switch (n.type) {
      case 'text':
        out.push(n.text ?? '');
        break;
      case 'hardBreak':
        out.push('\n');
        break;
      case 'mention':
        out.push(n.attrs?.text ? String(n.attrs.text) : '@someone');
        break;
      case 'emoji':
        out.push(n.attrs?.text ? String(n.attrs.text) : '');
        break;
      case 'inlineCard':
      case 'blockCard':
        out.push(n.attrs?.url ? String(n.attrs.url) : '');
        break;
      case 'status':
        out.push(n.attrs?.text ? String(n.attrs.text) : '');
        break;
      default:
        break;
    }
    if (Array.isArray(n.content)) n.content.forEach(walk);
    if (BLOCK_TYPES.has(n.type)) out.push('\n');
    if (n.type === 'tableCell' || n.type === 'tableHeader') out.push(' | ');
  };
  walk(node);
  return out
    .join('')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// ---------- builders ----------

export const text = (value: string, marks?: AdfMark[]): AdfNode | null => {
  const v = String(value ?? '');
  if (!v) return null;
  return marks && marks.length ? { type: 'text', text: v, marks } : { type: 'text', text: v };
};

export const strong = (value: string): AdfNode | null => text(value, [{ type: 'strong' }]);
export const link = (value: string, href: string): AdfNode | null => text(value, [{ type: 'link', attrs: { href } }]);

const compact = (nodes: (AdfNode | null | undefined)[]): AdfNode[] => nodes.filter((n): n is AdfNode => !!n);

export const paragraph = (...inline: (AdfNode | string | null | undefined)[]): AdfNode => {
  const content = compact(inline.map((i) => (typeof i === 'string' ? text(i) : i)));
  return content.length ? { type: 'paragraph', content } : { type: 'paragraph' };
};

export const heading = (level: 1 | 2 | 3 | 4 | 5 | 6, value: string): AdfNode => ({
  type: 'heading',
  attrs: { level },
  content: compact([text(value || ' ')]),
});

export const bulletList = (items: AdfNode[][]): AdfNode => ({
  type: 'bulletList',
  content: items.map((inline) => ({ type: 'listItem', content: [paragraph(...inline)] })),
});

export const panel = (panelType: 'info' | 'note' | 'warning' | 'success' | 'error', ...blocks: AdfNode[]): AdfNode => ({
  type: 'panel',
  attrs: { panelType },
  content: blocks.length ? blocks : [paragraph(' ')],
});

export const rule = (): AdfNode => ({ type: 'rule' });

const cell = (kind: 'tableHeader' | 'tableCell', value: AdfNode | AdfNode[] | string): AdfNode => {
  let inline: AdfNode[];
  if (typeof value === 'string') inline = compact([text(value || '-')]);
  else if (Array.isArray(value)) inline = value.length ? value : compact([text('-')]);
  else inline = [value];
  return { type: kind, attrs: {}, content: [{ type: 'paragraph', content: inline }] };
};

export const table = (header: string[], rows: (string | AdfNode | AdfNode[])[][]): AdfNode => ({
  type: 'table',
  attrs: { isNumberColumnEnabled: false, layout: 'default' },
  content: [
    { type: 'tableRow', content: header.map((h) => cell('tableHeader', h)) },
    ...rows.map((r) => ({ type: 'tableRow', content: r.map((c) => cell('tableCell', c)) })),
  ],
});

export const doc = (...content: AdfNode[]): AdfDoc => ({ type: 'doc', version: 1, content: content.length ? content : [paragraph(' ')] });

// Remove a section added by CurbCut, so its own words never feed back into detection.
export function removeSection(existing: unknown, marker: string): unknown {
  const d = existing as AdfDoc | null | undefined;
  if (!d || typeof d !== 'object' || !Array.isArray(d.content)) return existing;
  const start = d.content.findIndex((n) => n.type === 'heading' && adfToText(n).startsWith(marker));
  if (start === -1) return existing;
  const level = Number((d.content[start].attrs as any)?.level ?? 3);
  let end = start + 1;
  while (end < d.content.length) {
    const n = d.content[end];
    if (n.type === 'heading' && Number((n.attrs as any)?.level ?? 6) <= level) break;
    end++;
  }
  return { ...d, content: [...d.content.slice(0, start), ...d.content.slice(end)] };
}

// Replace (or append) a section that starts with a heading whose text starts with
// `marker`. The section ends at the next heading of the same or higher level.
export function upsertSection(existing: AdfDoc | null | undefined, marker: string, section: AdfNode[]): AdfDoc {
  const base: AdfNode[] = existing && Array.isArray(existing.content) ? [...existing.content] : [];
  const start = base.findIndex((n) => n.type === 'heading' && adfToText(n).startsWith(marker));
  if (start === -1) return { type: 'doc', version: 1, content: [...base, ...section] };
  const level = Number((base[start].attrs as any)?.level ?? 3);
  let end = start + 1;
  while (end < base.length) {
    const n = base[end];
    if (n.type === 'heading' && Number((n.attrs as any)?.level ?? 6) <= level) break;
    end++;
  }
  return { type: 'doc', version: 1, content: [...base.slice(0, start), ...section, ...base.slice(end)] };
}
