import { useCallback, useEffect, useState } from "react";
import { useSQLQuery, useDiveState } from "@motherduck/react-sql-query";
import { Bar, BarChart, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export const REQUIRED_DATABASES = [{ type: "share", path: "md:_share/eastlake/06fa503c-07d5-4097-b272-58f0cc0f1fdf", alias: "eastlake" }];

const T = {
  color: {
    bg: "#FAFAF7",
    surface: "#FFFFFF",
    ink: "#1A1A1A",
    muted: "#5F5F58",
    soft: "#8F8F86",
    hairline: "rgba(26,26,26,0.14)",
    skeleton: "rgba(26,26,26,0.07)",
    accent: "#C74E14",
    accentTint: "rgba(199,78,20,0.08)",
    chart: ["#1A1A1A", "#8F8F86", "#C9C9C2"],
  },
  font: {
    display: "'Inter', 'Helvetica Neue', system-ui, -apple-system, sans-serif",
    text: "'Inter', 'Helvetica Neue', system-ui, -apple-system, sans-serif",
    mono: "'SF Mono', 'Cascadia Code', Menlo, Consolas, monospace",
  },
  type: {
    giant: "clamp(72px, 13vw, 152px)",
    display: "clamp(44px, 7.5vw, 88px)",
    h1: "clamp(36px, 5.5vw, 64px)",
    h2: "clamp(26px, 3.6vw, 40px)",
    h3: "clamp(19px, 2.4vw, 28px)",
    body: "clamp(16px, 2vw, 22px)",
    small: "clamp(12px, 1.4vw, 15px)",
  },
  space: (n: number) => n * 4,
  radius: { sm: 4, md: 8 },
  motion: {
    easeOut: "cubic-bezier(0.23, 1, 0.32, 1)",
    easeInOut: "cubic-bezier(0.77, 0, 0.175, 1)",
    slideMs: 240,
    uiMs: 160,
    revealMs: 600,
  },
};

const PINNED = {
  asOf: "2026-08-18",
  takeaway: "Revenue holds a steady climb into Q4 planning",
};

type Row = Record<string, unknown>;

const N = (v: unknown): number => (v != null ? Number(v) : 0);

const rowsOf = (d: unknown): Row[] => (Array.isArray(d) ? (d as Row[]) : []);

const fmtMoney = (n: number): string =>
  n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(0)}K` : `$${Math.round(n)}`;

function useReducedMotion(): boolean {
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

const revealFlags: Record<string, boolean> = {};

function useOncePerLoad(key: string): boolean {
  const first = !revealFlags[key];
  useEffect(() => {
    revealFlags[key] = true;
  }, [key]);
  return first;
}

function Skeleton({ w, h }: { w: number | string; h: number | string }) {
  return <div style={{ width: w, height: h, background: T.color.skeleton, borderRadius: T.radius.sm }} />;
}

function QueryError({ error, height }: { error: Error | null; height?: number | string }) {
  return (
    <div
      style={{
        height: height ?? "auto",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: T.space(2),
        border: `1px solid ${T.color.hairline}`,
        borderRadius: T.radius.md,
        padding: T.space(6),
      }}
    >
      <div style={{ fontFamily: T.font.text, fontSize: T.type.body, color: T.color.ink, fontWeight: 600 }}>
        This number is unavailable right now
      </div>
      <div
        style={{
          fontFamily: T.font.mono,
          fontSize: T.type.small,
          color: T.color.muted,
          maxHeight: "3em",
          overflow: "hidden",
        }}
      >
        {error ? error.message : "Query failed"}
      </div>
    </div>
  );
}

function ChartBlock({
  query,
  height,
  children,
}: {
  query: { isLoading: boolean; isError: boolean; error: Error | null };
  height: number | string;
  children: React.ReactNode;
}) {
  if (query.isError) return <QueryError error={query.error} height={height} />;
  if (query.isLoading) return <Skeleton w="100%" h={height} />;
  return <div style={{ width: "100%", height }}>{children}</div>;
}

function SlideFrame({
  align,
  eyebrow,
  title,
  children,
}: {
  align?: "center" | "start";
  eyebrow?: string;
  title?: string;
  children?: React.ReactNode;
}) {
  const centered = align === "center";
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        flexDirection: "column",
        justifyContent: centered ? "center" : "flex-start",
        alignItems: centered ? "center" : "stretch",
        textAlign: centered ? "center" : "left",
        padding: "clamp(32px, 7vh, 80px) clamp(32px, 7vw, 96px) clamp(72px, 12vh, 120px)",
        background: T.color.bg,
        overflow: "hidden",
      }}
    >
      {eyebrow ? (
        <div
          style={{
            fontFamily: T.font.mono,
            fontSize: T.type.small,
            color: T.color.soft,
            letterSpacing: "0.14em",
            marginBottom: T.space(4),
          }}
        >
          {eyebrow}
        </div>
      ) : null}
      {title ? (
        <div
          style={{
            fontFamily: T.font.display,
            fontSize: T.type.h2,
            fontWeight: 700,
            color: T.color.ink,
            letterSpacing: "-0.01em",
            lineHeight: 1.15,
            marginBottom: T.space(8),
            maxWidth: "22em",
          }}
        >
          {title}
        </div>
      ) : null}
      {children}
    </div>
  );
}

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

function SlideTransitionInner({
  dir,
  reduced,
  children,
}: {
  dir: 1 | -1;
  reduced: boolean;
  children: React.ReactNode;
}) {
  const entered = useEntered();
  const off = reduced ? 0 : dir * 2.5;
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        opacity: entered ? 1 : 0,
        transform: entered ? "translateX(0%)" : `translateX(${off}%)`,
        transition: reduced
          ? `opacity ${T.motion.slideMs}ms ${T.motion.easeOut}`
          : `opacity ${T.motion.slideMs}ms ${T.motion.easeOut}, transform ${T.motion.slideMs}ms ${T.motion.easeOut}`,
      }}
    >
      {children}
    </div>
  );
}

function SlideTransition({
  index,
  dir,
  reduced,
  children,
}: {
  index: number;
  dir: 1 | -1;
  reduced: boolean;
  children: React.ReactNode;
}) {
  return (
    <SlideTransitionInner key={index} dir={dir} reduced={reduced}>
      {children}
    </SlideTransitionInner>
  );
}

function TitleSlide() {
  const reduced = useReducedMotion();
  const first = useOncePerLoad("title");
  const entered = useEntered();
  const show = !first || entered || reduced;
  const reveal = (delay: number): React.CSSProperties =>
    reduced
      ? {}
      : {
          opacity: show ? 1 : 0,
          transform: show ? "translateY(0)" : "translateY(12px)",
          transition: `opacity ${T.motion.revealMs}ms ${T.motion.easeOut} ${delay}ms, transform ${T.motion.revealMs}ms ${T.motion.easeOut} ${delay}ms`,
        };
  return (
    <SlideFrame align="center">
      <div
        style={{
          fontFamily: T.font.display,
          fontSize: T.type.display,
          fontWeight: 700,
          color: T.color.ink,
          letterSpacing: "-0.02em",
          lineHeight: 1.05,
          ...reveal(0),
        }}
      >
        Eastlake Q3 Review
      </div>
      <div
        style={{
          fontFamily: T.font.text,
          fontSize: T.type.h3,
          color: T.color.muted,
          marginTop: T.space(5),
          ...reveal(80),
        }}
      >
        Revenue, categories, and the Q4 plan
      </div>
      <div
        style={{
          fontFamily: T.font.mono,
          fontSize: T.type.small,
          color: T.color.soft,
          letterSpacing: "0.1em",
          marginTop: T.space(10),
          ...reveal(140),
        }}
      >
        LIVE FROM MOTHERDUCK
      </div>
    </SlideFrame>
  );
}

function DividerSlide({ num, name }: { num: string; name: string }) {
  return (
    <SlideFrame align="center">
      <div style={{ fontFamily: T.font.mono, fontSize: T.type.body, color: T.color.accent, letterSpacing: "0.14em" }}>
        {num}
      </div>
      <div
        style={{
          fontFamily: T.font.display,
          fontSize: T.type.h1,
          fontWeight: 700,
          color: T.color.ink,
          marginTop: T.space(3),
        }}
      >
        {name}
      </div>
    </SlideFrame>
  );
}

function BigNumberSlide() {
  const q = useSQLQuery(`
    SELECT round(sum(od.unit_price * od.quantity * (1 - od.discount)), 0) AS total_revenue
    FROM "eastlake"."main"."orders" o
    JOIN "eastlake"."main"."order_details" od ON o.order_id = od.order_id::BIGINT
  `);
  const row = rowsOf(q.data)[0];
  return (
    <SlideFrame align="center" eyebrow="REVENUE">
      {q.isError ? (
        <QueryError error={q.error} />
      ) : (
        <div
          style={{
            fontFamily: T.font.display,
            fontSize: T.type.giant,
            fontWeight: 700,
            color: T.color.accent,
            letterSpacing: "-0.03em",
            lineHeight: 1,
            minHeight: "1em",
            display: "flex",
            alignItems: "center",
          }}
        >
          {row ? fmtMoney(N(row.total_revenue)) : <Skeleton w="3.6em" h="0.9em" />}
        </div>
      )}
      <div style={{ fontFamily: T.font.text, fontSize: T.type.h3, color: T.color.muted, marginTop: T.space(6) }}>
        All-time revenue across the Eastlake sample share, queried live
      </div>
    </SlideFrame>
  );
}

function MonthlyTrendSlide() {
  const reduced = useReducedMotion();
  const grow = useOncePerLoad("monthly-chart") && !reduced;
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
      coalesce(round(sum(od.unit_price * od.quantity * (1 - od.discount)) / 1e6, 2), 0) AS revenue_m
    FROM months m
    LEFT JOIN "eastlake"."main"."orders" o ON date_trunc('month', o.order_date) = m.month
    LEFT JOIN "eastlake"."main"."order_details" od ON o.order_id = od.order_id::BIGINT
    GROUP BY m.month
    ORDER BY m.month
  `);
  const rows = rowsOf(q.data).map((r) => ({ label: String(r.label), revenue: N(r.revenue_m) }));
  return (
    <SlideFrame eyebrow="REVENUE" title="A steady climb through the year">
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1.6fr 1fr",
          gap: T.space(10),
          alignItems: "center",
          flex: 1,
          minHeight: 0,
        }}
      >
        <ChartBlock query={q} height="100%">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rows} margin={{ top: 8, right: 12, bottom: 4, left: 8 }}>
              <XAxis
                dataKey="label"
                tick={{ fontSize: 14, fill: T.color.muted, fontFamily: T.font.text }}
                tickLine={false}
                axisLine={{ stroke: T.color.hairline }}
              />
              <YAxis
                tickFormatter={(v: number) => `$${v}M`}
                tick={{ fontSize: 14, fill: T.color.muted, fontFamily: T.font.text }}
                tickLine={false}
                axisLine={false}
                width={56}
              />
              <Tooltip
                formatter={(v: number | undefined) => [`$${N(v).toFixed(2)}M`, "Revenue"]}
                contentStyle={{ fontSize: 14, fontFamily: T.font.text }}
              />
              <Line
                type="monotone"
                dataKey="revenue"
                stroke={T.color.ink}
                strokeWidth={2.5}
                dot={{ r: 3, fill: T.color.ink }}
                isAnimationActive={grow}
              />
            </LineChart>
          </ResponsiveContainer>
        </ChartBlock>
        <div>
          <div
            style={{
              fontFamily: T.font.text,
              fontSize: T.type.h3,
              color: T.color.ink,
              lineHeight: 1.35,
              borderLeft: `3px solid ${T.color.accent}`,
              paddingLeft: T.space(5),
            }}
          >
            {PINNED.takeaway}
          </div>
          <div
            style={{
              fontFamily: T.font.mono,
              fontSize: T.type.small,
              color: T.color.soft,
              marginTop: T.space(4),
              paddingLeft: T.space(5),
              letterSpacing: "0.06em",
            }}
          >
            NARRATIVE PINNED {PINNED.asOf}
          </div>
        </div>
      </div>
    </SlideFrame>
  );
}

