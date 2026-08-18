# dive-slides

A Claude skill that teaches AI agents (Claude Code, Claude.ai, Cursor, and anything else that reads `SKILL.md`) to build **presentation slide decks as single-file [MotherDuck Dives](https://motherduck.com/docs/key-tasks/dives/)**.

The difference from every .pptx skill: chart slides query the warehouse live through `useSQLQuery`, so the deck is never stale. The same file gives you deep links to any slide, presenter notes behind a URL flag, keyboard navigation, and version pinning for the meeting itself.

![Chart-with-takeaway slide from the starter deck](assets/screenshots/slide-trend.png)

*Starter deck rendered in the local preview harness (sample rows standing in for the live warehouse; the deployed deck runs the same SQL against MotherDuck).*

## Quickstart (90 seconds)

```
npx skills add github.com/KranzL/dive-slides --skill dive-slides
```

Then, in an agent session with the [MotherDuck MCP Server](https://motherduck.com/docs/sql-reference/mcp/) connected:

```
Make a 10-slide exec deck from my sales schema: monthly revenue trend,
category breakdown, and a headline slide on total revenue.
```

The agent reads `SKILL.md`, builds one `.tsx` file shaped like `assets/starter-deck.tsx`, runs `scripts/validate_dive.py`, and saves it with `save_dive` (or the SQL path below). Open the returned dive URL and present with arrow keys.

No MCP server? The SQL path works from the DuckDB CLI:

```sql
SET VARIABLE content = (SELECT content FROM read_text('deck.tsx'));
SELECT id FROM MD_CREATE_DIVE(title := 'My Deck', content := getvariable('content'), api_version := 1);
```

## The constraints, up front

1. **One file.** A Dive is a single `.tsx` stored as text. No bundler, no local imports, no CSS files, no assets.
2. **Four packages resolve:** `react`, `@motherduck/react-sql-query`, `recharts`, `lucide-react`. Nothing else — no react-dom, router, animation or date library.
3. **Inline style objects only** (this skill's choice for portability and honest validation — the platform itself also supports Tailwind classes; this skill deliberately does not use them).
4. **Slides are data:** a `slides` array of `{ id, title, layout, notes, render }`; the deck shell is one default export.
5. **Slide index lives in `useDiveState`** so URLs deep-link and embeds can seed a starting slide.
6. **`REQUIRED_DATABASES` declared on one line** whenever the deck queries shared data.
7. **Narrative numbers get pinned** (constants with an as-of date; present an `endorsed`, version-pinned save — never HEAD).

## Why single-file

Because that is what a Dive *is*: MotherDuck stores the component source as text, transpiles it, and renders it in the MotherDuck UI, in embeds, and inline in Claude via the Dive Viewer MCP App. The constraint is also the feature — the whole deck (tokens, slides, SQL, motion) is one reviewable, diffable, deployable artifact. Version control is a file; deploy is one SQL statement; rollback is a version number.

## What is in the box

| Path | What it is |
|---|---|
| `SKILL.md` | The workflow and constraints an agent follows |
| `references/component-contract.md` | The verified Dive platform contract (hooks, validator rules, save paths) |
| `references/layout.md` | Editorial doctrine and the nine slide archetypes with full examples |
| `references/motion.md` | Transition system, easing and duration tokens, delight budget, reduced motion |
| `references/charts.md` | Recharts-in-slides, SQL shaping, loading/error states, pinning |
| `references/troubleshooting.md` | Symptom-to-fix tables for every known failure mode |
| `scripts/validate_dive.py` | Static checks (stdlib Python, no network, no credentials); run before every save |
| `assets/starter-deck.tsx` | Complete working 10-slide deck against MotherDuck's public Eastlake share |
| `evals/` | Behavioral and trigger evals |
| `research/` | Phase-0 verification notes and provenance for every platform claim |

## Security posture

- `scripts/validate_dive.py` is stdlib-only, makes no network calls, reads only the file you pass it, and handles no credentials.
- The skill never asks an agent to run anything against the user's environment beyond writing the deck file and (with the user's MotherDuck connection) saving the dive.
- No organization-specific names, schemas, or data anywhere; example SQL targets MotherDuck's public Eastlake sample share.
- Everything the skill claims about the platform traces to `research/` with sources.

## Status and attribution

This is a **community skill for MotherDuck Dives, not an official MotherDuck product**. Verified against Dive API v1 (2026-08-18); see the maintenance notes in `SKILL.md` for re-verification.

Built on the shoulders of:

- [MotherDuck Dives documentation](https://motherduck.com/docs/key-tasks/dives/) and the official [blessed-dives-example](https://github.com/motherduckdb/blessed-dives-example) repo — the platform contract and dives-as-code conventions.
- [emilkowalski/skills](https://github.com/emilkowalski/skills) (MIT) — the animation doctrine `references/motion.md` adapts: the should-it-animate gate, purpose naming, easing and duration standards.
- [cathrynlavery/diagram-design](https://github.com/cathrynlavery/diagram-design) (MIT) — the editorial layout doctrine `references/layout.md` adapts: deletion, accent discipline, density budgets, and the per-type diagram rules.
- [Design Spells](https://designspells.com) — the calibration for the delight budget: spells are rare, subtle, and live at the edges of an experience.

Easing curves cross-checked against [easing.dev](https://easing.dev) (Out Quint, In Out Quart).

## Contributing

The two contributions the structure expects: **new slide archetypes** (add a section to `references/layout.md` following the existing rule/example format) and **token-module adapters** (a generator that emits a `T` object from your design system; keep it a drop-in replacement for the starter's module). Keep `assets/starter-deck.tsx` passing `scripts/validate_dive.py` — CI treats that as the contract.

## License

MIT. See `LICENSE`.
