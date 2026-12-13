// Locked-rules holdout evaluation.
//
// These 42 stories were written and committed BEFORE this script was ever run,
// with the detection rules (src/core/patterns.ts, src/core/analyze.ts) left
// unchanged. Git history shows the order: this file lands in one commit, the
// results in the next, and the rules do not change in between.
//
// Unlike scripts/audit.ts, this also measures over-triggering: each case can
// list patterns that must NOT appear (for example "chart" for a Helm chart).
//
// Limitation: the stories were written by the same AI assistant that helped
// build the engine, so they are independent of the rules but not of the author.
//
// Run: npx tsx scripts/holdout.ts
import { analyzeStory } from '../src/core/analyze';

// [summary, description, expectUi, patterns that must appear, patterns that must not appear]
type Case = [string, string, boolean, string[], string[]];

const CASES: Case[] = [
  // Back-end and infrastructure work that shares words with UI patterns
  ['Rotate session cookie signing key', 'Move the cookie signing secret to Vault and rotate it every 30 days. No user-facing change.', false, [], ['sticky']],
  ['Upgrade Helm chart for the payments service', 'Bump the chart to 3.2 and set resource limits.', false, [], ['chart', 'transaction']],
  ['Add index to orders table', 'Create a composite index on (customer_id, created_at) in the orders table to speed up the history query.', false, [], ['table']],
  ['Map-reduce job for nightly analytics', 'Rewrite the nightly analytics aggregation as a Spark job.', false, [], ['map']],
  ['Retry failed webhooks with exponential backoff', 'If a webhook delivery fails, retry up to 5 times with backoff. Log each attempt.', false, [], []],
  ['Terraform: move S3 buckets to the new AWS account', 'Import the buckets into the new account and update IAM policies.', false, [], []],
  ['Fix N+1 query on the dashboard endpoint', 'The /api/dashboard endpoint makes one query per widget. Batch them into one call.', false, [], []],
  ['Unit tests for the tax calculator', 'Add tests for rounding and zero-rated items.', false, [], []],
  ['Backup database harian', 'Jadwalkan backup PostgreSQL setiap malam ke penyimpanan objek.', false, [], ['table']],

  // UI work, across domains
  ['Patient portal: book an appointment slot', 'Patients pick a clinic, then choose an available 15-minute slot in the next two weeks. Show the selected slot before they confirm.', true, ['datepicker'], []],
  ['Transfer money between own accounts', 'Users choose a source and destination account, enter an amount and confirm with their PIN.', true, ['form', 'transaction'], []],
  ['Account statement download', 'Let customers download their monthly statement as a PDF from the Statements page.', true, ['document'], []],
  ['Confirm account deletion', 'When the user clicks Delete account, open a dialog that asks them to type DELETE to confirm.', true, ['modal'], []],
  ['Password strength meter', 'As the user types a new password, show a bar that turns from red to green and a hint like "Add a number".', true, ['form'], []],
  ['Mobile: swipe to archive email', 'On the inbox list, swiping left on a message archives it.', true, ['drag'], []],
  ['Notification preferences', 'A settings page with a switch for each notification type: email, SMS and push.', true, ['toggle'], []],
  ['Live captions for webinars', 'The webinar player should show live captions during live sessions.', true, ['live'], []],
  ['Accordion FAQ on the pricing page', 'Turn the FAQ into expandable questions; only one open at a time.', true, ['disclosure'], []],
  ['Breadcrumbs on category pages', 'Show Home > Category > Subcategory at the top of category pages.', true, ['navigation'], ['datepicker']],
  ['Search: filter by price range', 'Add a price range filter with min and max to the product search results.', true, ['results'], []],
  ['Tooltip explaining APR', 'Hovering or focusing the info icon next to APR shows a short explanation.', true, ['tooltip'], []],
  ['Bulk import users from CSV', 'Admins upload a CSV file of users; show a preview and the errors per row before importing.', true, ['upload'], []],
  ['Sign in with a passkey', 'Offer passkey sign-in on the login page next to email and password.', true, ['auth'], []],
  ['Auto log out after 15 minutes', 'For security, log the user out after 15 minutes of inactivity in the banking app.', true, ['timeout'], []],
  ['Wizard for creating a new project', 'Three steps: name and key, template, team members. Back and Next buttons.', true, ['multistep'], []],
  ['Switch to the new brand palette', 'Update primary and secondary colors across the web app to match the new brand guide.', true, ['visual'], []],
  ['Make the analytics dashboard work on phones', 'Cards should stack vertically below 600px wide.', true, ['responsive'], []],
  ['Keyboard shortcut to create an issue', 'Pressing C anywhere opens the create issue form.', true, ['shortcuts'], []],
  ['Add Bahasa Indonesia translation', 'Translate all UI strings and add a language selector in the footer.', true, ['language'], []],
  ['Embed support chat', 'Add a chat bubble at the bottom right that opens our support chat.', true, ['help'], []],
  ['Cookie consent banner', 'Show a consent banner on the first visit with Accept and Manage options.', true, ['sticky'], []],
  ['Image gallery on listing pages', 'Listings show up to 20 photos in a gallery with thumbnails and a full-screen view.', true, ['image'], []],
  ['Skeleton loading states', 'Replace spinners with shimmering skeleton placeholders while content loads.', true, [], []],
  ['Product tour for new users', 'Highlight three key features with a step-by-step tour on first login.', true, [], []],
  ['Laporan penjualan: grafik per bulan', 'Tampilkan grafik batang penjualan per bulan di dashboard admin.', true, ['chart'], []],
  ['Formulir pendaftaran peserta', 'Peserta mengisi nama, email dan nomor telepon. Tampilkan pesan kesalahan jika email tidak valid.', true, ['form'], []],
  ['Scenario: filter orders by status', 'Given I am on the Orders page When I choose "Shipped" in the status filter Then only shipped orders are listed', true, ['results'], []],
  ['Bug: close button on promo popup not reachable', 'Keyboard users cannot reach the X in the promo popup.', true, ['modal'], []],
  ['Plan comparison table', 'Compare Free, Pro and Enterprise plans side by side with feature checkmarks.', true, ['table'], ['transaction']],
  ['Progress bar during file upload', 'Show the percentage while large files upload and allow cancel.', true, ['upload'], []],

  // UI work that tempts over-triggering
  ['Order history: sort by date', 'On the order history page, let users sort orders by date or by total.', true, ['results'], ['datepicker', 'drag']],
  ['Show the delivery date on the order confirmation', 'Display the estimated delivery date on the confirmation page.', true, [], ['datepicker']],
];

