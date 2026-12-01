import {
  AccountSettings,
  OverrideLogEntry,
  SetupType,
  TradeRecord,
} from '../types/trading';

export const DEFAULT_SETTINGS: AccountSettings = {
  startingCapital: 4500,
  milestoneTarget: 5000,
  baseRiskPercent: 1,
  maxPositionPercent: 25,
  maxOpenTrades: 4,
  maxNasdaqPerMonth: 2,
  dailyStopLimit: 2,
  losingStreakTrigger: 5,
  monthlyLossCapPercent: 6,
  drawdownHalfRiskPercent: 10,
  drawdownStopPercent: 15,
  defaultFxRate: 1.27,
  timeStopDays: 10,
  nasdaqTimeStopDays: 15,
  versionLabel: 'Q4 2026 Plan',
  lastReviewDate: '2026-12-01',
};

export const SETUP_TYPES: SetupType[] = [
  'Pullback to 20 EMA',
  'Pullback to 50 SMA',
  'Breakout Retest (Polarity)',
  'Nasdaq 50-Day Pullback',
  'Nasdaq 200-Day Reversal',
  'Coiled Spring (NR7)',
];

export const SECTORS: string[] = [
  'Technology',
  'Semiconductors',
  'Industrials',
  'Financials',
  'Healthcare',
  'Consumer Discretionary',
  'Energy',
  'Communications',
  'Materials',
  'Index ETF (Nasdaq-100)',
];

export interface ChecklistItemDef {
  id: string;
  label: string;
  handbookNote: string;
  autoRule?: 'size-cap' | 'reward-2r' | 'open-sector' | 'loss-limit' | 'stop-written';
}

export const SWING_CHECKLIST: ChecklistItemDef[] = [
  {
    id: 'market-check',
    label: 'Market check passes (S&P 500 above 200-day; Nasdaq trades: NDX above 200-day)',
    handbookNote: 'No new longs if SPY closes below its 200-day SMA. Tech setups also require QQQ > 200 SMA.',
  },
  {
    id: 'stock-strength',
    label: 'Stock above its 50- and 200-day MAs, stronger than S&P 500 over 6 months, liquid',
    handbookNote: 'Price ≥ $10, average daily volume ≥ 1M shares (or $20M dollar volume). Buy strength, not cheapness.',
  },
  {
    id: 'pullback-level',
    label: 'Pullback (3–8 days on lighter volume) reached 20 EMA, 50 SMA, or old breakout level',
    handbookNote: 'Healthy retracement is 33–50% of the prior wave. Skip deep pullbacks beyond 62%.',
  },
  {
    id: 'turn-up-day',
    label: 'A turn-up day closed higher at that level (ideally hammer, engulfing, or piercing)',
    handbookNote: 'Candles time entries at levels, never alone. Confirmation requires a strong daily close.',
  },
  {
    id: 'above-turn-up-high',
    label: 'Buy-stop set above the turn-up day’s high (cancel if unfilled after 2 sessions)',
    handbookNote: 'Wait for price to prove momentum by clearing the confirmation candle high.',
  },
  {
    id: 'stop-written',
    label: 'Hard stop written down below pullback low and never on a round number',
    handbookNote: 'Placed at IBKR (GTC) on fill. Stop only ever moves up; gap below means sell at open.',
    autoRule: 'stop-written',
  },
  {
    id: 'size-cap',
    label: 'Position sized from 1% capital risk (0.5% if brake active) and ≤ 25% of pot',
    handbookNote: 'Shares = (£ risk × FX) ÷ (entry − stop), rounded down. Wider stop = fewer shares.',
    autoRule: 'size-cap',
  },
  {
    id: 'reward-2r',
    label: 'At least 2R room to the next clear overhead resistance level',
    handbookNote: 'Do not buy directly into prior highs or heavy supply where upside is capped.',
    autoRule: 'reward-2r',
  },
  {
    id: 'no-earnings',
    label: 'No earnings release scheduled within the next 10 trading days',
    handbookNote: 'Never hold swing positions through earnings; exit the day before if still open.',
  },
  {
    id: 'open-sector',
    label: 'Under 4 open trades total, and no existing open position in the same sector',
    handbookNote: 'Correlated positions count as one idea. Nasdaq ETF counts toward the 4-trade limit.',
    autoRule: 'open-sector',
  },
  {
    id: 'loss-limit',
    label: 'Account is not paused by daily, monthly (-6%), or drawdown (-15%) loss limits',
    handbookNote: 'Risk brakes protect the £4,500 pot from double-digit losing months.',
    autoRule: 'loss-limit',
  },
  {
    id: 'journal-started',
    label: 'Entry, stop, setup type, and thesis notes ready to log in Meridian Desk',
    handbookNote: 'Breaking a rule is the mistake, not losing money. Every fill is logged immediately.',
  },
];

