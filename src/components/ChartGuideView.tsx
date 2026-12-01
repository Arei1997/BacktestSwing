import React, { useState } from 'react';
import { CheckSquare, Square } from 'lucide-react';
import {
  CANDLE_PATTERNS,
  CandlePatternDef,
  INDICATOR_GUIDE,
  UK_ROUTINE_BLOCKS,
} from '../data/strategyHandbook';
import { DailyRoutineState } from '../types/trading';

interface ChartGuideViewProps {
  routine: DailyRoutineState;
  onToggleRoutineTask: (taskId: string) => void;
  onResetRoutine: () => void;
}

type ChartLayer = 'all' | 'ma' | 'pullback' | 'trigger' | 'exits';
type IndicatorRoleFilter = 'All' | 'Trend & Support' | 'Confirmation' | 'Risk & Regime';

interface CandleBar {
  o: number;
  h: number;
  l: number;
  c: number;
  v: number; // 0..100
}

// 24 daily bars telling the complete Pot 2 Swing story:
// Bars 0-6: Rally & breakout above polarity level (118) on heavy volume
// Bars 7-11: 5-day pullback on lighter volume into rising 20 EMA / polarity zone (118)
// Bar 12: Turn-up Hammer candle closing higher at 120.4 (low 117.6)
// Bar 13: Buy-stop triggers above 121.0 high -> Entry ~121.2, Hard Stop ~116.87
// Bars 14-18: Expansion into +2R (~129.9) -> sell half, move stop to breakeven
// Bars 19-23: Runner rides 20 EMA then closes below 20 EMA on bar 23 (exit rest)
const ANATOMY_BARS: CandleBar[] = [
  { o: 108, h: 110.5, l: 107.2, c: 110.0, v: 46 },
  { o: 110.2, h: 112.4, l: 109.6, c: 111.9, v: 52 },
  { o: 111.8, h: 114.0, l: 111.0, c: 113.5, v: 58 },
  { o: 113.6, h: 116.5, l: 113.2, c: 116.0, v: 64 },
  { o: 116.2, h: 119.8, l: 115.8, c: 119.3, v: 92 }, // Breakout bar (1.7x vol)
  { o: 119.4, h: 123.5, l: 119.0, c: 123.1, v: 85 },
  { o: 123.2, h: 125.6, l: 122.4, c: 124.8, v: 74 },
  { o: 124.5, h: 125.0, l: 122.8, c: 123.2, v: 44 }, // Pullback day 1
  { o: 123.0, h: 123.4, l: 121.2, c: 121.6, v: 38 }, // Pullback day 2
  { o: 121.5, h: 122.0, l: 119.8, c: 120.2, v: 34 }, // Pullback day 3
  { o: 120.1, h: 120.7, l: 118.6, c: 119.1, v: 30 }, // Pullback day 4
  { o: 119.0, h: 119.5, l: 117.8, c: 118.3, v: 26 }, // Pullback day 5 (dry volume)
  { o: 119.5, h: 121.0, l: 117.4, c: 120.6, v: 56 }, // Bar 12: Hammer turn-up day!
  { o: 121.1, h: 123.8, l: 120.7, c: 123.4, v: 78 }, // Bar 13: Buy-stop entry @ 121.2
  { o: 123.5, h: 126.2, l: 123.1, c: 125.8, v: 70 },
  { o: 125.7, h: 128.4, l: 125.0, c: 127.9, v: 68 },
  { o: 128.0, h: 131.2, l: 127.6, c: 130.5, v: 82 }, // Bar 16: +2R hit (~129.9)
  { o: 130.4, h: 133.6, l: 129.8, c: 133.1, v: 76 },
  { o: 133.0, h: 135.4, l: 132.1, c: 134.8, v: 66 },
  { o: 134.6, h: 135.8, l: 132.9, c: 133.4, v: 50 },
  { o: 133.2, h: 134.2, l: 131.5, c: 132.2, v: 46 },
  { o: 132.1, h: 133.0, l: 130.4, c: 131.0, v: 48 },
  { o: 130.9, h: 131.4, l: 128.5, c: 129.2, v: 54 },
  { o: 129.0, h: 129.4, l: 126.0, c: 126.6, v: 68 }, // Bar 23: Close below 20 EMA -> Exit runner
];

