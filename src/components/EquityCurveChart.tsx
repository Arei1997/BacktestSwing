import React, { useState } from 'react';
import { EquityPoint } from '../types/trading';
import { formatGbp, formatR } from '../utils/tradingEngine';

interface EquityCurveChartProps {
  points: EquityPoint[];
  startingCapital: number;
  milestoneTarget: number;
}

export const EquityCurveChart: React.FC<EquityCurveChartProps> = ({
  points,
  startingCapital,
  milestoneTarget,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const width = 760;
  const height = 250;
  const padLeft = 68;
  const padRight = 24;
  const padTop = 22;
  const padBottom = 34;

  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const equities = points.map((p) => p.equity);
  const rawMin = Math.min(startingCapital - 120, ...equities);
  const rawMax = Math.max(milestoneTarget + 60, ...equities);
  const minVal = Math.floor(rawMin / 50) * 50;
  const maxVal = Math.ceil(rawMax / 50) * 50;
  const span = Math.max(100, maxVal - minVal);

  const getX = (i: number) => {
    if (points.length <= 1) return padLeft;
    return padLeft + (i / (points.length - 1)) * plotW;
  };

  const getY = (val: number) => {
    return padTop + plotH - ((val - minVal) / span) * plotH;
  };

  const yTicks = 5;
  const gridValues = Array.from({ length: yTicks }, (_, i) =>
    Math.round(minVal + (span * i) / (yTicks - 1))
  );

  const pathD = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(p.equity).toFixed(1)}`)
    .join(' ');

  const areaD =
    points.length > 1
      ? `${pathD} L ${getX(points.length - 1).toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${getX(0).toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : '';

  const milestoneY = getY(milestoneTarget);
  const baselineY = getY(startingCapital);
  const activePoint = hoveredIdx !== null ? points[hoveredIdx] : points[points.length - 1];

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-baseline justify-between gap-4 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Realized Equity Curve
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Closed trade progression from {formatGbp(startingCapital)} toward {formatGbp(milestoneTarget)} pot cap
          </p>
        </div>
        {activePoint && (
          <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
            <span className="font-medium text-slate-900 dark:text-slate-100">
              {activePoint.label}
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
            <span>{activePoint.date}</span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {formatGbp(activePoint.equity)}
            </span>
            {activePoint.index > 0 && (
              <>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                <span
                  className={
                    activePoint.tradePnl >= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-700 dark:text-red-400'
                  }
                >
                  {formatGbp(activePoint.tradePnl, true)} ({formatR(activePoint.resultR)})
                </span>
              </>
            )}
          </div>
        )}
      </div>

      <div className="mt-4 w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-w-[520px] select-none"
          role="img"
          aria-label="Equity curve from £4,500 toward £5,000 milestone"
        >
          <defs>
            <linearGradient id="meridianEquityFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0f766e" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#0f766e" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Horizontal grid lines */}
          {gridValues.map((val) => {
            const y = getY(val);
            return (
              <g key={val}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  className="stroke-slate-200 dark:stroke-slate-800"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-500 dark:fill-slate-400 text-[11px] font-mono tabular-nums"
                >
                  £{val.toLocaleString('en-GB')}
                </text>
              </g>
            );
          })}

          {/* Starting £4,500 reference */}
          <line
            x1={padLeft}
            y1={baselineY}
            x2={width - padRight}
            y2={baselineY}
            className="stroke-slate-400 dark:stroke-slate-600"
            strokeWidth="1"
            strokeDasharray="3 4"
          />

          {/* £5,000 Milestone line */}
          <line
            x1={padLeft}
            y1={milestoneY}
            x2={width - padRight}
            y2={milestoneY}
            stroke="#0f766e"
            strokeWidth="1.5"
            strokeDasharray="6 4"
          />
          <text
            x={width - padRight}
            y={milestoneY - 6}
            textAnchor="end"
            className="fill-teal-700 dark:fill-teal-400 text-[11px] font-mono font-medium"
          >
            Milestone {formatGbp(milestoneTarget)}
          </text>

          {/* Area & Line */}
          {points.length > 1 && (
            <>
              <path d={areaD} fill="url(#meridianEquityFill)" />
              <path
                d={pathD}
                fill="none"
                stroke="#0f766e"
                strokeWidth="2.25"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </>
          )}

          {/* Single-point starting state */}
          {points.length === 1 && (
            <line
              x1={padLeft}
              y1={baselineY}
              x2={width - padRight}
              y2={baselineY}
              stroke="#0f766e"
              strokeWidth="2"
              strokeOpacity="0.4"
            />
          )}

          {/* Data nodes */}
          {points.map((p, i) => {
            const cx = getX(i);
            const cy = getY(p.equity);
            const isActive = hoveredIdx === i || (hoveredIdx === null && i === points.length - 1);
            const nodeColor =
              i === 0 ? '#0f766e' : p.tradePnl >= 0 ? '#15803d' : '#b91c1c';

            return (
              <g
                key={`${p.date}-${i}`}
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                <circle cx={cx} cy={cy} r="14" fill="transparent" />
                {isActive && (
                  <line
                    x1={cx}
                    y1={padTop}
                    x2={cx}
                    y2={padTop + plotH}
                    className="stroke-slate-300 dark:stroke-slate-700"
                    strokeWidth="1"
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isActive ? 5 : 3.5}
                  fill={nodeColor}
                  className="stroke-white dark:stroke-[#111827]"
                  strokeWidth="2"
                />
                {(points.length <= 10 || i === 0 || i === points.length - 1 || i % 2 === 0) && (
                  <text
                    x={cx}
                    y={height - 10}
                    textAnchor="middle"
                    className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono tabular-nums"
                  >
                    {i === 0 ? 'Start' : `#${i}`}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