export interface IndicatorGuideItem {
  id: string;
  name: string;
  setting: string;
  role: 'Trend & Support' | 'Confirmation' | 'Risk & Regime';
  whatToLookFor: string;
  avoidWhen: string;
  source: string;
}

export const INDICATOR_GUIDE: IndicatorGuideItem[] = [
  {
    id: 'ema-20',
    name: '20-Day Exponential Moving Average (20 EMA)',
    setting: 'Length 20 · Close · Exponential',
    role: 'Trend & Support',
    whatToLookFor:
      'Primary pullback zone for strong leaders and your trailing exit line. Look for 3–8 day low-volume dips tagging or coming within 1 ATR of a rising 20 EMA. After taking half at +2R, trail the rest until a daily close below the 20 EMA.',
    avoidWhen:
      'Price is stretched far above the 20 EMA (chasing) or the 20 EMA has flattened and rolled over.',
    source: 'Farley, Trading Plan',
  },
  {
    id: 'sma-50',
    name: '50-Day Simple Moving Average (50 SMA)',
    setting: 'Length 50 · Close · Simple',
    role: 'Trend & Support',
    whatToLookFor:
      'Institutional trend filter and secondary pullback support (and the main pullback zone for Nasdaq-100 ETF Pot 3 trades). Stock must close above a rising 50 SMA, with 50 SMA stacked above the 200 SMA.',
    avoidWhen:
      'Stock closes below the 50 SMA or slices through it on expanding volume.',
    source: 'O’Neil, Murphy, Handbook',
  },
  {
    id: 'sma-200',
    name: '200-Day Simple Moving Average (200 SMA)',
    setting: 'Length 200 · Close · Simple',
    role: 'Risk & Regime',
    whatToLookFor:
      'Master market regime gate on S&P 500 (SPY) and Nasdaq-100 (QQQ), plus major trend filter on individual stocks. Full risk only when SPY > 200 SMA (and ideally 50 > 200).',
    avoidWhen:
      'S&P 500 closes below its 200-day SMA — stand aside completely on new swing longs.',
    source: 'Murphy, Market Wizards',
  },
  {
    id: 'volume',
    name: 'Daily Volume + 20-Day Average',
    setting: 'Volume bars · 20-period MA overlay',
    role: 'Confirmation',
    whatToLookFor:
      'Volume must contract (dry up) during the 3–8 day pullback compared to the prior up-leg — showing sellers are exhausted, not distributing. Breakouts require 1.5× to 2× average volume on the breakout day.',
    avoidWhen:
      'Heavy, above-average red volume bars appear during the pullback (institutional distribution).',
    source: 'O’Neil, Farley, Murphy',
  },
  {
    id: 'rs-spy',
    name: 'Relative Strength vs S&P 500 (6-Month)',
    setting: 'Ticker / SPY ratio + 50-day MA',
    role: 'Trend & Support',
    whatToLookFor:
      'Stock must outperform the S&P 500 over the last 6 months (top 20% leaders), with the Ticker/SPY ratio trending above its own 50-day average and holding near 52-week highs (within 25%).',
    avoidWhen:
      'Laggards near 52-week lows or stocks making lower lows relative to the index.',
    source: 'O’Neil, Ryan, Chan',
  },
  {
    id: 'atr-14',
    name: 'Average True Range — ATR(14)',
    setting: 'Length 14 · Daily bars',
    role: 'Risk & Regime',
    whatToLookFor:
      'Measures daily volatility so stops sit outside routine noise. App Spec v1 cross-check: place stop at the lower of (Entry − 2 ATR) and (Pullback Low − 0.25 ATR); skip any setup requiring a stop wider than 3 ATR.',
    avoidWhen:
      'A stop wider than 3 ATR forces tiny share size or signals erratic, news-driven price action.',
    source: 'App Spec v1, Kovner',
  },
  {
    id: 'adx-14',
    name: 'ADX(14) Regime Switch',
    setting: 'Length 14 · Optional regime filter',
    role: 'Risk & Regime',
    whatToLookFor:
      'Markets trend only 15–20% of the time. Rising ADX above 20–25 confirms trend tools work well; if ADX rolls over from above 40, disable breakouts and allow only pullbacks into firm support.',
    avoidWhen:
      'Using momentum breakouts in a choppy, falling-ADX range.',
    source: 'Murphy, Farley',
  },
];