const EMA20_LINE = [
  106.5, 107.4, 108.5, 109.8, 111.3, 113.0, 114.8, 116.0, 116.9, 117.5,
  117.9, 118.2, 118.7, 119.5, 120.7, 122.1, 123.7, 125.4, 127.0, 128.1,
  128.8, 129.2, 129.1, 128.4,
];
const SMA50_LINE = [
  103.5, 104.1, 104.7, 105.4, 106.1, 106.9, 107.8, 108.6, 109.3, 110.0,
  110.6, 111.2, 111.8, 112.5, 113.2, 114.0, 114.9, 115.8, 116.8, 117.6,
  118.4, 119.1, 119.7, 120.2,
];
const SMA200_LINE = [
  99.5, 99.8, 100.1, 100.4, 100.8, 101.1, 101.5, 101.8, 102.2, 102.5,
  102.9, 103.2, 103.6, 104.0, 104.4, 104.8, 105.2, 105.6, 106.0, 106.4,
  106.8, 107.2, 107.5, 107.9,
];

const LAYER_NOTES: Record<ChartLayer, string> = {
  all: 'Complete Pot 2 Swing Anatomy: stacked rising moving averages (20 > 50 > 200), a 5-day light-volume pullback to polarity + 20 EMA, a Nison hammer close, buy-stop entry above its high, hard stop off round numbers, +2R half exit, and daily-close 20 EMA trail.',
  ma: 'Trend Stack Filter: price must trade above a rising 50 SMA and 200 SMA, while S&P 500 sits above its 200-day. The rising 20 EMA acts as both the primary pullback support and the trailing exit line.',
  pullback: 'Pullback & Volume Contraction: after breaking out above prior resistance (118 polarity line) on 1.5×–2× volume, look for a 3–8 day dip on visibly lighter volume into the 20 EMA / old breakout zone (33–50% retracement).',
  trigger: 'Nison Candle + Buy-Stop Entry: Bar 12 prints a Hammer rejecting the 20 EMA and closing higher. Place a buy-stop 1 tick above Bar 12’s high ($121.10); cancel if unfilled after 2 sessions.',
  exits: 'Risk & Exit Mechanics: Hard stop rests below the pullback low ($116.87, off round $117.00). At +2R ($129.90), sell half and raise stop to entry. Trail the remaining half strictly on daily closes below the 20 EMA (Bar 23).',
};

