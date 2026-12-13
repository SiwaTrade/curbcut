<img src="static/icon.svg" alt="" width="72" height="72" align="right">

# CurbCut: accessibility from story to conformance report

**A Forge app for Jira with a Rovo agent.** CurbCut puts WCAG 2.2 accessibility knowledge in front of product teams at the moment they write, build and test a story, then turns the evidence they record into a release-level Accessibility Conformance Report (ACR) draft.

> The *curb cut effect*: sidewalk ramps were built for wheelchair users, and then everyone used them. Accessible software works the same way.

Powered by **SiwaTrade**. Built for **Atlassian Codegeist 2026**, category **Apps for Software Teams**. Runs entirely on Atlassian (Forge UI Kit, Forge functions, Jira entity properties, Forge KVS, Rovo). No external services, no data egress.

---

## The problem

- Since 28 June 2025 the **European Accessibility Act** applies to new digital products and services sold in the EU (e-commerce, banking, e-books, transport, telecoms).
- Enterprise and public-sector buyers ask vendors for an **Accessibility Conformance Report** (often in the VPAT® format) before they sign.
- Most teams only look at accessibility in an audit at the end, when fixes are expensive and the report takes weeks to assemble by hand. Meanwhile, the knowledge of *which* WCAG criteria a story touches lives in specialists' heads, not in the backlog.

## What CurbCut does

| Moment | Where | What happens |
| --- | --- | --- |
| **Story is written** | Jira work item (right-hand column or panel) | CurbCut reads the story, detects the UI patterns it touches (modal, form, date picker, carousel, video, login, drag and drop, and 28 more), and lists the WCAG 2.2 A/AA criteria at risk, each with an acceptance criterion and test steps written for that pattern. One click adds them to the description. |
| **Story is tested** | Jira issue panel or Rovo chat | Testers record **Pass / Fail / N/A** per criterion with the method used (keyboard, screen reader, axe, contrast checker...). Failures require a note, which becomes evidence. Results are indexed for JQL: `a11yStatus = gaps`, `a11yFailed > 0`. |
| **Release ships** | Jira space page | Evidence rolls up per release: coverage, blockers, criteria by conformance level. One click drafts an **ACR in the VPAT® 2.5 structure** as a Jira work item (or Markdown), and the next report shows what changed. |
| **Anytime** | Rovo agent | The **CurbCut Accessibility Coach** reviews stories, explains criteria in plain language, records results you report, checks release readiness and drafts the report. Its read-only tools are also exposed through `rovo:mcp`, so custom agents and AI coding assistants can ask "what accessibility requirements apply to SHOP-12?" before writing UI code. |

CurbCut **ignores back-end work** (a database migration does not need captions) and says why, and teams can always override it.

## Try it in two minutes (judges)

1. Install CurbCut on your Jira site with the installation link in the Devpost submission.
2. Open any Jira space (project) and select the **CurbCut accessibility** tab. If you don't see it, it is under **More** in the space's tab bar.
3. Click **Load sample work items**. CurbCut creates 9 stories from a sample web shop (label `curbcut-demo`): 8 UI changes with passing, failing and untested checks, and 1 back-end change it should ignore. It takes about 30 seconds and shows its progress.
4. Explore the **Overview** (coverage, blockers, donut chart) and the **Conformance report** tab, then click **Create report work item**.
5. Open the sample story *"Delivery date picker on the checkout page"*. Expand **Accessibility (CurbCut)** in the right-hand column (or add the wider panel from the **Apps** button under the title). Record a result, click **Fail** on a check, or **Add acceptance criteria to description**.
6. Click **Ask the coach** (or open Rovo chat and pick **CurbCut Accessibility Coach**) and try: *"Which accessibility checks apply to this work item?"*, *"2.4.7 passed with keyboard"*, *"Is our release ready for an accessibility report?"*.
7. Search Jira with `a11yStatus = gaps` or `a11yFailed > 0`.

## How it works

```mermaid
flowchart LR
  subgraph Jira
    P[Work item panel<br/>and context<br/>UI Kit]
    PP[Space page<br/>UI Kit]
    R[Rovo agent<br/>CurbCut Accessibility Coach]
    M[rovo:mcp tools]
  end
  subgraph Forge functions
    RES[Resolvers]
    ACT[Rovo actions]
    ENG[Deterministic engine<br/>WCAG 2.2 knowledge base<br/>35 UI patterns<br/>rollup + ACR builder]
  end
  P --> RES
  PP --> RES
  R --> ACT
  M --> ACT
  RES --> ENG
  ACT --> ENG
  RES -->|as the user| JIRA[(Jira REST<br/>issues, search,<br/>entity properties)]
  ACT -->|as the user| JIRA
  RES --> KVS[(Forge KVS<br/>report settings,<br/>report snapshots)]
```

- **Deterministic core, AI where language helps.** Pattern detection, criteria selection, rollups and the ACR are plain, tested code: the same story always gets the same checks, and every check says *why* it applies. Rovo adds conversation: explaining, summarizing, and turning "I tested 2.1.1 with a keyboard and it worked" into a recorded result.
- **Evidence lives on the work item** as a Jira entity property (`curbcut`), indexed with `jira:entityProperty` so it is searchable with JQL (`a11yStatus`, `a11yGaps`, `a11yFailed`, `a11yChecks`).
- **Permission-aware.** Every Jira call runs as the current user, so CurbCut never shows or changes anything the user could not already see or change. Viewers without edit rights get a read-only panel.
- **Runs on Atlassian.** No egress, no external LLM, no third-party storage.