export interface CandlePatternDef {
  id: 'hammer' | 'engulfing' | 'piercing' | 'morning-star' | 'harami';
  name: string;
  signal: 'Entry Trigger' | 'Pause Warning';
  locationRule: string;
  confirmation: string;
}

export const CANDLE_PATTERNS: CandlePatternDef[] = [
  {
    id: 'hammer',
    name: 'Hammer at Support',
    signal: 'Entry Trigger',
    locationRule: 'Forms after a 3–8 day pullback directly into the 20 EMA, 50 SMA, or old breakout level.',
    confirmation: 'Long lower wick (≥ 2× body) rejecting lower prices, small body near the top. Buy-stop 1 tick above the high.',
  },
  {
    id: 'engulfing',
    name: 'Bullish Engulfing',
    signal: 'Entry Trigger',
    locationRule: 'Green close completely wraps the prior red pullback candle’s real body right at stacked support.',
    confirmation: 'Stronger when volume expands on the engulfing day. Stop sits just below the two-bar low.',
  },
  {
    id: 'piercing',
    name: 'Piercing Line',
    signal: 'Entry Trigger',
    locationRule: 'Opens below the prior red candle’s close at support and rallies to close past its midpoint (> 50%).',
    confirmation: 'Signals buyers stepped in decisively. Confirm with a buy-stop above the piercing candle’s high.',
  },
  {
    id: 'morning-star',
    name: 'Morning Star (3-Bar Turn)',
    signal: 'Entry Trigger',
    locationRule: 'Red pullback bar → small indecision bar (doji/spinning top) at support → strong green bar closing into bar 1.',
    confirmation: 'High-conviction turn after a clean low-volume dip. Stop sits under the middle star’s low.',
  },
  {
    id: 'harami',
    name: 'Bullish Harami (Inside Bar)',
    signal: 'Pause Warning',
    locationRule: 'Small candle contained completely inside the prior red candle’s real body at a level.',
    confirmation: 'Nison note: signals a pause, NOT a full reversal yet. Wait for the next session to break higher before entering.',
  },
];

export interface RoutineBlock {
  id: string;
  window: string;
  duration: string;
  cadence: 'Daily' | 'Weekly' | 'Quarterly';
  tasks: { id: string; text: string }[];
}

export const UK_ROUTINE_BLOCKS: RoutineBlock[] = [
  {
    id: 'weeknight',
    window: 'Weeknights after 21:00 UK',
    duration: '15–30 min',
    cadence: 'Daily',
    tasks: [
      { id: 'wn-regime', text: 'Check S&P 500 & Nasdaq-100 daily closes vs 200-day and 50-day SMAs' },
      { id: 'wn-open', text: 'Inspect open positions on daily closes only (20 EMA trail, +2R half target, 10-day time stop, earnings in <10d)' },
      { id: 'wn-scan', text: 'Scan strong 6-month leaders pulling back 3–8 days on lighter volume to 20 EMA / 50 SMA' },
      { id: 'wn-plan', text: 'Calculate exact shares, off-round stop, and ≥ 2R resistance room in Position Calculator' },
    ],
  },
  {
    id: 'preopen',
    window: '14:20–14:30 UK (Pre-US Open)',
    duration: '5–10 min',
    cadence: 'Daily',
    tasks: [
      { id: 'po-recheck', text: 'Recheck overnight candidates for premarket gaps or surprise news ("if you have to look, it isn’t there")' },
      { id: 'po-checklist', text: 'Complete all 12 Pre-Trade Checklist boxes before touching IBKR' },
      { id: 'po-orders', text: 'Place buy-stop above turn-up high and enter GTC hard stop immediately on fill; enable Quiet Mode' },
    ],
  },
  {
    id: 'sunday',
    window: 'Sunday Review',
    duration: '20–30 min',
    cadence: 'Weekly',
    tasks: [
      { id: 'sun-journal', text: 'Audit all trades from the week for rule adherence and update Highest R (MFE)' },
      { id: 'sun-stops', text: 'Verify open IBKR GTC stops match Meridian Desk (never moved down)' },
      { id: 'sun-nochange', text: 'Confirm zero mid-quarter rule tweaks — save any idea for the quarterly review' },
    ],
  },
  {
    id: 'quarterly',
    window: 'Quarterly Review (Every 20–30 Trades)',
    duration: '60 min',
    cadence: 'Quarterly',
    tasks: [
      { id: 'q-stats', text: 'Review expectancy (≥ +0.25R), win/loss ratio (≥ 2×), profit factor, and setup edge-decay' },
      { id: 'q-sweep', text: 'Sweep profits above the £5,000 pot cap to the Trading 212 ISA (never refill after losses)' },
      { id: 'q-onechange', text: 'Make at most one rule change backed by evidence; save dated plan version' },
    ],
  },
];