const MiniCandleSvg: React.FC<{ id: CandlePatternDef['id'] }> = ({ id }) => {
  return (
    <svg viewBox="0 0 96 64" className="w-24 h-16 shrink-0" aria-hidden="true">
      {/* Support line */}
      <line
        x1="6"
        y1="52"
        x2="90"
        y2="52"
        stroke="#0f766e"
        strokeWidth="1.2"
        strokeDasharray="3 3"
        strokeOpacity="0.65"
      />
      {id === 'hammer' && (
        <g>
          {/* Prior red bars */}
          <line x1="22" y1="12" x2="22" y2="34" stroke="#b91c1c" strokeWidth="1.5" />
          <rect x="17" y="15" width="10" height="15" fill="#b91c1c" rx="1" />
          <line x1="42" y1="24" x2="42" y2="44" stroke="#b91c1c" strokeWidth="1.5" />
          <rect x="37" y="27" width="10" height="14" fill="#b91c1c" rx="1" />
          {/* Hammer at support */}
          <line x1="66" y1="30" x2="66" y2="54" stroke="#15803d" strokeWidth="1.8" />
          <rect x="60" y="32" width="12" height="7" fill="#15803d" rx="1" />
        </g>
      )}
      {id === 'engulfing' && (
        <g>
          <line x1="26" y1="18" x2="26" y2="42" stroke="#b91c1c" strokeWidth="1.5" />
          <rect x="21" y="22" width="10" height="15" fill="#b91c1c" rx="1" />
          {/* Red bar at support */}
          <line x1="46" y1="31" x2="46" y2="51" stroke="#b91c1c" strokeWidth="1.5" />
          <rect x="41" y="34" width="10" height="13" fill="#b91c1c" rx="1" />
          {/* Large green engulfing bar */}
          <line x1="66" y1="23" x2="66" y2="53" stroke="#15803d" strokeWidth="1.8" />
          <rect x="60" y="27" width="12" height="23" fill="#15803d" rx="1" />
        </g>
      )}
      {id === 'piercing' && (
        <g>
          <line x1="36" y1="22" x2="36" y2="49" stroke="#b91c1c" strokeWidth="1.5" />
          <rect x="30" y="25" width="12" height="21" fill="#b91c1c" rx="1" />
          {/* Midpoint dashed cue */}
          <line x1="26" y1="35.5" x2="72" y2="35.5" stroke="#94a3b8" strokeWidth="1" strokeDasharray="2 2" />
          {/* Green piercing bar opening lower, closing >50% into prior */}
          <line x1="58" y1="28" x2="58" y2="54" stroke="#15803d" strokeWidth="1.8" />
          <rect x="52" y="31" width="12" height="19" fill="#15803d" rx="1" />
        </g>
      )}
      {id === 'morning-star' && (
        <g>
          <line x1="24" y1="18" x2="24" y2="45" stroke="#b91c1c" strokeWidth="1.5" />
          <rect x="19" y="21" width="10" height="20" fill="#b91c1c" rx="1" />
          {/* Small star bar */}
          <line x1="48" y1="42" x2="48" y2="54" stroke="#64748b" strokeWidth="1.5" />
          <rect x="43" y="46" width="10" height="4" fill="#64748b" rx="1" />
          {/* Strong green turn bar */}
          <line x1="72" y1="22" x2="72" y2="49" stroke="#15803d" strokeWidth="1.8" />
          <rect x="67" y="25" width="10" height="21" fill="#15803d" rx="1" />
        </g>
      )}
      {id === 'harami' && (
        <g>
          <line x1="36" y1="18" x2="36" y2="51" stroke="#b91c1c" strokeWidth="1.5" />
          <rect x="30" y="22" width="12" height="25" fill="#b91c1c" rx="1" />
          {/* Small inside candle */}
          <line x1="58" y1="28" x2="58" y2="44" stroke="#d97706" strokeWidth="1.6" />
          <rect x="53" y="32" width="10" height="9" fill="#d97706" rx="1" />
        </g>
      )}
    </svg>
  );
};

