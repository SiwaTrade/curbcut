# CurbCut privacy policy

_Last updated: December 2026_

CurbCut is a Forge app for Jira Cloud. It runs entirely on Atlassian's Forge platform ("Runs on Atlassian").

## What data CurbCut processes

- **Jira work item content** (summary, description, labels, components, issue type, status) to decide which WCAG 2.2 accessibility criteria apply. This is read at the moment a user opens the CurbCut panel, the CurbCut space page, or asks the CurbCut Rovo agent.
- **Accessibility results** that users record (pass, fail or not applicable, the test method, a short note and the date). These are stored on the Jira work item as an entity property named `curbcut`. CurbCut does not store who recorded a result: Jira's own history shows who changed a work item.
- **Report settings** (product name, evaluation methods text, and an optional team contact that an administrator types in) and **report snapshots** (the conformance level per criterion at the time a report was created, and the key of the report work item). These are stored in Forge storage for the Jira site.
- **Work items CurbCut creates when asked**: sample work items (label `curbcut-demo`) and Accessibility Conformance Report work items (label `curbcut-acr`).

## What CurbCut does not do

- It does not send data outside Atlassian. The app declares no external network access (egress).
- It does not use external AI services. Conversational features use Atlassian Rovo inside your site.
- It does not sell, share or use your data for any purpose other than providing CurbCut's features on your site.
- It does not read data the current user cannot access: all Jira requests run as the current user.
- It does not store personal data such as account IDs, names or email addresses of the people who use it.

## Retention and deletion

- Results stored on work items remain until the work item is deleted or a user clears them.
- Forge storage data is deleted by Atlassian when the app is uninstalled, in line with Forge data retention.
- Work items CurbCut created are normal Jira work items and can be deleted in Jira.

## Contact

Questions or deletion requests: open an issue at https://github.com/SiwaTrade/curbcut/issues.
