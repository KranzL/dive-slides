# Phase 0 findings

Ground-truth verification for the `dive-slides` skill, performed 2026-08-17. Everything in
the published skill traces to `dive-guide-raw.md` (sources tagged there) or the files in
this directory. Where these findings conflict with the original build brief, **the findings
win**; the conflicts are recorded below.

## The one thing that could not be done

**`get_dive_guide` was not callable in the build session.** The MotherDuck MCP Server was
not connected; the hosted server (`https://api.motherduck.com/mcp`) answers 401 without
OAuth, and the local PyPI `mcp-server-motherduck` 1.0.7 ships no Dive tools (verified by
downloading and unpacking the wheel). `research/dive-guide-raw.md` is therefore a
**reconstruction with per-claim provenance** from official docs, the official
`blessed-dives-example` repo, and MotherDuck's `labs` repo — not the raw tool output.

**Maintainer action:** with the MCP server connected, run
`get_dive_guide({client: "claude_code"})`, paste the verbatim output into
`dive-guide-raw.md` (noting the client), and diff against
`references/component-contract.md`. Valid client values: `claude`, `chatgpt`,
`claude_cowork`, `claude_code`, `other`.

## Verified (matches the brief)

1. **Hooks package is `@motherduck/react-sql-query`** — `useSQLQuery`, `useDiveState`,
   and the newer `useExport`/`exportAs` (exports shipped 2026-05-07). The internal note
   claiming `@motherduck/react-seed` was wrong; no such package appears anywhere in
   official sources. Per MotherDuck's own supplement, importing anything else
   (`@motherduck/wasm-client`, `@tanstack/react-query`) is the single largest historical
   cause of dive-write failure.
2. **`useDiveState` state model**: small state URL-encoded in the fragment; larger state
   server-side behind a short opaque ID; unresolvable references fall back to the Dive's
   default state. (Signature `useDiveState(key, initialValue)` returning a
   `useState`-style pair is confirmed by docs phrasing plus the official preview stub;
   flagged for confirmation against the real guide.)
3. **Embed sessions** accept `initial_state` (keys match `useDiveState` keys, values
   JSON-serializable, absent keys fall back to source `initialValue`) and optional
   `version` pinning. Also verified but not in the brief: per-session
   `required_resources` overrides (multi-tenant), 24h read-only session tokens.
4. **Versioning**: every content update saves a version; `current_version` 1-indexed;
   `read_dive` takes `version`; UI version picker browses history (shipped 2026-03-25).
5. **`REQUIRED_DATABASES`** declares share/database dependencies so viewers' catalogs
   auto-attach; preferred over `ATTACH` in queries. Shape:
   `[{ type: "share" | "database", path, alias }]`.
6. **Read scaling**: embedded Dives sync with the writer about once a minute;
   `REFRESH DATABASE` from inside a query pulls latest writes on demand.
7. **Exports**: CSV / JSON / Parquet / Excel (xlsx) via `exportAs` / `useExport`.
8. **GA and render surfaces**: Dives GA on all plans (2026-02-26); render in the
   MotherDuck UI, embeds, and the Dive Viewer MCP App (Claude web/desktop; ChatGPT since
   2026-05-22; other clients fall back to a sample-data preview).
9. **All three deploy paths exist**: MCP `save_dive`/`update_dive` (validating), SQL
   `MD_CREATE_DIVE`/`MD_UPDATE_DIVE_CONTENT` (non-validating), and the blessed-dives CI
   flow. `dive_metadata.json` conventions confirmed
   (`{id: "", title, description, requiredResources[≥1]}`; title is the update key;
   `requiredResources` is the deploy-time source of truth).

## Differs from the brief (skill content updated accordingly)

1. **Tailwind is available in the Dive runtime — this is not in doubt.** The official
   example dive uses Tailwind classes; the official preview scaffold loads
   `cdn.tailwindcss.com`; the docs/blog say "Tailwind CSS for styling". The skill's
   inline-style-objects-only rule is stated strictly as this skill's portability choice
   (identical rendering across UI/embed/MCP-viewer/preview-shim without depending on a
   CDN-loaded framework, self-describing files, honest static validation) — never as a
   platform limitation.
2. **`lucide-react` is platform-available** (blessed CLAUDE.md lists it; preview pins
   ^0.468.0). The brief's "no icon set" is kept only as a *preference* (decks rarely need
   icons; inline SVG and text glyphs are steadier), and the validator allows
   `lucide-react` imports. We never claim the platform lacks it.
