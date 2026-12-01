import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart2,
  KeyRound,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  CalculatorPrefill,
  IntegrationStatus,
  RiskBrakeStatus,
  ScreenedCandidate,
  ScreenerScanResponse,
  TradeRecord,
} from '../types/trading';
import { formatPrice } from '../utils/tradingEngine';
import { evaluateCandidateRules, ScreenerCandleChart } from './ScreenerCandleChart';

interface ScreenerViewProps {
  integrationStatus: IntegrationStatus | null;
  brakes: RiskBrakeStatus;
  openTrades: TradeRecord[];
  onRefreshStatus: () => void;
  onSendToCalculator: (prefill: CalculatorPrefill) => void;
}

type PresetKey = 'leaders' | 'tech' | 'industrials' | 'nasdaq';
type ViewFilter = 'matches' | 'trend' | 'all';

export const ScreenerView: React.FC<ScreenerViewProps> = ({
  integrationStatus,
  brakes,
  openTrades,
  onRefreshStatus,
  onSendToCalculator,
}) => {
  const [preset, setPreset] = useState<PresetKey>('leaders');
  const [customInput, setCustomInput] = useState('');
  const [viewFilter, setViewFilter] = useState<ViewFilter>('matches');
  const [setupFilter, setSetupFilter] = useState<string>('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScreenerScanResponse | null>(null);
  const [lastCustomTickers, setLastCustomTickers] = useState<string[]>([]);
  const [selectedChartTicker, setSelectedChartTicker] = useState<string | null>(null);

  const alpacaReady = integrationStatus?.alpaca.configured ?? false;

  const runScan = async (forceRefresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const customTickers = customInput
        .split(/[\s,;]+/)
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
      setLastCustomTickers(customTickers);

      const res = await fetch('/api/screener/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          preset,
          customTickers,
          forceRefresh,
        }),
      });
      const raw = await res.text();
      let data: Record<string, unknown> = {};
      try {
        data = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
      } catch {
        throw new Error(`Screener returned HTTP ${res.status}.`);
      }
      if (!res.ok) {
        setError(String(data.error || 'Could not complete market scan.'));
        setResult(null);
      } else {
        const parsed = data as unknown as ScreenerScanResponse;
        setResult(parsed);
        const preferredCustom = customTickers.find((sym) =>
          parsed.candidates.some((c) => c.ticker.toUpperCase() === sym)
        );
        setSelectedChartTicker(preferredCustom || parsed.candidates[0]?.ticker || null);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Network error while contacting the screener backend.'
      );
    } finally {
      setLoading(false);
    }
  };

  const visibleCandidates = useMemo(() => {
    if (!result) return [];
    return result.candidates.filter((c) => {
      if (viewFilter === 'matches' && !c.setupMatch) return false;
      if (viewFilter === 'trend' && (!c.passesTrendFilter || !c.passesLiquidityFilter)) return false;
      if (setupFilter !== 'all' && c.setupMatch !== setupFilter) return false;
      return true;
    });
  }, [result, viewFilter, setupFilter]);

  const customTickerResults = useMemo(() => {
    if (!result || lastCustomTickers.length === 0) return [];
    const byTicker = new Map(result.candidates.map((c) => [c.ticker.toUpperCase(), c]));
    return lastCustomTickers.map((sym) => ({
      ticker: sym,
      candidate: byTicker.get(sym) || null,
    }));
  }, [result, lastCustomTickers]);

  const selectedChartCandidate = useMemo(() => {
    if (!result || !selectedChartTicker) return null;
    return (
      result.candidates.find(
        (c) => c.ticker.toUpperCase() === selectedChartTicker.toUpperCase()
      ) || null
    );
  }, [result, selectedChartTicker]);

  const handleSelectCandidate = (c: ScreenedCandidate) => {
    const isNasdaq = c.ticker === 'QQQ' || c.ticker === 'QQQM';
    onSendToCalculator({
      ticker: c.ticker,
      pot: isNasdaq ? 'nasdaq' : 'swing',
      sector: c.sector,
      currency: 'USD',
      setupType: c.setupMatch || 'Pullback to 20 EMA',
      entryPrice: c.suggestedEntry.toFixed(2),
      chartStopPrice: c.suggestedStop.toFixed(2),
      atr14: c.atr14.toFixed(2),
      nextResistance: c.high52w > c.suggestedEntry ? c.high52w.toFixed(2) : '',
      notes: `Screened (${c.asOfDate}): ${c.reasons.join(' · ')}. Remember to verify no earnings in next 10 trading days.`,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Handbook Setup Screener
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Screens split-adjusted daily candles via Alpaca Market Data ({integrationStatus?.alpaca.feed?.toUpperCase() || 'SIP'} consolidated feed) against your Pot 2 &amp; Pot 3 rules
          </p>
        </div>

        {alpacaReady && (
          <button
            type="button"
            onClick={() => runScan(true)}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-50 text-white transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Scanning Daily Bars...' : 'Run Setup Scan'}</span>
          </button>
        )}
      </div>

      {/* Unconfigured Secrets Setup Panel */}
      {!alpacaReady && (
        <section className="p-6 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-start gap-3">
            <KeyRound className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
            <div className="space-y-1.5">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Connect Alpaca Market Data (Free Tier Supported)
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
                To keep your credentials off the browser, Meridian Desk reads your market-data keys strictly from the server environment. Add these two secrets in the AI Studio <strong>Secrets</strong> panel:
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="font-semibold text-slate-900 dark:text-slate-100">ALPACA_API_KEY</p>
              <p className="text-[11px] font-sans text-slate-500 dark:text-slate-400 mt-0.5">
                Paper or Live Key ID from Alpaca
              </p>
            </div>
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="font-semibold text-slate-900 dark:text-slate-100">ALPACA_API_SECRET</p>
              <p className="text-[11px] font-sans text-slate-500 dark:text-slate-400 mt-0.5">
                Matching Secret Key from Alpaca
              </p>
            </div>
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="font-semibold text-slate-900 dark:text-slate-100">ALPACA_DATA_FEED</p>
              <p className="text-[11px] font-sans text-slate-500 dark:text-slate-400 mt-0.5">
                Optional: <code className="font-mono">sip</code> (default, full market 15m delayed) or <code className="font-mono">iex</code>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Free Alpaca Paper accounts unlock full consolidated US market (SIP) daily bars and true exchange volume up to 15 minutes behind live market — exact for after-close swing scans.
            </p>
            <button
              type="button"
              onClick={onRefreshStatus}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Re-check Secrets</span>
            </button>
          </div>
        </section>
      )}

      {/* Scan Controls */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (alpacaReady && !loading) void runScan(false);
        }}
        className="p-5 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-4"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-5">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Stock Universe Preset
            </label>
            <div className="inline-flex flex-wrap items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 w-full sm:w-auto">
              {(
                [
                  ['leaders', 'US Leaders (45)'],
                  ['tech', 'Tech & Semis'],
                  ['industrials', 'Industrials & Fin'],
                  ['nasdaq', 'Nasdaq ETFs'],
                ] as [PresetKey, string][]
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setPreset(k)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    preset === k
                      ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5">
            <label
              htmlFor="screener-custom"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Add Custom Tickers (comma-separated, optional)
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="screener-custom"
                type="text"
                placeholder="e.g. SPOT, UBER, SHOP, HIMS"
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value.toUpperCase())}
                className="w-full pl-8 pr-3 py-2 text-xs font-mono uppercase rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              />
            </div>
          </div>

          <div className="lg:col-span-2">
            <button
              type="submit"
              disabled={!alpacaReady || loading}
              className="w-full px-4 py-2 text-xs font-medium rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200 disabled:opacity-40 transition-colors whitespace-nowrap"
            >
              {loading ? 'Scanning...' : 'Scan Now'}
            </button>
          </div>
        </div>
      </form>

      {/* Error */}
      {error && (
        <div
          role="alert"
          className="p-4 rounded-lg border border-red-300 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30 text-xs text-red-800 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {/* Market Regime Gate */}
      {result?.marketRegime && (
        <section className="p-5 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              {result.marketRegime.regime === 'no-new-trades' ? (
                <ShieldAlert className="w-5 h-5 text-red-700 dark:text-red-400 shrink-0 mt-0.5" />
              ) : (
                <ShieldCheck
                  className={`w-5 h-5 shrink-0 mt-0.5 ${
                    result.marketRegime.regime === 'full-risk'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                />
              )}
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Market Regime Gate · Daily Close {result.marketRegime.asOfDate}
                </p>
                <p
                  className={`text-sm font-semibold mt-0.5 ${
                    result.marketRegime.regime === 'full-risk'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : result.marketRegime.regime === 'half-risk'
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-red-700 dark:text-red-400'
                  }`}
                >
                  {result.marketRegime.regimeLabel}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  {result.marketRegime.guidance}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-6 text-xs font-mono tabular-nums shrink-0">
              <div>
                <p className="text-slate-500 dark:text-slate-400">SPY (S&amp;P 500)</p>
                <p className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                  ${result.marketRegime.spyClose.toFixed(2)}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  50d ${result.marketRegime.spySma50.toFixed(0)} · 200d ${result.marketRegime.spySma200.toFixed(0)}
                </p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">QQQ (Nasdaq 100)</p>
                <p className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                  ${result.marketRegime.qqqClose.toFixed(2)}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  50d ${result.marketRegime.qqqSma50.toFixed(0)} · 200d ${result.marketRegime.qqqSma200.toFixed(0)}
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Custom Watchlist Direct Check (Always Visible Regardless of Filter) */}
      {customTickerResults.length > 0 && (
        <section className="rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Custom Watchlist Result ({customTickerResults.length})
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Shows every custom ticker you scanned, including stocks disqualified by the trend or setup rules
              </p>
            </div>
            {viewFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setViewFilter('all')}
                className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
              >
                Show All {result?.scannedCount} Scanned
              </button>
            )}
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {customTickerResults.map(({ ticker, candidate }) => {
              if (!candidate) {
                return (
                  <div key={ticker} className="px-5 py-3 flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {ticker}
                    </span>
                    <span className="text-red-700 dark:text-red-400">
                      No sufficient daily history returned by Alpaca (check ticker symbol).
                    </span>
                  </div>
                );
              }
              const customVerdict = evaluateCandidateRules(
                candidate,
                result?.marketRegime || null,
                brakes,
                openTrades
              );
              return (
                <div
                  key={ticker}
                  className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {candidate.ticker}
                      </span>
                      <span
                        className={
                          customVerdict.status === 'buy-stop-ready'
                            ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                            : customVerdict.status === 'monitor'
                            ? 'font-medium text-amber-700 dark:text-amber-400'
                            : 'text-red-700 dark:text-red-400'
                        }
                      >
                        · {customVerdict.shortLabel} ({customVerdict.passedCount}/{customVerdict.totalCount} rules) — {customVerdict.headline}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      Close {formatPrice(candidate.close, 'USD')} · 20e ${candidate.ema20.toFixed(2)} · 50s ${candidate.sma50.toFixed(2)} · 200s ${candidate.sma200.toFixed(2)} · 6m RS vs SPY{' '}
                      {candidate.rs6mVsSpy >= 0 ? '+' : ''}
                      {candidate.rs6mVsSpy.toFixed(1)}%
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSelectedChartTicker(candidate.ticker)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                        selectedChartTicker === candidate.ticker
                          ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300'
                          : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <BarChart2 className="w-3 h-3" />
                      <span>Chart</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectCandidate(candidate)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                    >
                      <span>Size Trade</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Interactive Live Daily Chart for Selected Stock */}
      {selectedChartCandidate && (
        <ScreenerCandleChart
          key={selectedChartCandidate.ticker}
          candidate={selectedChartCandidate}
          marketRegime={result?.marketRegime || null}
          brakes={brakes}
          openTrades={openTrades}
          onSelectForCalculator={handleSelectCandidate}
          onClose={() => setSelectedChartTicker(null)}
        />
      )}

      {/* Results Table */}
      {result && (
        <section className="rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center p-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                {(
                  [
                    ['matches', `Active Setups (${result.matchCount})`],
                    ['trend', 'Trend Leaders'],
                    ['all', `All Scanned (${result.scannedCount})`],
                  ] as [ViewFilter, string][]
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setViewFilter(k)}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      viewFilter === k
                        ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <select
                value={setupFilter}
                onChange={(e) => setSetupFilter(e.target.value)}
                aria-label="Filter by setup type"
                className="px-2.5 py-1 text-xs rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200"
              >
                <option value="all">All Setup Types</option>
                <option value="Pullback to 20 EMA">Pullback to 20 EMA</option>
                <option value="Pullback to 50 SMA">Pullback to 50 SMA</option>
                <option value="Breakout Retest (Polarity)">Breakout Retest</option>
                <option value="Coiled Spring (NR7)">Coiled Spring (NR7)</option>
                <option value="Nasdaq 50-Day Pullback">Nasdaq 50-Day Pullback</option>
              </select>
            </div>

            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              Reminder: verify no earnings in next 10 trading days before entry
            </p>
          </div>

          {visibleCandidates.length === 0 ? (
            <div className="py-12 px-6 text-center">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                No stocks match this exact setup filter today
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Switch to "Trend Leaders" to watch stocks approaching their 20 EMA or 50 SMA over the next few sessions.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[920px]">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pl-5 pr-3">Ticker · Sector</th>
                    <th className="py-2.5 px-3">Detected Setup · Candle</th>
                    <th className="py-2.5 px-3 text-right">Close</th>
                    <th className="py-2.5 px-3 text-right">6m RS vs SPY</th>
                    <th className="py-2.5 px-3 text-right">20 EMA / 50 SMA</th>
                    <th className="py-2.5 px-3 text-right">Buy-Stop</th>
                    <th className="py-2.5 px-3 text-right">Suggested Stop</th>
                    <th className="py-2.5 pl-3 pr-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                  {visibleCandidates.map((c) => {
                    const isSelected = selectedChartTicker === c.ticker;
                    const verdict = evaluateCandidateRules(
                      c,
                      result?.marketRegime || null,
                      brakes,
                      openTrades
                    );
                    return (
                    <tr
                      key={c.ticker}
                      onClick={() => setSelectedChartTicker(c.ticker)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-teal-50/70 dark:bg-teal-950/30'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/30'
                      }`}
                    >
                      <td className="py-3 pl-5 pr-3">
                        <div className="font-semibold font-mono text-slate-900 dark:text-slate-100">
                          {c.ticker}{' '}
                          <span className="font-sans font-normal text-slate-500 dark:text-slate-400">
                            · {c.sector}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          Vol {(c.avgVolume20 / 1_000_000).toFixed(1)}M · ATR ${c.atr14.toFixed(2)}
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={
                              verdict.status === 'buy-stop-ready'
                                ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                                : verdict.status === 'monitor'
                                ? 'font-medium text-amber-700 dark:text-amber-400'
                                : 'text-slate-500 dark:text-slate-400'
                            }
                          >
                            {verdict.shortLabel}
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            ({verdict.passedCount}/{verdict.totalCount})
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {c.setupMatch || (!c.passesTrendFilter ? 'Below 50/200 SMA' : 'Watching Pullback')} · {c.candleSignal}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        <div className="text-slate-900 dark:text-slate-100">
                          {formatPrice(c.close, 'USD')}
                        </div>
                        <div
                          className={`text-[11px] ${
                            c.changePercent >= 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-700 dark:text-red-400'
                          }`}
                        >
                          {c.changePercent >= 0 ? '+' : ''}
                          {c.changePercent.toFixed(2)}%
                        </div>
                      </td>

                      <td
                        className={`py-3 px-3 text-right font-mono tabular-nums font-medium ${
                          c.rs6mVsSpy >= 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        {c.rs6mVsSpy >= 0 ? '+' : ''}
                        {c.rs6mVsSpy.toFixed(1)}%
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        <div>20e ${c.ema20.toFixed(2)}</div>
                        <div className="text-[11px]">50s ${c.sma50.toFixed(2)}</div>
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                        {formatPrice(c.suggestedEntry, 'USD')}
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        <div className="text-red-700 dark:text-red-400 font-medium">
                          {formatPrice(c.suggestedStop, 'USD')}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {c.stopAtrMultiple.toFixed(2)} ATR
                        </div>
                      </td>

                      <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedChartTicker(c.ticker);
                            }}
                            className={`inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium rounded-md border transition-colors ${
                              isSelected
                                ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300'
                                : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            <BarChart2 className="w-3 h-3" />
                            <span>Chart</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectCandidate(c);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-md bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white transition-colors"
                          >
                            <span>Size Trade</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
