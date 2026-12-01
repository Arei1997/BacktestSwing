export type WorkspaceTab =
  | 'overview'
  | 'screener'
  | 'calculator'
  | 'tradelog'
  | 'portfolio'
  | 'guide'
  | 'rules';

export type PotType = 'swing' | 'nasdaq';
export type CurrencyCode = 'USD' | 'GBP';
export type CalcMode = 'capital-stop' | 'chart-stop';
export type TradeStatus = 'open' | 'partial' | 'closed';

export type SetupType =
  | 'Pullback to 20 EMA'
  | 'Pullback to 50 SMA'
  | 'Breakout Retest (Polarity)'
  | 'Nasdaq 50-Day Pullback'
  | 'Nasdaq 200-Day Reversal'
  | 'Coiled Spring (NR7)';

export type ExitReason =
  | 'Hard Stop Hit'
  | 'Gap Below Stop (Open)'
  | '20-Day Close Trail'
  | '50-Day Close Trail (Nasdaq)'
  | '+2R Partial Target'
  | 'Time Stop (10d < +1R)'
  | 'Earnings Exit (Day Before)'
  | 'Early Manual Override';

export interface AccountSettings {
  startingCapital: number;
  milestoneTarget: number;
  baseRiskPercent: number;
  maxPositionPercent: number;
  maxOpenTrades: number;
  maxNasdaqPerMonth: number;
  dailyStopLimit: number;
  losingStreakTrigger: number;
  monthlyLossCapPercent: number;
  drawdownHalfRiskPercent: number;
  drawdownStopPercent: number;
  defaultFxRate: number; // GBP to USD (e.g. 1.27 means £1 = $1.27)
  timeStopDays: number;
  nasdaqTimeStopDays: number;
  versionLabel: string;
  lastReviewDate: string;
}

export interface PartialExit {
  id: string;
  date: string;
  price: number;
  shares: number;
  pnlGbp: number;
  rMultiple: number;
  note?: string;
}

export interface TradeRecord {
  id: string;
  ticker: string;
  pot: PotType;
  sector: string;
  currency: CurrencyCode;
  fxRate: number;
  setupType: SetupType;
  status: TradeStatus;
  entryDate: string;
  entryPrice: number;
  initialStop: number;
  currentStop: number;
  sharesInitial: number;
  sharesRemaining: number;
  riskGbp: number;
  positionCostGbp: number;
  targetResistance: number | null;
  plannedRR: number | null;
  atrAtEntry: number | null;
  partials: PartialExit[];
  exitDate: string | null;
  exitPrice: number | null;
  exitReason: ExitReason | null;
  realizedPnlGbp: number;
  resultR: number;
  highestR: number | null;
  rulesFollowed: boolean;
  checklistCount: number;
  checklistTotal: number;
  notes: string;
}

export interface OverrideLogEntry {
  id: string;
  date: string;
  tradeId?: string;
  ticker: string;
  type: 'rule-break' | 'signal-override' | 'early-exit';
  ruleAffected: string;
  reason: string;
  outcomeNote: string;
}

export interface CalcInputs {
  ticker: string;
  pot: PotType;
  sector: string;
  currency: CurrencyCode;
  fxRate: number;
  setupType: SetupType;
  mode: CalcMode;
  entryPrice: string;
  // Mode 1: Auto stop-loss from % of capital
  allocationPercent: string; // e.g. 20% of pot (max 25%)
  customRiskPercent: string; // defaults to effective risk % (1% or 0.5%)
  // Mode 2: Position sizing from chart stop
  chartStopPrice: string;
  // Shared optional technical checks
  atr14: string;
  nextResistance: string;
  notes: string;
}

export interface CalcResult {
  valid: boolean;
  error?: string;
  entryPrice: number;
  stopPrice: number;
  shares: number;
  riskPerShareNative: number;
  stopDistancePercent: number;
  plannedRiskGbp: number;
  actualRiskGbp: number;
  actualRiskPercent: number;
  positionCostNative: number;
  positionCostGbp: number;
  potAllocationPercent: number;
  potCapBound: boolean;
  isRoundNumberStop: boolean;
  suggestedOffRoundStop: number | null;
  atrMultiple: number | null;
  atrWarning: string | null;
  appSpecSuggestedStop: number | null;
  target1R: number;
  target15R: number;
  target2R: number;
  target3R: number;
  plannedRR: number | null;
  passesRewardCheck: boolean | null;
}

