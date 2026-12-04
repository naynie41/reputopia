import { formatDate } from "@/components/rep/format";

/**
 * Score-over-time visuals for the practitioner dashboard (FR-27). Plain SVG on purpose:
 * one line per chart is all the trend needs, so no chart library is pulled in. Points
 * are spaced by rep (not by calendar time) because reps are discrete events.
 */

export type TrendPoint = { date: Date | string; value: number };

const W = 640;
const H = 200;
const PAD = { top: 12, right: 16, bottom: 28, left: 32 };
const GRID = [0, 25, 50, 75, 100];

/** Overall score per scored rep, oldest → newest. */
export function TrendChart({ points }: { points: TrendPoint[] }) {
  if (points.length < 2) {
    return (
      <div className="flex h-[200px] items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
        Your trend shows up after two scored reps.
      </div>
    );
  }

  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (i / (points.length - 1)) * innerW;
  const y = (v: number) => PAD.top + (1 - v / 100) * innerH;
  const path = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i)},${y(p.value)}`).join(" ");
  const first = points[0]!;
  const last = points[points.length - 1]!;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full"
      role="img"
      aria-label={`Overall score across your last ${points.length} reps, from ${first.value} to ${last.value}.`}
    >
      {GRID.map((g) => (
        <g key={g}>
          <line
            x1={PAD.left}
            x2={W - PAD.right}
            y1={y(g)}
            y2={y(g)}
            className="stroke-border"
            strokeDasharray={g === 0 ? undefined : "3 4"}
          />
          <text x={PAD.left - 8} y={y(g)} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-[10px]">
            {g}
          </text>
        </g>
      ))}
      <path d={path} fill="none" className="stroke-indigo-600" strokeWidth={2} strokeLinejoin="round" />
      {points.map((p, i) => (
        <circle key={i} cx={x(i)} cy={y(p.value)} r={3.5} className="fill-background stroke-indigo-600" strokeWidth={2}>
          <title>{`${formatDate(p.date)}: ${p.value}`}</title>
        </circle>
      ))}
      <text x={PAD.left} y={H - 6} className="fill-muted-foreground text-[10px]">
        {formatDate(first.date)}
      </text>
      <text x={W - PAD.right} y={H - 6} textAnchor="end" className="fill-muted-foreground text-[10px]">
        {formatDate(last.date)}
      </text>
    </svg>
  );
}

/** Tiny per-track line; renders nothing until the track has two scored reps. */
export function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return <div className="h-8" aria-hidden />;
  const w = 120;
  const h = 32;
  const x = (i: number) => (i / (values.length - 1)) * w;
  const y = (v: number) => 2 + (1 - v / 100) * (h - 4);
  const path = values.map((v, i) => `${i === 0 ? "M" : "L"}${x(i)},${y(v)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-8 w-full" preserveAspectRatio="none" aria-hidden>
      <path d={path} fill="none" className="stroke-indigo-500" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
