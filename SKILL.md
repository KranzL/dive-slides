---
name: dive-slides
description: >-
  Build presentation slide decks as single-file MotherDuck Dives with live
  SQL-backed charts. Use whenever a request combines slides, deck,
  presentation, business review, or board/exec readout with MotherDuck,
  DuckDB, a Dive, or warehouse data: "present this data", "make a deck from
  this schema", "quarterly review with live numbers", "turn this outline into
  a Dive", "single-file React presentation on MotherDuck", or adding slides,
  charts, or presenter notes to an existing Dive deck. Also use when asked to
  keep a recurring deck current from warehouse tables. Do not use for generic
  PowerPoint/.pptx/Google Slides requests, for MotherDuck dashboards or data
  apps that are not presentations, or for React slide apps with no MotherDuck
  or DuckDB connection.
license: MIT
metadata:
  contract: Dive API v1, verified against MotherDuck docs and release notes 2026-08-18
---

# dive-slides

Create presentation decks as MotherDuck Dives: one `.tsx` file, slides as data, charts that query the warehouse live through `useSQLQuery`. The deck is never stale, deep-links to any slide, and ships with presenter notes and keyboard navigation.

Contract stamp: **Dive API v1**, verified 2026-08-18 (latest Dive release note absorbed: 2026-08-14). Maintainers: when MotherDuck release notes touch Dives, re-verify by calling `get_dive_guide({client: "claude_code"})` on the MotherDuck MCP Server and diffing against `references/component-contract.md`; the live guide wins.

## Before writing any deck

1. If the MotherDuck MCP Server is connected, call `get_dive_guide` and follow it where it differs from this skill's contract notes.
2. Read `references/component-contract.md` (the platform contract) and `references/layout.md` (the archetypes). Load `references/motion.md` before writing any transition, `references/charts.md` before any query slide, `references/troubleshooting.md` on any failure.
3. Get the schema of the data the deck will present (MCP schema tools, or ask the user). Never invent table or column names.
4. Start from `assets/starter-deck.tsx` — it is the canonical shape of everything below.

## Hard constraints

Each constraint carries its reason. The reasons are the contract; a workaround that violates the reason is a bug even if it saves.

1. **One file.** The whole deck is a single `.tsx` uploaded as raw text. There is no bundler behind a Dive: no local imports, no second component file, no CSS file, no asset pipeline. Anything the deck needs either lives in the file or comes from the import surface below. "Split this into modules" is how decks stop deploying.
2. **Import surface: `react`, `@motherduck/react-sql-query`, `recharts`, and (allowed, rarely wanted) `lucide-react`.** Nothing else resolves in the Dive runtime — not `react-dom`, not a router, not an animation library, not a date library. Substitutions:

   | Instead of | Use |
   |---|---|
   | react-router / URL params | slide index in `useDiveState("slide", 0)` |
   | framer-motion / GSAP | inline `transition` styles driven by state (`references/motion.md`) |
   | icon packages | text glyphs or inline `<svg>`; `lucide-react` exists on the platform if truly needed |
   | date-fns / dayjs | `Intl.DateTimeFormat`, and format dates in SQL |
   | CSS media queries | `clamp()`, viewport units, grid `minmax()` — value-level functions are legal |
   | `:hover` styles | avoid; decks are keyboard-driven — `onMouseEnter` state on the rare control that needs it |

