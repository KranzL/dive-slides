# Layout: editorial doctrine and the slide archetype cookbook

Editorial doctrine adapted from [cathrynlavery/diagram-design](https://github.com/cathrynlavery/diagram-design) (MIT) — a diagram system whose rules transfer directly to exec decks, because exec decks are half diagrams and all editing.

All examples use the deck's token module `T` and shared primitives (`SlideFrame`, `Eyebrow`) defined at the top of the deck file — see `assets/starter-deck.tsx` for the canonical definitions. Every example is inline-style-only and validator-clean.

## 1. The doctrine

**The highest-quality move is deletion.** A slide is done when nothing can be removed, not when everything is added. Before finishing any slide, run the remove test: Can I remove any element and still make the point? Can I merge two elements that always travel together? Can I remove a label that color or position already communicates?

**Accent is editorial, not decoration.** One accent color, **1–2 focal elements per slide**: the number that matters, the highlighted bar, the one arrow the audience should follow. Neutrals carry the deck; accent marks the takeaway. Accent on five elements is accent on none. If you are tempted to accent a third thing, you have not decided what the slide is about.

**Density budget: ~4/10.** Enough to be complete, not so much it needs a guided tour. Above ~9 distinct elements (headings, bullets, chart, callouts, diagram nodes all count), it is two slides. A deck of 24 quiet slides beats a deck of 12 loud ones — slides are free, attention is not.

**Semantic pattern before visual type.** Decide what the audience must *understand* from the slide, then pick the layout:

| The audience must understand… | Archetype |
|---|---|
| We are starting / what this deck is | Title |
| We changed topic | Section divider |
| One fact, viscerally | Statement / big number |
| A short argument | Prose / bullets |
| A comparison or pairing | Two-column |
| A trend or distribution, immersively | Full-bleed chart |
| A number's trajectory AND what to do about it | Chart-with-takeaway |
| A structure, sequence, or system | Diagram |
| What happens next | Closing |

If two archetypes seem right, pick the one matching the dominant message. If a slide needs both a chart and a diagram, it is two slides.

## 2. Slide anatomy

Every content slide renders inside `SlideFrame`, which owns: full-bleed background (`T.color.bg`), consistent padding (`clamp(32px, 5vw, 72px)`), the optional eyebrow (mono, uppercase, tracked — section context), and vertical composition. Slides never set their own outer padding or background — that uniformity is what makes a deck read as one document.

Type is set from the token scale and only the token scale. Slides project: body text below `clamp(16px, 1.8vw, 22px)` is unreadable from the back of the room. When in doubt, one size larger and one sentence shorter.

## 3. The archetype cookbook

Each archetype below lists its rules and a complete `render` implementation for the `slides` array (`{ id, title, layout, notes?, render }`).

### 3.1 Title

Rules: deck title, one support line, optional meta line (date, presenter). Nothing else — no logos grid, no agenda. Accent on zero or one word. This slide owns one of the deck's two delight spells (see `motion.md` §6).

```tsx
{
  id: "title", title: "Q3 Business Review", layout: "title",
  notes: "Welcome; one sentence on why we're here.",
  render: () => (
    <SlideFrame align="center">
      <div style={{ fontFamily: T.font.display, fontSize: T.type.display, fontWeight: 700, color: T.color.ink, letterSpacing: "-0.02em", lineHeight: 1.05 }}>
        Q3 Business Review
      </div>
      <div style={{ fontFamily: T.font.text, fontSize: T.type.h3, color: T.color.muted, marginTop: T.space(4) }}>
        Revenue, retention, and the path to Q4
      </div>
      <div style={{ fontFamily: T.font.mono, fontSize: T.type.small, color: T.color.soft, marginTop: T.space(8), letterSpacing: "0.08em" }}>
        OCTOBER 2026
      </div>
    </SlideFrame>
  ),
}
```

### 3.2 Section divider

Rules: section number (mono, muted), section name (display size), at most one orienting phrase. Generous emptiness is the point — the divider is a breath. Consistent treatment across all dividers in the deck.

```tsx
render: () => (
  <SlideFrame align="center">
    <div style={{ fontFamily: T.font.mono, fontSize: T.type.body, color: T.color.accent, letterSpacing: "0.14em" }}>02</div>
    <div style={{ fontFamily: T.font.display, fontSize: T.type.h1, fontWeight: 700, color: T.color.ink, marginTop: T.space(3) }}>
      Retention
    </div>
  </SlideFrame>
)
```

### 3.3 Statement / big number

Rules: one number or one sentence, full stop. The number gets the accent (this is the canonical accent use). One qualifying line beneath in muted. If the number is live, it still reads as one number — loading skeleton sized to the final digits, never a spinner (see `charts.md`).

```tsx
render: () => {
  const q = useSQLQuery(`SELECT round(sum(revenue) / 1e6, 1) AS rev_m FROM "db"."main"."monthly"`);
  const v = q.data?.[0] ? `$${N(q.data[0].rev_m)}M` : null;
  return (
    <SlideFrame align="center" eyebrow="REVENUE">
      {q.isError ? <QueryError error={q.error} /> : (
        <div style={{ fontFamily: T.font.display, fontSize: T.type.giant, fontWeight: 700, color: T.color.accent, lineHeight: 1, minHeight: "1em" }}>
          {v ?? <Skeleton w="4.2em" h="1em" />}
        </div>
      )}
      <div style={{ fontFamily: T.font.text, fontSize: T.type.h3, color: T.color.muted, marginTop: T.space(5) }}>
        Trailing-twelve-month revenue, up 34% year over year
      </div>
    </SlideFrame>
  );
}
```

### 3.4 Prose / bullets

Rules: max 5 bullets, ideally 3. Each bullet is one line on a projector — if it wraps twice, it is prose pretending to be a bullet. No sub-bullets, ever: a sub-bullet is a new slide or a deleted thought. Accent on at most one bullet's lead word if one bullet *is* the takeaway.

```tsx
render: () => (
  <SlideFrame eyebrow="WHAT CHANGED" title="Three moves drove the quarter">
    <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: T.space(5), maxWidth: "26em" }}>
      {[
        ["Pricing", "Usage tiers replaced flat seats in June"],
        ["Onboarding", "Time-to-first-query fell from 9 days to 2"],
        ["Enterprise", "Two lighthouse logos closed in September"],
      ].map(([lead, rest]) => (
        <li key={lead} style={{ fontFamily: T.font.text, fontSize: T.type.h3, color: T.color.ink, lineHeight: 1.4 }}>
          <span style={{ fontWeight: 650 }}>{lead}.</span>{" "}
          <span style={{ color: T.color.muted }}>{rest}</span>
        </li>
      ))}
    </ul>
  </SlideFrame>
)
```

### 3.5 Two-column

Rules: exactly two columns (a third column is a table, and a table is a handout, not a slide). Columns may be asymmetric (`1.2fr 1fr`) when one side leads. Max 3 items per column. Use for before/after, plan/actual, us/them.

```tsx
render: () => (
  <SlideFrame eyebrow="PRICING" title="Flat seats vs. usage tiers">
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: T.space(8), alignItems: "start" }}>
      {[
        ["Before", ["$49 per seat", "Growth capped by headcount", "Renewal = negotiation"], T.color.muted],
        ["After", ["Pay for queries run", "Grows with actual usage", "Renewal = automatic"], T.color.ink],
      ].map(([head, items, color]) => (
        <div key={head as string} style={{ borderTop: `2px solid ${head === "After" ? T.color.accent : T.color.hairline}`, paddingTop: T.space(4) }}>
          <div style={{ fontFamily: T.font.mono, fontSize: T.type.small, letterSpacing: "0.12em", color: T.color.soft }}>{(head as string).toUpperCase()}</div>
          <ul style={{ margin: `${T.space(3)}px 0 0`, padding: 0, listStyle: "none", display: "grid", gap: T.space(3) }}>
            {(items as string[]).map((it) => (
              <li key={it} style={{ fontFamily: T.font.text, fontSize: T.type.body, color: color as string, lineHeight: 1.45 }}>{it}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  </SlideFrame>
)
```

### 3.6 Full-bleed chart

Rules: the chart is the slide. Title above, nothing beside. One series accented only if the slide's point is that series; otherwise ink/neutrals. Axis text at slide scale (14px+), not dashboard scale. Everything else per `charts.md` (SQL does the aggregation, sized skeleton, explicit error state).

### 3.7 Chart-with-takeaway — the archetype exec decks actually need

Rules: chart on one side (~60–65%), one-sentence "so what" on the other. The takeaway is a *decision-shaped sentence* ("Concentration risk is falling; keep the discount"), not a caption ("Revenue by month"). The takeaway text — not the chart — is where the accent goes, unless the chart highlights the one bar the sentence is about (then that bar is the accent and the text stays ink). Max one annotation inside the chart.

```tsx
render: () => {
  const q = useSQLQuery(`
    SELECT strftime(month, '%b') AS label, round(rev / 1e6, 2) AS rev_m
    FROM "db"."main"."monthly_revenue" ORDER BY month
  `);
  const rows = (q.data ?? []).map((r) => ({ label: String(r.label), rev: N(r.rev_m) }));
  return (
    <SlideFrame eyebrow="REVENUE" title="The June pricing change bent the curve">
      <div style={{ display: "grid", gridTemplateColumns: "1.6fr 1fr", gap: T.space(8), alignItems: "center", flex: 1, minHeight: 0 }}>
        <ChartBlock query={q} height="100%">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 4, left: 8 }}>
              <XAxis dataKey="label" tick={{ fontSize: 14, fill: T.color.muted, fontFamily: T.font.text }} tickLine={false} axisLine={{ stroke: T.color.hairline }} />
              <YAxis tickFormatter={(v) => `$${v}M`} tick={{ fontSize: 14, fill: T.color.muted, fontFamily: T.font.text }} tickLine={false} axisLine={false} width={52} />
              <Bar dataKey="rev" fill={T.color.ink} radius={[3, 3, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </ChartBlock>
        <div style={{ fontFamily: T.font.text, fontSize: T.type.h3, color: T.color.ink, lineHeight: 1.35, borderLeft: `3px solid ${T.color.accent}`, paddingLeft: T.space(5) }}>
          Monthly revenue has grown every month since the June pricing change — the tiers are working.
        </div>
      </div>
    </SlideFrame>
  );
}
```

### 3.8 Diagram slide

Where a slide *is* a diagram — architecture, timeline, layer stack, quadrant, funnel — draw it as inline SVG in JSX. Full rules in §4.

### 3.9 Closing

Rules: the ask or the next step, stated once, big. Optionally the presenter's contact in mono at the bottom. This slide owns the deck's other delight spell — one element, one flourish, once. Never end on "Questions?" in 200pt — end on what you want to happen.

```tsx
render: () => (
  <SlideFrame align="center">
    <div style={{ fontFamily: T.font.display, fontSize: T.type.h1, fontWeight: 700, color: T.color.ink, maxWidth: "16em", lineHeight: 1.15 }}>
      Approve the Q4 hiring plan by <span style={{ color: T.color.accent }}>Friday</span>
    </div>
    <div style={{ fontFamily: T.font.mono, fontSize: T.type.small, color: T.color.soft, marginTop: T.space(10), letterSpacing: "0.08em" }}>
      revops@example.com
    </div>
  </SlideFrame>
)
```

## 4. Diagram slides — diagram-design's rules, adapted to SVG-in-JSX

The single-file constraint means diagrams are inline `<svg>` elements in the slide's `render`. JSX SVG uses camelCase attributes (`strokeWidth`, `strokeDasharray`, `markerEnd`, `textAnchor`) — a copy-paste from raw SVG with kebab-case attributes will not compile.

### Universal rules (non-negotiable, from diagram-design)

1. **Complexity budget: max 9 nodes, 12 arrows, 2 accent elements.** Over budget = two slides (overview + detail).
2. **Slide-scale type.** A projected diagram gets node names at 16–18px sans (`T.font.text`, weight 600) and technical sublabels at 12–13px mono — not the 12px/9px of a document diagram. Scaling the canvas without scaling the type is how projected diagrams end up unreadable.
3. **Arrows draw before boxes** (z-order puts lines behind nodes), and **orthogonal elbows only**: never a diagonal line between nodes that don't share an axis; every bend is a quarter-arc, `r=8` (`path d="M x1 y1 H bend-8 a8 8 0 0 1 8 8 V y2 ..."` style). Straight lines only between axis-aligned endpoints.
4. **Every arrow label gets an opaque mask rect** (`fill={T.color.bg}`) behind it and a **6–10px visible gap** between mask and stroke — a label sitting on its line hides the connection. ≤14 characters, mono, uppercase, centered on the segment midpoint. No vertical `writing-mode` text.
5. **No two connectors overlap or share an attach point.** Fan attach points ≥12px apart along a shared edge; offset parallel runs ≥12px; reroute around non-endpoint boxes (dashed `4,3` transit only when geometrically unavoidable).
6. **4px grid.** Coordinates, dimensions, gaps divisible by 4. Border radius 4–8. Stroke widths 1–1.5. **No shadows — borders carry depth.** No glow, no gradients.
7. **Node treatments** map to the token module: focal (≤2) = `T.color.accentTint` fill + `T.color.accent` stroke; standard = white fill + `T.color.ink` stroke; store/state = ink at 5% fill + `T.color.muted` stroke; external = ink at 3% fill + ink at 30% stroke; optional/async = dashed `4,3` stroke.
8. **Legend, if needed at all, is a single horizontal strip at the bottom** — never floating in the diagram. On a slide, prefer deleting the legend: with ≤9 nodes the treatments should be self-evident.
9. **Accessibility**: give the `<svg>` `role="img"` and an `aria-label` naming what it shows ("Data flow from ingestion through the warehouse to the deck").
10. **Unique marker IDs per slide** (`id="arrow-arch"`, `id="arrow-arch-accent"`) — two diagram slides with colliding `<marker id="arrow">` definitions will silently steal each other's arrowheads.

### Per-type rules

- **Architecture** (components + connections): route left-to-right in the reading direction of the data; group with one containing zone max; the focal node is the one the slide's title is about.
- **Timeline** (events in time): one horizontal axis line, events as ticks + labels alternating above/below only if crowded; accent on the *one* event the deck is arguing about; max 8 events.
- **Layer stack** (abstraction levels): max 6 layers, full-width rects, equal heights unless one layer is the point (then it gets modest extra height AND the accent — that's the one accent); labels inside layers, left-aligned.
- **Quadrant** (two-axis positioning): axes in ink at 1–1.2px with outward markers; **one single word per axis tip**, mono, uppercase, tracked, placed beyond the arrow tips — no "HIGH/LOW", no glyphs; max 12 items; accent on 1 item or 1 quadrant, not both.
- **Funnel / pyramid** (ranked or conversion): max 6 layers; **accent on ONE layer only** — the conversion layer or the bottleneck; print the number in each layer, mono.

### The escape hatch

If the diagram wants more than 9 nodes, or precise auto-layout, it does not belong in a slide — link out to a dedicated Dive and keep the slide at overview altitude. Would a two-column slide or a bar chart make the same point? Then it is not a diagram slide.