### Knowledge base

- All **55 WCAG 2.2 Level A and AA success criteria** (4.1.1 Parsing is obsolete in 2.2 and excluded), each with a plain-language summary, a manual test and who it helps, linked to the W3C *Understanding* document.
- **35 UI patterns** (modal, form, validation, payment, date picker, combobox, carousel, video, live stream, data table, chart, navigation, tabs, tooltip, toast, login, timeout, drag and drop, dark mode, responsive layout, file upload, map, PDF and more), each mapped to the criteria most often at risk with pattern-specific acceptance criteria.
- Keywords in **English and Bahasa Indonesia**, with safeguards against back-end false positives (a "Helm chart" is not a chart, a "request timeout" is not a session timeout).

## What CurbCut is not

- It does not scan your product. It guides and records manual and automated testing.
- A CurbCut ACR is a **draft** for a qualified accessibility specialist to review. Rows without evidence are marked *Not Evaluated* and must be completed before the report is shared.
- Pattern detection is a heuristic. Teams can add, dismiss and override everything, and CurbCut remembers.

## Development

```bash
npm install
npm run check      # type-check, unit tests, manifest validation, end-to-end harness
forge register     # first time only: creates your app id
forge deploy
forge install      # choose Jira and your site
```

On Windows, double-click `setup-windows.cmd` instead: it installs Node.js 24 LTS (checksum-verified) and the Forge CLI if needed, walks you through `forge login`, provisions a demo site, registers, deploys and installs the app. `deploy-windows.cmd` redeploys after code changes. `marketplace-windows.cmd` keeps a second registered copy of the app (same code, its own app ID) in a sibling folder for the Marketplace listing, because an app submitted for listing can no longer be shared through an installation link. Interactive steps are never logged; everything else goes to `logs/`.

`npm run harness` runs the real UI Kit frontends and the real resolvers and Rovo actions against an in-memory Jira, emulating the Forge bridge, so most regressions are caught before deploying.

### Reproduce the results

No Atlassian account is needed. From a fresh clone:

```bash
npm ci
npm test                    # 12 unit tests
npm run harness             # 19 end-to-end scenarios against an in-memory Jira
npx tsx scripts/audit.ts    # first detection audit, 38 stories: prints "37/38 as expected"
npx tsx scripts/holdout2.ts # locked-rules holdout 2, 45 stories: prints "37/45" fully as expected
npx tsx scripts/holdout.ts  # holdout 1, now seen and fixed: prints "42/42", which is not evidence
```

**How to read these numbers.** Every holdout follows the same order, visible in the git history: the stories are committed first, the rules stay unchanged, then the first run is published as-is.

| Test | Stories | UI impact correct | Required patterns found | Over-triggers | Fully as expected |
| --- | --- | --- | --- | --- | --- |
| Holdout 1, run 1 (`holdout-results.txt`, stories in 922baad) | 42 | 39 | 24/31 | 2 | 33 (79%) |
| Holdout 2, run 1 after fixes (`holdout2-results.txt`, stories in a7d35d5, rules a7e7f31) | 45 | 41 | 28/34 | 3 | 37 (82%) |

- Between the two holdouts we fixed what holdout 1 exposed (a7e7f31): UI described only through actions ("enter an amount and confirm", "log the user out after 15 minutes"), a back-end story that mentions a dashboard, and "date" alone adding date picker checks. Holdout 1 now passes 42/42, but it has been seen, so only holdout 2 counts. The sample stories keep exactly the same checks.
- Weak spots holdout 2 shows: a strong UI keyword still beats back-end context ("image thumbnails" on a CDN, "password reset tokens", a "PDF report job"), and some UI is missed when described in unusual words (rating stars, "@" mentions, ticking rows). On the panel, **This work item changes the UI** and **Not relevant** correct these per work item.
- `scripts/audit.ts` was our first, easier audit: 37/38 on its first run (the same with the rules before that commit). It checks UI detection and expected patterns only, not extra checks.
- All stories were written by the same AI assistant that helped build the engine, so they are independent of the rules, not of the author.

VPAT® is a registered service mark of the Information Technology Industry Council (ITI). CurbCut is not affiliated with or endorsed by ITI.

### Project layout

```
manifest.yml               Forge modules: issue panel and issue context, project page, entity property index, Rovo agent, rovo:mcp, actions
prompts/coach.md           Rovo agent instructions
src/core/                  Pure TypeScript engine (no Forge imports)
  criteria.ts              WCAG 2.2 A/AA knowledge base
  patterns.ts              UI pattern library and detection cues
  analyze.ts               Story analysis, core vs suggested criteria, status
  acr.ts                   Release rollup, conformance, ACR (Markdown + Jira ADF), change tracking
  acceptance.ts            Acceptance criteria section for descriptions
  sample.ts                Sample work items
src/jira/client.ts         Jira REST calls (as the user)
src/services.ts            Use cases shared by the UI and the agent
src/resolvers.ts           UI resolvers
src/actions.ts             Rovo actions (input validation for LLM-provided values)
src/frontend/              UI Kit work item panel and space page
test/                      Unit tests and the offline end-to-end harness
scripts/setup-windows.ps1  One-click Windows setup and redeploy (run via setup-windows.cmd / deploy-windows.cmd)
scripts/marketplace-copy.ps1  Registers and deploys the Marketplace copy (run via marketplace-windows.cmd)
```

## License

MIT. CurbCut is powered by SiwaTrade. WCAG is a W3C Recommendation; criterion names and numbers follow it, and all guidance text is CurbCut's own.