3. **Inline style objects only.** Zero `<style>` blocks, class names, pseudo-selectors, or media queries. This is this skill's choice, not a platform limit — the Dive runtime does support Tailwind classes. The choice buys portability (identical rendering in the MotherDuck UI, embeds, the MCP viewer, and the local preview shim, with no dependency on a CDN-loaded framework), self-describing files (every visual decision is visible at its use site), and honest static validation. Do not "helpfully" add a stylesheet or utility classes; if the user explicitly wants Tailwind, say that it is platform-supported but outside this skill's contract and validator.
4. **Dive API v1.** Save with `api_version := 1` on the SQL path. The contract this skill encodes was verified on the date in the stamp above; treat `references/component-contract.md` as the local source of truth and the live `get_dive_guide` as the global one.
5. **Design tokens are one generated module at the top of the file.** The starter's `T` object (neutral palette, one accent, clamp-based type scale, 4px spacing, radii, motion tokens) is the generic default. It is the single slot where an organization's code-generated tokens drop in — replace the object, touch nothing else. Never scatter hex values or font stacks through slides; the validator cannot catch it, reviewers can.
6. **Nothing organization-specific ever enters this skill or its examples** — no internal database names, schemas, token modules, or SQL derived from private data. Example SQL runs against public sample data (the Eastlake share from MotherDuck's own starter repo, or `sample_data`).

## The deck contract

Every generated deck has this file structure, top to bottom, and these behaviors:

1. Imports, then `export const REQUIRED_DATABASES = [...]` on **one line** (literal objects with `type`, `path`, `alias`; declared exactly once) whenever the deck queries shared data. Never `ATTACH` in queries.
2. **Token module `T`**, then the **pinned-narrative constants** (`PINNED`), then **shared primitives**: `N()`, `useReducedMotion`, `Skeleton`, `QueryError`, `ChartBlock`, `SlideFrame`, `SlideTransition`. One transition wrapper owns all slide motion.
3. **`slides: Slide[]`** — `{ id, title, layout, section?, notes?, render }`. Slides are data: reordering is an array splice, the position indicator and section breadcrumb derive from the array, and each `render` is a small component. No 800-line JSX pyramid.
4. **Deck shell as the default export**, literally `export default function Name() {...}` (anything else fails Dive validation). It owns:
   - `useDiveState("slide", 0)` for the slide index — URL-persisted, so slide 7 deep-links, refresh keeps your place while presenting, and embeds seed it via `initial_state: {"slide": 7}`. Transient UI (open drill-down, hover) stays in `useState` so shared URLs stay clean.
   - Index clamped in exactly one place; all navigation goes through that `goTo`/`jump`.
   - Keyboard: ArrowRight/ArrowDown/Space/PageDown advance; ArrowLeft/ArrowUp/PageUp retreat; Home/End jump; `preventDefault()` on handled keys; Space passes through to focused buttons.
   - On-screen prev/next as plain `<button>` elements with `&#8249;` / `&#8250;`, a "7 / 18" position indicator, and the section breadcrumb.
   - `useDiveState("notes", false)`: presenter notes render only when on — the same deck yields a presenter URL and an audience URL.
5. **Slides follow the archetypes** in `references/layout.md` (title, divider, statement/big-number, bullets, two-column, full-bleed chart, chart-with-takeaway, diagram, closing), each observing the deletion, density (~4/10, over ~9 elements = two slides), and accent (1-2 focal elements) doctrine.
6. **Transitions** per `references/motion.md`: 240ms, strong ease-out `cubic-bezier(0.23, 1, 0.32, 1)`, `opacity` + `transform` only, direction-aware, interruption-safe under held arrow keys, reduced-motion collapse via `matchMedia` built in from the first draft.
7. **Query slides** per `references/charts.md`: aggregation in SQL returning chart-shaped rows, `N()` on every numeric, skeletons sized to final dimensions, explicit designed error states, optional `exportAs` button (guarded with `typeof exportAs === "function"`) where the audience will want the numbers.
8. **Pinning is content, not advice**: narrative-critical numbers live in `PINNED` constants (or a published snapshot table) with an as-of date; the deck is saved, statused `endorsed`, and presented at a recorded version, not HEAD; the ~1-minute read-scaling sync window is expected, not discovered on stage.

## Validate, then save

Run the validator before **every** save, on every path:

```
python3 scripts/validate_dive.py deck.tsx
```

It must exit 0. It checks: structure, import allowlist, `export default function`, inline-style-only, `REQUIRED_DATABASES` shape and coverage, dive-state slide index, keyboard nav, query loading/error handling, and motion anti-patterns. Fix failures; take warnings seriously.

Then deploy by whichever path fits:

- **MCP (preferred when connected):** `save_dive({title, content, description})` — it validates server-side too and reports unshared databases; share via `share_dive_data` if viewers lack the data. Update with `update_dive`.
- **SQL (scriptable):**

  ```sql
  SET VARIABLE content = (SELECT content FROM read_text('deck.tsx'));
  SELECT id, title, current_version FROM MD_CREATE_DIVE(
    title := 'Q3 Business Review', content := getvariable('content'),
    api_version := 1, required_resources := [{'url': 'md:_share/<db>/<uuid>', 'alias': '<db>'}]);
  ```

  Arguments accept only literals and `getvariable()`; `MD_CREATE_DIVE` does not validate, which is why the local validator is mandatory here. Update with `MD_UPDATE_DIVE_CONTENT` (new version) / `MD_UPDATE_DIVE_METADATA` (no version).
- **Dives-as-code:** the blessed-dives CI flow (fork `motherduckdb/blessed-dives-example`; `dives/<name>/<name>.tsx` + `dive_metadata.json` with `requiredResources` as deploy-time truth; preview dives per PR). Conventions in `references/component-contract.md`.

After saving: report the dive URL and `current_version`, and for a deck that will be presented, set status `endorsed` and tell the user which version to present.

## Iteration protocol

When editing an existing deck: `read_dive(id)` in the same turn (content may have moved), edit, validate, `update_dive`. When adding a slide: add one entry to `slides` and nothing else. When a slide fights its archetype budget, split it — never shrink type below the token scale to make content fit.

## Related skills

If MotherDuck's official [agent-skills catalog](https://github.com/motherduckdb/agent-skills) is installed, use `motherduck-explore` and `motherduck-query` to verify schemas and SQL before building slides, and defer to `motherduck-create-dive` for non-presentation Dives (dashboards, data apps). This skill covers only the deck-shaped case.

## Failure triage

Symptom-to-fix tables live in `references/troubleshooting.md`. The three that matter most: share-backed charts rendering blank means a malformed `REQUIRED_DATABASES` literal; a rejected save usually means a non-function default export or a stray import; numbers that differ from rehearsal mean the deck presented HEAD instead of the pinned version.
