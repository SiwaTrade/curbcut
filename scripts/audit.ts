// Detection audit: realistic stories CurbCut has never been tuned on.
// Run: npx tsx scripts/audit.ts
import { analyzeStory } from '../src/core/analyze';

// [summary, description, expectUi, patterns we expect to see (ids, any order; subset check)]
const CASES: [string, string, boolean, string[]][] = [
  ['Fix btn colour on login', 'The primary button on the login screen is the wrong shade of blue after the rebrand.', true, ['button']],
  ['Add Stripe payment element to checkout', 'Replace our card form with the Stripe Payment Element. Users enter card number, expiry and CVC.', true, ['form', 'transaction']],
  ['Bump lodash to 4.17.21', 'Security patch for CVE-2021-23337. No functional change.', false, []],
  ['Migrate cron jobs to Kubernetes CronJobs', 'Move the nightly billing export from the VM crontab to a k8s CronJob. Alert on failure.', false, []],
  ['Toast notification when settings are saved', 'Show a green toast in the top right for 5 seconds that says Settings saved.', true, []],
  ['Infinite scroll on the search results page', 'Load 20 more results when the user reaches the bottom of the list.', true, []],
  ['Sales dashboard: revenue by region chart', 'Add a stacked bar chart of revenue by region with a legend and hover tooltips.', true, ['chart']],
  ['Store locator map', 'Embed a map with pins for each store; clicking a pin opens a popup with opening hours.', true, []],
  ['As an admin I can drag cards between columns', 'Kanban board where cards can be dragged between To do, Doing and Done.', true, ['drag']],
  ['Error message when the email is invalid', 'When the email field fails validation, show "Enter a valid email" under the field in red.', true, ['form']],
  ['Add CAPTCHA to sign-up', 'Use a puzzle CAPTCHA to stop bot sign-ups on the registration form.', true, ['auth']],
  ['Onboarding video on the welcome screen', 'Autoplay a 30 second product video with captions when a new user lands on the welcome screen.', true, ['media']],
  ['Halaman checkout: pilih tanggal pengiriman', 'Sebagai pembeli saya ingin memilih tanggal pengiriman dari kalender di halaman checkout.', true, ['datepicker']],
  ['Tombol simpan di formulir profil', 'Tambahkan tombol Simpan dan validasi kolom nomor telepon di formulir profil pengguna.', true, ['form']],
  ['Perbaiki query lambat di laporan bulanan', 'Optimasi query SQL agar laporan bulanan selesai di bawah 2 detik. Tidak ada perubahan tampilan.', false, []],
  ['Given a logged in user When they open settings Then they see a dark mode toggle', 'Gherkin scenario for the theme switch.', true, []],
  ['Export invoices as PDF', 'Generate a downloadable PDF invoice from the order page.', true, []],
  ['Right-to-left support for Arabic', 'Mirror the layout and fix text alignment when the language is Arabic.', true, []],
  ['Rate limit the public API', 'Return 429 after 100 requests per minute per API key.', false, []],
  ['Tooltip on the info icon next to price', 'Hovering the info icon shows a tooltip explaining taxes.', true, ['tooltip']],
  ['Session timeout warning', 'Warn users 2 minutes before their session expires and let them extend it.', true, ['timeout']],
  ['Add alt text field to the image uploader', 'Editors can enter alt text when uploading an image in the CMS.', true, ['image']],
  ['Update copy on the pricing page', 'Change the headline and the plan descriptions; legal reviewed the wording.', true, []],
  ['Accordion for the FAQ section', 'Questions expand and collapse when clicked; only one open at a time.', true, []],
  ['Email template for password reset', 'New HTML email with a reset link that expires in 30 minutes.', true, []],
  ['Mobile: bottom navigation bar', 'Replace the hamburger menu with a bottom tab bar on iOS and Android.', true, ['navigation']],
  ['Logging: add trace IDs', 'Propagate trace IDs through all services for distributed tracing.', false, []],
  ['Carousel of customer testimonials', 'Rotate testimonials every 6 seconds on the homepage.', true, ['motion']],
  ['Search with autocomplete suggestions', 'As the user types, show up to 8 suggestions under the search box.', true, ['combobox']],
  ['Multi-step signup wizard', 'Split sign-up into three steps with a progress indicator and Back/Next buttons.', true, ['form']],
  ['Dark mode for the storefront', 'Add a dark theme that follows the OS setting.', true, ['visual']],
  ['Feature flag for the new header', 'Wrap the new header behind a LaunchDarkly flag; default off.', true, []],
  ['Data retention job', 'Delete audit logs older than 400 days every Sunday.', false, []],
  ['Table with sortable columns for orders', 'Users can sort by date, total and status; 50 rows per page with pagination.', true, ['table']],
  ['Chat widget for support', 'Add the Intercom chat bubble to all logged-in pages.', true, ['help']],
  ['Add CORS header to the API responses', 'Allow the partner domain in Access-Control-Allow-Origin for the public REST API.', false, []],
  ['Sticky footer with legal links', 'Add a footer with privacy and terms links that stays at the bottom of every page.', true, ['page']],
  ['Countdown timer on flash sale banner', 'Show hours, minutes and seconds left until the sale ends.', true, []],
];

let ok = 0;
for (const [summary, description, expectUi, expect] of CASES) {
  const a = analyzeStory({ key: 'T-1', summary, description });
  const got = a.patterns.map((p) => p.id);
  const missing = expect.filter((e) => !got.some((g) => g.includes(e)));
  const uiOk = a.uiImpact === expectUi;
  const pass = uiOk && missing.length === 0;
  if (pass) ok++;
  console.log(`${pass ? 'OK  ' : 'MISS'} ui=${a.uiImpact}${uiOk ? '' : '(!)'} n=${a.criteria.length} [${got.join(',')}]${missing.length ? ' missing:' + missing.join(',') : ''} :: ${summary}`);
}
console.log(`\n${ok}/${CASES.length} as expected`);
