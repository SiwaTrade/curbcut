import { Result } from './types';

// Sample work items that "Load sample stories" creates, so anyone (including
// hackathon judges) can see CurbCut working in a minute. They describe a
// realistic checkout release and include a mix of verified, failing and
// untested checks plus one back-end story that CurbCut should ignore.

export const SAMPLE_LABEL = 'curbcut-demo';

export interface SampleStory {
  summary: string;
  description: string[];
  results: Record<string, { r: Result; m?: string; n?: string }>;
}

export const SAMPLE_STORIES: SampleStory[] = [
  {
    summary: 'Delivery date picker on the checkout page',
    description: [
      'As a shopper I want to choose a delivery date from a date picker on the checkout page, so my order arrives when I am home.',
      'Unavailable dates are greyed out. The selected date appears in the order summary.',
    ],
    results: {
      '2.1.1': { r: 'fail', m: 'keyboard', n: 'Calendar grid ignores arrow keys and the field does not accept typed dates' },
      '3.3.2': { r: 'pass', m: 'design review' },
      '4.1.2': { r: 'pass', m: 'NVDA + Chrome' },
      '1.4.1': { r: 'fail', m: 'grayscale check', n: 'Unavailable dates are shown only by grey color' },
    },
  },
  {
    summary: 'Promo code dialog on the cart page',
    description: [
      'Add a "Have a promo code?" link on the cart page that opens a modal dialog with a text field and an Apply button.',
      'Show an inline error message for invalid codes and a success toast when the code is applied.',
    ],
    results: {
      '1.3.1': { r: 'pass', m: 'axe DevTools' },
      '1.3.5': { r: 'na', m: 'review', n: 'Promo code is not personal data' },
      '1.4.1': { r: 'pass', m: 'grayscale check' },
      '1.4.3': { r: 'pass', m: 'axe DevTools' },
      '1.4.10': { r: 'pass', m: '320px viewport' },
      '2.1.1': { r: 'pass', m: 'keyboard' },
      '2.1.2': { r: 'pass', m: 'keyboard' },
      '2.2.1': { r: 'pass', m: 'review', n: 'Toast pauses on hover and focus' },
      '2.4.3': { r: 'pass', m: 'keyboard' },
      '2.4.7': { r: 'pass', m: 'keyboard' },
      '2.5.3': { r: 'pass', m: 'accessibility tree' },
      '2.5.8': { r: 'pass', m: 'measured 32x32px' },
      '3.3.1': { r: 'pass', m: 'NVDA + Chrome' },
      '3.3.2': { r: 'pass', m: 'design review' },
      '3.3.3': { r: 'pass', m: 'copy review' },
      '4.1.2': { r: 'pass', m: 'NVDA + Chrome' },
      '4.1.3': { r: 'pass', m: 'VoiceOver + Safari' },
    },
  },
  {
    summary: 'Auto-rotating hero carousel on the homepage',
    description: [
      'Replace the static hero banner with an auto-rotating carousel of four promotional slides that advance every 6 seconds.',
      'Shoppers can swipe between slides on mobile.',
    ],
    results: {
      '2.2.2': { r: 'fail', m: 'manual review', n: 'No pause control and the animation ignores reduced motion' },
      '2.1.1': { r: 'pass', m: 'keyboard' },
      '2.3.1': { r: 'pass', m: 'PEAT analysis' },
    },
  },
  {
    summary: 'Product video with sound on the product page',
    description: [
      'Embed a 45-second product video with sound on the product page. The video autoplays when the page loads.',
    ],
    results: {
      '1.2.2': { r: 'pass', m: 'caption review' },
      '1.2.5': { r: 'na', m: 'review', n: 'Narration already describes everything shown on screen' },
      '1.4.2': { r: 'fail', m: 'manual review', n: 'Autoplays with sound; the mute button only appears on hover' },
    },
  },
  {
    summary: 'Session timeout warning during checkout',
    description: [
      'Signed-in shoppers are logged out after 15 minutes of inactivity.',
      'Show a countdown warning two minutes before the session expires, with a "Stay signed in" button.',
    ],
    results: {
      '2.2.1': { r: 'pass', m: 'manual review' },
      '2.1.1': { r: 'pass', m: 'keyboard' },
    },
  },
  {
    summary: 'Drag to reorder saved addresses',
    description: [
      'In account settings, shoppers can drag and drop their saved addresses to reorder them. The first address becomes the default.',
    ],
    results: {},
  },
  {
    summary: 'Sign in with a one-time code',
    description: [
      'Let shoppers sign in with a 6-digit one-time code sent by SMS instead of a password.',
      'The login form shows the code input as six separate boxes.',
    ],
    results: {
      '3.3.8': { r: 'fail', m: 'manual review', n: 'Paste is blocked in the six code boxes, so the code must be retyped' },
      '1.3.5': { r: 'pass', m: 'inspected autocomplete="one-time-code"' },
    },
  },
  {
    summary: 'Dark mode for the storefront',
    description: [
      'Add a dark theme with a toggle switch in the site header. Every brand color needs a dark variant.',
    ],
    results: {
      '1.4.3': { r: 'pass', m: 'axe DevTools', n: 'Checked both themes' },
    },
  },
  {
    summary: 'Migrate order history service to PostgreSQL',
    description: [
      'Move the order history API from MySQL to PostgreSQL and backfill existing records with a migration job. No UI changes.',
    ],
    results: {},
  },
];