3. **`MD_CREATE_DIVE(content => read_text('deck.tsx'))` does not work.** Function
   arguments accept literals and `getvariable()` only; subqueries are rejected. The
   scriptable path documented by the skill is the official two-step:
   `SET VARIABLE content = (SELECT content FROM read_text('deck.tsx'));` then
   `content := getvariable('content')`. Also: `MD_CREATE_DIVE` stores content **without
   validation** (validation lives in `save_dive`/`update_dive`), so the skill orders the
   paths accordingly and makes the local validator mandatory before any SQL deploy.
4. **`REQUIRED_DATABASES` has sharp edges the brief didn't cover**, all encoded in the
   skill: literal-only (no template literals/spreads/calls — silently parses empty and
   every share query renders blank), `export const` exactly once (duplicate = transpile
   error), single-line convention (blessed CI strips it line-anchored; server deploys pass
   `required_resources` explicitly).
5. **Embedding requires the Business plan** (Dives themselves are on all plans). The
   brief's "Dives are GA, on all plans" was true but incomplete; presenter guidance that
   depends on embed version-pinning notes the plan gate.
6. **Validator requires `export default function Name()`** — named exports, arrow-function
   defaults, and `module.exports` fail. Starter deck and SKILL.md comply.
7. **`useSQLQuery`'s `data` IS the row array** (no `.rows`), and the ecosystem convention
   set (fully qualified `"db"."schema"."table"` names, `N()` numeric guard, dates
   formatted in SQL, per-section skeletons) comes from MotherDuck's own CLAUDE.md and
   supplement — adopted wholesale into `references/charts.md`.
8. **Dive statuses exist** (`draft`/`ready`/`endorsed`/`archived`, shipped 2026-07-09)
   — the skill's pinning guidance uses `endorsed` + a recorded version number as the
   "present a locked version" mechanism, alongside embed `version` pinning.
9. **"Version browsing in the UI is read-only"** could not be confirmed verbatim; docs
   describe browsing/retrieving via the picker. The skill says "browse and retrieve"
   and avoids the read-only claim.
10. **An `edit_dive_content` tool** (string-replacement edits) appears in MotherDuck's
    labs supplement but not in the public docs sitemap as of 2026-08-17. The skill
    documents `save_dive`/`update_dive` and mentions `edit_dive_content` as
    possibly-present; when it exists, `read_dive` must be called in the same turn first.
11. **`save_dive`'s documented parameters are `title`, `content`, `description`** — no
    `required_resources` parameter is documented for it (resources come from the in-file
    `REQUIRED_DATABASES`, or from `required_resources` on the SQL functions / embed
    sessions / `view_dive`). Flagged for re-check against the live tool schema.

## Cross-checks performed after drafting

- **Official skill catalog**: `motherduckdb/agent-skills` (checked 2026-08-18) contains
  `motherduck-create-dive` and `motherduck-design-dive` (dashboards and data apps) but no
  presentation/deck skill — the gap this skill fills is real. Its `motherduck-create-dive`
  SKILL.md corroborates our contract on every overlapping point (get_dive_guide ordering,
  single-line `REQUIRED_DATABASES`, fully-qualified SQL-heavy queries, default export,
  loading/error states, read-before-overwrite, service accounts for CI) and contributed
  one detail we adopted: avoid `REQUIRED_DATABASES` aliases that collide with existing
  database names.
- **Name availability**: no skill named `dive-slides` exists on GitHub or in search-visible
  skill directories as of 2026-08-18.
- **Behavioral verification**: the starter deck was typechecked (strict TS, real Recharts
  3.7 types), validated (10/10 checks), and driven in a real browser via a mocked
  `@motherduck/react-sql-query` (no MotherDuck token exists in this environment):
  keyboard navigation (arrows, Home/End), notes toggle, skeleton-to-chart fill, and the
  transition system (measured mid-flight computed styles: strong ease-out curve,
  direction-aware entry, no queueing under 5 keypresses at 40ms intervals) all verified.
  README screenshots come from that mocked preview and say so.

## Contract version stamp

Verified against MotherDuck docs and release notes as of **2026-08-17** (latest
Dive-related release note: 2026-08-14 "Favorites"; Dive SQL functions use
`api_version := 1`). Recorded in SKILL.md as "Dive API v1, verified 2026-08-17".

## Repo hygiene note

`research/clones/` holds working clones of `blessed-dives-example` (public but **no
license file** — which is why it is never redistributed here), `emilkowalski/skills`
(MIT), and `cathrynlavery/diagram-design` (MIT) for maintainers. The clones are
gitignored; only our distilled notes and provenance files are committed. The two files
copied verbatim from `motherduckdb/labs` (`gemini-dive-guide.ts`, `dive-viewer.ts`) are
MIT-licensed; see `research/README.md`.
