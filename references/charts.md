# Charts: Recharts in slides, SQL shaping, pinning, loading and error states

The differentiator of a Dive deck is that chart slides query the warehouse live through `useSQLQuery`. That is also its sharpest edge: a live number can be wrong, slow, or different from what you rehearsed. This reference covers both halves.

## 1. Aggregation lives in SQL

The query returns exactly the rows the chart draws — one row per bar, per point, per slice. Never ship raw rows to JS and reduce them in the component: the warehouse is better at it, the payload stays small, and the component stays readable.

```tsx
const q = useSQLQuery(`
  WITH months AS (
    SELECT unnest(generate_series(
      date_trunc('month', current_date - interval '11 months'),
      date_trunc('month', current_date),
      interval '1 month'
    )) AS month
  )
  SELECT
    strftime(m.month, '%b') AS label,
    coalesce(round(sum(o.amount) / 1e6, 2), 0) AS revenue_m
  FROM months m
  LEFT JOIN "db"."main"."orders" o ON date_trunc('month', o.order_date) = m.month
  GROUP BY m.month ORDER BY m.month
`);
const rows = (q.data ?? []).map((r) => ({ label: String(r.label), revenue: N(r.revenue_m) }));
```

Rules that keep this robust:

- **Dense axes in SQL.** The `generate_series` scaffold guarantees a bar for every month even when a month had no orders — a chart with silently missing categories misleads the room.
- **`N()` every numeric, `String()` every label.** DuckDB values can arrive as BigInt/Decimal wrappers; unguarded BigInt in JSX renders blank.
- **Dates formatted in SQL** (`strftime`), units scaled in SQL (`/ 1e6`), rounding in SQL. The component formats, never computes.
- **Fully qualified `"db"."schema"."table"` names**, always.
- **Deterministic query strings.** The SQL string is the cache key. When a slide's query depends on state (a drill-down), interpolate the state value in one place and keep the rest of the string stable.
- **`enabled` for conditional queries.** A drill-down's query runs only when open: `useSQLQuery(sql, { enabled: expanded })`.

## 2. Recharts at slide scale

- `ResponsiveContainer` with `width="100%" height="100%"` inside a container the slide's grid sizes (`minHeight: 0` on grid children so the chart can shrink).
- Axis ticks at 14px+ with `T.color.muted` fill and the deck's font; `tickLine={false}`; `axisLine` hairline or none. A slide chart is not a dashboard chart — fewer ticks, bigger type, no grid unless the audience must read values off the chart.
- Series colors from the token module: neutrals (`T.color.ink`, `T.color.chart` grays) carry the chart; `T.color.accent` marks at most one series, bar, or reference line — the one the takeaway sentence is about. Highlight one bar via `<Cell>`:

```tsx
<Bar dataKey="revenue" radius={[3, 3, 0, 0]} isAnimationActive={false}>
  {rows.map((r) => (
    <Cell key={r.label} fill={r.label === "Jun" ? T.color.accent : T.color.ink} />
  ))}
</Bar>
```

- `isAnimationActive={false}` everywhere except a chart's once-per-deck first reveal (`motion.md` §6). A chart that re-grows every revisit is a metronome.
- Tooltips are for the presenter's mouse, not the audience: keep the default styling quiet (`contentStyle={{ fontSize: 14, fontFamily: T.font.text }}`) or omit the tooltip on projected decks.
- Max one `ReferenceLine` per chart (target, last year), labeled in mono.

## 3. Loading and error states are designed, not defaulted

A spinner on the money slide is a designed-around failure mode. Every query slide handles three states, and the shared `ChartBlock` primitive owns them so no slide invents its own:

```tsx
function ChartBlock({ query, height, children }: {
  query: { isLoading: boolean; isError: boolean; error: Error | null };
  height: number | string;
  children: React.ReactNode;
}) {
  if (query.isError) return <QueryError error={query.error} height={height} />;
  if (query.isLoading) return <Skeleton w="100%" h={height} />;
  return <div style={{ width: "100%", height }}>{children}</div>;
}
```

- **Skeletons are sized to the chart's final dimensions** — a static block in `T.color.skeleton`, no pulse. The slide's layout must not reflow when data lands.
- **Errors state what failed and what to do**, quietly: the query name, one line of the error, in `T.color.muted` on a hairline-bordered block — never a red wall of stack trace in front of an audience. The presenter sees enough to say "the warehouse is refreshing; the pinned number on the previous slide stands."
- Big-number slides reserve the number's box (`minHeight: "1em"`, skeleton sized to the digits) for the same reason.

## 4. Pinning: rehearse and present the same numbers

Live is a feature during Q&A and a liability during the narrative. Mandatory guidance for every generated deck:

1. **Narrative-critical numbers get snapshotted into constants** before the meeting. The headline "34% YoY" the whole deck argues for does not change between rehearsal and delivery:

```tsx
const PINNED = { yoyGrowthPct: 34, asOf: "2026-10-14" };
```

   Render the pinned value on the statement slide with its `asOf` date in mono small print; let *supporting* charts stay live. Alternatively query a published snapshot table your pipeline writes (`"db"."reporting"."kpi_snapshot"`) instead of the raw tables.
2. **Version-pin the Dive itself for presenting.** Every save creates a version. Before the meeting: save final, note `current_version` from `list_dives`, set status `endorsed`. Present that version — via an embed session pinned with `version` (Business plan), or by presenting from the UI without saving further edits. Never present HEAD while a teammate can push an update mid-meeting.
3. **Know the sync window.** Embedded/replica-served Dives sync with the writer about once a minute; `REFRESH DATABASE <name>` inside a query forces freshness. Do not hit refresh on stage expecting an instant change — and do not be surprised when Q&A numbers moved since the narrative slide (that is what the pinned constant is for).

## 5. Exports on data slides

Where the audience will want the numbers (the appendix table, the by-category breakdown), add an export button wired to `exportAs` from that slide's `useSQLQuery` result:

```tsx
const q = useSQLQuery(sql);
const exportAs = (q as { exportAs?: (format: "csv" | "json" | "parquet" | "xlsx") => void }).exportAs;
{typeof exportAs === "function" && (
  <button type="button" onClick={() => exportAs("csv")} style={exportButtonStyle}>
    Export CSV
  </button>
)}
```

Guard with `typeof exportAs === "function"`: local preview shims may not implement it. Style the button quiet (mono, small, hairline border) — it is a service, not a feature. One export button per deck is usually right; a deck with five export buttons is a dashboard wearing a suit.

## 6. Query inventory discipline

A deck fires all mounted queries; keep the count honest:

- One query per data slide, not per visual element. A KPI strip is one query returning one row.
- Slides render only when active in the deck shell, so a slide's queries run when it is shown — and may run again on a revisit. That is fine when queries return chart-shaped aggregates and skeletons are sized (no reflow, sub-second fill); it is not fine for raw-rows queries, which is one more reason aggregation lives in SQL.
- If two slides need the same aggregate at different grains, prefer two exact queries over one broad query reshaped in JS.
