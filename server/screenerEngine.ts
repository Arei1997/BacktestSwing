export interface DailyBar {
  t: string; // ISO date
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export interface MarketRegimeReport {
  asOfDate: string;
  spyClose: number;
  spySma50: number;
  spySma200: number;
  spyAbove200: boolean;
  spy50Above200: boolean;
  qqqClose: number;
  qqqSma50: number;
  qqqSma200: number;
  qqqAbove200: boolean;
  regime: 'full-risk' | 'half-risk' | 'no-new-trades';
  regimeLabel: string;
  guidance: string;
}

export interface ChartBarPoint {
  t: string;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
  ema20: number;
  sma50: number;
  sma200: number;
}

export interface ScreenerRuleCheck {
  id:
    | 'trend'
    | 'liquidity'
    | 'rs'
    | 'pullback-zone'
    | 'light-vol'
    | 'turn-up-candle'
    | 'atr-stop'
    | 'room-2r';
  label: string;
  passed: boolean;
  detail: string;
}

export interface ScreenedCandidate {
  ticker: string;
  sector: string;
  asOfDate: string;
  close: number;
  changePercent: number;
  avgVolume20: number;
  dollarVolume20M: number;
  sma50: number;
  sma200: number;
  ema20: number;
  atr14: number;
  rs6mVsSpy: number; // percentage-point outperformance vs SPY over ~126 trading days
  distFrom52wHighPct: number;
  high52w: number;
  passesTrendFilter: boolean;
  passesLiquidityFilter: boolean;
  passesRsFilter: boolean;
  setupMatch:
    | 'Pullback to 20 EMA'
    | 'Pullback to 50 SMA'
    | 'Breakout Retest (Polarity)'
    | 'Coiled Spring (NR7)'
    | 'Nasdaq 50-Day Pullback'
    | 'Nasdaq 200-Day Reversal'
    | null;
  candleSignal:
    | 'Hammer'
    | 'Bullish Engulfing'
    | 'Piercing Line'
    | 'Turn-Up Close'
    | 'NR7 Tight Bar'
    | 'Watching Pullback';
  pullbackDays: number;
  volumeContracting: boolean;
  suggestedEntry: number;
  suggestedStop: number;
  stopAtrMultiple: number;
  estRewardTo52wR: number;
  score: number;
  reasons: string[];
  chartBars: ChartBarPoint[];
  ruleChecks: ScreenerRuleCheck[];
}

export const UNIVERSE_PRESETS: Record<
  'leaders' | 'tech' | 'industrials' | 'nasdaq',
  { ticker: string; sector: string }[]
> = {
  leaders: [
    { ticker: 'NVDA', sector: 'Semiconductors' },
    { ticker: 'AVGO', sector: 'Semiconductors' },
    { ticker: 'AMD', sector: 'Semiconductors' },
    { ticker: 'TSM', sector: 'Semiconductors' },
    { ticker: 'AMAT', sector: 'Semiconductors' },
    { ticker: 'KLAC', sector: 'Semiconductors' },
    { ticker: 'MSFT', sector: 'Technology' },
    { ticker: 'AAPL', sector: 'Technology' },
    { ticker: 'PLTR', sector: 'Technology' },
    { ticker: 'CRWD', sector: 'Technology' },
    { ticker: 'PANW', sector: 'Technology' },
    { ticker: 'NOW', sector: 'Technology' },
    { ticker: 'ORCL', sector: 'Technology' },
    { ticker: 'ANET', sector: 'Technology' },
    { ticker: 'META', sector: 'Communications' },
    { ticker: 'GOOGL', sector: 'Communications' },
    { ticker: 'NFLX', sector: 'Communications' },
    { ticker: 'AMZN', sector: 'Consumer Discretionary' },
    { ticker: 'COST', sector: 'Consumer Discretionary' },
    { ticker: 'WMT', sector: 'Consumer Discretionary' },
    { ticker: 'DECK', sector: 'Consumer Discretionary' },
    { ticker: 'HD', sector: 'Consumer Discretionary' },
    { ticker: 'GEV', sector: 'Industrials' },
    { ticker: 'GE', sector: 'Industrials' },
    { ticker: 'AXON', sector: 'Industrials' },
    { ticker: 'CAT', sector: 'Industrials' },
    { ticker: 'ETN', sector: 'Industrials' },
    { ticker: 'URI', sector: 'Industrials' },
    { ticker: 'PWR', sector: 'Industrials' },
    { ticker: 'JPM', sector: 'Financials' },
    { ticker: 'GS', sector: 'Financials' },
    { ticker: 'V', sector: 'Financials' },
    { ticker: 'MA', sector: 'Financials' },
    { ticker: 'KKR', sector: 'Financials' },
    { ticker: 'APO', sector: 'Financials' },
    { ticker: 'LLY', sector: 'Healthcare' },
    { ticker: 'ISRG', sector: 'Healthcare' },
    { ticker: 'BSX', sector: 'Healthcare' },
    { ticker: 'VRTX', sector: 'Healthcare' },
    { ticker: 'XOM', sector: 'Energy' },
    { ticker: 'VST', sector: 'Energy' },
    { ticker: 'CEG', sector: 'Energy' },
    { ticker: 'LIN', sector: 'Materials' },
    { ticker: 'FCX', sector: 'Materials' },
    { ticker: 'QQQ', sector: 'Index ETF (Nasdaq-100)' },
  ],
  tech: [
    { ticker: 'NVDA', sector: 'Semiconductors' },
    { ticker: 'AVGO', sector: 'Semiconductors' },
    { ticker: 'AMD', sector: 'Semiconductors' },
    { ticker: 'TSM', sector: 'Semiconductors' },
    { ticker: 'MU', sector: 'Semiconductors' },
    { ticker: 'MRVL', sector: 'Semiconductors' },
    { ticker: 'MSFT', sector: 'Technology' },
    { ticker: 'AAPL', sector: 'Technology' },
    { ticker: 'PLTR', sector: 'Technology' },
    { ticker: 'CRWD', sector: 'Technology' },
    { ticker: 'PANW', sector: 'Technology' },
    { ticker: 'NOW', sector: 'Technology' },
    { ticker: 'ORCL', sector: 'Technology' },
    { ticker: 'ANET', sector: 'Technology' },
    { ticker: 'APP', sector: 'Technology' },
    { ticker: 'NET', sector: 'Technology' },
    { ticker: 'DDOG', sector: 'Technology' },
    { ticker: 'META', sector: 'Communications' },
    { ticker: 'GOOGL', sector: 'Communications' },
    { ticker: 'NFLX', sector: 'Communications' },
  ],
  industrials: [
    { ticker: 'GEV', sector: 'Industrials' },
    { ticker: 'GE', sector: 'Industrials' },
    { ticker: 'AXON', sector: 'Industrials' },
    { ticker: 'CAT', sector: 'Industrials' },
    { ticker: 'ETN', sector: 'Industrials' },
    { ticker: 'URI', sector: 'Industrials' },
    { ticker: 'PWR', sector: 'Industrials' },
    { ticker: 'TT', sector: 'Industrials' },
    { ticker: 'PH', sector: 'Industrials' },
    { ticker: 'JPM', sector: 'Financials' },
    { ticker: 'GS', sector: 'Financials' },
    { ticker: 'MS', sector: 'Financials' },
    { ticker: 'V', sector: 'Financials' },
    { ticker: 'MA', sector: 'Financials' },
    { ticker: 'KKR', sector: 'Financials' },
    { ticker: 'APO', sector: 'Financials' },
    { ticker: 'PGR', sector: 'Financials' },
    { ticker: 'VST', sector: 'Energy' },
    { ticker: 'CEG', sector: 'Energy' },
    { ticker: 'XOM', sector: 'Energy' },
  ],
  nasdaq: [
    { ticker: 'QQQ', sector: 'Index ETF (Nasdaq-100)' },
    { ticker: 'QQQM', sector: 'Index ETF (Nasdaq-100)' },
    { ticker: 'SPY', sector: 'Index ETF (Nasdaq-100)' },
  ],
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function sma(values: number[], period: number): number | null {
  if (values.length < period) return null;
  let sum = 0;
  for (let i = values.length - period; i < values.length; i++) {
    sum += values[i];
  }
  return sum / period;
}

function smaSeries(values: number[], period: number): number[] {
  const out: number[] = [];
  let running = 0;
  for (let i = 0; i < values.length; i++) {
    running += values[i];
    if (i >= period) {
      running -= values[i - period];
      out.push(running / period);
    } else {
      out.push(running / (i + 1));
    }
  }
  return out;
}

function emaSeries(values: number[], period: number): number[] {
  if (values.length === 0) return [];
  const k = 2 / (period + 1);
  const out: number[] = [values[0]];
  for (let i = 1; i < values.length; i++) {
    out.push(values[i] * k + out[i - 1] * (1 - k));
  }
  return out;
}

function computeAtr14(bars: DailyBar[]): number {
  if (bars.length < 2) return 0;
  const period = Math.min(14, bars.length - 1);
  let sum = 0;
  const start = bars.length - period;
  for (let i = start; i < bars.length; i++) {
    const cur = bars[i];
    const prevClose = bars[i - 1].c;
    const tr = Math.max(
      cur.h - cur.l,
      Math.abs(cur.h - prevClose),
      Math.abs(cur.l - prevClose)
    );
    sum += tr;
  }
  return sum / period;
}

function offRoundStop(price: number): number {
  let candidate = round2(price);
  const cents = Math.round(candidate * 100) % 100;
  if (cents === 0 || cents === 50) {
    candidate = round2(candidate - (candidate < 20 ? 0.03 : 0.13));
  }
  return Math.max(0.01, candidate);
}

export function evaluateMarketRegime(
  spyBars: DailyBar[],
  qqqBars: DailyBar[]
): MarketRegimeReport | null {
  if (spyBars.length < 50 || qqqBars.length < 50) return null;

  const spyCloses = spyBars.map((b) => b.c);
  const qqqCloses = qqqBars.map((b) => b.c);

  const spyClose = spyCloses[spyCloses.length - 1];
  const spySma50 = sma(spyCloses, 50) ?? spyClose;
  const spySma200 = sma(spyCloses, Math.min(200, spyCloses.length)) ?? spyClose;

  const qqqClose = qqqCloses[qqqCloses.length - 1];
  const qqqSma50 = sma(qqqCloses, 50) ?? qqqClose;
  const qqqSma200 = sma(qqqCloses, Math.min(200, qqqCloses.length)) ?? qqqClose;

  const spyAbove200 = spyClose > spySma200;
  const spy50Above200 = spySma50 > spySma200;
  const qqqAbove200 = qqqClose > qqqSma200;

  let regime: MarketRegimeReport['regime'] = 'full-risk';
  let regimeLabel = 'Full Risk (1.0%)';
  let guidance =
    'S&P 500 is above its 200-day SMA with 50 > 200. Handbook permits full 1% risk on qualifying pullbacks.';

  if (!spyAbove200) {
    regime = 'no-new-trades';
    regimeLabel = 'No New Trades (SPY < 200 SMA)';
    guidance =
      'S&P 500 closed below its 200-day SMA. Handbook market check blocks new swing longs until SPY reclaims the 200-day.';
  } else if (!spy50Above200) {
    regime = 'half-risk';
    regimeLabel = 'Half Risk (0.5%)';
    guidance =
      'S&P 500 is above its 200-day SMA, but the 50-day sits below the 200-day. App Spec v1 cuts new position risk in half (0.5%).';
  }

  return {
    asOfDate: spyBars[spyBars.length - 1].t.slice(0, 10),
    spyClose: round2(spyClose),
    spySma50: round2(spySma50),
    spySma200: round2(spySma200),
    spyAbove200,
    spy50Above200,
    qqqClose: round2(qqqClose),
    qqqSma50: round2(qqqSma50),
    qqqSma200: round2(qqqSma200),
    qqqAbove200,
    regime,
    regimeLabel,
    guidance,
  };
}

export function evaluateTickerSetup(
  ticker: string,
  sector: string,
  bars: DailyBar[],
  spy6mReturnPct: number
): ScreenedCandidate | null {
  if (bars.length < 60) return null;

  const closes = bars.map((b) => b.c);
  const last = bars[bars.length - 1];
  const prev = bars[bars.length - 2];

  const ema20Arr = emaSeries(closes, 20);
  const ema20 = ema20Arr[ema20Arr.length - 1];
  const ema20Prev5 = ema20Arr[Math.max(0, ema20Arr.length - 6)];
  const ema20Rising = ema20 > ema20Prev5;

  const sma50 = sma(closes, 50) ?? last.c;
  const sma50Prev5 = sma(closes.slice(0, -5), 50) ?? sma50;
  const sma50Rising = sma50 >= sma50Prev5;

  const sma200Period = Math.min(200, closes.length);
  const sma200 = sma(closes, sma200Period) ?? last.c;
  const sma200Prev10 =
    closes.length > sma200Period + 10
      ? sma(closes.slice(0, -10), sma200Period) ?? sma200
      : sma200;
  const sma200Rising = sma200 >= sma200Prev10;

  const atr14 = computeAtr14(bars);
  const volSlice20 = bars.slice(-20);
  const avgVolume20 =
    volSlice20.reduce((sum, b) => sum + b.v, 0) / Math.max(1, volSlice20.length);
  const dollarVolume20M = (avgVolume20 * last.c) / 1_000_000;

  // 6-month return (~126 trading days)
  const lookback6m = Math.min(126, bars.length - 1);
  const base6m = bars[bars.length - 1 - lookback6m].c;
  const stock6mReturnPct = base6m > 0 ? ((last.c - base6m) / base6m) * 100 : 0;
  const rs6mVsSpy = stock6mReturnPct - spy6mReturnPct;

  // 52-week high (~252 trading days)
  const high52w = bars.slice(-252).reduce((m, b) => Math.max(m, b.h), last.h);
  const distFrom52wHighPct = high52w > 0 ? ((high52w - last.c) / high52w) * 100 : 0;

  const passesLiquidityFilter = last.c >= 10 && (avgVolume20 >= 1_000_000 || dollarVolume20M >= 20);
  const passesTrendFilter = last.c > sma50 && sma50 > sma200 && sma200Rising;
  const passesRsFilter = rs6mVsSpy >= 0 && distFrom52wHighPct <= 25;

  // Pullback window analysis (last 8 sessions)
  const recent8 = bars.slice(-8);
  const recent10 = bars.slice(-10);
  const peakInWindow = recent10.reduce((m, b) => Math.max(m, b.h), last.h);
  let peakIdx = recent10.length - 1;
  for (let i = recent10.length - 1; i >= 0; i--) {
    if (recent10[i].h === peakInWindow) {
      peakIdx = i;
      break;
    }
  }
  const pullbackDays = recent10.length - 1 - peakIdx;
  const pullbackBars = recent10.slice(peakIdx + 1);
  const avgPullbackVol =
    pullbackBars.length > 0
      ? pullbackBars.reduce((s, b) => s + b.v, 0) / pullbackBars.length
      : last.v;
  const volumeContracting = avgPullbackVol < avgVolume20 * 0.95;

  const pullbackLow = Math.min(
    ...bars.slice(-5).map((b) => b.l)
  );

  // Nison Candlestick signals on latest bar
  const body = Math.abs(last.c - last.o);
  const range = Math.max(0.0001, last.h - last.l);
  const lowerWick = Math.min(last.o, last.c) - last.l;
  const upperWick = last.h - Math.max(last.o, last.c);
  const prevRed = prev.c < prev.o;
  const curGreen = last.c > last.o;

  const isHammer =
    lowerWick >= Math.max(body * 2, range * 0.52) &&
    upperWick <= range * 0.25 &&
    last.c >= prev.l;
  const isBullishEngulfing =
    prevRed && curGreen && last.o <= prev.c && last.c >= prev.o;
  const isPiercing =
    prevRed &&
    curGreen &&
    last.o < prev.c &&
    last.c > prev.c + (prev.o - prev.c) * 0.5;
  const isTurnUpClose = last.c > prev.c && last.c > last.o;

  // NR7 check (narrowest daily range of last 7 bars)
  const last7Ranges = bars.slice(-7).map((b) => b.h - b.l);
  const lastRange = last7Ranges[last7Ranges.length - 1];
  const isNr7 =
    last7Ranges.length === 7 &&
    lastRange <= Math.min(...last7Ranges) * 1.001;

  // Prior breakout level (20-day high before the recent 8 bars)
  const priorWindow = bars.slice(-35, -8);
  const priorBreakoutHigh =
    priorWindow.length > 5
      ? priorWindow.reduce((m, b) => Math.max(m, b.h), 0)
      : 0;

  // Distance to key moving averages in ATR units
  const distToEma20Atr = atr14 > 0 ? Math.abs(last.l - ema20) / atr14 : 99;
  const distToSma50Atr = atr14 > 0 ? Math.abs(last.l - sma50) / atr14 : 99;
  const distToPolarityAtr =
    atr14 > 0 && priorBreakoutHigh > 0
      ? Math.abs(last.l - priorBreakoutHigh) / atr14
      : 99;

  // Down 3 of last 5 days or classic 2-8 day dip
  const last5 = bars.slice(-6);
  let downDays = 0;
  for (let i = 1; i < last5.length; i++) {
    if (last5[i].c < last5[i - 1].c) downDays++;
  }
  const hadPullback = (pullbackDays >= 2 && pullbackDays <= 9) || downDays >= 2;

  let candleSignal: ScreenedCandidate['candleSignal'] = 'Watching Pullback';
  if (isHammer) candleSignal = 'Hammer';
  else if (isBullishEngulfing) candleSignal = 'Bullish Engulfing';
  else if (isPiercing) candleSignal = 'Piercing Line';
  else if (isTurnUpClose) candleSignal = 'Turn-Up Close';
  else if (isNr7) candleSignal = 'NR7 Tight Bar';

  let setupMatch: ScreenedCandidate['setupMatch'] = null;
  const reasons: string[] = [];

  const isNasdaqEtf = ticker === 'QQQ' || ticker === 'QQQM';
  if (isNasdaqEtf) {
    if (last.c > sma200 && distToSma50Atr <= 1.25 && last.c >= sma50 * 0.985) {
      setupMatch = 'Nasdaq 50-Day Pullback';
      reasons.push('Index ETF above 200-day pulling back into 50-day SMA zone');
    } else if (Math.abs(last.l - sma200) <= atr14 * 1.2 && last.c > sma200) {
      setupMatch = 'Nasdaq 200-Day Reversal';
      reasons.push('Index ETF testing and holding rising 200-day SMA');
    }
  } else if (passesTrendFilter && passesLiquidityFilter) {
    if (hadPullback && ema20Rising && distToEma20Atr <= 1.15 && last.c >= ema20 * 0.985) {
      setupMatch = 'Pullback to 20 EMA';
      reasons.push(`${pullbackDays}d pullback into rising 20 EMA ($${round2(ema20)})`);
    } else if (hadPullback && sma50Rising && distToSma50Atr <= 1.2 && last.c >= sma50 * 0.985) {
      setupMatch = 'Pullback to 50 SMA';
      reasons.push(`${pullbackDays}d pullback into rising 50 SMA ($${round2(sma50)})`);
    } else if (
      hadPullback &&
      priorBreakoutHigh > 0 &&
      distToPolarityAtr <= 1.0 &&
      last.c >= priorBreakoutHigh * 0.985
    ) {
      setupMatch = 'Breakout Retest (Polarity)';
      reasons.push(`Retesting prior breakout level ($${round2(priorBreakoutHigh)})`);
    } else if (isNr7 && distFrom52wHighPct <= 8 && last.c > ema20) {
      setupMatch = 'Coiled Spring (NR7)';
      reasons.push('Narrowest 7-day range near top of base above rising 20/50/200');
    }
  }

  if (volumeContracting && setupMatch) {
    reasons.push('Pullback volume lighter than 20-day average');
  }
  if (candleSignal !== 'Watching Pullback') {
    reasons.push(`Timing candle: ${candleSignal}`);
  }
  if (passesRsFilter) {
    reasons.push(`Beating SPY by +${round2(rs6mVsSpy)}% over 6 months`);
  }

  // Entry buy-stop = 1 tick above latest high; Stop = below pullback low off round number
  const suggestedEntry = round2(last.h + 0.05);
  const rawStop = Math.min(pullbackLow - atr14 * 0.15, last.l - 0.12);
  const suggestedStop = offRoundStop(Math.min(rawStop, suggestedEntry * 0.98));
  const riskPerShare = Math.max(0.01, suggestedEntry - suggestedStop);
  const stopAtrMultiple = atr14 > 0 ? round2(riskPerShare / atr14) : 1;
  const estRewardTo52wR =
    high52w > suggestedEntry ? round2((high52w - suggestedEntry) / riskPerShare) : 0;

  // Handbook quality score (0..100 for sorting matches cleanly — not a fake AI score, pure rule-count sort)
  let score = 0;
  if (setupMatch) score += 45;
  if (passesTrendFilter) score += 15;
  if (passesLiquidityFilter) score += 10;
  if (passesRsFilter) score += 12;
  if (volumeContracting) score += 8;
  if (candleSignal === 'Hammer' || candleSignal === 'Bullish Engulfing' || candleSignal === 'Piercing Line') {
    score += 10;
  } else if (candleSignal === 'Turn-Up Close' || candleSignal === 'NR7 Tight Bar') {
    score += 6;
  }

  const changePercent = prev.c > 0 ? ((last.c - prev.c) / prev.c) * 100 : 0;

  const sma50Arr = smaSeries(closes, 50);
  const sma200Arr = smaSeries(closes, 200);
  const sliceStart = Math.max(0, bars.length - 90);
  const chartBars: ChartBarPoint[] = [];
  for (let i = sliceStart; i < bars.length; i++) {
    const b = bars[i];
    chartBars.push({
      t: b.t.slice(0, 10),
      o: round2(b.o),
      h: round2(b.h),
      l: round2(b.l),
      c: round2(b.c),
      v: Math.round(b.v),
      ema20: round2(ema20Arr[i]),
      sma50: round2(sma50Arr[i]),
      sma200: round2(sma200Arr[i]),
    });
  }

  const ruleChecks: ScreenerRuleCheck[] = [
    {
      id: 'trend',
      label: 'Uptrend Stack (Price > 50 SMA > 200 SMA)',
      passed: isNasdaqEtf ? last.c > sma200 : passesTrendFilter,
      detail: `Close $${round2(last.c)} · 50d $${round2(sma50)} · 200d $${round2(sma200)}`,
    },
    {
      id: 'liquidity',
      label: 'Price ≥ $10 & Liquidity (≥ 1M sh or $20M/d)',
      passed: passesLiquidityFilter,
      detail: `${(avgVolume20 / 1_000_000).toFixed(2)}M sh/d · $${round2(dollarVolume20M)}M/d`,
    },
    {
      id: 'rs',
      label: '6-Month Strength vs SPY & Near 52w High',
      passed: isNasdaqEtf ? distFrom52wHighPct <= 25 : passesRsFilter,
      detail: `${rs6mVsSpy >= 0 ? '+' : ''}${round2(rs6mVsSpy)}% vs SPY · ${round2(distFrom52wHighPct)}% off 52w high`,
    },
    {
      id: 'pullback-zone',
      label: 'Pullback / Base at Key Support',
      passed: setupMatch !== null,
      detail: setupMatch
        ? `${setupMatch} (${pullbackDays}d off high)`
        : `No active pullback/retest at 20 EMA ($${round2(ema20)}) or 50 SMA ($${round2(sma50)})`,
    },
    {
      id: 'light-vol',
      label: 'Pullback Volume Contracting',
      passed: volumeContracting,
      detail: volumeContracting
        ? 'Recent pullback volume below 20-day average'
        : 'Pullback volume is still at or above 20-day average',
    },
    {
      id: 'turn-up-candle',
      label: 'Turn-Up Confirmation Candle',
      passed: candleSignal !== 'Watching Pullback',
      detail:
        candleSignal !== 'Watching Pullback'
          ? `${candleSignal} close — ready for Buy-Stop above $${suggestedEntry.toFixed(2)}`
          : 'No turn-up candle yet — monitor daily close',
    },
    {
      id: 'atr-stop',
      label: 'Stop Width ≤ 3.0 ATR',
      passed: stopAtrMultiple <= 3.0,
      detail: `${stopAtrMultiple.toFixed(2)} ATR ($${suggestedEntry.toFixed(2)} → $${suggestedStop.toFixed(2)})`,
    },
    {
      id: 'room-2r',
      label: '≥ 2.0R Room to 52-Week High',
      passed: estRewardTo52wR >= 2.0,
      detail:
        high52w > suggestedEntry
          ? `${estRewardTo52wR.toFixed(1)}R to 52w high ($${round2(high52w)})`
          : 'Trading near 52w high (blue-sky clearance — check left chart)',
    },
  ];

  return {
    ticker,
    sector,
    asOfDate: last.t.slice(0, 10),
    close: round2(last.c),
    changePercent: round2(changePercent),
    avgVolume20: Math.round(avgVolume20),
    dollarVolume20M: round2(dollarVolume20M),
    sma50: round2(sma50),
    sma200: round2(sma200),
    ema20: round2(ema20),
    atr14: round2(atr14),
    rs6mVsSpy: round2(rs6mVsSpy),
    distFrom52wHighPct: round2(distFrom52wHighPct),
    high52w: round2(high52w),
    passesTrendFilter,
    passesLiquidityFilter,
    passesRsFilter,
    setupMatch,
    candleSignal,
    pullbackDays,
    volumeContracting,
    suggestedEntry,
    suggestedStop,
    stopAtrMultiple,
    estRewardTo52wR,
    score,
    reasons,
    chartBars,
    ruleChecks,
  };
}