function CategorySlide() {
  const q = useSQLQuery(`
    SELECT
      c.category_name,
      round(sum(od.unit_price * od.quantity * (1 - od.discount)) / 1e6, 1) AS revenue_m
    FROM "eastlake"."main"."order_details" od
    JOIN "eastlake"."main"."products" p ON od.product_id::BIGINT = p.product_id
    JOIN "eastlake"."main"."categories" c ON p.category_id = c.category_id
    GROUP BY 1
    ORDER BY 2 DESC
  `);
  const exportAs = (q as { exportAs?: (f: "csv" | "json" | "parquet" | "xlsx") => void }).exportAs;
  const rows = rowsOf(q.data).map((r) => ({ name: String(r.category_name), revenue: N(r.revenue_m) }));
  const top = rows.length > 0 ? rows[0].name : null;
  return (
    <SlideFrame eyebrow="CATEGORIES" title="Where the revenue concentrates">
      <div style={{ flex: 1, minHeight: 0, position: "relative" }}>
        <ChartBlock query={q} height="100%">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 24, bottom: 4, left: 24 }}>
              <XAxis
                type="number"
                tickFormatter={(v: number) => `$${v}M`}
                tick={{ fontSize: 14, fill: T.color.muted, fontFamily: T.font.text }}
                tickLine={false}
                axisLine={{ stroke: T.color.hairline }}
              />
              <YAxis
                type="category"
                dataKey="name"
                tick={{ fontSize: 15, fill: T.color.ink, fontFamily: T.font.text }}
                tickLine={false}
                axisLine={false}
                width={128}
              />
              <Tooltip
                formatter={(v: number | undefined) => [`$${N(v).toFixed(1)}M`, "Revenue"]}
                contentStyle={{ fontSize: 14, fontFamily: T.font.text }}
              />
              <Bar dataKey="revenue" radius={[0, 3, 3, 0]} barSize={24} isAnimationActive={false}>
                {rows.map((r) => (
                  <Cell key={r.name} fill={r.name === top ? T.color.accent : T.color.ink} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartBlock>
        {typeof exportAs === "function" ? (
          <button
            type="button"
            onClick={() => exportAs("csv")}
            style={{
              position: "absolute",
              top: 0,
              right: 0,
              fontFamily: T.font.mono,
              fontSize: T.type.small,
              color: T.color.muted,
              background: T.color.surface,
              border: `1px solid ${T.color.hairline}`,
              borderRadius: T.radius.sm,
              padding: `${T.space(1)}px ${T.space(3)}px`,
              cursor: "pointer",
            }}
          >
            Export CSV
          </button>
        ) : null}
      </div>
    </SlideFrame>
  );
}

function PlanSlide() {
  return (
    <SlideFrame eyebrow="THE PLAN" title="Three moves for Q4">
      <ul
        style={{
          margin: 0,
          padding: 0,
          listStyle: "none",
          display: "grid",
          gap: T.space(6),
          maxWidth: "26em",
        }}
      >
        {[
          ["Double down", "Grow the top category with a dedicated buyer"],
          ["Bundle", "Attach the two slowest categories to bestsellers"],
          ["Repeat", "Move one-time buyers to standing orders"],
        ].map(([lead, rest]) => (
          <li key={lead} style={{ fontFamily: T.font.text, fontSize: T.type.h3, color: T.color.ink, lineHeight: 1.4 }}>
            <span style={{ fontWeight: 650 }}>{lead}.</span> <span style={{ color: T.color.muted }}>{rest}</span>
          </li>
        ))}
      </ul>
    </SlideFrame>
  );
}

function CompareSlide() {
  const cols: Array<{ head: string; items: string[]; focal: boolean }> = [
    { head: "This quarter", items: ["Broad catalog, flat attention", "Revenue led by two categories", "Reporting assembled by hand"], focal: false },
    { head: "Next quarter", items: ["Focus on the top category", "Bundles lift the long tail", "This deck, always current"], focal: true },
  ];
  return (
    <SlideFrame eyebrow="Q3 TO Q4" title="What changes">
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: T.space(10), alignItems: "start" }}>
        {cols.map((col) => (
          <div
            key={col.head}
            style={{
              borderTop: `2px solid ${col.focal ? T.color.accent : T.color.hairline}`,
              paddingTop: T.space(4),
            }}
          >
            <div
              style={{
                fontFamily: T.font.mono,
                fontSize: T.type.small,
                letterSpacing: "0.12em",
                color: T.color.soft,
              }}
            >
              {col.head.toUpperCase()}
            </div>
            <ul
              style={{
                margin: `${T.space(4)}px 0 0`,
                padding: 0,
                listStyle: "none",
                display: "grid",
                gap: T.space(4),
              }}
            >
              {col.items.map((it) => (
                <li
                  key={it}
                  style={{
                    fontFamily: T.font.text,
                    fontSize: T.type.body,
                    color: col.focal ? T.color.ink : T.color.muted,
                    lineHeight: 1.45,
                  }}
                >
                  {it}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </SlideFrame>
  );
}

function DiagramSlide() {
  const nodeName = { fontFamily: T.font.text, fontSize: 18, fontWeight: 600 as const, fill: T.color.ink };
  const subLabel = { fontFamily: T.font.mono, fontSize: 12, fill: T.color.muted };
  const arrowLabel = { fontFamily: T.font.mono, fontSize: 12, fill: T.color.soft, letterSpacing: "0.08em" };
  return (
    <SlideFrame eyebrow="HOW THIS DECK WORKS" title="The numbers never leave the warehouse">
      <div style={{ flex: 1, minHeight: 0, display: "flex", alignItems: "center" }}>
        <svg
          viewBox="0 0 960 288"
          role="img"
          aria-label="Data flow from the Eastlake share through MotherDuck into this deck"
          style={{ width: "100%", height: "auto", maxHeight: "100%" }}
        >
          <defs>
            <marker id="sd-arrow" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
              <polygon points="0 0, 8 3, 0 6" fill={T.color.muted} />
            </marker>
          </defs>
          <line x1="288" y1="144" x2="380" y2="144" stroke={T.color.muted} strokeWidth="1.2" markerEnd="url(#sd-arrow)" />
          <line x1="608" y1="144" x2="700" y2="144" stroke={T.color.muted} strokeWidth="1.2" markerEnd="url(#sd-arrow)" />
          <rect x="306" y="108" width="56" height="16" fill={T.color.bg} />
          <text x="334" y="120" textAnchor="middle" style={arrowLabel}>SQL</text>
          <rect x="626" y="108" width="56" height="16" fill={T.color.bg} />
          <text x="654" y="120" textAnchor="middle" style={arrowLabel}>ROWS</text>
          <rect x="64" y="96" width="224" height="96" rx="6" fill="rgba(26,26,26,0.05)" stroke={T.color.muted} strokeWidth="1" />
          <text x="176" y="140" textAnchor="middle" style={nodeName}>Eastlake share</text>
          <text x="176" y="164" textAnchor="middle" style={subLabel}>eastlake.main</text>
          <rect x="384" y="96" width="224" height="96" rx="6" fill={T.color.surface} stroke={T.color.ink} strokeWidth="1" />
          <text x="496" y="140" textAnchor="middle" style={nodeName}>MotherDuck</text>
          <text x="496" y="164" textAnchor="middle" style={subLabel}>aggregation in SQL</text>
          <rect x="704" y="96" width="192" height="96" rx="6" fill={T.color.accentTint} stroke={T.color.accent} strokeWidth="1.2" />
          <text x="800" y="140" textAnchor="middle" style={nodeName}>This deck</text>
          <text x="800" y="164" textAnchor="middle" style={subLabel}>useSQLQuery</text>
        </svg>
      </div>
    </SlideFrame>
  );
}

function ClosingSlide() {
  const reduced = useReducedMotion();
  const first = useOncePerLoad("closing");
  const entered = useEntered();
  const show = !first || entered || reduced;
  return (
    <SlideFrame align="center">
      <div
        style={{
          fontFamily: T.font.display,
          fontSize: T.type.h1,
          fontWeight: 700,
          color: T.color.ink,
          maxWidth: "15em",
          lineHeight: 1.15,
          letterSpacing: "-0.01em",
        }}
      >
        Approve the Q4 category plan by <span style={{ color: T.color.accent }}>Friday</span>
      </div>
      <div
        style={{
          width: 96,
          height: 2,
          background: T.color.accent,
          marginTop: T.space(8),
          transform: show ? "scaleX(1)" : "scaleX(0)",
          transformOrigin: "left",
          transition: reduced ? "none" : `transform ${T.motion.revealMs}ms ${T.motion.easeOut}`,
        }}
      />
      <div
        style={{
          fontFamily: T.font.mono,
          fontSize: T.type.small,
          color: T.color.soft,
          letterSpacing: "0.08em",
          marginTop: T.space(8),
        }}
      >
        revops@eastlake.example
      </div>
    </SlideFrame>
  );
}

type Slide = {
  id: string;
  title: string;
  layout: string;
  section?: string;
  notes?: string;
  render: () => React.ReactElement;
};

const slides: Slide[] = [
  {
    id: "title",
    title: "Eastlake Q3 Review",
    layout: "title",
    notes: "Welcome. One sentence on why we are here: decide the Q4 category plan.",
    render: () => <TitleSlide />,
  },
  {
    id: "sec-revenue",
    title: "Revenue",
    layout: "divider",
    section: "Revenue",
    notes: "First half: where the money is. Second half: what we do about it.",
    render: () => <DividerSlide num="01" name="Revenue" />,
  },
  {
    id: "headline",
    title: "Total revenue",
    layout: "big-number",
    section: "Revenue",
    notes: "This number is live from the warehouse. If it differs from the pre-read, say so and move on.",
    render: () => <BigNumberSlide />,
  },
  {
    id: "trend",
    title: "Monthly trend",
    layout: "chart-takeaway",
    section: "Revenue",
    notes: "The takeaway sentence is pinned; the chart is live. Do not read the chart to the room, state the sentence.",
    render: () => <MonthlyTrendSlide />,
  },
  {
    id: "categories",
    title: "Revenue by category",
    layout: "chart-full",
    section: "Revenue",
    notes: "Accent bar is the top category. Export button is for the follow-up email, not for now.",
    render: () => <CategorySlide />,
  },
  {
    id: "sec-plan",
    title: "The plan",
    layout: "divider",
    section: "The plan",
    notes: "Shift from findings to asks.",
    render: () => <DividerSlide num="02" name="The plan" />,
  },
  {
    id: "moves",
    title: "Three moves",
    layout: "bullets",
    section: "The plan",
    notes: "One breath per bullet. The details live in the appendix doc.",
    render: () => <PlanSlide />,
  },
  {
    id: "compare",
    title: "Q3 to Q4",
    layout: "two-column",
    section: "The plan",
    notes: "Right column is the commitment. Pause here for questions.",
    render: () => <CompareSlide />,
  },
  {
    id: "how",
    title: "How this deck works",
    layout: "diagram",
    section: "The plan",
    notes: "Thirty seconds max. The point is trust in the numbers, not architecture.",
    render: () => <DiagramSlide />,
  },
  {
    id: "close",
    title: "The ask",
    layout: "closing",
    section: "The plan",
    notes: "State the ask, stop talking.",
    render: () => <ClosingSlide />,
  },
];

export default function EastlakeQ3ReviewDeck() {
  const [slideState, setSlideState] = useDiveState("slide", 0);
  const [notesOn, setNotesOn] = useDiveState("notes", false);
  const [dir, setDir] = useState<1 | -1>(1);
  const reduced = useReducedMotion();

  const clampIndex = useCallback((n: number) => Math.min(Math.max(n, 0), slides.length - 1), []);
  const current = clampIndex(N(slideState));

  const jump = useCallback(
    (target: number) => {
      const next = clampIndex(target);
      if (next === current) return;
      setDir(next > current ? 1 : -1);
      setSlideState(next);
    },
    [clampIndex, current, setSlideState],
  );
  const go = useCallback((delta: number) => jump(current + delta), [jump, current]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (t && t.tagName === "BUTTON" && e.key === " ") return;
      if (e.key === "ArrowRight" || e.key === "ArrowDown" || e.key === " " || e.key === "PageDown") {
        e.preventDefault();
        go(1);
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp" || e.key === "PageUp") {
        e.preventDefault();
        go(-1);
      } else if (e.key === "Home") {
        e.preventDefault();
        jump(0);
      } else if (e.key === "End") {
        e.preventDefault();
        jump(slides.length - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, jump]);

  const slide = slides[current];
  const Active = slide.render;

  const navButton: React.CSSProperties = {
    fontFamily: T.font.text,
    fontSize: 20,
    lineHeight: 1,
    color: T.color.muted,
    background: "transparent",
    border: `1px solid ${T.color.hairline}`,
    borderRadius: T.radius.sm,
    width: 32,
    height: 32,
    cursor: "pointer",
    padding: 0,
  };

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: "100vh",
        overflow: "hidden",
        background: T.color.bg,
        color: T.color.ink,
      }}
    >
      <SlideTransition index={current} dir={dir} reduced={reduced}>
        <Active />
      </SlideTransition>
      {notesOn && slide.notes ? (
        <div
          style={{
            position: "absolute",
            left: "clamp(32px, 7vw, 96px)",
            right: "clamp(32px, 7vw, 96px)",
            bottom: 64,
            background: T.color.surface,
            border: `1px solid ${T.color.hairline}`,
            borderRadius: T.radius.md,
            padding: T.space(4),
            fontFamily: T.font.text,
            fontSize: T.type.small,
            color: T.color.muted,
            lineHeight: 1.5,
          }}
        >
          {slide.notes}
        </div>
      ) : null}
      <div
        style={{
          position: "absolute",
          left: "clamp(32px, 7vw, 96px)",
          bottom: 24,
          fontFamily: T.font.mono,
          fontSize: T.type.small,
          color: T.color.soft,
          letterSpacing: "0.1em",
        }}
      >
        {slide.section ? slide.section.toUpperCase() : ""}
      </div>
      <div
        style={{
          position: "absolute",
          right: "clamp(32px, 7vw, 96px)",
          bottom: 16,
          display: "flex",
          alignItems: "center",
          gap: T.space(3),
        }}
      >
        <button type="button" aria-label="Toggle presenter notes" onClick={() => setNotesOn(!notesOn)} style={{ ...navButton, width: "auto", fontFamily: T.font.mono, fontSize: T.type.small, padding: "0 10px", color: notesOn ? T.color.ink : T.color.soft }}>
          Notes
        </button>
        <button type="button" aria-label="Previous slide" onClick={() => go(-1)} style={navButton}>
          &#8249;
        </button>
        <div style={{ fontFamily: T.font.mono, fontSize: T.type.small, color: T.color.muted, minWidth: 56, textAlign: "center" }}>
          {current + 1} / {slides.length}
        </div>
        <button type="button" aria-label="Next slide" onClick={() => go(1)} style={navButton}>
          &#8250;
        </button>
      </div>
    </div>
  );
}
