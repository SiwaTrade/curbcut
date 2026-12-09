// Builds and runs the offline end-to-end harness.
//   node scripts/harness.mjs
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'curbcut-harness-'));

// UI bundles use the real @forge/react and @forge/bridge.
for (const name of ['issue-panel', 'project-page']) {
  await build({
    entryPoints: [path.join(root, `src/frontend/${name}.tsx`)],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outfile: path.join(out, `${name}.cjs`),
    jsx: 'transform',
    jsxFactory: 'React.createElement',
    jsxFragment: 'React.Fragment',
    define: { 'process.env.NODE_ENV': '"production"' },
    logLevel: 'error',
  });
}

// Backend + harness: Jira and KVS are replaced by in-memory fakes.
await build({
  entryPoints: [path.join(root, 'test/harness/run.ts')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  outfile: path.join(out, 'run.cjs'),
  alias: {
    '@forge/api': path.join(root, 'test/harness/fake-api.ts'),
    '@forge/kvs': path.join(root, 'test/harness/fake-kvs.ts'),
  },
  logLevel: 'error',
});

execFileSync(process.execPath, [path.join(out, 'run.cjs')], { stdio: 'inherit', env: { ...process.env, HARNESS_UI_DIR: out } });
