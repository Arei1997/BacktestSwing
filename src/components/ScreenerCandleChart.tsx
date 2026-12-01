import React, { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Clock, X, XCircle } from 'lucide-react';
import {
  MarketRegimeReport,
  RiskBrakeStatus,
  ScreenedCandidate,
  TradeRecord,
} from '../types/trading';
import { formatPrice } from '../utils/tradingEngine';

export interface CombinedRuleCheck {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
  severity: 'pass' | 'wait' | 'fail';
}

export interface CandidateVerdict {
  status: 'buy-stop-ready' | 'monitor' | 'disqualified';
  shortLabel: string;
  headline: string;
  passedCount: number;
  totalCount: number;
  checks: CombinedRuleCheck[];
}

export function evaluateCandidateRules(
  candidate: ScreenedCandidate,
  marketRegime: MarketRegimeReport | null,
  brakes?: RiskBrakeStatus,
  openTrades: TradeRecord[] = []
): CandidateVerdict {
  const checks: CombinedRuleCheck[] = [];

  // 1. Market Regime Gate
  const isTechOrSemis =
    candidate.sector === 'Technology' ||
    candidate.sector === 'Semiconductors' ||
    candidate.sector === 'Communications' ||
    candidate.sector.includes('Nasdaq');

  const marketPass = marketRegime
    ? marketRegime.regime !== 'no-new-trades' &&
      (!isTechOrSemis || marketRegime.qqqAbove200)
    : true;

  checks.push({
    id: 'market-gate',
    label: 'Market Regime Gate (SPY > 200d; Tech QQQ > 200d)',
    passed: marketPass,
    severity: marketPass ? 'pass' : 'fail',
    detail: marketRegime
      ? marketPass
        ? `${marketRegime.regimeLabel} · SPY $${marketRegime.spyClose.toFixed(0)} > 200d`
        : !marketRegime.spyAbove200
        ? 'SPY closed below 200 SMA — no new longs'
        : 'QQQ below 200 SMA — avoid tech longs'
      : 'Market regime check pending',
  });

  // 2..9. Technical & Chart Rules from Screener Engine
  const engineChecks = candidate.ruleChecks || [];
  for (const rc of engineChecks) {
    const isTimingOrSupport =
      rc.id === 'pullback-zone' ||
      rc.id === 'light-vol' ||
      rc.id === 'turn-up-candle' ||
      rc.id === 'room-2r';
    checks.push({
      id: rc.id,
      label: rc.label,
      passed: rc.passed,
      severity: rc.passed ? 'pass' : isTimingOrSupport ? 'wait' : 'fail',
      detail: rc.detail,
    });
  }

  // 10. Portfolio Brakes & Sector Cap
  const sameSectorOpen = openTrades.some(
    (t) =>
      t.status !== 'closed' &&
      t.sector.toLowerCase() === candidate.sector.toLowerCase()
  );
  const paused = brakes?.isTradingPaused ?? false;
  const slotsFull = brakes ? brakes.openCount >= 4 : openTrades.length >= 4;
  const portfolioPass = !paused && !slotsFull && !sameSectorOpen;

  checks.push({
    id: 'portfolio-cap',
    label: 'Account Brakes, Open Slots (< 4) & No Sector Duplicate',
    passed: portfolioPass,
    severity: portfolioPass ? 'pass' : 'fail',
    detail: paused
      ? brakes?.pauseReason || 'Risk brake active'
      : slotsFull
      ? '4 of 4 open trade slots already used'
      : sameSectorOpen
      ? `Already holding an open ${candidate.sector} trade`
      : `${brakes?.openCount ?? openTrades.length}/4 slots used · ${candidate.sector} clear`,
  });

  const passedCount = checks.filter((c) => c.passed).length;
  const totalCount = checks.length;

  const findPassed = (id: string) =>
    checks.find((c) => c.id === id)?.passed ?? false;

  const coreHealthy =
    marketPass &&
    portfolioPass &&
    findPassed('trend') &&
    findPassed('liquidity') &&
    findPassed('atr-stop');

  const readyToPlace =
    coreHealthy &&
    findPassed('rs') &&
    findPassed('pullback-zone') &&
    findPassed('light-vol') &&
    findPassed('turn-up-candle') &&
    findPassed('room-2r');

  if (readyToPlace) {
    return {
      status: 'buy-stop-ready',
      shortLabel: 'Buy-Stop Ready',
      headline: `All ${totalCount} automated rules met — verify no earnings in next 10 trading days, then set Buy-Stop above $${candidate.suggestedEntry.toFixed(2)}`,
      passedCount,
      totalCount,
      checks,
    };
  }

  if (coreHealthy && findPassed('pullback-zone')) {
    const waitingOn = checks
      .filter((c) => !c.passed)
      .map((c) => c.label.split(' (')[0]);
    return {
      status: 'monitor',
      shortLabel: 'Monitor (Forming)',
      headline: `Setup at support — waiting on: ${waitingOn.join(', ')}`,
      passedCount,
      totalCount,
      checks,
    };
  }

  if (coreHealthy) {
    return {
      status: 'monitor',
      shortLabel: 'Monitor (Watchlist)',
      headline: 'Uptrend & liquidity pass — monitor for a 3–8 day low-volume pullback to 20 EMA / 50 SMA',
      passedCount,
      totalCount,
      checks,
    };
  }

  const failedCore = checks
    .filter(
      (c) =>
        !c.passed &&
        (c.id === 'market-gate' ||
          c.id === 'portfolio-cap' ||
          c.id === 'trend' ||
          c.id === 'liquidity' ||
          c.id === 'atr-stop')
    )
    .map((c) => c.label.split(' (')[0]);

  return {
    status: 'disqualified',
    shortLabel: 'Does Not Qualify',
    headline: `Blocked by: ${failedCore.join(', ')}`,
    passedCount,
    totalCount,
    checks,
  };
}

