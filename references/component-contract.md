# The Dive component contract

What the MotherDuck Dive platform requires and provides, independent of this skill's opinions. Derived from `research/dive-guide-raw.md` (per-claim provenance there); verified against MotherDuck docs and official repos as of 2026-08-18, Dive API v1. If the MotherDuck MCP Server is connected, call `get_dive_guide({client: "claude_code"})` and let it override anything here that has changed.

## The file

A Dive is **one `.tsx` file** stored as text by MotherDuck. There is no bundler, no local imports, no CSS files, no assets. The platform transpiles and renders it in the MotherDuck UI, in embeds, and in the Dive Viewer MCP App (Claude web/desktop, ChatGPT; other MCP clients fall back to a sample-data preview).

Hard validator requirements (a save fails or the dive breaks if violated):

1. **`export default function ComponentName() { ... }`** — a named export, an anonymous arrow default, or `module.exports` all fail validation.
2. Imports only from the platform's module surface (below).
3. If the deck queries shared data: a well-formed `REQUIRED_DATABASES` export (below).

## Module surface

| Package | Version pinned by the official preview harness | Provides |
|---|---|---|
| `react` | ^18.3.1 | hooks, JSX |
| `@motherduck/react-sql-query` | (platform runtime) | `useSQLQuery`, `useDiveState`, `useExport` / `exportAs` |
| `recharts` | ~3.7.0 (v3 — v2 examples mis-render) | charts |
| `lucide-react` | ^0.468.0 | icons |

Nothing else resolves. The historically most common dive-write failure is importing a plausible alternative: `@motherduck/wasm-client`, `@tanstack/react-query`, `@motherduck/client`, and `react-dom` all reject. Tailwind utility classes are also available platform-wide (this skill chooses not to use them — see SKILL.md constraint 3 for why, and for what to do instead).

## `useSQLQuery(sql, options?)`

```tsx
const q = useSQLQuery(`SELECT ... FROM "db"."schema"."table"`);
```

Returns `{ data, isLoading, isSuccess, isError, isPlaceholderData, error, refetch, status }`.

- **`data` IS the row array** (`readonly DuckDBRow[]`). There is no `data.rows`. Guard with `Array.isArray(q.data) ? q.data : []` or `q.data ?? []`.
- Options: `{ enabled?, select?, initialData?, placeholderData? }`. `enabled: false` skips execution (use for queries behind a drill-down).
- The query string is the cache key — build it deterministically. Interpolating state into SQL re-runs the query when state changes.
- Numeric values can arrive as BigInt/Decimal wrappers; unguarded BigInt in JSX renders blank. Convert with `const N = (v: unknown): number => (v != null ? Number(v) : 0);` at every numeric read.
- Format dates in SQL (`strftime(month, '%b %Y')`), not in JS.
- Fully qualified names everywhere: `"database"."schema"."table"`.

## `useDiveState(key, initialValue)`

`useState`-shaped hook for **shareable** state: `const [slide, setSlide] = useDiveState("slide", 0);`

- Small state is encoded in the URL fragment; larger state is stored server-side behind a short opaque ID. Copying the URL reproduces the view. Unresolvable references open the Dive at default state (best-effort, never an error).
- Values must be JSON-serializable.
- Embeds and `view_dive` accept `initial_state`: keys match `useDiveState` keys; absent keys fall back to the `initialValue` in source.
- In the inline MCP preview (`view_dive`), `useDiveState` is stubbed to plain `useState`: no URL persistence, no cross-callsite sharing. Test state behavior in the MotherDuck UI, not the inline preview.
- Put only *shareable* state here (slide index, presenter-notes flag, a filter). Transient UI (hover, an open tooltip, an expanded row) belongs in `useState` so shared URLs stay clean.

## `useExport` / `exportAs`

Export buttons that deliver CSV, JSON, Parquet, or Excel files, in the UI and in embeds. Wire via the `exportAs` value returned by `useSQLQuery()` or the `useExport()` hook. Executed server-side-in-browser with DuckDB `COPY TO`; embeds receive the file over a postMessage `export-file` event (`csv | json | parquet | xlsx`). Guard usage so local preview shims (which may not implement it) do not crash: `{typeof exportAs === "function" && <button ...>}`.

