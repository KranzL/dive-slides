# Motion: transitions, easing, delight budget, reduced motion

Doctrine adapted from Emil Kowalski's animation skills ([emilkowalski/skills](https://github.com/emilkowalski/skills), MIT) to the Dive constraint set: inline style objects only, so there are no keyframes, no `@starting-style`, no media queries — everything here is a CSS `transition` string in a style object, driven by React state, plus `matchMedia` in an effect. That constraint is not a loss for a deck. Transitions retarget from the current value, which is exactly what rapid slide navigation needs.

## 1. The should-it-animate gate

Frequency determines the budget. Decide the tier before touching a duration.

| How often the presenter/audience triggers it | Budget |
|---|---|
| Rapid-fire while talking (arrow-key advancement, holding a key, flipping back and forth) | Near-imperceptible motion or none. Must be interruptible. Never queue. |
| Occasional (a deliberate slide change, opening presenter notes, expanding a drill-down) | Standard animation: 200–300ms, one transition |
| Once per deck (title slide on load, final slide, a chart's first reveal) | The delight budget lives here — and only here |
| Every render (loading states, data refresh, chart re-render on state change) | No motion. A skeleton is a static object, not a pulse parade. |

Keyboard-initiated rapid actions are a disqualifier, not a judgment call. A presenter advancing 20 slides in 15 seconds must never watch animations finish. If a request fails this gate, the correct implementation is zero lines of transition code.

## 2. Name the purpose or don't build it

Every animation in a deck must be nameable as exactly one of:

- **Feedback** — the deck heard the keypress (the slide moved)
- **Spatial consistency** — advance moves content left/up, back reverses; the deck feels like a physical sequence
- **State indication** — notes panel opening, drill-down expanding
- **Preventing a jarring change** — a chart's data swap crossfading instead of teleporting
- **Delight** — allowed only at the once-per-deck tier (§6)

"Looks cool" on every slide transition is how decks become seasick. If you cannot name the purpose in one of those five words, delete the animation.

Also check **function**: numbers the audience is reading must not move for style. No ticker-tape counters on the money slide, no drifting backgrounds behind a chart.

## 3. Properties: `transform` and `opacity` only

They skip layout and paint and run on the GPU. Animating `width`/`height`/`margin`/`top`/`left` triggers layout on every frame — on a projector-connected laptop that is visible jank.

- **Never `scale(0)`.** Nothing in the real world appears from nothing. Slides are large surfaces: enter from `scale(0.96–0.98)` + `opacity: 0` (small UI elements can go as low as 0.9; a full slide at 0.9 looks like a zoom effect, not a settle).
- **Percentages in `translate()`** over hardcoded pixels — `translateX(3%)` scales with the slide, 24px does not.
- Both properties in one `transition` string, same duration and curve, so they arrive together.

## 4. Easing and duration tokens

These ship in the deck's token module. Values verified against [easing.dev](https://easing.dev) (Out Quint, In Out Quart); the selection and the "built-in easings are too weak" doctrine come from emilkowalski/skills (MIT).

```ts
const motion = {
  easeOut: "cubic-bezier(0.23, 1, 0.32, 1)",
  easeInOut: "cubic-bezier(0.77, 0, 0.175, 1)",
  slideMs: 240,
  uiMs: 160,
  revealMs: 600,
};
```

`easeOut` is the strong ease-out for entrances, exits, and slide transitions; `easeInOut` is for elements moving while on screen; `slideMs` is the slide transition; `uiMs` covers the notes panel, drill-downs, and small UI; `revealMs` exists only for the once-per-deck delight tier.

Rules:

- **`ease-out` for everything entering or exiting.** It starts fast — the moment the user is watching.
- **`ease-in-out` only for movement of an element that stays on screen.**
- **Never `ease-in` on UI.** It delays the exact moment the user cares about; `ease-out` at 200ms *feels* faster than `ease-in` at 200ms.
- **Never invent a bezier.** Take curves from easing.dev / easings.co.
- **Slide transitions live in the 200–300ms band.** That reads as authoritative. 400ms+ feels sluggish by slide three of twenty; 100ms reads as a glitch. UI motion inside a slide stays under 300ms, usually 120–200ms.

## 5. The transition wrapper — one, interruption-safe, direction-aware

One wrapper component owns all slide motion. Slides never carry their own `transition` styles.

The pattern: an inner component keyed on the slide index, so every slide change is a fresh mount whose `entered` state starts `false`, flips to `true` after a double `requestAnimationFrame`, and drives a plain transition. Two details are load-bearing:

- **The `key` and the entering state live in the same component.** Keying an inner div while the flag lives outside paints the new slide fully visible for a frame, then fades it out and back in — a flicker-pulse on every keypress.
- **Double rAF, not single.** A single `requestAnimationFrame` can fire before the browser has painted the entering styles, so the transition never runs and the slide snaps.

Because the style is a transition (not keyframes), a keypress mid-flight retargets from the current rendered value instead of restarting — rapid arrow keys can never queue or stutter.

```tsx
function useEntered(): boolean {
  const [entered, setEntered] = useState(false);
  useEffect(() => {
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setEntered(true));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, []);
  return entered;
}

function SlideTransitionInner({ dir, reduced, children }: {
  dir: 1 | -1; reduced: boolean; children: React.ReactNode;
}) {
  const entered = useEntered();
  const off = reduced ? 0 : dir * 2.5;
  return (
    <div
      style={{
        position: "absolute", inset: 0,
        opacity: entered ? 1 : 0,
        transform: entered ? "translateX(0%)" : `translateX(${off}%)`,
        transition: reduced
          ? `opacity ${motion.slideMs}ms ${motion.easeOut}`
          : `opacity ${motion.slideMs}ms ${motion.easeOut}, transform ${motion.slideMs}ms ${motion.easeOut}`,
      }}
    >
      {children}
    </div>
  );
}

function SlideTransition({ index, dir, reduced, children }: {
  index: number; dir: 1 | -1; reduced: boolean; children: React.ReactNode;
}) {
  return (
    <SlideTransitionInner key={index} dir={dir} reduced={reduced}>
      {children}
    </SlideTransitionInner>
  );
}
```

- **Direction-aware**: the deck shell tracks `dir` (advance = `1`, back = `-1`) when it changes the index. Advancing, the incoming slide arrives from the right (`translateX(2.5%)` → `0`); going back, from the left. Content moves opposite to reading direction on advance — the deck feels like a strip of paper, not a shuffle.
- **Exit the way it entered.** With a remount-per-index wrapper the outgoing slide simply unmounts — acceptable at 240ms because the incoming fade covers it. If you add explicit exits, they mirror the entrance path exactly.
- **A 2–3% offset is the whole trick.** Bigger offsets (20%+) turn navigation into a carousel; the audience should feel direction, not watch travel.

## 6. The delight budget

[Design Spells](https://designspells.com) catalogs the details that make Figma-, Apple-, and Airbnb-tier products feel magic. Read the entries and one pattern repeats: **the spell is rare.** It fires on a first launch, an empty state, a completed task — never on the interaction the user performs two hundred times a day.

For a deck: **one or two spells, at the beginning or the end, subtle enough that the audience feels them without noticing them.**

Sanctioned spells:

- **The title slide settles.** On first mount only: title fades up 12px over ~600ms with `easeOut`, subtitle follows ~80ms later. Runs once per page load — never when navigating back to slide 0.
- **The first chart grows in once.** Recharts animates bars/lines on mount by default; leave it on for the chart's *first* reveal and disable it after (`isAnimationActive={!hasRevealed}` with a ref that flips true). A chart that re-grows every time the presenter revisits the slide is a metronome, not a spell.
- **One earned flourish on the closing slide** — a hairline rule drawing itself in, an accent word fading to the accent color. One element, once.

Everything else in the deck moves at the standard tier or not at all. If you are adding a third spell, you have stopped decorating the deck and started decorating the spells.

## 7. Stagger — only where content is read as a sequence

A statement slide's headline and support line may stagger 60–80ms apart on entrance. Never stagger bullets on every slide — at slide twelve the audience is waiting for text they already saw coming. If a slide's content staggers, the total must still finish inside ~350ms.

## 8. Reduced motion ships with the deck, not as a follow-up

Inline styles cannot hold a media query, but the constraint prohibits selectors, not knowledge: read the preference with `matchMedia` in an effect and pass it down.

```tsx
function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return reduced;
}
```

When `reduced` is true: slide transitions collapse to opacity-only (no transform), delight spells become instant, and Recharts mount animations are off (`isAnimationActive={false}`). Reduced motion means fewer and gentler — keep the short crossfade that aids comprehension, drop everything that travels.

## 9. Never ship (deck edition)

| Never | Instead |
|---|---|
| `transition: 'all ...'` | Name the exact properties: `opacity`, `transform` |
| `scale(0)` entrance | `scale(0.96–0.98)` + `opacity: 0` |
| `ease-in`, or bare built-in `ease-out`, on a slide transition | `cubic-bezier(0.23, 1, 0.32, 1)` |
| Slide transition over 300ms | 200–300ms |
| Animation that queues under rapid arrow keys | Transition-based wrapper (§5) — retargets, never queues |
| Different transition styles on different slides | One wrapper owns all slide motion |
| Chart grow-in on every visit to the slide | Once, on first reveal (§6) |
| Pulsing skeletons, spinners with personality | Static skeleton blocks sized to the final layout |
| Motion on data the audience is reading | Nothing moves on the money slide |
| Missing reduced-motion handling | `matchMedia` hook (§8), opacity-only fallback |
| A third delight spell | Two, at the edges of the deck |