interface ScreenerCandleChartProps {
  candidate: ScreenedCandidate;
  marketRegime: MarketRegimeReport | null;
  brakes?: RiskBrakeStatus;
  openTrades?: TradeRecord[];
  onSelectForCalculator: (candidate: ScreenedCandidate) => void;
  onClose?: () => void;
}

type RangeWindow = 30 | 60 | 90;

export const ScreenerCandleChart: React.FC<ScreenerCandleChartProps> = ({
  candidate,
  marketRegime,
  brakes,
  openTrades = [],
  onSelectForCalculator,
  onClose,
}) => {
  const [rangeDays, setRangeDays] = useState<RangeWindow>(60);
  const [showSma200, setShowSma200] = useState<boolean>(true);
  const [showLevels, setShowLevels] = useState<boolean>(Boolean(candidate.setupMatch));
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const verdict = useMemo(
    () => evaluateCandidateRules(candidate, marketRegime, brakes, openTrades),
    [candidate, marketRegime, brakes, openTrades]
  );

  const bars = useMemo(() => {
    const all = candidate.chartBars || [];
    if (all.length === 0) return [];
    return all.slice(-rangeDays);
  }, [candidate.chartBars, rangeDays]);

  const width = 880;
  const height = 340;
  const padLeft = 14;
  const padRight = 64;
  const padTop = 18;
  const priceHeight = 216;
  const volTop = padTop + priceHeight + 16;
  const volHeight = 58;
  const plotW = width - padLeft - padRight;

  const { minPrice, maxPrice, maxVol } = useMemo(() => {
    if (bars.length === 0) {
      return { minPrice: 0, maxPrice: 100, maxVol: 1 };
    }
    let lo = Infinity;
    let hi = -Infinity;
    let mv = 1;
    for (const b of bars) {
      lo = Math.min(lo, b.l, b.ema20, b.sma50);
      hi = Math.max(hi, b.h, b.ema20, b.sma50);
      if (showSma200) {
        lo = Math.min(lo, b.sma200);
        hi = Math.max(hi, b.sma200);
      }
      if (b.v > mv) mv = b.v;
    }
    if (showLevels) {
      lo = Math.min(lo, candidate.suggestedStop);
      hi = Math.max(hi, candidate.suggestedEntry);
    }
    const pad = Math.max(0.5, (hi - lo) * 0.08);
    return {
      minPrice: Math.max(0.01, lo - pad),
      maxPrice: hi + pad,
      maxVol: mv,
    };
  }, [bars, showSma200, showLevels, candidate.suggestedStop, candidate.suggestedEntry]);

  const priceSpan = Math.max(0.1, maxPrice - minPrice);
  const stepX = bars.length > 0 ? plotW / bars.length : plotW;
  const candleW = Math.max(3, Math.min(10, stepX * 0.62));

  const getX = (i: number) => padLeft + i * stepX + stepX / 2;
  const getPriceY = (p: number) => padTop + priceHeight - ((p - minPrice) / priceSpan) * priceHeight;
  const getVolY = (v: number) => volTop + volHeight - (v / maxVol) * volHeight;

  const yTicks = useMemo(() => {
    const count = 5;
    return Array.from({ length: count }, (_, i) => minPrice + (priceSpan * i) / (count - 1));
  }, [minPrice, priceSpan]);

  const buildPath = (accessor: (b: (typeof bars)[number]) => number) =>
    bars
      .map((b, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getPriceY(accessor(b)).toFixed(1)}`)
      .join(' ');

  const ema20Path = buildPath((b) => b.ema20);
  const sma50Path = buildPath((b) => b.sma50);
  const sma200Path = showSma200 ? buildPath((b) => b.sma200) : '';

  const activeBar =
    bars.length > 0
      ? bars[hoveredIdx !== null && hoveredIdx < bars.length ? hoveredIdx : bars.length - 1]
      : null;

  const xLabelIndices = useMemo(() => {
    if (bars.length <= 1) return [0];
    const step = Math.max(1, Math.floor(bars.length / 5));
    const idxs: number[] = [];
    for (let i = 0; i < bars.length; i += step) idxs.push(i);
    if (idxs[idxs.length - 1] !== bars.length - 1) idxs.push(bars.length - 1);
    return idxs;
  }, [bars.length]);

  const avgVolY = getVolY(Math.min(maxVol, candidate.avgVolume20));

  return (
    <section className="p-5 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-4">
      {/* Top Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-base font-bold font-mono text-slate-900 dark:text-slate-100">
              {candidate.ticker}
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {candidate.sector} · Daily Alpaca SIP Chart
            </span>
            <span
              className={`text-xs font-semibold ${
                verdict.status === 'buy-stop-ready'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : verdict.status === 'monitor'
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-red-700 dark:text-red-400'
              }`}
            >
              · {verdict.shortLabel} ({verdict.passedCount}/{verdict.totalCount} rules)
            </span>
          </div>

          {activeBar && (
            <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
              <span className="font-semibold text-slate-800 dark:text-slate-100">{activeBar.t}</span>
              <span>O {formatPrice(activeBar.o, 'USD')}</span>
              <span>H {formatPrice(activeBar.h, 'USD')}</span>
              <span>L {formatPrice(activeBar.l, 'USD')}</span>
              <span
                className={
                  activeBar.c >= activeBar.o
                    ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                    : 'font-semibold text-red-700 dark:text-red-400'
                }
              >
                C {formatPrice(activeBar.c, 'USD')}
              </span>
              <span>Vol {(activeBar.v / 1_000_000).toFixed(2)}M</span>
              <span className="text-teal-700 dark:text-teal-400">20e ${activeBar.ema20.toFixed(2)}</span>
              <span className="text-amber-600 dark:text-amber-400">50s ${activeBar.sma50.toFixed(2)}</span>
              {showSma200 && (
                <span className="text-indigo-600 dark:text-indigo-400">200s ${activeBar.sma200.toFixed(2)}</span>
              )}
            </div>
          )}
        </div>

        {/* Chart Controls + Action */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center p-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            {([30, 60, 90] as RangeWindow[]).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setRangeDays(d)}
                className={`px-2 py-1 text-[11px] font-mono font-medium rounded transition-colors ${
                  rangeDays === d
                    ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {d}D
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowSma200((s) => !s)}
            className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors ${
              showSma200
                ? 'border-indigo-300 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 bg-indigo-50/50 dark:bg-indigo-950/30'
                : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
            }`}
          >
            200 SMA
          </button>

          <button
            type="button"
            onClick={() => setShowLevels((s) => !s)}
            className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors ${
              showLevels
                ? 'border-teal-300 dark:border-teal-800 text-teal-800 dark:text-teal-300 bg-teal-50/50 dark:bg-teal-950/30'
                : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
            }`}
          >
            Entry/Stop
          </button>

          <button
            type="button"
            onClick={() => onSelectForCalculator(candidate)}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white transition-colors whitespace-nowrap"
          >
            <span>Size Trade</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Hide chart"
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Candlestick + MA + Volume SVG */}
      {bars.length === 0 ? (
        <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
          Daily bars unavailable for {candidate.ticker}. Re-run the scan to load chart candles.
        </div>
      ) : (
        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto min-w-[600px] select-none"
            role="img"
            aria-label={`${candidate.ticker} daily candlestick chart`}
            onMouseLeave={() => setHoveredIdx(null)}
          >
            {/* Horizontal Price Grid + Right Axis Labels */}
            {yTicks.map((val, idx) => {
              const y = getPriceY(val);
              return (
                <g key={idx}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={width - padRight}
                    y2={y}
                    className="stroke-slate-200 dark:stroke-slate-800"
                    strokeWidth="1"
                  />
                  <text
                    x={width - padRight + 8}
                    y={y + 4}
                    textAnchor="start"
                    className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono tabular-nums"
                  >
                    ${val.toFixed(2)}
                  </text>
                </g>
              );
            })}

            {/* Divider between Price and Volume */}
            <line
              x1={padLeft}
              y1={volTop - 6}
              x2={width - padRight}
              y2={volTop - 6}
              className="stroke-slate-200 dark:stroke-slate-800"
              strokeWidth="1"
            />

            {/* 20-Day Avg Volume Line */}
            <line
              x1={padLeft}
              y1={avgVolY}
              x2={width - padRight}
              y2={avgVolY}
              className="stroke-slate-400 dark:stroke-slate-600"
              strokeWidth="1"
              strokeDasharray="3 3"
            />

            {/* Optional Entry & Stop Reference Lines */}
            {showLevels && (
              <>
                <line
                  x1={padLeft}
                  y1={getPriceY(candidate.suggestedEntry)}
                  x2={width - padRight}
                  y2={getPriceY(candidate.suggestedEntry)}
                  stroke="#0f766e"
                  strokeWidth="1.25"
                  strokeDasharray="5 4"
                />
                <text
                  x={padLeft + 4}
                  y={getPriceY(candidate.suggestedEntry) - 4}
                  className="fill-teal-700 dark:fill-teal-400 text-[10px] font-mono font-medium"
                >
                  Buy-Stop ${candidate.suggestedEntry.toFixed(2)}
                </text>

                <line
                  x1={padLeft}
                  y1={getPriceY(candidate.suggestedStop)}
                  x2={width - padRight}
                  y2={getPriceY(candidate.suggestedStop)}
                  stroke="#dc2626"
                  strokeWidth="1.25"
                  strokeDasharray="5 4"
                />
                <text
                  x={padLeft + 4}
                  y={getPriceY(candidate.suggestedStop) + 11}
                  className="fill-red-700 dark:fill-red-400 text-[10px] font-mono font-medium"
                >
                  Stop ${candidate.suggestedStop.toFixed(2)}
                </text>
              </>
            )}

            {/* Moving Averages */}
            {showSma200 && sma200Path && (
              <path
                d={sma200Path}
                fill="none"
                stroke="#6366f1"
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />
            )}
            <path d={sma50Path} fill="none" stroke="#d97706" strokeWidth="1.6" />
            <path d={ema20Path} fill="none" stroke="#0f766e" strokeWidth="1.75" />

            {/* Volume Bars + Candlesticks + Hover Targets */}
            {bars.map((b, i) => {
              const cx = getX(i);
              const bull = b.c >= b.o;
              const wickColor = bull ? '#15803d' : '#b91c1c';
              const bodyColor = bull ? '#16a34a' : '#dc2626';
              const highY = getPriceY(b.h);
              const lowY = getPriceY(b.l);
              const openY = getPriceY(b.o);
              const closeY = getPriceY(b.c);
              const topBody = Math.min(openY, closeY);
              const bodyH = Math.max(1.5, Math.abs(closeY - openY));

              const volY = getVolY(b.v);
              const volH = Math.max(1, volTop + volHeight - volY);
              const isHover = hoveredIdx === i;

              return (
                <g
                  key={b.t}
                  onMouseEnter={() => setHoveredIdx(i)}
                  className="cursor-crosshair"
                >
                  {isHover && (
                    <line
                      x1={cx}
                      y1={padTop}
                      x2={cx}
                      y2={volTop + volHeight}
                      className="stroke-slate-300 dark:stroke-slate-700"
                      strokeWidth="1"
                    />
                  )}

                  <rect
                    x={cx - candleW / 2}
                    y={volY}
                    width={candleW}
                    height={volH}
                    fill={bodyColor}
                    fillOpacity={isHover ? 0.55 : 0.28}
                    rx="0.5"
                  />

                  <line
                    x1={cx}
                    y1={highY}
                    x2={cx}
                    y2={lowY}
                    stroke={wickColor}
                    strokeWidth="1.25"
                  />

                  <rect
                    x={cx - candleW / 2}
                    y={topBody}
                    width={candleW}
                    height={bodyH}
                    fill={bodyColor}
                    rx="0.5"
                  />

                  <rect
                    x={padLeft + i * stepX}
                    y={padTop}
                    width={stepX}
                    height={volTop + volHeight - padTop}
                    fill="transparent"
                  />
                </g>
              );
            })}

            {/* X-Axis Dates */}
            {xLabelIndices.map((idx) => (
              <text
                key={idx}
                x={getX(idx)}
                y={height - 10}
                textAnchor="middle"
                className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono tabular-nums"
              >
                {bars[idx].t.slice(5)}
              </text>
            ))}
          </svg>
        </div>
      )}

      {/* Legend Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-[11px] text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-teal-700 inline-block" />
            <span>20 EMA</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-amber-600 inline-block" />
            <span>50 SMA</span>
          </span>
          {showSma200 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-indigo-500 inline-block" />
              <span>200 SMA</span>
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 border-t border-dashed border-slate-400 inline-block" />
            <span>20d Avg Volume</span>
          </span>
        </div>
        <span>Hover candles for daily OHLCV · Click any ticker row below to switch chart</span>
      </div>

      {/* Handbook Rule Scorecard */}
      {verdict.checks.length > 0 && (
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div
            className={`px-3.5 py-2.5 rounded-md border text-xs flex flex-wrap items-center justify-between gap-2 ${
              verdict.status === 'buy-stop-ready'
                ? 'border-emerald-300 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                : verdict.status === 'monitor'
                ? 'border-amber-300 dark:border-amber-900 bg-amber-50/60 dark:bg-amber-950/20 text-amber-900 dark:text-amber-200'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300'
            }`}
          >
            <span>
              <strong>{verdict.shortLabel}:</strong> {verdict.headline}
            </span>
            <span className="font-mono font-semibold tabular-nums shrink-0">
              {verdict.passedCount}/{verdict.totalCount} Rules Met
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2">
            {verdict.checks.map((rc) => (
              <div
                key={rc.id}
                className="flex items-start gap-2.5 py-1.5 border-b border-slate-100 dark:border-slate-800/60 last:border-b-0"
              >
                {rc.severity === 'pass' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : rc.severity === 'wait' ? (
                  <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 text-xs">
                  <p className="font-medium text-slate-800 dark:text-slate-200">{rc.label}</p>
                  <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {rc.detail}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Manual check required before ordering: verify no earnings announcement in the next 10 trading days.
          </p>
        </div>
      )}
    </section>
  );
};