export const ChartGuideView: React.FC<ChartGuideViewProps> = ({
  routine,
  onToggleRoutineTask,
  onResetRoutine,
}) => {
  const [activeLayer, setActiveLayer] = useState<ChartLayer>('all');
  const [roleFilter, setRoleFilter] = useState<IndicatorRoleFilter>('All');

  const filteredIndicators = INDICATOR_GUIDE.filter((item) =>
    roleFilter === 'All' ? true : item.role === roleFilter
  );

  // SVG Chart Geometry
  const W = 780;
  const H = 310;
  const priceTop = 20;
  const priceBottom = 224;
  const volTop = 238;
  const volBottom = 290;
  const padL = 52;
  const padR = 24;
  const plotW = W - padL - padR;

  const minP = 98;
  const maxP = 138;
  const yP = (p: number) => priceTop + ((maxP - p) / (maxP - minP)) * (priceBottom - priceTop);
  const xBar = (i: number) => padL + ((i + 0.5) / ANATOMY_BARS.length) * plotW;

  const linePath = (arr: number[]) =>
    arr.map((v, i) => `${i === 0 ? 'M' : 'L'} ${xBar(i).toFixed(1)} ${yP(v).toFixed(1)}`).join(' ');

  const showMa = activeLayer === 'all' || activeLayer === 'ma';
  const showPullback = activeLayer === 'all' || activeLayer === 'pullback';
  const showTrigger = activeLayer === 'all' || activeLayer === 'trigger';
  const showExits = activeLayer === 'all' || activeLayer === 'exits';

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          Refined Swing Strategy &amp; Visual Chart Guide
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          What to look for on daily charts before buying — moving averages, volume contraction, Nison candles, and UK-time routine
        </p>
      </div>

      {/* Interactive Annotated Daily Setup Chart */}
      <section className="p-6 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Anatomy of a Textbook Pot 2 Swing Pullback (Daily Bars)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Select a layer to inspect each condition required before placing an IBKR order
            </p>
          </div>

          <div className="inline-flex flex-wrap items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            {(
              [
                ['all', 'All Layers'],
                ['ma', 'Moving Averages'],
                ['pullback', 'Pullback & Vol'],
                ['trigger', 'Candle Trigger'],
                ['exits', 'Stop & +2R Exit'],
              ] as [ChartLayer, string][]
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setActiveLayer(k)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeLayer === k
                    ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* SVG Chart */}
        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="w-full h-auto min-w-[600px] select-none"
            role="img"
            aria-label="Annotated daily candlestick chart demonstrating the Pot 2 swing pullback setup"
          >
            {/* Grid prices */}
            {[100, 110, 120, 130].map((p) => (
              <g key={p}>
                <line
                  x1={padL}
                  y1={yP(p)}
                  x2={W - padR}
                  y2={yP(p)}
                  className="stroke-slate-200 dark:stroke-slate-800"
                  strokeWidth="1"
                />
                <text
                  x={padL - 8}
                  y={yP(p) + 4}
                  textAnchor="end"
                  className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
                >
                  ${p}
                </text>
              </g>
            ))}

            {/* Polarity Zone (Old Resistance -> New Support at $118) */}
            {showPullback && (
              <g>
                <rect
                  x={xBar(6.6)}
                  y={priceTop + 6}
                  width={xBar(11.6) - xBar(6.6)}
                  height={priceBottom - priceTop - 10}
                  fill="#0f766e"
                  fillOpacity="0.06"
                />
                <line
                  x1={padL}
                  y1={yP(118.2)}
                  x2={xBar(15)}
                  y2={yP(118.2)}
                  stroke="#0f766e"
                  strokeWidth="1.2"
                  strokeDasharray="4 4"
                  strokeOpacity="0.7"
                />
                <text
                  x={xBar(9.1)}
                  y={priceTop + 18}
                  textAnchor="middle"
                  className="fill-teal-800 dark:fill-teal-300 text-[10px] font-medium"
                >
                  3–8d Pullback (Light Vol)
                </text>
              </g>
            )}

            {/* Moving Averages */}
            <g opacity={showMa ? 1 : 0.22}>
              <path
                d={linePath(SMA200_LINE)}
                fill="none"
                stroke="#64748b"
                strokeWidth="1.5"
              />
              <path
                d={linePath(SMA50_LINE)}
                fill="none"
                stroke="#d97706"
                strokeWidth="1.75"
              />
              <path
                d={linePath(EMA20_LINE)}
                fill="none"
                stroke="#0f766e"
                strokeWidth="2"
              />
              <text
                x={W - padR - 4}
                y={yP(EMA20_LINE[23]) - 5}
                textAnchor="end"
                className="fill-teal-700 dark:fill-teal-400 text-[10px] font-mono font-medium"
              >
                20 EMA
              </text>
              <text
                x={W - padR - 4}
                y={yP(SMA50_LINE[23]) - 5}
                textAnchor="end"
                className="fill-amber-700 dark:fill-amber-400 text-[10px] font-mono font-medium"
              >
                50 SMA
              </text>
              <text
                x={W - padR - 4}
                y={yP(SMA200_LINE[23]) - 5}
                textAnchor="end"
                className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono font-medium"
              >
                200 SMA
              </text>
            </g>

            {/* Stop, Buy-Stop & +2R Lines */}
            {showTrigger && (
              <g>
                <line
                  x1={xBar(11.5)}
                  y1={yP(121.1)}
                  x2={xBar(15.5)}
                  y2={yP(121.1)}
                  stroke="#0f766e"
                  strokeWidth="1.4"
                  strokeDasharray="3 2"
                />
                <text
                  x={xBar(12)}
                  y={yP(121.1) - 18}
                  textAnchor="middle"
                  className="fill-slate-900 dark:fill-slate-100 text-[10px] font-semibold"
                >
                  Hammer + Buy-Stop
                </text>
                <circle
                  cx={xBar(12)}
                  cy={yP(119.5)}
                  r="13"
                  fill="none"
                  stroke="#0f766e"
                  strokeWidth="1.25"
                  strokeDasharray="3 2"
                />
              </g>
            )}

            {showExits && (
              <g>
                {/* Hard Stop */}
                <line
                  x1={xBar(11.4)}
                  y1={yP(116.87)}
                  x2={xBar(17.5)}
                  y2={yP(116.87)}
                  stroke="#b91c1c"
                  strokeWidth="1.4"
                  strokeDasharray="4 3"
                />
                <text
                  x={xBar(14.5)}
                  y={yP(116.87) + 12}
                  textAnchor="middle"
                  className="fill-red-700 dark:fill-red-400 text-[10px] font-mono font-medium"
                >
                  Hard Stop $116.87
                </text>

                {/* +2R Sell Half */}
                <line
                  x1={xBar(13)}
                  y1={yP(129.9)}
                  x2={xBar(19.5)}
                  y2={yP(129.9)}
                  stroke="#15803d"
                  strokeWidth="1.4"
                  strokeDasharray="4 3"
                />
                <text
                  x={xBar(16.2)}
                  y={yP(129.9) - 22}
                  textAnchor="middle"
                  className="fill-emerald-700 dark:fill-emerald-400 text-[10px] font-mono font-semibold"
                >
                  +2R Sell Half · Stop→BE
                </text>

                {/* Trail Exit */}
                <circle
                  cx={xBar(23)}
                  cy={yP(126.6)}
                  r="11"
                  fill="none"
                  stroke="#b91c1c"
                  strokeWidth="1.3"
                />
                <text
                  x={xBar(22.2)}
                  y={yP(126.6) + 22}
                  textAnchor="end"
                  className="fill-red-700 dark:fill-red-400 text-[10px] font-medium"
                >
                  Close &lt; 20 EMA: Exit Rest
                </text>
              </g>
            )}

            {/* Candlesticks + Volume Bars */}
            {ANATOMY_BARS.map((bar, i) => {
              const cx = xBar(i);
              const isUp = bar.c >= bar.o;
              const color = isUp ? '#15803d' : '#b91c1c';
              const bodyTop = yP(Math.max(bar.o, bar.c));
              const bodyBot = yP(Math.min(bar.o, bar.c));
              const bodyH = Math.max(2, bodyBot - bodyTop);

              const volH = ((bar.v / 100) * (volBottom - volTop));
              const volHighlight =
                activeLayer === 'pullback'
                  ? i >= 7 && i <= 11
                    ? 0.9
                    : 0.25
                  : 0.55;

              return (
                <g key={i}>
                  {/* Wick */}
                  <line
                    x1={cx}
                    y1={yP(bar.h)}
                    x2={cx}
                    y2={yP(bar.l)}
                    stroke={color}
                    strokeWidth="1.4"
                  />
                  {/* Real body */}
                  <rect
                    x={cx - 6}
                    y={bodyTop}
                    width={12}
                    height={bodyH}
                    fill={color}
                    rx="1"
                  />
                  {/* Volume bar */}
                  <rect
                    x={cx - 5.5}
                    y={volBottom - volH}
                    width={11}
                    height={volH}
                    fill={color}
                    fillOpacity={volHighlight}
                    rx="1"
                  />
                </g>
              );
            })}

            {/* Volume axis label */}
            <line
              x1={padL}
              y1={volTop - 6}
              x2={W - padR}
              y2={volTop - 6}
              className="stroke-slate-200 dark:stroke-slate-800"
              strokeWidth="1"
            />
            <text
              x={padL - 8}
              y={volBottom - 18}
              textAnchor="end"
              className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
            >
              Vol
            </text>
            <text
              x={xBar(9)}
              y={volBottom + 13}
              textAnchor="middle"
              className="fill-slate-500 dark:fill-slate-400 text-[10px]"
            >
              Volume dries up during pullback
            </text>
          </svg>
        </div>

        {/* Focused explanation bar */}
        <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300 pt-3 border-t border-slate-200 dark:border-slate-800">
          {LAYER_NOTES[activeLayer]}
        </p>
      </section>

      {/* Indicators & Exact Chart Settings */}
      <section className="p-6 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Indicators &amp; Exact Buying Conditions
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              One parameter set for every stock (Murphy rule: never curve-fit indicators per ticker)
            </p>
          </div>

          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            {(['All', 'Trend & Support', 'Confirmation', 'Risk & Regime'] as IndicatorRoleFilter[]).map(
              (r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoleFilter(r)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    roleFilter === r
                      ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {r}
                </button>
              )
            )}
          </div>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {filteredIndicators.map((ind) => (
            <div
              key={ind.id}
              className="py-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start"
            >
              <div className="lg:col-span-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {ind.name}
                </h3>
                <p className="text-xs font-mono text-teal-700 dark:text-teal-400 mt-0.5">
                  {ind.setting}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  {ind.role} · {ind.source}
                </p>
              </div>
              <div className="lg:col-span-5">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  What to look for
                </p>
                <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                  {ind.whatToLookFor}
                </p>
              </div>
              <div className="lg:col-span-3">
                <p className="text-[11px] font-medium text-red-700 dark:text-red-400 mb-1">
                  Stand aside / veto when
                </p>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {ind.avoidWhen}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Nison Candlestick Timing Patterns */}
      <section className="p-6 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="pb-3 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Candlestick Timing Signals at Support (Nison)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            A candle is a timing trigger at a support level — never a reason to trade on its own. Targets and stops always come from Western levels.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {CANDLE_PATTERNS.map((pat) => (
            <div
              key={pat.id}
              className="p-4 rounded-md bg-slate-50/70 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {pat.name}
                  </h3>
                  <p
                    className={`text-[11px] font-medium mt-0.5 ${
                      pat.signal === 'Entry Trigger'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {pat.signal}
                  </p>
                </div>
                <MiniCandleSvg id={pat.id} />
              </div>

              <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                <p>
                  <span className="font-medium text-slate-800 dark:text-slate-200">Location: </span>
                  {pat.locationRule}
                </p>
                <p>
                  <span className="font-medium text-slate-800 dark:text-slate-200">Action: </span>
                  {pat.confirmation}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* UK-Time Operating Routine */}
      <section className="p-6 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              UK-Time Discipline Routine
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Decisions are made by the routine the night before, never by how an intraday candle feels (US opens 13:30 UK during March &amp; late Oct DST gaps)
            </p>
          </div>
          <button
            type="button"
            onClick={onResetRoutine}
            className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
          >
            Clear Ticks
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {UK_ROUTINE_BLOCKS.map((block) => (
            <div key={block.id} className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-2 pb-1.5 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {block.window}
                </h3>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  {block.cadence} · {block.duration}
                </span>
              </div>
              <ul className="space-y-2">
                {block.tasks.map((task) => {
                  const done = routine.completedIds.includes(task.id);
                  return (
                    <li key={task.id}>
                      <button
                        type="button"
                        onClick={() => onToggleRoutineTask(task.id)}
                        className="w-full text-left flex items-start gap-2.5 text-xs group"
                      >
                        {done ? (
                          <CheckSquare className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300 shrink-0 mt-0.5" />
                        )}
                        <span
                          className={
                            done
                              ? 'line-through text-slate-400 dark:text-slate-500'
                              : 'text-slate-700 dark:text-slate-300'
                          }
                        >
                          {task.text}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
