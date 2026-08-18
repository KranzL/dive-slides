# Troubleshooting

Ordered by how often each failure actually happens. Run `scripts/validate_dive.py` before every save — most of this table is preventable.

## Save/validation failures

| Symptom | Cause | Fix |
|---|---|---|
| Validator: unresolved import | Imported `@motherduck/wasm-client`, `@tanstack/react-query`, `react-dom`, a router, framer-motion, or any other package | Only `react`, `@motherduck/react-sql-query`, `recharts`, `lucide-react` resolve. Use the substitution table in SKILL.md constraint 2 |
| Save rejected: no default export | `const Deck = () => ...; export default Deck;` or a named export | Must be literally `export default function DeckName() { ... }` |
| Save rejected: syntax error | Unbalanced JSX, kebab-case SVG attributes (`stroke-width`), a stray `<style>` block | JSX SVG uses camelCase (`strokeWidth`, `markerEnd`, `textAnchor`); run the validator, then read the reported line |
| `MD_CREATE_DIVE`: subquery rejected | `content := read_text('deck.tsx')` passed directly | Arguments accept literals and `getvariable()` only: `SET VARIABLE content = (SELECT content FROM read_text('deck.tsx'));` then `content := getvariable('content')` |
| Deck saved via SQL renders broken | `MD_CREATE_DIVE` stores content without validation | Always run this skill's validator first; prefer `save_dive` (which validates) when the MCP server is connected |

## Blank or empty rendering

| Symptom | Cause | Fix |
|---|---|---|
| Every share-backed chart renders blank, no error | Malformed `REQUIRED_DATABASES`: string array, missing `export`, template literal/spread/call inside the literal — the server-side parser rejects it and the array parses as **empty** | Exactly one `export const REQUIRED_DATABASES = [{ type: "share", path: "md:_share/...", alias: "..." }];` — literal objects, string values, one line |
| Deck fails to transpile after copying a starter | Two `REQUIRED_DATABASES` declarations | Replace the starter's entry; never append a second |
| A number renders as nothing | BigInt/Decimal from DuckDB straight into JSX | Wrap every numeric read in `N()`; format dates in SQL |
| Query returns zero rows in the viewer but works in the CLI | Unqualified table names resolving against a different default database | Fully qualify: `"db"."schema"."table"` |
| Chart area empty, no error state shown | `data` treated as `{ rows }` | `data` IS the row array: `q.data ?? []` |

## State and navigation pitfalls

| Symptom | Cause | Fix |
|---|---|---|
| Deep link opens the deck on slide 1 | Slide index in `useState` instead of `useDiveState` | `const [slide, setSlide] = useDiveState("slide", 0)` |
| Shared URL opens a weird half-state | Transient UI (open drill-down, hovered element) stored in `useDiveState` | Only shareable state in dive state; transient UI in `useState` |
| Slide index out of range after editing the deck (URL says slide 17, deck now has 12) | State restored from URL is not re-clamped | Clamp in exactly one place: `const clamped = Math.min(Math.max(index, 0), slides.length - 1)` applied on every read, then navigate via one `goTo()` |
| State doesn't round-trip in the inline Claude preview | `view_dive` stubs `useDiveState` to plain `useState` | Not a bug in your deck. Test URL persistence in the MotherDuck UI |
| Arrow keys scroll the embed page instead of advancing | Default not prevented | `event.preventDefault()` for handled keys in the keydown listener |
| Space triggers the focused button AND advances | Both the window listener and the focused `<button>` fire | Let Space through to buttons (`if (target.tagName === "BUTTON" && e.key === " ") return;`) while arrows keep navigating |
| Transitions stutter when holding the arrow key | Keyframe-style remount animation restarting per keypress | Transition-driven wrapper per `motion.md` §5 — retargets mid-flight, never queues |

## Data and presentation surprises

| Symptom | Cause | Fix |
|---|---|---|
| Numbers differ from rehearsal in front of the room | Deck presents HEAD with live queries | Pin per `charts.md` §4: snapshot constants for narrative numbers, `endorsed` status + version pin for the deck |
| Refresh on stage shows stale data | Replica sync is ~1 minute | Expect the window; `REFRESH DATABASE <name>` in a query forces it, but the pinned constant is the real answer |
| Deck is slow to first paint | Heavy raw-rows queries reshaped in JS | Push aggregation into SQL (`charts.md` §1); return only chart-shaped rows |
| Viewer sees "database not found" | Share not attached for that viewer and `REQUIRED_DATABASES` missing or wrong alias | Declare the share; check `save_dive`'s `unshared_databases` warning; share org-wide via `share_dive_data` |

## Local preview quirks (blessed-dives `.dive-preview/`)

| Symptom | Cause | Fix |
|---|---|---|
| Vite: "does not provide an export named `useDiveState`" | The shim (`src/md-sdk.tsx`) implements only `useSQLQuery`/connection hooks | Add stubs to the shim (they are preview-only, stripped nowhere, harmless): `export function useDiveState<T>(_key: string, init: T) { return useState(init); }` and `export function useExport() { return undefined; }` |
| `exportAs` undefined in preview | Shim doesn't implement exports | Expected — the deck guards with `typeof exportAs === "function"`; verify exports in the MotherDuck UI |
| Everything vertical-stacks in a sandboxed viewer while inline styles look fine | That viewer's Tailwind failed to load — irrelevant to this skill's decks (no classes), but explains broken *other* dives you compare against | Inline styles are the point: they render identically everywhere |

## When a constraint fights you

- "I need a second file" → you need a second top-level function in the same file. Slides are entries in the `slides` array; primitives live above it.
- "I need framer-motion" → the deck's one transition wrapper (`motion.md` §5) covers slide motion; anything fancier fails the should-it-animate gate anyway.
- "I need a media query" → `clamp()`, viewport units, and grid `minmax()` are value-level and legal; decks target one aspect ratio, not responsive reflow.
- "I need `:hover`" → decks are keyboard-driven; if a control truly needs hover affordance, `onMouseEnter`/`onMouseLeave` state on that one element.
- "I need this exact brand font via `@font-face`" → not available without a stylesheet; use the closest platform-safe stack in the token module and note the substitution to the user.