export interface BrakeItem {
  id: string;
  label: string;
  currentValue: string;
  limitValue: string;
  status: 'nominal' | 'caution' | 'halted';
  detail: string;
}

export interface RiskBrakeStatus {
  currentEquity: number;
  peakEquity: number;
  drawdownPercent: number;
  effectiveRiskPercent: number;
  riskMultiplier: 1 | 0.5 | 0;
  isTradingPaused: boolean;
  pauseReason: string | null;
  openCount: number;
  openSectors: string[];
  nasdaqOpenCount: number;
  nasdaqMonthCount: number;
  dailyStopsHit: number;
  consecutiveLosses: number;
  monthlyPnlPercent: number;
  monthlyPnlGbp: number;
  brakes: BrakeItem[];
  marketWarningFlag: boolean; // 5-6 straight stop-outs flag
}

export interface EquityPoint {
  index: number;
  date: string;
  label: string;
  equity: number;
  tradePnl: number;
  resultR: number;
}

export interface SetupExpectancyRow {
  setup: string;
  trades: number;
  winRate: number;
  avgR: number;
  totalPnlGbp: number;
  status: 'healthy' | 'watch' | 'degrading';
}

export interface PerformanceMetrics {
  startingCapital: number;
  milestoneTarget: number;
  currentEquity: number;
  realizedPnlGbp: number;
  realizedPnlPercent: number;
  remainingToMilestoneGbp: number;
  milestoneProgressPercent: number;
  estimatedRNeeded: number;
  closedTradesCount: number;
  openTradesCount: number;
  winRate: number;
  avgWinR: number;
  avgLossR: number;
  winLossRatio: number;
  expectancyR: number;
  profitFactor: number | null;
  maxDrawdownPercent: number;
  ruleAdherencePercent: number;
  totalRulesFollowed: number;
  equityCurve: EquityPoint[];
  setupBreakdown: SetupExpectancyRow[];
}

export interface DailyRoutineState {
  dateKey: string;
  completedIds: string[];
}

export interface IntegrationStatus {
  ibkr: {
    configured: boolean;
  };
  alpaca: {
    configured: boolean;
    feed: 'iex' | 'sip';
  };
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
  rs6mVsSpy: number;
  distFrom52wHighPct: number;
  high52w: number;
  passesTrendFilter: boolean;
  passesLiquidityFilter: boolean;
  passesRsFilter: boolean;
  setupMatch: SetupType | null;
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
  chartBars?: ChartBarPoint[];
  ruleChecks?: ScreenerRuleCheck[];
}

export interface ScreenerScanResponse {
  configured: boolean;
  feed: 'iex' | 'sip';
  scannedAt: string;
  scannedCount: number;
  matchCount: number;
  marketRegime: MarketRegimeReport | null;
  candidates: ScreenedCandidate[];
}

export interface IbkrAccountSummary {
  accountId: string;
  baseCurrency: string;
  asOfDate: string;
  netAssetValue: number;
  cashBalance: number;
  stockValue: number;
  unrealizedPnl: number;
  realizedPnl: number;
}

export interface IbkrPosition {
  symbol: string;
  description: string;
  assetCategory: string;
  currency: CurrencyCode;
  quantity: number;
  costBasisPrice: number;
  costBasisMoney: number;
  markPrice: number;
  positionValue: number;
  fifoPnlUnrealized: number;
  fxRateToBase: number;
  reportDate: string;
}

export interface IbkrExecutedTrade {
  tradeId: string;
  symbol: string;
  description: string;
  buySell: 'BUY' | 'SELL';
  quantity: number;
  tradePrice: number;
  currency: CurrencyCode;
  fxRateToBase: number;
  fifoPnlRealized: number;
  ibCommission: number;
  tradeDate: string;
  openCloseIndicator: string;
}

export interface IbkrSyncPayload {
  configured: boolean;
  source: 'flex-api' | 'uploaded-xml';
  syncedAt: string;
  account: IbkrAccountSummary;
  positions: IbkrPosition[];
  trades: IbkrExecutedTrade[];
  sectionsFound?: string[];
}

export interface CalculatorPrefill {
  ticker: string;
  pot: PotType;
  sector: string;
  currency: CurrencyCode;
  setupType: SetupType;
  entryPrice: string;
  chartStopPrice: string;
  atr14: string;
  nextResistance: string;
  notes: string;
}