let uiOk = 0;
let reqTotal = 0;
let reqFound = 0;
let forbiddenHits = 0;
let clean = 0;
const uiCounts: number[] = [];

for (const [summary, description, expectUi, must, mustNot] of CASES) {
  const a = analyzeStory({ key: 'H-1', summary, description });
  const got = a.patterns.map((p) => p.id);
  const has = (id: string) => got.includes(id);
  const missing = must.filter((id) => !has(id));
  const extra = mustNot.filter((id) => has(id));
  const okUi = a.uiImpact === expectUi;
  if (okUi) uiOk++;
  reqTotal += must.length;
  reqFound += must.length - missing.length;
  forbiddenHits += extra.length;
  if (a.uiImpact) uiCounts.push(a.criteria.length);
  const ok = okUi && !missing.length && !extra.length;
  if (ok) clean++;
  console.log(
    `${ok ? 'OK  ' : 'MISS'} ui=${a.uiImpact}${okUi ? '' : '(!)'} checks=${a.criteria.length} [${got.join(',')}]` +
      (missing.length ? ` missing:${missing.join(',')}` : '') +
      (extra.length ? ` over-trigger:${extra.join(',')}` : '') +
      ` :: ${summary}`,
  );
}

const avg = uiCounts.length ? (uiCounts.reduce((s, n) => s + n, 0) / uiCounts.length).toFixed(1) : '0';
console.log(`
Stories: ${CASES.length}
UI impact detected correctly: ${uiOk}/${CASES.length}
Required patterns found: ${reqFound}/${reqTotal}
Over-triggered patterns (listed as must-not-appear): ${forbiddenHits}
Stories fully as expected: ${clean}/${CASES.length}
Average checks per UI story: ${avg}`);
