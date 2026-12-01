import React from 'react';
import {
  ArrowRight,
  AlertTriangle,
  EyeOff,
  FileSpreadsheet,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  AccountSettings,
  IbkrPosition,
  IbkrSyncPayload,
  PerformanceMetrics,
  RiskBrakeStatus,
  TradeRecord,
  WorkspaceTab,
} from '../types/trading';
import {
  formatGbp,
  formatPrice,
  formatR,
  tradingDaysSince,
} from '../utils/tradingEngine';
import { EquityCurveChart } from './EquityCurveChart';

interface OverviewViewProps {
  metrics: PerformanceMetrics;
  brakes: RiskBrakeStatus;
  openTrades: TradeRecord[];
  settings: AccountSettings;
  quietMode: boolean;
  onNavigate: (tab: WorkspaceTab) => void;
  onLoadSampleData: () => void;
  hasAnyTrades: boolean;
  ibkrConfigured: boolean;
  ibkrPayload: IbkrSyncPayload | null;
  ibkrLoading: boolean;
  ibkrError: string | null;
  onSyncIbkr: () => void;
  onMatchIbkrNav: (navGbp: number) => void;
  onImportAllIbkrPositions: (positions: IbkrPosition[]) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  metrics,
  brakes,
  openTrades,
  settings,
  quietMode,
  onNavigate,
  onLoadSampleData,
  hasAnyTrades,
  ibkrConfigured,
  ibkrPayload,
  ibkrLoading,
  ibkrError,
  onSyncIbkr,
  onMatchIbkrNav,
  onImportAllIbkrPositions,
}) => {
  const milestoneReached = metrics.currentEquity >= settings.milestoneTarget;
  const excessToIsa = Math.max(0, metrics.currentEquity - settings.milestoneTarget);

  const openTickerSet = new Set(openTrades.map((t) => t.ticker.toUpperCase()));
  const unimportedIbkrPositions = (ibkrPayload?.positions || []).filter(
    (p) => !openTickerSet.has(p.symbol.toUpperCase())
  );
  const ibkrHasLiveData = Boolean(
    ibkrPayload &&
      (ibkrPayload.account.netAssetValue > 0 ||
        ibkrPayload.positions.length > 0 ||
        ibkrPayload.trades.length > 0)
  );
  const ibkrReturnedEmpty = Boolean(ibkrPayload && !ibkrHasLiveData);
  const navDiffersFromOverview = Boolean(
    ibkrPayload &&
      ibkrPayload.account.netAssetValue > 0 &&
      Math.abs(ibkrPayload.account.netAssetValue - metrics.currentEquity) >= 0.5
  );

  return (
    <div className="space-y-8">
      {/* Pause / Market Regime Alert if triggered */}
      {brakes.isTradingPaused && brakes.pauseReason && (
        <div
          role="alert"
          className="flex flex-wrap items-start justify-between gap-4 p-4 rounded-lg border border-red-300 dark:border-red-900/70 bg-red-50/70 dark:bg-red-950/30 text-red-900 dark:text-red-200"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 mt-0.5 shrink-0 text-red-700 dark:text-red-400" />
            <div>
              <p className="text-sm font-semibold">Risk Brake Triggered — New Entries Paused</p>
              <p className="text-sm mt-0.5 text-red-800 dark:text-red-300">{brakes.pauseReason}</p>
            </div>
          </div>
          <button
            onClick={() => onNavigate('rules')}
            className="px-3 py-1.5 text-xs font-medium rounded-md border border-red-300 dark:border-red-800 text-red-900 dark:text-red-200 hover:bg-red-100 dark:hover:bg-red-900/40 transition-colors whitespace-nowrap shrink-0"
          >
            Inspect Brakes
          </button>
        </div>
      )}

      {!brakes.isTradingPaused && brakes.marketWarningFlag && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-lg border border-amber-300 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 mt-0.5 shrink-0 text-amber-700 dark:text-amber-400" />
            <div>
              <p className="text-sm font-semibold">
                Half-Risk Mode Active ({brakes.effectiveRiskPercent}% per trade)
              </p>
              <p className="text-xs mt-0.5 text-amber-800 dark:text-amber-300">
                {brakes.consecutiveLosses} consecutive losses recorded. Handbook guardrail halves position risk until a winning week and flags that the broader market tape may be the problem.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Quiet Mode Banner */}
      {quietMode && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/60 text-xs text-slate-600 dark:text-slate-300">
          <div className="flex items-center gap-2">
            <EyeOff className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
            <span>
              <strong>Quiet Mode enabled</strong> — Market-hours discipline: focus on active stops and daily closes rather than intraday P&amp;L noise.
            </span>
          </div>
        </div>
      )}

      {/* Primary Focal Anchor: £4,500 -> £5,000 Milestone Progression */}
      <section className="p-6 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="space-y-1.5 max-w-2xl">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Interactive Brokers (IBKR) · Pot 2 Swing &amp; Pot 3 Nasdaq ETF · {settings.versionLabel}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              {milestoneReached
                ? `Milestone Reached: ${formatGbp(metrics.currentEquity)}`
                : `${formatGbp(metrics.currentEquity)} toward ${formatGbp(settings.milestoneTarget)} Milestone`}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {milestoneReached
                ? `Pot cap exceeded by ${formatGbp(excessToIsa)}. Per handbook money-flow rules, sweep profits above ${formatGbp(settings.milestoneTarget)} to your Trading 212 ISA at the quarterly review.`
                : `${formatGbp(metrics.remainingToMilestoneGbp)} remaining (approx. ${metrics.estimatedRNeeded.toFixed(1)}R at ${settings.baseRiskPercent}% risk per trade = ${formatGbp(metrics.currentEquity * (brakes.effectiveRiskPercent / 100))}/trade).`}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {!hasAnyTrades && (
              <button
                onClick={onLoadSampleData}
                className="px-4 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors whitespace-nowrap shrink-0"
              >
                Load Sample Journal
              </button>
            )}
            <button
              onClick={() => onNavigate('calculator')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white transition-colors whitespace-nowrap shrink-0"
            >
              <span>Calculate Next Position</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Milestone Progress Track */}
        <div className="mt-6">
          <div className="flex items-baseline justify-between text-xs font-mono tabular-nums mb-2">
            <span className="text-slate-500 dark:text-slate-400">
              Start {formatGbp(settings.startingCapital)}
            </span>
            <span className="font-semibold text-teal-700 dark:text-teal-400">
              {metrics.milestoneProgressPercent.toFixed(1)}% of +
              {formatGbp(settings.milestoneTarget - settings.startingCapital)} goal
            </span>
            <span className="text-slate-500 dark:text-slate-400">
              Cap {formatGbp(settings.milestoneTarget)}
            </span>
          </div>
          <div
            className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
            role="progressbar"
            aria-valuenow={metrics.milestoneProgressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Progress toward £5,000 milestone"
          >
            <div
              className="h-full bg-teal-700 dark:bg-teal-500 transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(0, metrics.milestoneProgressPercent))}%` }}
            />
          </div>
        </div>

        {/* Live IBKR Account Reconciliation Strip */}
        {ibkrConfigured && (
          <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs">
            {ibkrHasLiveData && ibkrPayload ? (
              <>
                <div className="text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                  <span className="font-sans font-medium text-slate-800 dark:text-slate-200">
                    IBKR {ibkrPayload.account.accountId}:
                  </span>{' '}
                  NAV {formatGbp(ibkrPayload.account.netAssetValue)} · Cash{' '}
                  {formatGbp(ibkrPayload.account.cashBalance)} · Stocks{' '}
                  {formatGbp(ibkrPayload.account.stockValue)} · As of{' '}
                  {ibkrPayload.account.asOfDate}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {navDiffersFromOverview && (
                    <button
                      type="button"
                      onClick={() => onMatchIbkrNav(ibkrPayload.account.netAssetValue)}
                      className="px-2.5 py-1 text-[11px] font-medium rounded border border-teal-300 dark:border-teal-800 text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 transition-colors whitespace-nowrap"
                    >
                      Match IBKR NAV ({formatGbp(ibkrPayload.account.netAssetValue)})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onSyncIbkr}
                    disabled={ibkrLoading}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    <RefreshCw className={`w-3 h-3 ${ibkrLoading ? 'animate-spin' : ''}`} />
                    <span>{ibkrLoading ? 'Syncing...' : 'Refresh IBKR'}</span>
                  </button>
                </div>
              </>
            ) : ibkrReturnedEmpty ? (
              <>
                <p className="text-amber-800 dark:text-amber-300">
                  <strong>IBKR connected, statement empty:</strong> Your Flex Query returned £0 / 0 statements. In IBKR Client Portal, set <strong>Period</strong> to <strong>Last 30 Calendar Days</strong> and enable Account Info, NAV in Base, Cash Report, Open Positions, and Trades.
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onNavigate('portfolio')}
                    className="px-2.5 py-1 text-[11px] font-medium rounded border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors whitespace-nowrap"
                  >
                    Open IBKR Sync
                  </button>
                  <button
                    type="button"
                    onClick={onSyncIbkr}
                    disabled={ibkrLoading}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    <RefreshCw className={`w-3 h-3 ${ibkrLoading ? 'animate-spin' : ''}`} />
                    <span>{ibkrLoading ? 'Syncing...' : 'Re-sync'}</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <span className="text-slate-500 dark:text-slate-400">
                  {ibkrLoading
                    ? 'Syncing live account summary from IBKR Flex...'
                    : ibkrError
                    ? `IBKR sync notice: ${ibkrError}`
                    : 'IBKR Flex connected — awaiting statement.'}
                </span>
                <button
                  type="button"
                  onClick={onSyncIbkr}
                  disabled={ibkrLoading}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
                >
                  <RefreshCw className={`w-3 h-3 ${ibkrLoading ? 'animate-spin' : ''}`} />
                  <span>{ibkrLoading ? 'Syncing...' : 'Sync IBKR'}</span>
                </button>
              </>
            )}
          </div>
        )}

        {/* 4-Column KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 mt-7 pt-6 border-t border-slate-200 dark:border-slate-800">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Realized P&amp;L</p>
            <p
              className={`mt-1 text-xl font-semibold font-mono tabular-nums ${
                quietMode
                  ? 'text-slate-400 dark:text-slate-500'
                  : metrics.realizedPnlGbp >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-red-700 dark:text-red-400'
              }`}
            >
              {quietMode ? 'Hidden (Quiet)' : formatGbp(metrics.realizedPnlGbp, true)}
            </p>
            <p className="mt-1 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {quietMode
                ? `${metrics.closedTradesCount} closed trades`
                : `${metrics.realizedPnlPercent >= 0 ? '+' : ''}${metrics.realizedPnlPercent.toFixed(2)}% · ${metrics.closedTradesCount} closed`}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Expectancy &amp; Profit Factor</p>
            <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {metrics.closedTradesCount > 0 ? formatR(metrics.expectancyR) : '—'}
            </p>
            <p className="mt-1 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              PF {metrics.profitFactor !== null ? metrics.profitFactor.toFixed(2) : '—'} · Target ≥ +0.25R
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Payoff Shape (Win / Loss)</p>
            <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {metrics.closedTradesCount > 0 ? `${metrics.winLossRatio.toFixed(2)}×` : '—'}
            </p>
            <p className="mt-1 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              Win {metrics.winRate.toFixed(0)}% · Avg +{metrics.avgWinR.toFixed(2)}R / -{metrics.avgLossR.toFixed(2)}R
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Rule-Adherence Score</p>
            <p
              className={`mt-1 text-xl font-semibold font-mono tabular-nums ${
                metrics.ruleAdherencePercent >= 90
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : metrics.ruleAdherencePercent >= 80
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-red-700 dark:text-red-400'
              }`}
            >
              {metrics.ruleAdherencePercent.toFixed(0)}%
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {metrics.totalRulesFollowed} of {metrics.closedTradesCount + metrics.openTradesCount} trades clean · Target ≥ 90%
            </p>
          </div>
        </div>
      </section>

      {/* Equity Curve + Active Risk Brakes */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-8 p-6 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
          <EquityCurveChart
            points={metrics.equityCurve}
            startingCapital={settings.startingCapital}
            milestoneTarget={settings.milestoneTarget}
          />
          {!hasAnyTrades && (
            <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
              <span>
                Your curve begins at {formatGbp(settings.startingCapital)}. Close your first trade or load the sample journal to inspect progression analytics.
              </span>
              <button
                onClick={onLoadSampleData}
                className="text-teal-700 dark:text-teal-400 font-medium hover:underline whitespace-nowrap"
              >
                Preview with sample trades
              </button>
            </div>
          )}
        </div>

        <div className="xl:col-span-4 p-6 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Active Risk Brakes
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Current allowed risk:{' '}
                <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  {brakes.effectiveRiskPercent}% ({formatGbp(metrics.currentEquity * (brakes.effectiveRiskPercent / 100))})
                </span>
              </p>
            </div>
            <button
              onClick={() => onNavigate('rules')}
              className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
            >
              Rules
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 mt-2 flex-1">
            {brakes.brakes.map((brake) => (
              <div key={brake.id} className="py-2.5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                    {brake.label}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {brake.detail}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                    {brake.currentValue}
                  </p>
                  <p
                    className={`text-[11px] font-medium ${
                      brake.status === 'halted'
                        ? 'text-red-700 dark:text-red-400'
                        : brake.status === 'caution'
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {brake.status === 'halted'
                      ? 'Paused'
                      : brake.status === 'caution'
                      ? 'Caution'
                      : 'Nominal'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Split: Open Positions Watch + Setup Edge-Decay Monitor */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Open Positions Watch */}
        <section className="xl:col-span-7 p-6 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Open Positions &amp; Resting Stops
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {openTrades.length} of {settings.maxOpenTrades} slots used · Decisions on daily closes only
              </p>
            </div>
            <button
              onClick={() => onNavigate('tradelog')}
              className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
            >
              Manage in Trade Log
            </button>
          </div>

          {unimportedIbkrPositions.length > 0 && (
            <div className="mt-3 p-3 rounded-md border border-teal-200 dark:border-teal-900/60 bg-teal-50/60 dark:bg-teal-950/30 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="text-teal-900 dark:text-teal-200">
                <strong>{unimportedIbkrPositions.length} open IBKR position{unimportedIbkrPositions.length > 1 ? 's' : ''}</strong>{' '}
                ({unimportedIbkrPositions.map((p) => p.symbol).join(', ')}) found in your Flex statement not yet tracked in your Trade Log.
              </span>
              <button
                type="button"
                onClick={() => onImportAllIbkrPositions(unimportedIbkrPositions)}
                className="px-3 py-1 text-[11px] font-medium rounded bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white transition-colors whitespace-nowrap"
              >
                Import to Overview &amp; Log
              </button>
            </div>
          )}

          {openTrades.length === 0 ? (
            <div className="py-10 text-center">
              <ShieldCheck className="w-7 h-7 mx-auto text-slate-400 dark:text-slate-500" />
              <p className="mt-2 text-sm font-medium text-slate-800 dark:text-slate-200">
                No open positions right now
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Wait for a high-relative-strength leader to pull back 3–8 days on lighter volume to its rising 20 EMA or 50 SMA.
              </p>
              <button
                onClick={() => onNavigate('calculator')}
                className="mt-4 px-4 py-2 text-xs font-medium rounded-md bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white transition-colors"
              >
                Plan First Trade
              </button>
            </div>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3">Ticker · Sector</th>
                    <th className="py-2 px-3 text-right">Entry</th>
                    <th className="py-2 px-3 text-right">Hard Stop</th>
                    <th className="py-2 px-3 text-right">+2R Half</th>
                    <th className="py-2 pl-3 text-right">Days Held</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                  {openTrades.map((t) => {
                    const riskPerShare = t.entryPrice - t.initialStop;
                    const twoRTarget = t.entryPrice + 2 * riskPerShare;
                    const days = tradingDaysSince(t.entryDate);
                    const timeLimit =
                      t.pot === 'nasdaq' ? settings.nasdaqTimeStopDays : settings.timeStopDays;
                    const nearingTimeStop = days >= timeLimit - 2;
                    return (
                      <tr
                        key={t.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {t.ticker}{' '}
                            <span className="font-normal text-slate-500 dark:text-slate-400">
                              · {t.sharesRemaining} sh
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {t.sector} · {t.setupType}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {formatPrice(t.entryPrice, t.currency)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-red-700 dark:text-red-400">
                          {formatPrice(t.currentStop, t.currency)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-teal-700 dark:text-teal-400">
                          {t.status === 'partial'
                            ? 'Half taken'
                            : formatPrice(twoRTarget, t.currency)}
                        </td>
                        <td
                          className={`py-2.5 pl-3 text-right font-mono tabular-nums ${
                            nearingTimeStop
                              ? 'text-amber-700 dark:text-amber-400 font-medium'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {days}d / {timeLimit}d
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Edge-Decay Monitor by Setup */}
        <section className="xl:col-span-5 p-6 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800">
          <div className="pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Setup Expectancy (Edge-Decay Monitor)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Farley rule: track rolling expectancy per setup and review if it drops below +0.25R
            </p>
          </div>

          {metrics.setupBreakdown.length === 0 ? (
            <div className="py-10 text-center">
              <FileSpreadsheet className="w-7 h-7 mx-auto text-slate-400 dark:text-slate-500" />
              <p className="mt-2 text-sm font-medium text-slate-800 dark:text-slate-200">
                No closed trades yet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Closed setups appear here automatically with win rate, average R, and net GBP P&amp;L.
              </p>
            </div>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-2">Setup</th>
                    <th className="py-2 px-2 text-right">N</th>
                    <th className="py-2 px-2 text-right">Win%</th>
                    <th className="py-2 px-2 text-right">Avg R</th>
                    <th className="py-2 pl-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                  {metrics.setupBreakdown.map((row) => (
                    <tr key={row.setup}>
                      <td className="py-2.5 pr-2 font-medium text-slate-800 dark:text-slate-200">
                        {row.setup}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {row.trades}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {row.winRate.toFixed(0)}%
                      </td>
                      <td
                        className={`py-2.5 px-2 text-right font-mono tabular-nums font-medium ${
                          row.avgR >= 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        {formatR(row.avgR)}
                      </td>
                      <td
                        className={`py-2.5 pl-2 text-right font-medium ${
                          row.status === 'healthy'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : row.status === 'watch'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        {row.status === 'healthy'
                          ? 'Healthy'
                          : row.status === 'watch'
                          ? 'Watch'
                          : 'Degrading'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
