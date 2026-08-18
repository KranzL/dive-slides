# Dive authoring contract — reconstruction (NOT raw `get_dive_guide` output)

> **Status banner — read first.**
> The build session for this skill did not have the MotherDuck MCP Server connected.
> The hosted MCP (`https://api.motherduck.com/mcp`) returns HTTP 401 without OAuth, and the
> local PyPI package `mcp-server-motherduck` (v1.0.7, inspected 2026-08-17) ships only core
> query tools — no Dive tools. `get_dive_guide` therefore **could not be called**, and this
> file is a reconstruction of the Dive component contract from official MotherDuck sources,
> with per-claim provenance. It is deliberately named `dive-guide-raw.md` so the maintainer
> workflow stays stable: **when you have the MCP server connected, call
> `get_dive_guide({client: "claude_code"})`, replace this file's body with the verbatim
> output (keeping a note of which client it was generated for), and diff against
> `component-contract.md`.** The guide is tailored per client; valid `client` values are
> `"claude"`, `"chatgpt"`, `"claude_cowork"`, `"claude_code"`, `"other"`.

## Sources used for this reconstruction

| Tag | Source |
|---|---|
| [DOCS-DIVES] | https://motherduck.com/docs/key-tasks/dives/ (fetched 2026-08-17) |
| [DOCS-SQL] | https://motherduck.com/docs/sql-reference/motherduck-sql-reference/ai-functions/dives/ and the MD_CREATE_DIVE subpage |
| [DOCS-MCP] | https://motherduck.com/docs/sql-reference/mcp/dives/* (get-dive-guide, save-dive, update-dive, read-dive, view-dive) |
| [DOCS-EMBED] | https://motherduck.com/docs/key-tasks/dives/embedding-dives/ |
| [DOCS-THEME] | https://motherduck.com/docs/key-tasks/dives/theming-and-styling-dives/ |
| [DOCS-RELNOTES] | https://motherduck.com/docs/about-motherduck/release-notes/ |
| [BLESSED] | https://github.com/motherduckdb/blessed-dives-example (clone in `research/clones/`, HEAD as of 2026-08-17) — official starter repo: CLAUDE.md, `.dive-preview/` scaffold, `dives/eastlake-sales/`, `scripts/deploy-dive.sh` |
| [LABS] | https://github.com/motherduckdb/labs — `projects/quackbot/src/core/gemini-dive-guide.ts` (official supplement to the stock guide, encodes validator hard rules; saved in `research/gemini-dive-guide.ts`) and `projects/motherduck-dive-viewer/lib/dive-viewer.ts` (saved in `research/dive-viewer.ts`) |
| [BLOG-EMBED] | https://motherduck.com/blog/introducing-embedded-dives/ |

## 1. What a Dive is

A Dive is a **single-file React component** stored by MotherDuck and rendered in three
places: the MotherDuck UI, embedded iframes, and the Dive Viewer MCP App (Claude web and
desktop; ChatGPT since 2026-05-22; other clients fall back to a sample-data preview).
Dives are GA and available on all plans (2026-02-26); **embedding** requires the Business
plan. [DOCS-DIVES] [DOCS-RELNOTES]

"A Dive is a React component that uses a special hook, `useSQLQuery`, to execute SQL
against your MotherDuck databases, with Recharts for visualization and Tailwind CSS for
styling." (verbatim) [BLOG-EMBED]

## 2. Module surface

Available libraries in the Dive runtime (and pinned in the official preview harness):

- `react` (^18.3.1) [BLESSED `.dive-preview/package.json`]
- `@motherduck/react-sql-query` — the ONLY SQL hook package. Historically the single
  largest cause of dive-write failure is importing anything else
  (`@motherduck/wasm-client`, `@tanstack/react-query`, `@motherduck/client` all reject).
  [LABS supplement rule 3]
- `recharts` (~3.7.0 — Dives are authored against Recharts v3; v2 caused render
  mismatches) [BLESSED, LABS dive-viewer]
