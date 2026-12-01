import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  CheckCircle2,
  EyeOff,
  FileCode2,
  KeyRound,
  RefreshCw,
} from 'lucide-react';
import {
  AccountSettings,
  IbkrPosition,
  IbkrSyncPayload,
  IntegrationStatus,
  TradeRecord,
} from '../types/trading';
import { formatGbp, formatPrice, round2 } from '../utils/tradingEngine';

interface PortfolioSyncViewProps {
  integrationStatus: IntegrationStatus | null;
  settings: AccountSettings;
  existingTrades: TradeRecord[];
  quietMode: boolean;
  onRefreshStatus: () => void;
  onImportPosition: (trade: TradeRecord) => void;
  onSyncLiveBalance: (totalValueGbp: number) => void;
}

export const PortfolioSyncView: React.FC<PortfolioSyncViewProps> = ({
  integrationStatus,
  settings,
  existingTrades,
  quietMode,
  onRefreshStatus,
  onImportPosition,
  onSyncLiveBalance,
}) => {
  const [payload, setPayload] = useState<IbkrSyncPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const xmlInputRef = useRef<HTMLInputElement>(null);

  const ibkrReady = integrationStatus?.ibkr.configured ?? false;

  const fetchIbkrSync = async (forceRefresh = false) => {
    if (!ibkrReady) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/ibkr/sync${forceRefresh ? '?refresh=1' : ''}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not sync IBKR Flex statement.');
      } else {
        setPayload(data as IbkrSyncPayload);
      }
    } catch {
      setError('Network error while contacting the IBKR Flex sync proxy.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (ibkrReady && !payload) {
      void fetchIbkrSync(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ibkrReady]);

  const handleUploadXml = async (file: File) => {
    setLoading(true);
    setError(null);
    try {
      const xml = await file.text();
      const res = await fetch('/api/ibkr/parse-xml', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ xml }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not parse uploaded IBKR XML file.');
      } else {
        setPayload(data as IbkrSyncPayload);
      }
    } catch {
      setError('Could not read uploaded XML file.');
    } finally {
      setLoading(false);
    }
  };

  const openTickersInLog = new Set(
    existingTrades
      .filter((t) => t.status !== 'closed')
      .map((t) => t.ticker.toUpperCase())
  );

  const handleImportPosition = (pos: IbkrPosition) => {
    const isNasdaq =
      pos.symbol === 'QQQ' ||
      pos.symbol === 'QQQM' ||
      pos.symbol === 'EQQQ' ||
      pos.symbol === 'CNX1';
    const fx =
      pos.currency === 'USD'
        ? pos.fxRateToBase > 0 && pos.fxRateToBase !== 1
          ? round2(1 / pos.fxRateToBase)
          : settings.defaultFxRate
        : 1;

    // Conservative 5% placeholder stop until user enters their exact IBKR GTC stop price
    const placeholderStop = round2(pos.costBasisPrice * 0.95);
    const riskGbp = round2(((pos.costBasisPrice - placeholderStop) * pos.quantity) / fx);
    const costGbp = round2((pos.costBasisPrice * pos.quantity) / fx);

    const imported: TradeRecord = {
      id: `ibkr-${Date.now()}-${pos.symbol}`,
      ticker: pos.symbol,
      pot: isNasdaq ? 'nasdaq' : 'swing',
      sector: isNasdaq ? 'Index ETF (Nasdaq-100)' : 'Technology',
      currency: pos.currency,
      fxRate: fx,
      setupType: isNasdaq ? 'Nasdaq 50-Day Pullback' : 'Pullback to 20 EMA',
      status: 'open',
      entryDate: pos.reportDate || new Date().toISOString().slice(0, 10),
      entryPrice: round2(pos.costBasisPrice),
      initialStop: placeholderStop,
      currentStop: placeholderStop,
      sharesInitial: round2(pos.quantity),
      sharesRemaining: round2(pos.quantity),
      riskGbp,
      positionCostGbp: costGbp,
      targetResistance: null,
      plannedRR: null,
      atrAtEntry: null,
      partials: [],
      exitDate: null,
      exitPrice: null,
      exitReason: null,
      realizedPnlGbp: 0,
      resultR: 0,
      highestR: 0,
      rulesFollowed: true,
      checklistCount: 12,
      checklistTotal: 12,
      notes: `Imported from IBKR (${payload?.account.accountId || 'IBKR'}). Update your exact IBKR GTC hard stop in Trade Log if different from the 5% placeholder.`,
    };

    onImportPosition(imported);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Interactive Brokers (IBKR) — Read-Only Sync
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Official IBKR Flex Web Service v3 integration · Pulls NAV, cash, open positions, and filled trades with zero trading permissions
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => xmlInputRef.current?.click()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <FileCode2 className="w-3.5 h-3.5" />
            <span>Upload Flex XML</span>
          </button>
          <input
            ref={xmlInputRef}
            type="file"
            accept=".xml,text/xml,application/xml"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleUploadXml(file);
              e.target.value = '';
            }}
          />

          {ibkrReady && (
            <button
              type="button"
              onClick={() => fetchIbkrSync(true)}
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-50 text-white transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{loading ? 'Pulling IBKR Statement...' : 'Sync from IBKR Flex'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Unconfigured Secrets Setup Panel */}
      {!ibkrReady && (
        <section className="p-6 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-5">
          <div className="flex items-start gap-3">
            <KeyRound className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
            <div className="space-y-1.5">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Connect Interactive Brokers via Flex Web Service (Cloud-Safe, Read-Only)
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed max-w-3xl">
                Unlike IBKR’s local Client Portal Gateway (which requires running Java on your own computer), the official <strong>Flex Web Service API</strong> works cleanly from the cloud without 2FA session timeouts or order-execution risk.
              </p>
            </div>
          </div>

          {/* 3-step IBKR Client Portal checklist */}
          <ol className="space-y-2 text-xs text-slate-700 dark:text-slate-300 pl-4 list-decimal">
            <li>
              In IBKR Client Portal, open <strong>Performance &amp; Reports → Flex Queries</strong> and create an <strong>Activity Flex Query</strong> set to <strong>XML</strong> format including: <em>Account Information</em>, <em>Equity Summary in Base</em> (or <em>Cash Report</em>), <em>Open Positions</em>, and <em>Trades</em>. Copy its <strong>Query ID</strong>.
            </li>
            <li>
              On the same page under <strong>Flex Web Service Configuration</strong>, enable the service and generate a read-only <strong>Flex Token</strong>.
            </li>
            <li>
              Add both values in AI Studio’s <strong>Secrets</strong> panel below (or click <strong>Upload Flex XML</strong> above to import a downloaded report immediately without keys):
            </li>
          </ol>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="font-semibold text-slate-900 dark:text-slate-100">IBKR_FLEX_TOKEN</p>
              <p className="text-[11px] font-sans text-slate-500 dark:text-slate-400 mt-0.5">
                Your Flex Web Service token from IBKR Client Portal
              </p>
            </div>
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="font-semibold text-slate-900 dark:text-slate-100">IBKR_FLEX_QUERY_ID</p>
              <p className="text-[11px] font-sans text-slate-500 dark:text-slate-400 mt-0.5">
                Numeric Activity Flex Query ID configured for XML output
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Credentials stay strictly on the server and are never exposed to the browser.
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

      {error && (
        <div
          role="alert"
          className="p-4 rounded-lg border border-red-300 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30 text-xs text-red-800 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {quietMode && payload && (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/60 text-xs text-slate-600 dark:text-slate-300">
          <EyeOff className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
          <span>
            Quiet Mode active — unrealized P&amp;L is hidden; focus on verifying open positions and GTC stops at IBKR.
          </span>
        </div>
      )}

      {/* Synced Account Summary */}
      {payload && (
        <>
          <section className="p-6 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  IBKR Account Summary · {payload.account.accountId} ({payload.account.baseCurrency})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Statement Date: {payload.account.asOfDate} · Source:{' '}
                  {payload.source === 'flex-api' ? 'Flex Web Service API' : 'Uploaded Flex XML'}
                </p>
              </div>
              {payload.account.netAssetValue > 0 && (
                <button
                  type="button"
                  onClick={() => onSyncLiveBalance(payload.account.netAssetValue)}
                  className="px-3.5 py-1.5 text-xs font-medium rounded-md border border-teal-300 dark:border-teal-800 text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 transition-colors whitespace-nowrap"
                >
                  Use {formatGbp(payload.account.netAssetValue)} as Starting Pot
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Net Asset Value (NAV)</p>
                <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {formatGbp(payload.account.netAssetValue)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Cash Balance</p>
                <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {formatGbp(payload.account.cashBalance)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Stock Market Value</p>
                <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {formatGbp(payload.account.stockValue)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Open Unrealized P&amp;L</p>
                <p
                  className={`mt-1 text-xl font-semibold font-mono tabular-nums ${
                    quietMode
                      ? 'text-slate-400 dark:text-slate-500'
                      : payload.account.unrealizedPnl >= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-700 dark:text-red-400'
                  }`}
                >
                  {quietMode ? 'Hidden' : formatGbp(payload.account.unrealizedPnl, true)}
                </p>
              </div>
            </div>
          </section>

          {/* Open Positions */}
          <section className="rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Open IBKR Positions ({payload.positions.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Import active positions into Meridian Desk to track GTC hard stops, +2R half targets, and 10-day time stops
              </p>
            </div>

            {payload.positions.length === 0 ? (
              <div className="py-10 px-6 text-center text-xs text-slate-500 dark:text-slate-400">
                No open positions found in this IBKR Flex statement.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[780px]">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 pl-6 pr-3">Symbol · Description</th>
                      <th className="py-2.5 px-3 text-right">Shares</th>
                      <th className="py-2.5 px-3 text-right">Avg Cost</th>
                      <th className="py-2.5 px-3 text-right">Mark Price</th>
                      <th className="py-2.5 px-3 text-right">Position Value</th>
                      <th className="py-2.5 px-3 text-right">Unrealized P&amp;L</th>
                      <th className="py-2.5 pl-3 pr-6 text-right">Ledger Sync</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                    {payload.positions.map((pos) => {
                      const alreadyLogged = openTickersInLog.has(pos.symbol.toUpperCase());
                      return (
                        <tr key={pos.symbol}>
                          <td className="py-3 pl-6 pr-3">
                            <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                              {pos.symbol}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
                              {pos.description} · {pos.currency}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                            {pos.quantity}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                            {formatPrice(pos.costBasisPrice, pos.currency)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                            {formatPrice(pos.markPrice, pos.currency)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {formatPrice(pos.positionValue, pos.currency)}
                          </td>
                          <td
                            className={`py-3 px-3 text-right font-mono tabular-nums font-medium ${
                              quietMode
                                ? 'text-slate-400 dark:text-slate-500'
                                : pos.fifoPnlUnrealized >= 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-red-700 dark:text-red-400'
                            }`}
                          >
                            {quietMode
                              ? '—'
                              : `${pos.fifoPnlUnrealized >= 0 ? '+' : ''}${formatPrice(
                                  pos.fifoPnlUnrealized,
                                  pos.currency
                                )}`}
                          </td>
                          <td className="py-3 pl-3 pr-6 text-right whitespace-nowrap">
                            {alreadyLogged ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                <CheckCircle2 className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                                <span>Tracked in Log</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleImportPosition(pos)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-teal-300 dark:border-teal-800 text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 transition-colors"
                              >
                                <ArrowDownToLine className="w-3 h-3" />
                                <span>Import to Log</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Executed Trades from Flex Statement */}
          <section className="rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Recent IBKR Executions ({payload.trades.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Includes FIFO realized P&amp;L and IBKR commissions for trade log reconciliation
              </p>
            </div>

            {payload.trades.length === 0 ? (
              <div className="py-8 px-6 text-center text-xs text-slate-500 dark:text-slate-400">
                No executed trades included in this statement window.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[740px]">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 pl-6 pr-3">Date</th>
                      <th className="py-2.5 px-3">Symbol · Side</th>
                      <th className="py-2.5 px-3 text-right">Shares</th>
                      <th className="py-2.5 px-3 text-right">Fill Price</th>
                      <th className="py-2.5 px-3 text-right">Commission</th>
                      <th className="py-2.5 pl-3 pr-6 text-right">FIFO Realized P&amp;L</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                    {payload.trades.map((trd) => (
                      <tr key={trd.tradeId}>
                        <td className="py-2.5 pl-6 pr-3 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {trd.tradeDate}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                            {trd.symbol}
                          </span>{' '}
                          <span
                            className={
                              trd.buySell === 'BUY'
                                ? 'text-teal-700 dark:text-teal-400 font-medium'
                                : 'text-slate-600 dark:text-slate-400 font-medium'
                            }
                          >
                            · {trd.buySell}
                          </span>
                          {trd.openCloseIndicator && (
                            <span className="text-slate-400 dark:text-slate-500">
                              {' '}· {trd.openCloseIndicator === 'O' ? 'Open' : trd.openCloseIndicator === 'C' ? 'Close' : trd.openCloseIndicator}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {trd.quantity}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {formatPrice(trd.tradePrice, trd.currency)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {formatPrice(trd.ibCommission, trd.currency)}
                        </td>
                        <td
                          className={`py-2.5 pl-3 pr-6 text-right font-mono tabular-nums font-medium ${
                            quietMode
                              ? 'text-slate-400 dark:text-slate-500'
                              : trd.fifoPnlRealized > 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : trd.fifoPnlRealized < 0
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {quietMode || trd.fifoPnlRealized === 0
                            ? '—'
                            : `${trd.fifoPnlRealized > 0 ? '+' : ''}${formatPrice(
                                trd.fifoPnlRealized,
                                trd.currency
                              )}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};
