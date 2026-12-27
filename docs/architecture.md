# Architecture

[Home](../README.md) · [简体中文](architecture.zh-CN.md)

Folio runs as a directory or npm plugin inside Paseo. Its stable plugin ID is `paseo-folio`. Paseo owns the connection, provider lifecycle, model catalog, chat timeline, composer, tabs, plugin trust and theme. Folio adds office views and document operations. Other integrations are optional.

## Code map

| Boundary | Start here | Responsibilities |
| --- | --- | --- |
| Client | `index.client.tsx`, `client/tasks.tsx` | Register screens, sidebar, file panels and chat extensions. Compose home, library, tasks, results and settings. |
| Shared contracts | `shared/` | RPC schemas, file references, task state and comparison types. Keep these modules independent of the DOM and host filesystem. |
| Host | `index.server.ts`, `server/` | Validate workspaces, resolve files, bound reads, run document operations and track revisions. |
| Document engines | `office/`, `frame.mjs` | Separate browser rendering from host extraction and copy generation. Prebuilt outputs live under client and server. |
| Distribution | `scripts/`, `windows/` | Validate both entry graphs, build an npm archive and manage a local directory installation. |

## Follow an operation

**Quote a document.** Start in `client/reading.ts` and `client/quote.ts`. The reader passes the selected text and location to the client. The shared anchor and citation helpers preserve source context. Inspect `server/locate.ts` and `server/work-read.ts` for file lookup and version checks. If a location is ambiguous, ask the user to select it again.

**Run a task.** `client/planner.tsx` and `client/launch-task.tsx` prepare a task and ask Paseo to create the conversation. The server observes the tool list before and after registration. Preserve that ordering in `index.server.ts`. File tools are scoped to an enabled interactive session and its workspace. The provider still decides which tools reach the model. Never retry a send merely because provider discovery timed out.

**Review an output.** `client/results.tsx` lists tracked files. `server/review.ts` and `server/version-diff.ts` inspect revisions and provide comparisons. Approval records a review of a specific version. Tracking, editing a copy and deleting a file are separate actions.

## State and compatibility

- Chat drafts use tab session storage keyed by host and folder. Attachments and authorization are excluded. Tasks and tracked records use Paseo workspace metadata. Document drafts and review archives also use host storage under PASEO_HOME. Treat these as user data.
- Paseo 0.22.4 omits ordinary upload IDs from the public timeline. `server/attachment-history.ts` reads active user rows for one agent from the local timeline database in read-only mode. It extracts IDs from host-appended file descriptions and image records. Previews bind to the message ID and recheck workspace, agent, sequence and upload ID. Incompatible schemas fall back to initial message metadata and native previews. No files are copied.
- `shared/tool-state.ts` distinguishes registration from the latest observed execution. A blocked, occupied or unavailable tool must not inherit earlier success. A missing record does not prove that a third-party tool never ran.
- Prefer Paseo APIs. Keep web-only adjustments scoped to Folio-owned surfaces. The home header uses Paseo web selectors in `client/landscape.tsx`. Check native navigation, sidebar controls, narrow layouts and co-installed plugins after host changes.
- Read UI strings through `client/lang.ts` and sizing through `client/visual.ts`. Keep provider names, filenames and document contents unchanged.

## Build and verify

Run `npm ci`, then `npm run check` from the root. Each test in `tests/` runs in a separate process. The package check resolves the local modules of both entries, checks documentation links, runs npm pack and inspects the file list. On Linux or macOS, `python3 scripts/test-installer.py` simulates installer failures with a temporary CLI.

The normal build packages checked-in engines. To modify an engine, inspect the matching build script first. Install dependencies with `npm ci --prefix office` and separately in the relevant editor or viewer subdirectory when required. Run scripts from the repository root. For example, `node office/build-execute.mjs` updates the host engine and `npm run build:reader` updates the base reader. Review generated changes and licenses together. Do not regenerate unrelated engines.

Before release, install the unpacked package in a fresh Paseo host. Test a real provider, a task without file access, quote navigation, changed source files, approval, large fonts and both locales. Do not use production credentials or private documents for test fixtures. Publishing and repository administration are separate from CI.
