import { Pattern, PatternCriterion } from './types';

// UI pattern library. Each pattern maps words that appear in a Jira story to the
// WCAG 2.2 success criteria that are most often at risk for that kind of UI, with
// acceptance criteria phrased for the pattern. Keywords include English and
// Bahasa Indonesia so mixed-language teams get the same guidance.

// Criteria that apply to any story that changes the user interface.
export const BASELINE: PatternCriterion[] = [
  { id: '2.1.1', ac: 'Every new or changed interactive element can be reached and operated with the keyboard alone (Tab, Shift+Tab, Enter or Space, arrow keys where expected).' },
  { id: '2.4.7', ac: 'Every focusable element shows a clearly visible focus indicator.' },
  { id: '4.1.2', ac: 'Custom controls expose an accessible name, role and current state to screen readers.' },
  { id: '1.4.3', ac: 'Text meets 4.5:1 contrast (3:1 for large text) in every state, including placeholder, hover and dark mode.' },
  { id: '1.4.10', ac: 'The changed UI works at 320px width (400% zoom) without horizontal scrolling or lost content.' },
];

export const PATTERNS: Pattern[] = [
  {
    id: 'modal',
    label: 'Modal or dialog',
    strong: ['modal', 'dialog', 'dialogue box', 'popup', 'pop-up', 'pop up', 'lightbox', 'drawer', 'overlay', 'side panel', 'bottom sheet', 'confirmation dialog', 'jendela popup', 'jendela pop-up'],
    criteria: [
      { id: '2.1.2', ac: 'While the dialog is open, Tab and Shift+Tab stay inside it, and Esc closes it.', test: 'Open the dialog with the keyboard, Tab past the last control (focus wraps inside), press Esc (dialog closes).' },
      { id: '2.4.3', ac: 'Opening the dialog moves focus into it; closing it returns focus to the control that opened it. Background content is inert while it is open.', test: 'Note which control opened the dialog; after closing, focus must be back on it.' },
      { id: '4.1.2', ac: 'The dialog uses role="dialog" (or a native <dialog>) with aria-modal and an accessible name taken from its title.' },
      { id: '2.5.8', ac: 'The close button is at least 24x24 CSS pixels and has an accessible name such as "Close".' },
    ],
  },
  {
    id: 'form',
    label: 'Form or input fields',
    strong: ['form', 'forms', 'input field', 'text field', 'textbox', 'text box', 'textarea', 'sign up', 'signup', 'sign-up', 'registration form', 'profile settings', 'contact form', 'survey', 'questionnaire', 'formulir', 'isian', 'kolom input'],
    weak: ['field', 'fields', 'input', 'inputs', 'address', 'register', 'registration', 'enter a', 'enter an', 'enter the', 'enter their', 'enter your', 'types a', 'type in', 'fill in', 'fill out', 'alamat', 'pendaftaran'],
    criteria: [
      { id: '3.3.2', ac: 'Every field has a persistent visible label (not placeholder-only); required fields and expected formats are stated in text.' },
      { id: '1.3.1', ac: 'Labels are programmatically associated with their inputs, and related controls are grouped (fieldset and legend, or role="group" with a name).' },
      { id: '1.3.5', ac: 'Fields about the user (name, email, phone, address, payment) use the correct autocomplete tokens so autofill works.' },
      { id: '2.5.3', ac: 'The accessible name of each field and button contains its visible label text.' },
      { id: '3.3.1', ac: 'Validation errors are described in text next to the field and announced to screen readers; they are not shown by color alone.' },
      { id: '3.3.3', ac: 'Each error message says how to fix the problem (for example "Enter a date after today").' },
    ],
  },
  {
    id: 'validation',
    label: 'Validation and error messages',
    strong: ['validation', 'inline error', 'error message', 'error messages', 'error state', 'invalid input', 'required field', 'required fields', 'pesan error', 'pesan kesalahan', 'validasi'],
    criteria: [
      { id: '3.3.1', ac: 'The field in error is identified and the error is described in text, linked to the field with aria-describedby.' },
      { id: '3.3.3', ac: 'Error messages suggest a correction whenever one is known.' },
      { id: '1.4.1', ac: 'Error and required states are not indicated by color alone (use text and an icon).' },
      { id: '4.1.3', ac: 'An error summary or inline errors that appear without a page reload are announced to screen readers.' },
    ],
  },
  {
    id: 'transaction',
    label: 'Payment, order or legal commitment',
    strong: ['checkout flow', 'checkout form', 'payment form', 'payment details form', 'payment screen', 'payment method selector', 'place order', 'place an order', 'confirm order', 'order confirmation step', 'booking form', 'booking flow', 'delete account', 'close account', 'terms and conditions', 'accept terms', 'e-signature', 'transfer money', 'send money', 'money transfer', 'fund transfer', 'top up', 'top-up', 'enter an amount', 'enter the amount', 'beli sekarang', 'halaman pembayaran'],
    weak: ['payment', 'payments', 'payment page', 'checkout', 'checkout page', 'order summary', 'purchase', 'order', 'orders', 'billing', 'invoice', 'refund', 'cart', 'booking', 'reservation', 'subscription', 'bank transfer', 'pembayaran', 'pemesanan', 'keranjang', 'transaksi'],
    criteria: [
      { id: '3.3.4', ac: 'Before the final submission, users can review and correct what they entered, confirm it explicitly, or undo it afterwards.' },
      { id: '3.3.1', ac: 'Payment and order errors (declined card, invalid code) are described in text and tied to the relevant field.' },
      { id: '1.3.5', ac: 'Payment and address fields use autocomplete tokens (cc-name, cc-number, cc-exp, postal-code, street-address).' },
      { id: '2.2.1', ac: 'If the checkout or a reservation has a time limit, users are warned and can extend it.' },
    ],
  },
  {
    id: 'button',
    label: 'Buttons and icon controls',
    strong: ['icon button', 'icon-only', 'icon only button', 'call to action', 'cta', 'floating action button', 'hamburger', 'kebab menu', 'three-dot menu', 'tombol'],
    weak: ['button', 'buttons', 'icon', 'icons', 'ikon'],
    criteria: [
      { id: '1.1.1', ac: 'Icon-only buttons have an accessible name that describes the action (for example "Close", "Add to cart").' },
      { id: '2.5.8', ac: 'Click and touch targets are at least 24x24 CSS pixels, or spaced so they do not overlap a 24px target area.' },
      { id: '2.5.3', ac: 'Buttons with visible text have an accessible name that includes that text.' },
      { id: '1.4.11', ac: 'Button boundaries and meaningful icons have at least 3:1 contrast against adjacent colors.' },
    ],
  },
  {
    id: 'image',
    label: 'Images and illustrations',
    strong: ['illustration', 'illustrations', 'photo gallery', 'image gallery', 'thumbnail', 'thumbnails', 'hero image', 'banner image', 'product image', 'product photo', 'avatar', 'infographic', 'alt text', 'gambar', 'foto produk'],
    weak: ['image', 'images', 'photo', 'photos', 'picture', 'pictures', 'logo', 'svg', 'banner', 'foto'],
    criteria: [
      { id: '1.1.1', ac: 'Informative images have alt text that conveys the same information; decorative images use empty alt (alt="") or aria-hidden.' },
      { id: '1.4.5', ac: 'Text is rendered as real text, not baked into images (logos excepted).' },
      { id: '1.4.11', ac: 'Icons and graphics needed to understand the content have at least 3:1 contrast.' },
    ],
  },
  {
    id: 'media',
    label: 'Video or audio',
    strong: ['video player', 'embedded video', 'product video', 'tutorial video', 'promo video', 'video content', 'video with sound', 'podcast', 'webinar', 'media player', 'audio player', 'trailer', 'voice message', 'voice note', 'screencast', 'video tutorial'],
    weak: ['video', 'videos', 'audio', 'recording', 'sound', 'music', 'suara', 'rekaman'],
    criteria: [
      { id: '1.2.2', ac: 'Prerecorded video with sound has accurate, synchronized captions.' },
      { id: '1.2.5', ac: 'Important visual-only information in the video is available through audio description or a described version.' },
      { id: '1.2.1', ac: 'Audio-only content (podcasts, voice messages) has a transcript.' },
      { id: '1.4.2', ac: 'Media does not autoplay with sound, or there is an immediate control to pause or mute it.' },
      { id: '2.1.1', ac: 'All player controls (play, pause, volume, captions, full screen) work with the keyboard.' },
      { id: '4.1.2', ac: 'Player controls have accessible names and expose their state (for example "Pause", "Mute, pressed").' },
    ],
  },
  {
    id: 'live',
    label: 'Live stream',
    strong: ['live stream', 'livestream', 'live video', 'live broadcast', 'live event', 'live session', 'live captions', 'live webinar', 'siaran langsung'],
    criteria: [
      { id: '1.2.4', ac: 'Live video with audio provides real-time captions.' },
    ],
  },
  {
    id: 'motion',
    label: 'Carousel or animation',
    strong: ['carousel', 'slideshow', 'slide show', 'auto-rotate', 'auto rotate', 'autoplay', 'auto-play', 'rotating banner', 'ticker', 'marquee', 'animation', 'animated', 'parallax', 'lottie', 'gif', 'auto-advance', 'animasi', 'slider banner'],
    criteria: [
      { id: '2.2.2', ac: 'Auto-advancing or animated content that lasts more than five seconds has a visible pause or stop control, and respects prefers-reduced-motion.' },
      { id: '2.3.1', ac: 'Nothing flashes more than three times per second.' },
      { id: '2.1.1', ac: 'Previous, next, pause and slide-picker controls work with the keyboard.' },
      { id: '4.1.2', ac: 'Slide controls have names such as "Go to slide 2 of 5", and the current slide is exposed.' },
      { id: '2.5.1', ac: 'Swipe gestures have button alternatives.' },
    ],
  },
  {
    id: 'table',
    label: 'Data table or grid',
    strong: ['data table', 'data grid', 'datagrid', 'spreadsheet view', 'comparison table', 'pricing table', 'sortable table', 'sortable column', 'table view', 'tabel data'],
    weak: ['table', 'tables', 'grid', 'columns', 'tabel'],
    criteria: [
      { id: '1.3.1', ac: 'Data tables use real header cells (th with scope) and a caption or accessible name; layout is not faked with generic divs.' },
      { id: '4.1.2', ac: 'Sortable column headers are buttons that expose the current sort (aria-sort).' },
      { id: '1.3.2', ac: 'Reading order of cells and controls inside rows is logical.' },
      { id: '1.4.10', ac: 'Wide tables may scroll horizontally on their own, but the rest of the page still reflows at 320px.' },
    ],
  },
  {
    id: 'chart',
    label: 'Chart or data visualization',
    strong: ['bar chart', 'line chart', 'pie chart', 'donut chart', 'area chart', 'chart component', 'data visualization', 'data visualisation', 'data viz', 'heatmap', 'sparkline', 'kpi tile', 'grafik', 'diagram batang'],
    weak: ['chart', 'charts', 'graph', 'graphs', 'plot', 'visualization', 'visualisation', 'dashboard', 'analytics', 'report', 'reports', 'metrics'],
    criteria: [
      { id: '1.1.1', ac: 'Each chart has a text alternative: a short summary of the takeaway plus access to the underlying data (for example a table).' },
      { id: '1.4.1', ac: 'Series and categories are distinguishable without color (direct labels, patterns or marker shapes).' },
      { id: '1.4.11', ac: 'Lines, bars and markers have at least 3:1 contrast against the background and each other where needed.' },
      { id: '1.3.1', ac: 'The data table alternative uses proper header cells.' },
    ],
  },
  {
    id: 'navigation',
    label: 'Navigation or menu',
    strong: ['navigation', 'navbar', 'nav bar', 'menu', 'mega menu', 'main menu', 'sidebar', 'side bar', 'breadcrumb', 'breadcrumbs', 'header navigation', 'footer links', 'tab bar', 'site map', 'navigasi'],
    weak: ['header', 'footer'],
    criteria: [
      { id: '2.4.1', ac: 'A "Skip to main content" link and/or landmarks (header, nav, main) let keyboard and screen reader users bypass the navigation.' },
      { id: '3.2.3', ac: 'The navigation appears in the same relative order on every page where it is repeated.' },
      { id: '2.1.1', ac: 'Menus open, close (Esc) and can be traversed with the keyboard.' },
      { id: '4.1.2', ac: 'Menu buttons expose expanded or collapsed state (aria-expanded), and the current page is indicated (aria-current).' },
      { id: '2.4.5', ac: 'Pages remain reachable in more than one way (for example navigation plus search).' },
      { id: '2.4.11', ac: 'A sticky header never completely covers the element that has keyboard focus (for example use scroll-padding).' },
    ],
  },
  {
    id: 'page',
    label: 'New page or screen',
    strong: ['new page', 'new screen', 'new view', 'onboarding screen', 'empty state', 'halaman baru', 'layar baru'],
    weak: ['page', 'pages', 'screen', 'screens', 'view', 'route', 'header', 'footer', 'sidebar', 'layout', 'landing page', 'home page', 'homepage', 'settings page', 'profile page', 'halaman', 'halaman utama', 'layar'],
    criteria: [
      { id: '2.4.2', ac: 'The page or view has a unique, descriptive title, updated on single-page-app route changes.' },
      { id: '1.3.1', ac: 'The page has one h1, a logical heading hierarchy, and landmark regions.' },
      { id: '2.4.6', ac: 'Headings and labels describe the content they introduce.' },
      { id: '2.4.3', ac: 'After navigation, focus starts at a sensible place (for example the main heading), not the end of the previous page.' },
      { id: '3.1.1', ac: 'The page declares its language with the lang attribute.' },
      { id: '1.4.4', ac: 'Text can be zoomed to 200% without loss of content or function.' },
      { id: '1.4.12', ac: 'Increased text spacing does not clip or overlap text.' },
    ],
  },
  {
    id: 'disclosure',
    label: 'Tabs or accordion',
    strong: ['tabs', 'tab panel', 'tabbed', 'accordion', 'accordions', 'collapsible', 'expand and collapse', 'expand/collapse', 'disclosure', 'show more', 'read more toggle', 'faq section', 'akordeon'],
    criteria: [
      { id: '4.1.2', ac: 'Tabs use tablist, tab and tabpanel roles with aria-selected; accordion headers are buttons with aria-expanded.' },
      { id: '2.1.1', ac: 'Arrow keys move between tabs; Enter or Space toggles accordion sections.' },
      { id: '2.4.3', ac: 'Focus order follows the visual order after a section expands.' },
    ],
  },
  {
    id: 'datepicker',
    label: 'Date or time picker',
    strong: ['date picker', 'datepicker', 'date-picker', 'date selector', 'date range picker', 'time picker', 'timepicker', 'time slot picker', 'booking calendar', 'calendar widget', 'calendar view', 'pick a date', 'choose a date', 'select a date', 'pick a time', 'choose a time', 'appointment slot', 'pilih tanggal', 'pemilih tanggal'],
    weak: ['calendar', 'date range', 'time slot', 'slot', 'slots', 'appointment', 'appointments', 'kalender'],
    criteria: [
      { id: '2.1.1', ac: 'Users can type the date directly into the field, and the calendar grid supports arrow-key navigation, Enter to select and Esc to close.' },
      { id: '4.1.2', ac: 'The calendar exposes the month, the selected date and unavailable dates to screen readers.' },
      { id: '3.3.2', ac: 'The expected date format is shown in the label or hint text.' },
      { id: '1.4.1', ac: 'Selected, today and unavailable dates are not indicated by color alone.' },
      { id: '2.5.8', ac: 'Day cells and month navigation buttons are at least 24x24 CSS pixels.' },
      { id: '1.3.1', ac: 'The calendar uses grid or table semantics with weekday headers.' },
    ],
  },
  {
    id: 'combobox',
    label: 'Dropdown, combobox or autocomplete',
    strong: ['dropdown', 'drop-down', 'drop down', 'combobox', 'combo box', 'autocomplete', 'auto-complete', 'autosuggest', 'typeahead', 'type-ahead', 'search suggestions', 'multi-select', 'multiselect', 'select box', 'country picker', 'user picker', 'tag input', 'pilihan dropdown'],
    weak: ['select', 'options', 'picker'],
    criteria: [
      { id: '4.1.2', ac: 'The combobox exposes its expanded state and the active option (aria-expanded, aria-activedescendant or roving focus).' },
      { id: '2.1.1', ac: 'Options can be navigated with arrow keys and chosen with Enter; Esc closes the list.' },
      { id: '4.1.3', ac: 'The number of suggestions is announced (for example "5 results available").' },
      { id: '3.2.2', ac: 'Choosing an option does not navigate or submit automatically without warning.' },
    ],
  },
  {
    id: 'tooltip',
    label: 'Tooltip or hover content',
    strong: ['tooltip', 'tooltips', 'hover card', 'hovercard', 'popover', 'on hover', 'mouseover', 'mouse over', 'flyout', 'info icon', 'keterangan hover'],
    weak: ['hover'],
    criteria: [
      { id: '1.4.13', ac: 'Hover or focus content can be dismissed with Esc, can be hovered without disappearing, and stays until dismissed.' },
      { id: '2.1.1', ac: 'The same content appears on keyboard focus, not only on mouse hover.' },
      { id: '4.1.2', ac: 'Tooltip text is associated with its trigger (aria-describedby).' },
    ],
  },
  {
    id: 'status',
    label: 'Notifications and status messages',
    strong: ['toast', 'toast message', 'snackbar', 'in-app notification', 'notification banner', 'notification center', 'notification bell', 'status message', 'success message', 'inline message', 'loading indicator', 'loading spinner', 'spinner', 'progress bar', 'unread count', 'badge count', 'pesan sukses'],
    weak: ['notification', 'notifications', 'alert', 'alerts', 'banner', 'loading', 'progress', 'saved', 'live update', 'real-time update', 'realtime update', 'notifikasi'],
    criteria: [
      { id: '4.1.3', ac: 'Status updates (saved, error, loading finished, result counts) are announced via role="status" or role="alert" without moving focus.' },
      { id: '2.2.1', ac: 'Auto-dismissing messages stay long enough to read, pause on hover or focus, or can be reopened.' },
      { id: '1.4.1', ac: 'Success, warning and error states are not conveyed by color alone.' },
    ],
  },
  {
    id: 'auth',
    label: 'Login and authentication',
    strong: ['login page', 'login form', 'login screen', 'log in page', 'sign in page', 'sign-in page', 'sign-in form', 'sign in form', 'sign in screen', 'password field', 'one-time code', 'one time code', 'verification code', 'captcha', 'recaptcha', 'magic link', 'passkey', 'reset password', 'forgot password', 'password reset', 'two-factor', 'two factor', 'masuk akun', 'halaman login', 'kode verifikasi', 'kode otp'],
    weak: ['login', 'log in', 'log-in', 'sign in', 'sign-in', 'signin', 'password', 'passcode', 'otp', 'one-time password', '2fa', 'mfa', 'sso', 'single sign-on', 'kata sandi'],
    criteria: [
      { id: '3.3.8', ac: 'Signing in never requires memorizing or transcribing: password and one-time-code fields allow paste and password managers, and any CAPTCHA has a non-puzzle alternative.' },
      { id: '1.3.5', ac: 'Fields use autocomplete="username", "current-password", "new-password" or "one-time-code".' },
      { id: '3.3.1', ac: 'Sign-in errors are described in text and announced to screen readers.' },
      { id: '2.2.1', ac: 'One-time-code and session timers can be extended or give enough time, with a warning before expiry.' },
      { id: '1.1.1', ac: 'Any CAPTCHA identifies its purpose in text and offers an alternative for non-visual users.' },
    ],
  },
  {
    id: 'timeout',
    label: 'Time limit or session timeout',
    strong: ['session timeout warning', 'timeout warning', 'session expiry', 'session expires', 'session expired', 'time limit', 'countdown', 'auto logout', 'auto-logout', 'automatic logout', 'logged out after', 'auto log out', 'log the user out', 'logs the user out', 'log users out', 'hold expires', 'waktu habis', 'batas waktu', 'hitung mundur'],
    weak: ['timeout', 'time-out', 'time out', 'session timeout', 'timer', 'expire', 'expires', 'expiry', 'inactivity', 'idle'],
    criteria: [
      { id: '2.2.1', ac: 'Users are warned before a time limit expires (at least 20 seconds ahead) and can extend it with a simple action, unless the limit is essential.' },
      { id: '4.1.3', ac: 'The timeout warning is announced to screen readers.' },
      { id: '2.1.1', ac: 'The "extend session" control is reachable and operable with the keyboard.' },
    ],
  },
  {
    id: 'drag',
    label: 'Drag and drop or gestures',
    strong: ['drag and drop', 'drag-and-drop', 'drag & drop', 'drag to reorder', 'reorder', 're-order', 'sortable list', 'drag handle', 'swipe', 'swipe to delete', 'pinch', 'pinch to zoom', 'range slider', 'slider control', 'resize handle', 'kanban', 'signature pad', 'seret', 'geser'],
    weak: ['drag', 'dragging', 'slider', 'gesture', 'gestures'],
    criteria: [
      { id: '2.5.7', ac: 'Every drag interaction has a single-pointer alternative, such as "Move up" and "Move down" buttons or a move menu.' },
      { id: '2.1.1', ac: 'Items can be moved or reordered with the keyboard.' },
      { id: '2.5.1', ac: 'Multi-finger or path-based gestures (pinch, swipe) have single-tap alternatives.' },
      { id: '4.1.3', ac: 'The result of a move is announced (for example "Moved to position 2 of 5").' },
      { id: '2.5.2', ac: 'Drops and activations complete on pointer release and can be cancelled (for example by Esc or dropping back).' },
    ],
  },
  {
    id: 'visual',
    label: 'Visual design, color or theme',
    strong: ['color', 'colour', 'colors', 'colours', 'theme', 'dark mode', 'light mode', 'palette', 'brand colors', 'brand colours', 'redesign', 're-design', 'restyle', 'visual refresh', 'style guide', 'typography', 'font size', 'contrast', 'warna', 'tema', 'mode gelap', 'desain ulang'],
    weak: ['style', 'styling', 'font', 'fonts', 'design', 'desain'],
    criteria: [
      { id: '1.4.3', ac: 'All text meets 4.5:1 contrast (3:1 for large text) in every theme.' },
      { id: '1.4.11', ac: 'Control borders, focus indicators and meaningful icons meet 3:1 contrast in every theme.' },
      { id: '1.4.1', ac: 'No information depends on color alone.' },
      { id: '1.4.4', ac: 'Text resizes to 200% without loss of content.' },
      { id: '1.4.12', ac: 'Increased line, paragraph, letter and word spacing does not clip text.' },
    ],
  },
  {
    id: 'responsive',
    label: 'Responsive or mobile layout',
    strong: ['responsive', 'mobile layout', 'mobile view', 'mobile web', 'small screen', 'breakpoint', 'breakpoints', 'portrait', 'landscape', 'orientation', 'tablet layout', 'on phones', 'on small screens', 'stack vertically', 'tampilan mobile', 'tampilan seluler'],
    weak: ['mobile', 'tablet', 'zoom', 'viewport', 'phone', 'phones', 'smartphone', 'seluler'],
    criteria: [
      { id: '1.4.10', ac: 'Content reflows at 320px width without two-direction scrolling.' },
      { id: '1.3.4', ac: 'The feature works in both portrait and landscape orientation.' },
      { id: '2.5.8', ac: 'Touch targets are at least 24x24 CSS pixels or adequately spaced.' },
      { id: '1.4.4', ac: 'Text can be enlarged to 200% without breaking the layout.' },
    ],
  },
  {
    id: 'device-motion',
    label: 'Device motion',
    strong: ['shake to', 'shake the phone', 'shake gesture', 'tilt to', 'device motion', 'accelerometer', 'gyroscope', 'goyangkan'],
    criteria: [
      { id: '2.5.4', ac: 'Anything triggered by shaking or tilting can also be done with an on-screen control, and motion activation can be turned off.' },
    ],
  },
  {
    id: 'shortcuts',
    label: 'Keyboard shortcuts',
    strong: ['keyboard shortcut', 'keyboard shortcuts', 'hotkey', 'hotkeys', 'shortcut key', 'shortcut keys', 'accesskey', 'pintasan keyboard'],
    weak: ['shortcut', 'shortcuts'],
    criteria: [
      { id: '2.1.4', ac: 'Single-character shortcuts can be turned off or remapped, or only work while the related component has focus.' },
      { id: '4.1.2', ac: 'Shortcuts are documented and exposed (for example aria-keyshortcuts) where appropriate.' },
    ],
  },
  {
    id: 'content',
    label: 'Links and written content',
    strong: ['link text', 'read more link', 'click here', 'help article', 'help text', 'instructions', 'microcopy', 'ux copy', 'copywriting', 'blog post', 'article page', 'documentation page', 'tautan'],
    weak: ['link', 'links', 'copy', 'content', 'text', 'konten', 'teks'],
    criteria: [
      { id: '2.4.4', ac: 'Link text describes its destination (avoid bare "click here" or "read more" without context).' },
      { id: '1.3.3', ac: 'Instructions do not rely only on shape, color, position or sound.' },
      { id: '2.4.6', ac: 'Headings describe the content below them.' },
    ],
  },
  {
    id: 'language',
    label: 'Language or localization',
    strong: ['language switcher', 'language selector', 'multilingual', 'multi-language', 'localization', 'localisation', 'translation', 'translations', 'i18n', 'l10n', 'right-to-left', 'rtl', 'bilingual', 'pilihan bahasa', 'terjemahan', 'dua bahasa'],
    criteria: [
      { id: '3.1.1', ac: 'Each page declares its language with the lang attribute, matching the selected locale.' },
      { id: '3.1.2', ac: 'Text in another language (including language names in the switcher) is marked with its own lang attribute.' },
      { id: '1.3.2', ac: 'Reading order stays correct in right-to-left layouts.' },
    ],
  },
  {
    id: 'help',
    label: 'Help, chat or support widget',
    strong: ['help center', 'help centre', 'contact us', 'customer service', 'chat widget', 'live chat', 'chatbot', 'chat bot', 'support widget', 'customer support', 'faq link', 'pusat bantuan', 'hubungi kami', 'layanan pelanggan'],
    weak: ['help', 'support', 'chat', 'bantuan'],
    criteria: [
      { id: '3.2.6', ac: 'Help options (contact, chat, FAQ link) appear in the same relative place on every page where they are offered.' },
      { id: '2.4.11', ac: 'A floating chat or help button never completely covers the element that has keyboard focus.' },
      { id: '4.1.3', ac: 'New chat messages and typing indicators are announced to screen readers without stealing focus.' },
      { id: '2.1.1', ac: 'The widget can be opened, used and closed with the keyboard.' },
    ],
  },
  {
    id: 'sticky',
    label: 'Sticky or overlay elements',
    strong: ['sticky header', 'sticky footer', 'sticky bar', 'fixed header', 'fixed footer', 'cookie banner', 'cookie consent', 'consent banner', 'cookie popup', 'floating button', 'back to top', 'announcement bar', 'promo bar'],
    weak: ['sticky', 'cookie', 'cookies'],
    criteria: [
      { id: '2.4.11', ac: 'Sticky or floating elements never completely cover the element that has keyboard focus.' },
      { id: '2.4.3', ac: 'A consent banner receives focus in a sensible order and does not trap or skip content.' },
      { id: '2.1.1', ac: 'Banner buttons (accept, reject, settings, close) are keyboard operable.' },
    ],
  },
  {
    id: 'multistep',
    label: 'Multi-step flow',
    strong: ['wizard', 'multi-step', 'multistep', 'multi step', 'stepper', 'step 1', 'step one', 'onboarding flow', 'checkout steps', 'application form', 'funnel', 'langkah 1', 'beberapa langkah'],
    weak: ['steps', 'onboarding', 'langkah'],
    criteria: [
      { id: '3.3.7', ac: 'Information entered in an earlier step (for example the shipping address) is pre-filled or selectable instead of being asked again.' },
      { id: '2.4.6', ac: 'Each step has a heading that says where the user is (for example "Step 2 of 4: Delivery").' },
      { id: '2.4.2', ac: 'The page title updates for each step.' },
      { id: '2.4.3', ac: 'When a step loads, focus moves to its heading.' },
    ],
  },
  {
    id: 'results',
    label: 'Search, filters or results list',
    strong: ['search results', 'search bar', 'search box', 'search page', 'search field', 'faceted search', 'filter panel', 'filter chips', 'sort dropdown', 'pagination controls', 'infinite scroll', 'load more button', 'load more', 'hasil pencarian', 'kolom pencarian'],
    weak: ['search', 'filter', 'filters', 'sort', 'sort by', 'results', 'pagination', 'lazy load', 'lazy-load', 'pencarian', 'cari'],
    criteria: [
      { id: '4.1.3', ac: 'Result counts and "no results" messages are announced without moving focus (for example "24 results").' },
      { id: '2.4.3', ac: 'After "Load more" or a page change, focus moves to the first new result rather than the top of the page.' },
      { id: '3.2.2', ac: 'Changing a filter or sort does not move focus or reload the page unexpectedly.' },
      { id: '2.1.1', ac: 'Infinite scroll does not make the footer unreachable by keyboard; provide a "Load more" button.' },
    ],
  },
  {
    id: 'upload',
    label: 'File upload',
    strong: ['file upload', 'upload file', 'upload a file', 'upload files', 'drop zone', 'dropzone', 'drag files', 'attachment upload', 'image upload', 'photo upload', 'avatar upload', 'import file', 'unggah file', 'unggah dokumen'],
    weak: ['upload', 'uploads', 'attachment', 'attachments', 'unggah', 'lampiran'],
    criteria: [
      { id: '2.1.1', ac: 'Files can be chosen with a keyboard-operable "Choose file" button, not only by dragging.' },
      { id: '2.5.7', ac: 'The drop zone has a non-drag alternative.' },
      { id: '4.1.3', ac: 'Upload progress and completion are announced.' },
      { id: '3.3.1', ac: 'Rejected files (type, size) produce a text error that names the file and the reason.' },
    ],
  },
  {
    id: 'map',
    label: 'Map or location picker',
    strong: ['map view', 'interactive map', 'store locator', 'location picker', 'pin on map', 'map pin', 'geolocation', 'google maps', 'peta'],
    weak: ['map', 'maps', 'location', 'lokasi'],
    criteria: [
      { id: '1.1.1', ac: 'Information on the map is also available as text (for example a list of locations with addresses).' },
      { id: '2.1.1', ac: 'The map can be panned and zoomed with the keyboard, or the text list provides the same functionality.' },
      { id: '2.5.1', ac: 'Pinch and drag map gestures have single-tap alternatives such as zoom buttons.' },
    ],
  },
  {
    id: 'document',
    label: 'PDF or downloadable document',
    strong: ['pdf', 'download report', 'export to pdf', 'export pdf', 'e-book', 'ebook', 'downloadable document', 'unduh dokumen', 'dokumen pdf'],
    weak: ['download', 'export', 'unduh'],
    criteria: [
      { id: '1.3.1', ac: 'Generated PDFs are tagged with headings, lists and table structure.' },
      { id: '1.1.1', ac: 'Images in generated documents have alternative text.' },
      { id: '2.4.4', ac: 'Download links state the file type and size (for example "Invoice (PDF, 120 KB)").' },
    ],
  },
  {
    id: 'toggle',
    label: 'Toggles, checkboxes and radios',
    strong: ['toggle switch', 'toggle button', 'checkbox', 'checkboxes', 'check box', 'radio button', 'radio buttons', 'opt-in checkbox', 'centang', 'sakelar'],
    weak: ['toggle', 'toggles', 'switch', 'opt-in', 'opt in', 'preferences'],
    criteria: [
      { id: '4.1.2', ac: 'Toggles expose their state (role="switch" with aria-checked, or native checkbox and radio inputs).' },
      { id: '1.4.11', ac: 'Checked, unchecked and focus states have at least 3:1 contrast.' },
      { id: '1.4.1', ac: 'On and off states are not shown by color alone.' },
      { id: '3.3.2', ac: 'Each toggle or checkbox has a visible label; radio groups have a group label.' },
      { id: '2.5.8', ac: 'Each control and its label form a target of at least 24x24 CSS pixels.' },
    ],
  },
];

