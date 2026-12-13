// Locked-rules holdout, run 2.
//
// The detection rules were fixed after holdout run 1 (commit a7e7f31), so holdout 1
// is no longer unseen. These 45 new stories were written and committed BEFORE this
// script was ever run, with the rules left exactly as in a7e7f31. The results are
// published as-is in the next commit, whatever they are.
//
// Same method as scripts/holdout.ts: each case lists patterns that must appear and
// patterns that must NOT appear (over-triggering).
//
// Limitation: the stories were written by the same AI assistant that helped build
// the engine, so they are independent of the rules but not of the author.
//
// Run: npx tsx scripts/holdout2.ts
import { analyzeStory } from '../src/core/analyze';

// [summary, description, expectUi, patterns that must appear, patterns that must not appear]
type Case = [string, string, boolean, string[], string[]];

const CASES: Case[] = [
  // Back-end work that shares words with UI patterns
  ['Purge expired password reset tokens', 'Delete reset tokens older than 24 hours every night.', false, [], ['auth', 'timeout']],
  ['Move image thumbnails to a CDN', 'Serve product image thumbnails from CloudFront instead of the app server.', false, [], ['image']],
  ['Add retry to the payment provider client', 'Retry idempotent calls to the payment provider on 503 responses.', false, [], ['transaction']],
  ['Log search queries for analytics', 'Write each search query and its result count to the analytics pipeline.', false, [], ['results']],
  ['Speed up the report generation job', 'The monthly PDF report job takes 40 minutes; parallelise it per customer.', false, [], ['document', 'chart']],
  ['Rename the notifications table', 'Rename notification_events to notifications in the database and update the ORM models.', false, [], ['status', 'table']],
  ['Upgrade React to 19', 'Bump react and react-dom and fix the deprecated lifecycle warnings in tests.', false, [], []],
  ['Sinkronisasi stok dari gudang', 'Ambil data stok dari API gudang setiap 10 menit dan perbarui database.', false, [], []],
  ['Reduce p95 latency of the map tiles service', 'Cache rendered map tiles in Redis.', false, [], ['map']],
  ['Webhook signature verification', 'Verify the HMAC signature on incoming payment webhooks.', false, [], ['transaction']],

  // UI work
  ['Choose a seat on the flight', 'Show the cabin layout; travellers pick a free seat and see the price before continuing.', true, [], []],
  ['Add a "Remember me" checkbox to sign in', 'Keep users signed in for 30 days when it is ticked.', true, ['auth', 'toggle'], []],
  ['Split payment between two cards', 'At checkout, let customers pay part of the total with one card and the rest with another.', true, ['transaction'], []],
  ['Recurring transfer setup', 'Customers can set up a monthly transfer: pick the recipient, the amount and the start date.', true, ['transaction', 'datepicker'], []],
  ['Edit shipping address inline', 'On the order review step, customers change their address without leaving the page.', true, ['form'], []],
  ['Show estimated reading time on articles', 'Display "5 min read" under the article title.', true, [], ['timeout', 'datepicker']],
  ['Due date badge on tasks', 'Tasks show a red badge when the due date has passed.', true, [], ['datepicker']],
  ['Filter transactions by date range', 'Users choose a start and end date to filter the transactions list.', true, ['datepicker', 'results'], []],
  ['Video call: mute and camera buttons', 'Add buttons to mute the microphone and turn the camera off during a call.', true, ['button'], []],
  ['Podcast player', 'Embed an audio player with play, pause and a speed control on episode pages.', true, ['media'], []],
  ['Lightbox for product photos', 'Clicking a product photo opens it larger over the page; Esc closes it.', true, ['image'], []],
  ['Collapse the sidebar', 'Users can collapse the left sidebar to a narrow icon rail.', true, ['navigation'], []],
  ['Bottom navigation bar in the mobile app', 'Four tabs at the bottom: Home, Search, Orders, Profile.', true, ['navigation'], []],
  ['Countdown before the auction closes', 'Show the minutes and seconds left on each lot.', true, ['timeout'], []],
  ['Session about to expire dialog', 'Warn two minutes before the session ends and let the user stay signed in.', true, ['timeout', 'modal'], []],
  ['Rich text editor for comments', 'Users can format comments with bold, lists and links.', true, [], []],
  ['Mention teammates with @', 'Typing @ in a comment shows a list of matching teammates to choose from.', true, ['combobox'], []],
  ['Rating stars on reviews', 'Customers rate a product from 1 to 5 stars when writing a review.', true, ['form'], []],
  ['Error page for 404', 'A friendly not-found page with a search box and a link home.', true, ['page'], []],
  ['Empty state for the projects list', 'When there are no projects, show an illustration and a Create project button.', true, ['button'], []],
  ['High contrast theme', 'Offer a high contrast option in appearance settings.', true, ['visual'], []],
  ['Zoom support for the reader view', 'Text must reflow when users zoom to 200%.', true, ['responsive'], []],
  ['Shake to report a bug', 'In the mobile app, shaking the phone opens the bug report form.', true, ['device-motion'], []],
  ['Infinite scroll on the activity feed', 'Load older activity automatically as the user scrolls down.', true, [], []],
  ['Multi-select for bulk actions', 'Users tick several rows in the inbox and archive them together.', true, ['toggle'], []],
  ['Tampilkan peta lokasi toko', 'Tampilkan peta dengan penanda untuk setiap toko di halaman Kontak.', true, ['map'], []],
  ['Tombol unggah KTP', 'Pengguna mengunggah foto KTP saat verifikasi akun.', true, ['upload'], []],
  ['Notifikasi saat pesanan dikirim', 'Tampilkan notifikasi di aplikasi ketika status pesanan berubah menjadi Dikirim.', true, ['status'], []],
  ['Scenario: change language', 'Given I am on the settings page When I select Bahasa Indonesia Then the interface is shown in Indonesian', true, ['language'], []],
  ['Bug: focus lost after closing the filter panel', 'After closing the filter drawer, keyboard focus jumps to the top of the page.', true, ['results'], []],
  ['Admin chart of daily signups', 'A line chart of daily signups for the last 30 days on the admin overview.', true, ['chart'], []],
  ['Tooltip on disabled buttons', 'Explain why the Submit button is disabled when the user hovers or focuses it.', true, ['tooltip', 'button'], []],
  ['Cancel subscription flow', 'Customers can cancel their plan from Billing; show what they lose and ask them to confirm.', true, ['transaction'], []],

  // UI work that tempts over-triggering
  ['Sort products by date added', 'Add "Newest first" to the sort options on category pages.', true, ['results'], ['datepicker']],
  ['Display last login date', 'Show the date and time of the last sign-in on the security page.', true, [], ['datepicker']],
];

let uiOk = 0;
let reqTotal = 0;
let reqFound = 0;
let forbiddenHits = 0;
let clean = 0;
const uiCounts: number[] = [];

for (const [summary, description, expectUi, must, mustNot] of CASES) {
  const a = analyzeStory({ key: 'H-2', summary, description });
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