## `REQUIRED_DATABASES`

```tsx
export const REQUIRED_DATABASES = [{ type: "share", path: "md:_share/<db>/<share_uuid>", alias: "<db>" }];
```

Declares the shares/databases the dive queries so viewers' catalogs auto-attach. Never `ATTACH` inside `useSQLQuery`.

Sharp edges — each of these silently breaks the dive:

- Must be a **literal** array of objects with string `path` and `alias` (`type` is `"share"` or `"database"`). Template literals, function calls, spreads, or a bare string array are rejected by the server-side parser and yield an **empty list** — every query against the share renders blank with no error.
- Must be declared with `export const`, **exactly once**. A duplicate declaration fails to transpile.
- Keep it on **one line**: the blessed-dives CI strips it with a line-anchored regex before deploy (the server gets dependencies via `required_resources` instead), and a multi-line declaration breaks that pipeline.
- Pick aliases that do not collide with database names already in the viewer's catalog.

## Saving and updating

Three paths, in order of preference:

1. **MCP tools** (validating): `save_dive({title, content, description?})` and `update_dive({id, ...})` validate JSX and SQL before persisting and return `dive_url` plus warnings about unshared databases. `read_dive({id, version?})` (version 1-indexed) and `list_dives` for inspection. Call `get_dive_guide` first when connected.
2. **SQL** (scriptable, non-validating — run this skill's validator first):

```sql
SET VARIABLE content = (SELECT content FROM read_text('deck.tsx'));
SELECT id, title, current_version
FROM MD_CREATE_DIVE(
  title := 'Q3 Business Review',
  content := getvariable('content'),
  description := 'Exec deck with live warehouse numbers',
  api_version := 1,
  required_resources := [{'url': 'md:_share/<db>/<uuid>', 'alias': '<db>'}]
);
```

   Arguments accept literals and `getvariable()` only — passing `read_text()` directly is rejected. Updates: `MD_UPDATE_DIVE_CONTENT(id := '<uuid>'::UUID, content := getvariable('content'), api_version := 1, required_resources := [...])`; metadata-only changes via `MD_UPDATE_DIVE_METADATA` (no new version). `MD_CREATE_DIVE` stores content **without validation** — a broken deck saves fine and fails in the viewer.
3. **Blessed-dives CI** (dives-as-code): fork [motherduckdb/blessed-dives-example](https://github.com/motherduckdb/blessed-dives-example). Each deck lives in `dives/<name>/` with `<name>.tsx` and `dive_metadata.json`: `{ "id": "", "title": "...", "description": "...", "requiredResources": [{ "url": "md:_share/...", "alias": "..." }] }` — empty `id` for new dives (filled on first deploy), `title` is the update-matching key, `requiredResources` (at least one entry) is the deploy-time source of truth. PRs get preview dives (`"<Title>:<branch> (Preview)"`), merges deploy, branch deletion cleans up.

## Versions, statuses, pinning

- Every content update saves a new version; `current_version` is 1-indexed. Browse via the UI version picker or `read_dive(id, version)`.
- Statuses: `draft` → `ready` → `endorsed` → `archived` (`MD_UPDATE_DIVE_STATUS`). Mark the deck you will present `endorsed` and record its version number.
- Embed sessions (`POST /v1/dives/<id>/embed-session`, Business plan) accept `version` (pin a vetted version; default latest), `initial_state` (seed `useDiveState` keys — e.g. `{"slide": 7, "notes": true}`), and per-session `required_resources` overrides. Sessions carry a separate read-only token, expire in 24h, travel in the URL fragment.

## Data freshness

Embedded Dives run on read-scaling replicas that sync with the writer about **once a minute**. A query can run `REFRESH DATABASE <name>` to pull latest writes on demand. For presentations this cuts the other way: numbers can move between rehearsal and delivery — see the pinning guidance in `charts.md`.

## Local preview

The blessed repo's `.dive-preview/` Vite scaffold aliases `@motherduck/react-sql-query` to a shim with the production `useSQLQuery` API and runs your deck against real data with hot reload (`make preview <name>`, token in `.env`). The shim does not implement `useDiveState`/`useExport` URL semantics — guard accordingly.