export const PATTERNS_BY_ID: Record<string, Pattern> = Object.fromEntries(PATTERNS.map((p) => [p.id, p]));

// Words that mean "this changes something a person sees or uses".
export const UI_CUES: string[] = [
  'ui', 'ux', 'user interface', 'frontend', 'front-end', 'front end', 'layout', 'component', 'components', 'widget',
  'web app', 'website', 'web page', 'webpage', 'mobile app', 'app screen', 'click', 'tap', 'display', 'displays',
  'shown', 'show', 'shows', 'visible', 'render', 'renders', 'choose', 'chooses', 'select', 'selects', 'swipe', 'swipes', 'enter', 'enters', 'user can', 'users can', 'customer can', 'customers can',
  'as a user', 'as a customer', 'as a shopper', 'as an admin', 'tampilan', 'antarmuka', 'pengguna dapat', 'sebagai pengguna',
];

// Words that suggest back-end only work.
export const BACKEND_CUES: string[] = [
  'api', 'endpoint', 'endpoints', 'database', 'db', 'migration', 'schema', 'cron', 'job', 'queue', 'worker', 'backend',
  'back-end', 'back end', 'server', 'service', 'services', 'infrastructure', 'infra', 'terraform', 'kubernetes', 'k8s',
  'helm', 'docker', 'container', 'lambda', 'pipeline', 'ci', 'deploy', 'deployment', 'logging', 'monitoring', 'refactor',
  'cache', 'caching', 'dependency', 'dependencies', 'library upgrade', 'security patch', 'microservice', 'webhook', 'etl',
  'sql', 'index', 'replica', 'kafka', 'grpc', 'graphql resolver', 'request timeout', 'rate limit', 'latency', 'throughput',
  'retry', 'retries', 'backfill', 'batch', 'sdk', 'cli', 'config', 'configuration', 'environment variable', 'feature flag',
  'feature toggle',
];

// Explicit statements that the work has no UI impact.
export const NO_UI_PHRASES: RegExp[] = [
  /\bno (?:ui|user[- ]facing|visual|front[- ]?end) (?:changes?|impact)\b/i,
  /\bbackend[- ]only\b/i,
  /\bapi[- ]only\b/i,
  /\bwithout (?:any )?ui\b/i,
  /\btidak ada perubahan (?:ui|tampilan)\b/i,
];