export const SAMPLE_TRADES: TradeRecord[] = [
  {
    id: 'sample-1',
    ticker: 'NVDA',
    pot: 'swing',
    sector: 'Semiconductors',
    currency: 'USD',
    fxRate: 1.27,
    setupType: 'Pullback to 20 EMA',
    status: 'closed',
    entryDate: '2026-10-08',
    entryPrice: 132.4,
    initialStop: 126.85,
    currentStop: 132.4,
    sharesInitial: 10,
    sharesRemaining: 0,
    riskGbp: 43.7,
    positionCostGbp: 1042.52,
    targetResistance: 146.0,
    plannedRR: 2.45,
    atrAtEntry: 4.1,
    partials: [
      {
        id: 'p-1',
        date: '2026-10-15',
        price: 143.5,
        shares: 5,
        pnlGbp: 43.7,
        rMultiple: 2.0,
        note: 'Sold half at +2R and moved stop to breakeven ($132.40).',
      },
    ],
    exitDate: '2026-10-24',
    exitPrice: 147.2,
    exitReason: '20-Day Close Trail',
    realizedPnlGbp: 101.97,
    resultR: 2.33,
    highestR: 2.95,
    rulesFollowed: true,
    checklistCount: 12,
    checklistTotal: 12,
    notes: 'Clean 5-day pullback on lighter volume to rising 20 EMA with hammer close. Held trailing half until daily close below 20 EMA.',
  },
  {
    id: 'sample-2',
    ticker: 'GEV',
    pot: 'swing',
    sector: 'Industrials',
    currency: 'USD',
    fxRate: 1.27,
    setupType: 'Breakout Retest (Polarity)',
    status: 'closed',
    entryDate: '2026-10-14',
    entryPrice: 274.5,
    initialStop: 263.15,
    currentStop: 263.15,
    sharesInitial: 5,
    sharesRemaining: 0,
    riskGbp: 44.69,
    positionCostGbp: 1080.71,
    targetResistance: 302.0,
    plannedRR: 2.42,
    atrAtEntry: 7.9,
    partials: [],
    exitDate: '2026-10-18',
    exitPrice: 263.15,
    exitReason: 'Hard Stop Hit',
    realizedPnlGbp: -44.69,
    resultR: -1.0,
    highestR: 0.45,
    rulesFollowed: true,
    checklistCount: 12,
    checklistTotal: 12,
    notes: 'Textbook setup, stopped out cleanly at broker hard stop. Good trade — all rules followed.',
  },
  {
    id: 'sample-3',
    ticker: 'EQQQ',
    pot: 'nasdaq',
    sector: 'Index ETF (Nasdaq-100)',
    currency: 'GBP',
    fxRate: 1,
    setupType: 'Nasdaq 50-Day Pullback',
    status: 'closed',
    entryDate: '2026-10-22',
    entryPrice: 392.4,
    initialStop: 377.3,
    currentStop: 392.4,
    sharesInitial: 2,
    sharesRemaining: 0,
    riskGbp: 30.2,
    positionCostGbp: 784.8,
    targetResistance: 428.0,
    plannedRR: 2.36,
    atrAtEntry: 6.4,
    partials: [
      {
        id: 'p-3',
        date: '2026-11-03',
        price: 422.6,
        shares: 1,
        pnlGbp: 30.2,
        rMultiple: 2.0,
        note: '+2R half taken on Nasdaq-100 ETF, stop raised to £392.40.',
      },
    ],
    exitDate: '2026-11-12',
    exitPrice: 416.8,
    exitReason: '50-Day Close Trail (Nasdaq)',
    realizedPnlGbp: 54.6,
    resultR: 1.81,
    highestR: 2.25,
    rulesFollowed: true,
    checklistCount: 12,
    checklistTotal: 12,
    notes: 'Nasdaq 100 pulled back cleanly to rising 50-day SMA and printed a bullish engulfing close.',
  },
  {
    id: 'sample-4',
    ticker: 'META',
    pot: 'swing',
    sector: 'Communications',
    currency: 'USD',
    fxRate: 1.27,
    setupType: 'Pullback to 20 EMA',
    status: 'closed',
    entryDate: '2026-11-04',
    entryPrice: 588.0,
    initialStop: 564.85,
    currentStop: 564.85,
    sharesInitial: 2,
    sharesRemaining: 0,
    riskGbp: 36.46,
    positionCostGbp: 925.98,
    targetResistance: 640.0,
    plannedRR: 2.25,
    atrAtEntry: 13.8,
    partials: [],
    exitDate: '2026-11-18',
    exitPrice: 593.5,
    exitReason: 'Time Stop (10d < +1R)',
    realizedPnlGbp: 8.66,
    resultR: 0.24,
    highestR: 0.78,
    rulesFollowed: true,
    checklistCount: 12,
    checklistTotal: 12,
    notes: 'Drifted sideways for 10 trading sessions without reaching +1R. Exited cleanly per time-stop rule.',
  },
  {
    id: 'sample-5',
    ticker: 'AXON',
    pot: 'swing',
    sector: 'Industrials',
    currency: 'USD',
    fxRate: 1.27,
    setupType: 'Pullback to 20 EMA',
    status: 'closed',
    entryDate: '2026-11-11',
    entryPrice: 446.2,
    initialStop: 425.75,
    currentStop: 446.2,
    sharesInitial: 2,
    sharesRemaining: 0,
    riskGbp: 32.2,
    positionCostGbp: 702.68,
    targetResistance: 498.0,
    plannedRR: 2.53,
    atrAtEntry: 12.1,
    partials: [
      {
        id: 'p-5',
        date: '2026-11-19',
        price: 487.1,
        shares: 1,
        pnlGbp: 32.2,
        rMultiple: 2.0,
        note: 'Sold half at +2R, stop raised to breakeven.',
      },
    ],
    exitDate: '2026-11-26',
    exitPrice: 511.4,
    exitReason: '20-Day Close Trail',
    realizedPnlGbp: 83.54,
    resultR: 2.59,
    highestR: 3.4,
    rulesFollowed: true,
    checklistCount: 12,
    checklistTotal: 12,
    notes: 'Strong relative strength leader, tight 4-day dip on half-average volume. Let runner work.',
  },
  {
    id: 'sample-6',
    ticker: 'MSFT',
    pot: 'swing',
    sector: 'Technology',
    currency: 'USD',
    fxRate: 1.27,
    setupType: 'Pullback to 50 SMA',
    status: 'open',
    entryDate: '2026-11-27',
    entryPrice: 424.5,
    initialStop: 409.85,
    currentStop: 409.85,
    sharesInitial: 3,
    sharesRemaining: 3,
    riskGbp: 34.61,
    positionCostGbp: 1002.76,
    targetResistance: 458.0,
    plannedRR: 2.29,
    atrAtEntry: 7.4,
    partials: [],
    exitDate: null,
    exitPrice: null,
    exitReason: null,
    realizedPnlGbp: 0,
    resultR: 0,
    highestR: 0.6,
    rulesFollowed: true,
    checklistCount: 12,
    checklistTotal: 12,
    notes: '6-day pullback to rising 50 SMA with piercing candle. Hard stop resting below pullback low off round number ($410).',
  },
];

export const SAMPLE_OVERRIDES: OverrideLogEntry[] = [
  {
    id: 'ov-1',
    date: '2026-10-29',
    ticker: 'PLTR',
    type: 'signal-override',
    ruleAffected: 'No earnings in next 10 trading days',
    reason: 'Skipped tempting 20 EMA pullback because earnings were 6 trading days away.',
    outcomeNote: 'Correct discipline — avoided earnings gap risk.',
  },
];