- `lucide-react` (^0.468.0) [BLESSED CLAUDE.md: "Available libraries: react, recharts,
  lucide-react, @motherduck/react-sql-query"]

Tailwind CSS utility classes are available at runtime (the official example dive uses
`className="grid grid-cols-4 gap-6 mb-8"` etc.; the preview scaffold loads
`cdn.tailwindcss.com`). Inline style objects are also fully supported and the official
example mixes both. [BLESSED eastlake-sales.tsx, .dive-preview/index.html]

No react-dom imports in dive code (the harness owns the root), no router, no other
packages.

## 3. Hooks

### `useSQLQuery(sql, options?)`
From `@motherduck/react-sql-query`. Returns
`{ data, isLoading, isSuccess, isError, isPlaceholderData, error, refetch, status }`.
`data` **IS the row array** (`readonly DuckDBRow[]`) — there is no `data.rows`.
Options: `{ enabled?, select?, initialData?, placeholderData? }`.
[BLESSED `.dive-preview/src/md-sdk.tsx` — "Same API as the production dive runtime";
LABS supplement troubleshooting table]

Conventions from the official example [BLESSED]:
- Fully qualified table names everywhere: `"database"."schema"."table"`.
- Safe numeric conversion helper: `const N = (v) => (v != null ? Number(v) : 0);`
  (DuckDB returns BigInt/Decimal-ish values; unguarded BigInt/DATE in JSX renders blank).
- Format dates in SQL (`strftime`), not in JS.
- Per-section loading skeletons rather than a single full-page loader.

### `useDiveState(key, initialValue)`
Shareable UI state (filters, tabs, drill-downs, selections). Small state is encoded in the
URL fragment; larger state is stored server-side behind a short opaque ID; unresolvable
references open the Dive at **default state** (best-effort resolution, no failure).
Embed/view `initial_state` keys match `useDiveState(key, ...)` keys; values must be
JSON-serializable; keys absent from `initial_state` fall back to the `initialValue`
declared in source. [DOCS-DIVES] [DOCS-EMBED]
In the inline MCP preview (`view_dive`), `useDiveState` is stubbed to plain `useState`:
no URL persistence and no cross-callsite sharing — build against production semantics.
[LABS supplement rule 5]

### `useExport` / `exportAs`
Export buttons deliver CSV, JSON, Parquet, or Excel (xlsx) files, in the UI and in embeds
(shipped 2026-05-07). Wire up via the `exportAs` return value of `useSQLQuery()` or the
`useExport()` hook from `@motherduck/react-sql-query`. Under the hood the Dive runs the
export SQL with DuckDB `COPY TO`. In embeds the file arrives via a postMessage
`export-file` event (`format: "csv" | "json" | "parquet" | "xlsx"`). [DOCS-RELNOTES]
[DOCS-EMBED]

## 4. Hard validator requirements

- `export default function ComponentName() { ... }` — a named export, an anonymous arrow
  default, or `module.exports` all **fail validation**. [LABS supplement rule 2]
- `save_dive` / `update_dive` validate JSX/React syntax and SQL before saving;
  `MD_CREATE_DIVE` stores content **as-is without validation**. [DOCS-MCP] [DOCS-SQL]

## 5. `REQUIRED_DATABASES`

```tsx
export const REQUIRED_DATABASES = [{ type: "share", path: "md:_share/<db>/<share_uuid>", alias: "<db>" }];
```

- `type` is `"share"` or `"database"`; `path`, `alias` are strings. [DOCS-DIVES]
- Must be a **literal** array of objects, declared with `export const`, **exactly once**.
  String arrays, missing `export`, or dynamic values (template literals, function calls,
  spreads) are rejected by the server-side regex/data-literal parser and silently yield an
  empty list — every query against the share then renders blank with no error.
  A second declaration is a transpile error. [LABS supplement rule 4, dive-viewer.ts
  `extractRequiredDatabases`]
- Keep it on a **single line** — the blessed-dives CI strips it with a line-anchored regex
  before deploy (the deploy passes `required_resources` explicitly, and a duplicate
  in-content declaration causes a runtime error). In that flow,
  `dive_metadata.json.requiredResources` is the deploy-time source of truth and the
  in-content constant serves local preview. [BLESSED CLAUDE.md, deploy-dive.sh]
- Declaring shares here (or via `required_resources`) is the supported way to make
  viewers' catalogs auto-attach. Do not `ATTACH` inside `useSQLQuery`.

## 6. Save / update / read surface

### MCP tools [DOCS-MCP]
- `get_dive_guide({client})` → tailored authoring guide; call before save/update. May
  include organization Dive conventions (reserved guide topic `dives`).
- `save_dive({title, content, description?})` → validates, saves, returns `dive_url`,
  warnings, `unshared_databases`.
- `update_dive({id, title?, description?, content?})` → validates; at least one field.
- `read_dive({id, version?})` → full source; `version` is **1-indexed**, defaults to
  latest; archived dives readable by ID.
- `list_dives` → ids, titles, `current_version`.
- `view_dive({dive_id, required_resources?, initial_state?})` → renders in the Dive
  Viewer MCP App; overrides are preview-only.
- `share_dive_data`, `delete_dive`.

### SQL functions [DOCS-SQL] [BLESSED deploy-dive.sh]
`MD_CREATE_DIVE`, `MD_LIST_DIVES`, `MD_GET_DIVE`, `MD_UPDATE_DIVE_CONTENT`,
`MD_UPDATE_DIVE_METADATA`, `MD_UPDATE_DIVE_STATUS`, `MD_DELETE_DIVE`,
`MD_GET_DIVE_VERSION`, `MD_LIST_DIVE_VERSIONS`. Server-side on MotherDuck only.

`MD_CREATE_DIVE(title, content, description?, required_resources?, api_version? := 1)`.
**Arguments accept literals and `getvariable()` calls only — subqueries (including a bare
`read_text(...)`) are rejected.** The scriptable single-file upload is therefore:

```sql
SET VARIABLE content = (SELECT content FROM read_text('deck.tsx'));
SELECT id, title, current_version
FROM MD_CREATE_DIVE(
  title := 'Q3 Business Review',
  content := getvariable('content'),
  api_version := 1,
  required_resources := [{'url': 'md:_share/<db>/<uuid>', 'alias': '<db>'}]
);
```

Updates: `MD_UPDATE_DIVE_CONTENT(id := '<uuid>'::UUID, content := getvariable('content'),
api_version := 1, required_resources := [...])` — every content update saves a new
version. `MD_UPDATE_DIVE_METADATA` changes title/description without versioning.

### Blessed-dives CI flow [BLESSED]
Fork `motherduckdb/blessed-dives-example`; each dive in `dives/<name>/` with
`<name>.tsx` + `dive_metadata.json`
(`{ "id": "", "title", "description", "requiredResources": [{url, alias}] }` — empty `id`
for new dives, populated on first deploy; `title` is the update-matching key;
`requiredResources` must have ≥1 entry). GitHub Actions deploy on merge via the DuckDB
CLI, preview dives per PR (`"<Title>:<branch> (Preview)"`), cleanup on branch delete.

## 7. Versions, statuses, pinning

- Every content update saves a version; `current_version` is 1-indexed; browse via the
  UI's top-right version picker (shipped 2026-03-25) or `read_dive(id, version)`.
  [DOCS-DIVES] [DOCS-RELNOTES]
- Statuses (2026-07-09): `draft`, `ready`, `endorsed`, `archived` — set via
  `MD_UPDATE_DIVE_STATUS` / UI. [DOCS-RELNOTES] [DOCS-MCP read-dive]
- Embed sessions (`POST /v1/dives/<id>/embed-session`) accept `version` to pin a vetted
  version (default: latest), `initial_state`, and per-session `required_resources`
  overrides (multi-tenant). Session strings hold a separate read-only token, 24h expiry,
  URL-fragment delivery. [DOCS-EMBED]

## 8. Data freshness

Embedded Dives run on read scaling replicas, which sync with the writer **about once a
minute**. For immediate freshness a Dive can run `REFRESH DATABASE <name>` via
`useSQLQuery`. [DOCS-DIVES]

## 9. Styling and theming

Tailwind classes and inline style objects both work (see §2). The official theming docs
operate at the prompt level: describe palette (background, text, muted accent, 3–5 chart
colors), typography, chart config (grid lines, stroke width, curve type, bar radius), and
layout (`repeat(3, 1fr)` grids); they recommend ColorBrewer/Viz Palette-style chart-safe
colors and 5–7 chart colors max. There is a Dive theme gallery at
`docs/key-tasks/dives/dive-theme-gallery/`. [DOCS-THEME]

## 10. Known stock-guide content (for diffing when you re-fetch)

Per the labs migration notes (2026-07-23), the stock `get_dive_guide({client:'other'})`
includes: `useSQLQuery`/`@motherduck/react-sql-query` usage, the full
`REQUIRED_DATABASES` section, the `N()` helper, the phase model, and the design system.
The stock guide tells non-rendering clients to "output the code as text". [LABS]
