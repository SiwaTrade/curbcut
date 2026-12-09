// Shared types for the CurbCut engine. Pure data, no Forge imports, so the
// engine can be unit-tested without a Forge runtime.

export type Level = 'A' | 'AA';
export type Principle = 'Perceivable' | 'Operable' | 'Understandable' | 'Robust';

export interface Criterion {
  id: string; // e.g. "2.1.1"
  name: string; // e.g. "Keyboard"
  level: Level;
  principle: Principle;
  slug: string; // W3C "Understanding" slug
  summary: string; // plain-language requirement
  test: string; // how to verify it manually
  benefits: string; // who it helps
  automation: 'partial' | 'manual'; // can tools like axe catch some failures?
}

export interface PatternCriterion {
  id: string; // criterion id
  ac: string; // acceptance criterion phrased for this pattern
  test?: string; // pattern-specific test step
}

export interface Pattern {
  id: string;
  label: string;
  // Keywords are matched case-insensitively on word boundaries.
  // Strong keywords alone prove the story changes UI. Weak keywords
  // (e.g. "image", "table", "alert") need extra UI evidence.
  strong: string[];
  weak?: string[];
  criteria: PatternCriterion[];
}

export type Result = 'pass' | 'fail' | 'na';

export interface ResultRecord {
  r: Result;
  m?: string; // method, e.g. "keyboard", "screen reader", "axe"
  n?: string; // note / evidence
  /** Legacy: account id of the tester. No longer written (CurbCut stores no personal data). */
  by?: string;
  at?: string; // ISO date
}

// Stored on each Jira issue as the entity property "curbcut".
export interface StoredState {
  v: 1;
  status: StoryStatus;
  applicable: number;
  verified: number;
  failed: number;
  gaps: number;
  patterns: string[];
  uiOverride?: 'ui' | 'not-ui';
  added?: string[]; // criteria added manually
  removed?: string[]; // criteria dismissed manually
  results: Record<string, ResultRecord>;
  updated?: string;
}

export type StoryStatus = 'not-ui' | 'untested' | 'in-progress' | 'gaps' | 'verified';

export interface MatchedPattern {
  id: string;
  label: string;
  terms: string[];
  strength: 'strong' | 'weak';
}

export interface ApplicableCriterion {
  id: string;
  name: string;
  level: Level;
  principle: Principle;
  url: string;
  because: string[]; // pattern labels that triggered it ("Added by your team" if user added)
  // core: counted in readiness and reports. consider: suggested only (weaker
  // signal); becomes core once the team adds it or records a result.
  priority: 'core' | 'consider';
  acceptance: string[];
  tests: string[];
  result?: ResultRecord;
}

export interface StoryAnalysis {
  issueKey: string;
  summary: string;
  uiImpact: boolean;
  uiReason: string;
  patterns: MatchedPattern[];
  criteria: ApplicableCriterion[]; // core criteria only
  consider: ApplicableCriterion[]; // suggestions, not counted
  counts: {
    applicable: number;
    verified: number;
    failed: number;
    na: number;
    untested: number;
  };
  status: StoryStatus;
}

export interface StoryInput {
  key: string;
  summary: string;
  description?: string;
  labels?: string[];
  components?: string[];
  issueType?: string;
  status?: string;
  state?: StoredState | null;
}

export type Conformance =
  | 'Supports'
  | 'Partially Supports'
  | 'Does Not Support'
  | 'Not Applicable'
  | 'Not Evaluated';

export interface EvidenceItem {
  key: string;
  summary: string;
  result: Result | 'untested';
  method?: string;
  note?: string;
}

export interface CriterionRollup {
  id: string;
  name: string;
  level: Level;
  principle: Principle;
  url: string;
  conformance: Conformance;
  remarks: string;
  evidence: EvidenceItem[];
  counts: { pass: number; fail: number; na: number; untested: number };
}

export interface ReleaseReport {
  scopeLabel: string;
  generatedAt: string;
  stories: number;
  uiStories: number;
  notUiStories: number;
  instances: { applicable: number; pass: number; fail: number; na: number; untested: number };
  readiness: number; // 0..100, share of applicable instances with a recorded result
  rows: CriterionRollup[];
  byConformance: Record<Conformance, number>;
  blockers: { id: string; name: string; key: string; summary: string; note?: string }[];
  untestedStories: { key: string; summary: string; untested: number }[];
}
