import React from 'react';
import { DIMENSIONS } from '../engine/scoring';
import { DimensionId, DimensionResult } from '../types';

interface RadarChartProps {
  results: Partial<Record<DimensionId, DimensionResult>>;
  size?: number;
}

export const RadarChart: React.FC<RadarChartProps> = ({ results, size = 340 }) => {
  const cx = size / 2;
  const cy = size / 2;
  const maxR = size * 0.34;
  const count = DIMENSIONS.length;

  const angleFor = (i: number) => -Math.PI / 2 + (i * Math.PI * 2) / count;

  const pointAt = (i: number, value: number) => {
    const a = angleFor(i);
    const r = (Math.max(0, Math.min(100, value)) / 100) * maxR;
    return {
      x: cx + Math.cos(a) * r,
      y: cy + Math.sin(a) * r,
    };
  };

  const rings = [25, 50, 75, 100];

  const dataPoints = DIMENSIONS.map((dim, i) => {
    const res = results[dim.id];
    const score = res ? res.score : 0;
    return { dim, score, ...pointAt(i, score) };
  });

  const polygonPath = dataPoints.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <div className="radar-wrap">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        width={size}
        height={size}
        className="radar-svg"
        role="img"
        aria-label="七維電競天賦能力雷達圖"
      >
        <defs>
          <radialGradient id="radarGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#00F0FF" stopOpacity="0.42" />
            <stop offset="100%" stopColor="#A855F7" stopOpacity="0.16" />
          </radialGradient>
        </defs>

        {/* Concentric polygons */}
        {rings.map((ring) => {
          const pts = DIMENSIONS.map((_, i) => {
            const p = pointAt(i, ring);
            return `${p.x},${p.y}`;
          }).join(' ');
          return (
            <polygon
              key={ring}
              points={pts}
              fill="none"
              stroke={
                ring === 50
                  ? 'rgba(255, 184, 0, 0.35)'
                  : 'rgba(148, 163, 184, 0.16)'
              }
              strokeWidth={ring === 50 ? 1.5 : 1}
              strokeDasharray={ring === 50 ? '4 3' : undefined}
            />
          );
        })}

        {/* Axis lines */}
        {DIMENSIONS.map((dim, i) => {
          const outer = pointAt(i, 100);
          return (
            <line
              key={dim.id}
              x1={cx}
              y1={cy}
              x2={outer.x}
              y2={outer.y}
              stroke="rgba(148, 163, 184, 0.16)"
              strokeWidth={1}
            />
          );
        })}

        {/* Benchmark label for 50 */}
        <text
          x={cx + 5}
          y={cy - maxR * 0.5 + 4}
          fill="rgba(255, 184, 0, 0.7)"
          fontSize="10"
          fontFamily="JetBrains Mono, monospace"
        >
          50 (常模)
        </text>

        {/* Player score polygon */}
        <polygon
          points={polygonPath}
          fill="url(#radarGlow)"
          stroke="#00F0FF"
          strokeWidth={2.5}
          strokeLinejoin="round"
        />

        {/* Vertex dots & labels */}
        {dataPoints.map((p, i) => {
          const labelPt = pointAt(i, 124);
          return (
            <g key={p.dim.id}>
              <circle
                cx={p.x}
                cy={p.y}
                r={4.5}
                fill={p.dim.color}
                stroke="#07090F"
                strokeWidth={1.8}
              />
              <text
                x={labelPt.x}
                y={labelPt.y - 4}
                textAnchor="middle"
                fill="#E2E8F0"
                fontSize="12"
                fontWeight="700"
                fontFamily="Noto Sans TC, sans-serif"
              >
                {p.dim.name}
              </text>
              <text
                x={labelPt.x}
                y={labelPt.y + 12}
                textAnchor="middle"
                fill={p.dim.color}
                fontSize="11"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
              >
                {results[p.dim.id] ? `${p.score}` : '--'}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
