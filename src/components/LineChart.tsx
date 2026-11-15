"use client";

import { useId, useMemo, useState } from "react";

const SERIES_COLOR = "#4c8ac7";

export interface Marker {
  value: number;
  label: string;
}

interface LineChartProps {
  title: string;
  /** Values along the independent axis. */
  domain: ArrayLike<number>;
  /** Values along the dependent axis, same length as domain. */
  values: ArrayLike<number>;
  valueRange: [number, number];
  /** "time" draws value upward over domain; "depth" draws value rightward over depth. */
  orientation: "time" | "depth";
  /** Marks a position on the independent axis, updated with the playhead. */
  cursor?: number;
  /** Reference lines on the value axis. */
  valueMarkers?: Marker[];
  /** Reference lines on the independent axis. */
  domainMarkers?: Marker[];
  formatDomain: (value: number) => string;
  formatValue: (value: number) => string;
  domainTicks: { value: number; label: string }[];
  /** ViewBox size, roughly matching rendered pixels so text stays legible. */
  width?: number;
  height?: number;
}

const PAD = { left: 24, right: 8, top: 8, bottom: 18 };

export function LineChart({
  title,
  domain,
  values,
  valueRange,
  orientation,
  cursor,
  valueMarkers = [],
  domainMarkers = [],
  formatDomain,
  formatValue,
  domainTicks,
  width: W = 300,
  height: H = 150,
}: LineChartProps) {
  const [hover, setHover] = useState<number | null>(null);
  const titleId = useId();
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const first = domain[0];
  const last = domain[domain.length - 1];
  const span = last - first || 1;

  const scaleDomain = (d: number) =>
    orientation === "time"
      ? PAD.left + ((d - first) / span) * plotW
      : PAD.top + ((d - first) / span) * plotH;
  const scaleValue = (v: number) => {
    const clamped = Math.min(valueRange[1], Math.max(valueRange[0], v));
    const ratio = (clamped - valueRange[0]) / (valueRange[1] - valueRange[0]);
    return orientation === "time" ? PAD.top + (1 - ratio) * plotH : PAD.left + ratio * plotW;
  };
  const point = (d: number, v: number): [number, number] =>
    orientation === "time" ? [scaleDomain(d), scaleValue(v)] : [scaleValue(v), scaleDomain(d)];

  // Rebuilt only when the data changes; values may stay the same across playhead ticks.
  const path = useMemo(() => {
    let line = "";
    for (let i = 0; i < domain.length; i++) {
      const [x, y] = point(domain[i], values[i]);
      line += `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    return line;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [domain, values, valueRange[0], valueRange[1], orientation, W, H]);

  const onMove = (event: React.PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const ratio =
      orientation === "time"
        ? (event.clientX - box.left) / box.width
        : (event.clientY - box.top) / box.height;
    const target = first + ratio * span;
    let best = 0;
    for (let i = 1; i < domain.length; i++) {
      if (Math.abs(domain[i] - target) < Math.abs(domain[best] - target)) best = i;
    }
    setHover(best);
  };

  const hoverPoint = hover === null ? null : point(domain[hover], values[hover]);

  return (
    <figure className="m-0">
      <figcaption id={titleId} className="mb-1 text-xs text-stone-300">
        {title}
        <span className="block min-h-4 font-mono text-stone-100">
          {hover !== null && `${formatDomain(domain[hover])} · ${formatValue(values[hover])}`}
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-labelledby={titleId}>
        <rect
          x={PAD.left}
          y={PAD.top}
          width={plotW}
          height={plotH}
          fill="none"
          stroke="rgba(255,255,255,0.12)"
        />
        {domainTicks.map((tick) => {
          const at = scaleDomain(tick.value);
          return orientation === "time" ? (
            <text
              key={tick.value}
              x={at}
              y={H - 6}
              textAnchor={tick.value === last ? "end" : "middle"}
              className="chart-tick"
            >
              {tick.label}
            </text>
          ) : (
            <text key={tick.value} x={PAD.left - 4} y={at + 3} textAnchor="end" className="chart-tick">
              {tick.label}
            </text>
          );
        })}
        {[valueRange[0], valueRange[1]].map((value) => {
          const at = scaleValue(value);
          return orientation === "time" ? (
            <text key={value} x={PAD.left - 4} y={at + 3} textAnchor="end" className="chart-tick">
              {value}
            </text>
          ) : (
            <text key={value} x={at} y={H - 6} textAnchor="middle" className="chart-tick">
              {value}
            </text>
          );
        })}
        {valueMarkers.map((marker) => {
          const at = scaleValue(marker.value);
          return orientation === "time" ? (
            <g key={marker.label}>
              <line x1={PAD.left} x2={W - PAD.right} y1={at} y2={at} className="chart-ref" />
              <text x={W - PAD.right - 3} y={at - 3} textAnchor="end" className="chart-tick">
                {marker.label}
              </text>
            </g>
          ) : (
            <g key={marker.label}>
              <line x1={at} x2={at} y1={PAD.top} y2={H - PAD.bottom} className="chart-ref" />
              <text x={at + 3} y={PAD.top + 9} className="chart-tick">
                {marker.label}
              </text>
            </g>
          );
        })}
        {domainMarkers.map((marker) => {
          const at = scaleDomain(marker.value);
          return orientation === "time" ? (
            <g key={marker.label}>
              <line x1={at} x2={at} y1={PAD.top} y2={H - PAD.bottom} className="chart-ref" />
              {/* Flip near the right edge so the label stays inside the plot. */}
              <text
                x={at > W * 0.75 ? at - 3 : at + 3}
                y={H - PAD.bottom - 4}
                textAnchor={at > W * 0.75 ? "end" : "start"}
                className="chart-tick"
              >
                {marker.label}
              </text>
            </g>
          ) : (
            <g key={marker.label}>
              <line x1={PAD.left} x2={W - PAD.right} y1={at} y2={at} className="chart-ref" />
              <text x={W - PAD.right - 3} y={at + 10} textAnchor="end" className="chart-tick">
                {marker.label}
              </text>
            </g>
          );
        })}
        <path d={path} fill="none" stroke={SERIES_COLOR} strokeWidth={2} strokeLinejoin="round" />
        {cursor !== undefined &&
          (orientation === "time" ? (
            <line
              x1={scaleDomain(cursor)}
              x2={scaleDomain(cursor)}
              y1={PAD.top}
              y2={H - PAD.bottom}
              className="chart-cursor"
            />
          ) : (
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={scaleDomain(cursor)}
              y2={scaleDomain(cursor)}
              className="chart-cursor"
            />
          ))}
        {hoverPoint && (
          <circle cx={hoverPoint[0]} cy={hoverPoint[1]} r={4} fill={SERIES_COLOR} stroke="#171411" strokeWidth={2} />
        )}
        <rect
          x={PAD.left}
          y={PAD.top}
          width={plotW}
          height={plotH}
          fill="transparent"
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        />
      </svg>
    </figure>
  );
}
