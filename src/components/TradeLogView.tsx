import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Download,
  EyeOff,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  AccountSettings,
  ExitReason,
  OverrideLogEntry,
  TradeRecord,
  WorkspaceTab,
} from '../types/trading';
import {
  exportTradesToCsv,
  formatGbp,
  formatPrice,
  formatR,
  round2,
  tradingDaysSince,
} from '../utils/tradingEngine';

interface TradeLogViewProps {
  trades: TradeRecord[];
  settings: AccountSettings;
  quietMode: boolean;
  onUpdateTrade: (updated: TradeRecord, override?: OverrideLogEntry) => void;
  onDeleteTrade: (tradeId: string) => void;
  onExportJson: () => void;
  onImportJson: (raw: string) => void;
  onNavigate: (tab: WorkspaceTab) => void;
}

type FilterTab = 'all' | 'open' | 'closed' | 'swing' | 'nasdaq';

const EXIT_REASONS: ExitReason[] = [
  'Hard Stop Hit',
  'Gap Below Stop (Open)',
  '20-Day Close Trail',
  '50-Day Close Trail (Nasdaq)',
  'Time Stop (10d < +1R)',
  'Earnings Exit (Day Before)',
  'Early Manual Override',
];

export const TradeLogView: React.FC<TradeLogViewProps> = ({
  trades,
  settings,
  quietMode,
  onUpdateTrade,
  onDeleteTrade,
  onExportJson,
  onImportJson,
  onNavigate,
}) => {
  const [filter, setFilter] = useState<FilterTab>('all');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Active modals
  const [stopModalTrade, setStopModalTrade] = useState<TradeRecord | null>(null);
  const [newStopInput, setNewStopInput] = useState('');
  const [stopError, setStopError] = useState<string | null>(null);

  const [partialModalTrade, setPartialModalTrade] = useState<TradeRecord | null>(null);
  const [partialPrice, setPartialPrice] = useState('');
  const [partialShares, setPartialShares] = useState('');
  const [partialDate, setPartialDate] = useState('');
  const [moveStopToBe, setMoveStopToBe] = useState(true);

  const [closeModalTrade, setCloseModalTrade] = useState<TradeRecord | null>(null);
  const [closePrice, setClosePrice] = useState('');
  const [closeDate, setCloseDate] = useState('');
  const [closeReason, setCloseReason] = useState<ExitReason>('20-Day Close Trail');
  const [closeHighestR, setCloseHighestR] = useState('');
  const [closeRulesFollowed, setCloseRulesFollowed] = useState(true);
  const [closeOverrideReason, setCloseOverrideReason] = useState('');
  const [closeNotes, setCloseNotes] = useState('');
  const [closeError, setCloseError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const filteredTrades = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...trades]
      .sort((a, b) => b.entryDate.localeCompare(a.entryDate))
      .filter((t) => {
        if (filter === 'open' && t.status === 'closed') return false;
        if (filter === 'closed' && t.status !== 'closed') return false;
        if (filter === 'swing' && t.pot !== 'swing') return false;
        if (filter === 'nasdaq' && t.pot !== 'nasdaq') return false;
        if (q) {
          const hay = `${t.ticker} ${t.sector} ${t.setupType} ${t.notes}`.toLowerCase();
          return hay.includes(q);
        }
        return true;
      });
  }, [trades, filter, search]);

  const handleDownloadCsv = () => {
    const csv = exportTradesToCsv(trades);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meridian-desk-trades-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openRaiseStopModal = (trade: TradeRecord) => {
    setStopModalTrade(trade);
    setNewStopInput(trade.currentStop.toFixed(2));
    setStopError(null);
  };

  const submitRaiseStop = (e: React.FormEvent) => {
    e.preventDefault();
    if (!stopModalTrade) return;
    const nextStop = round2(parseFloat(newStopInput));
    if (!Number.isFinite(nextStop) || nextStop <= 0) {
      setStopError('Enter a valid positive price.');
      return;
    }
    if (nextStop <= stopModalTrade.currentStop) {
      setStopError(
        `Handbook guardrail: stops only ever move UP. New stop must exceed ${formatPrice(
          stopModalTrade.currentStop,
          stopModalTrade.currency
        )}.`
      );
      return;
    }
    onUpdateTrade({
      ...stopModalTrade,
      currentStop: nextStop,
    });
    setStopModalTrade(null);
  };

  const openPartialModal = (trade: TradeRecord) => {
    const riskPerShare = trade.entryPrice - trade.initialStop;
    const target2R = round2(trade.entryPrice + 2 * riskPerShare);
    const halfShares = Math.max(1, Math.floor(trade.sharesRemaining / 2));
    setPartialModalTrade(trade);
    setPartialPrice(target2R.toFixed(2));
    setPartialShares(String(halfShares));
    setPartialDate(new Date().toISOString().slice(0, 10));
    setMoveStopToBe(true);
  };

  const submitPartialExit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!partialModalTrade) return;
    const px = round2(parseFloat(partialPrice));
    const sh = Math.floor(parseFloat(partialShares));
    if (!Number.isFinite(px) || px <= 0 || !Number.isFinite(sh) || sh < 1) return;
    if (sh >= partialModalTrade.sharesRemaining) return;

    const pnlNative = (px - partialModalTrade.entryPrice) * sh;
    const pnlGbp = round2(pnlNative / partialModalTrade.fxRate);
    const riskPerShare = Math.max(0.0001, partialModalTrade.entryPrice - partialModalTrade.initialStop);
    const rMult = round2((px - partialModalTrade.entryPrice) / riskPerShare);

    const newPartial = {
      id: `pt-${Date.now()}`,
      date: partialDate || new Date().toISOString().slice(0, 10),
      price: px,
      shares: sh,
      pnlGbp,
      rMultiple: rMult,
      note: moveStopToBe ? 'Partial exit recorded; stop moved to breakeven.' : 'Partial exit recorded.',
    };

    const nextStop = moveStopToBe
      ? Math.max(partialModalTrade.currentStop, partialModalTrade.entryPrice)
      : partialModalTrade.currentStop;

    const nextRealized = round2(partialModalTrade.realizedPnlGbp + pnlGbp);
    const nextResultR =
      partialModalTrade.riskGbp > 0 ? round2(nextRealized / partialModalTrade.riskGbp) : 0;

    onUpdateTrade({
      ...partialModalTrade,
      status: 'partial',
      sharesRemaining: partialModalTrade.sharesRemaining - sh,
      currentStop: nextStop,
      partials: [...partialModalTrade.partials, newPartial],
      realizedPnlGbp: nextRealized,
      resultR: nextResultR,
      highestR: Math.max(partialModalTrade.highestR ?? 0, rMult),
    });
    setPartialModalTrade(null);
  };

  const openCloseModal = (trade: TradeRecord) => {
    setCloseModalTrade(trade);
    setClosePrice(trade.entryPrice.toFixed(2));
    setCloseDate(new Date().toISOString().slice(0, 10));
    setCloseReason(trade.pot === 'nasdaq' ? '50-Day Close Trail (Nasdaq)' : '20-Day Close Trail');
    setCloseHighestR(trade.highestR !== null ? String(trade.highestR) : '');
    setCloseRulesFollowed(trade.rulesFollowed);
    setCloseOverrideReason('');
    setCloseNotes(trade.notes);
    setCloseError(null);
  };

  const submitCloseTrade = (e: React.FormEvent) => {
    e.preventDefault();
    if (!closeModalTrade) return;
    const px = round2(parseFloat(closePrice));
    if (!Number.isFinite(px) || px <= 0) {
      setCloseError('Enter a valid exit fill price.');
      return;
    }

    const isOverrideExit = closeReason === 'Early Manual Override' || !closeRulesFollowed;
    if (isOverrideExit && closeOverrideReason.trim().length < 8) {
      setCloseError('Handbook guardrail: early manual exits or rule breaks require a typed reason.');
      return;
    }

    const remainingPnlNative = (px - closeModalTrade.entryPrice) * closeModalTrade.sharesRemaining;
    const remainingPnlGbp = round2(remainingPnlNative / closeModalTrade.fxRate);
    const totalRealizedGbp = round2(closeModalTrade.realizedPnlGbp + remainingPnlGbp);
    const finalResultR =
      closeModalTrade.riskGbp > 0 ? round2(totalRealizedGbp / closeModalTrade.riskGbp) : 0;

    const highestRNum = parseFloat(closeHighestR);
    const resolvedHighestR = Number.isFinite(highestRNum)
      ? Math.max(highestRNum, finalResultR)
      : Math.max(closeModalTrade.highestR ?? 0, finalResultR);

    const exitDateVal = closeDate || new Date().toISOString().slice(0, 10);

    const updated: TradeRecord = {
      ...closeModalTrade,
      status: 'closed',
      sharesRemaining: 0,
      exitDate: exitDateVal,
      exitPrice: px,
      exitReason: closeReason,
      realizedPnlGbp: totalRealizedGbp,
      resultR: finalResultR,
      highestR: round2(resolvedHighestR),
      rulesFollowed: closeReason === 'Early Manual Override' ? false : closeRulesFollowed,
      notes: closeNotes.trim(),
    };

    let overrideEntry: OverrideLogEntry | undefined;
    if (isOverrideExit) {
      overrideEntry = {
        id: `ov-${Date.now()}`,
        date: exitDateVal,
        tradeId: closeModalTrade.id,
        ticker: closeModalTrade.ticker,
        type: closeReason === 'Early Manual Override' ? 'early-exit' : 'rule-break',
        ruleAffected:
          closeReason === 'Early Manual Override'
            ? 'Daily-close exit discipline (no early emotional exits)'
            : 'Execution rule deviation during trade management',
        reason: closeOverrideReason.trim(),
        outcomeNote: `Closed at ${formatPrice(px, closeModalTrade.currency)} (${formatR(finalResultR)}, ${formatGbp(totalRealizedGbp, true)}).`,
      };
    }

    onUpdateTrade(updated, overrideEntry);
    setCloseModalTrade(null);
  };

  return (
    <div className="space-y-6">
      {/* Header & Portability Controls */}
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Trade Log &amp; Open Positions
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {trades.filter((t) => t.status !== 'closed').length} open ·{' '}
            {trades.filter((t) => t.status === 'closed').length} closed · Ratchet-only stop guardrail active
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadCsv}
            disabled={trades.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Backup JSON</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Restore JSON</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = () => {
                if (typeof reader.result === 'string') {
                  onImportJson(reader.result);
                }
              };
              reader.readAsText(file);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {/* Quiet Mode notice */}
      {quietMode && (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/60 text-xs text-slate-600 dark:text-slate-300">
          <EyeOff className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
          <span>
            Quiet Mode active — realized P&amp;L column is masked during market hours so you focus strictly on levels, stops, and daily closes.
          </span>
        </div>
      )}

      {/* Filter & Search Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700">
          {(
            [
              ['all', 'All Trades'],
              ['open', 'Open'],
              ['closed', 'Closed'],
              ['swing', 'Swing'],
              ['nasdaq', 'Nasdaq ETF'],
            ] as [FilterTab, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filter === key
                  ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter ticker, sector, setup..."
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
          />
        </div>
      </div>

      {/* Ledger Table */}
      <section className="rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
        {filteredTrades.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              {trades.length === 0 ? 'Your trade ledger is empty' : 'No trades match this filter'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {trades.length === 0
                ? 'Use the Position Calculator to size your entry, stop-loss, and 12-point checklist before logging your first trade.'
                : 'Clear your search query or switch the status filter above.'}
            </p>
            {trades.length === 0 && (
              <button
                type="button"
                onClick={() => onNavigate('calculator')}
                className="mt-4 px-4 py-2 text-xs font-medium rounded-md bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white transition-colors"
              >
                Open Position Calculator
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[940px]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pl-4 pr-3">Ticker · Setup</th>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3 text-right">Entry</th>
                  <th className="py-2.5 px-3 text-right">Stop (Cur)</th>
                  <th className="py-2.5 px-3 text-right">Shares · Cost</th>
                  <th className="py-2.5 px-3 text-right">1R Risk</th>
                  <th className="py-2.5 px-3 text-right">Exit / Status</th>
                  <th className="py-2.5 px-3 text-right">Realized P&amp;L</th>
                  <th className="py-2.5 px-3 text-right">Result</th>
                  <th className="py-2.5 pl-3 pr-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {filteredTrades.map((t) => {
                  const isExpanded = expandedId === t.id;
                  const isOpen = t.status !== 'closed';
                  const daysHeld = tradingDaysSince(t.entryDate);
                  const timeLimit =
                    t.pot === 'nasdaq' ? settings.nasdaqTimeStopDays : settings.timeStopDays;

                  return (
                    <React.Fragment key={t.id}>
                      <tr className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors">
                        <td className="py-3 pl-4 pr-3">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setExpandedId(isExpanded ? null : t.id)}
                              aria-label={`Toggle details for ${t.ticker}`}
                              className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                            >
                              {isExpanded ? (
                                <ChevronUp className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <div>
                              <div className="font-semibold text-slate-900 dark:text-slate-100">
                                {t.ticker}{' '}
                                <span className="font-normal text-slate-500 dark:text-slate-400">
                                  · {t.pot === 'nasdaq' ? 'Nasdaq ETF' : t.sector}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {t.setupType}
                                {!t.rulesFollowed && (
                                  <span className="text-amber-700 dark:text-amber-400 font-medium">
                                    {' '}· Rule Override
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          <div>{t.entryDate}</div>
                          {t.exitDate && (
                            <div className="text-[11px] text-slate-400 dark:text-slate-500">
                              → {t.exitDate}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                          {formatPrice(t.entryPrice, t.currency)}
                        </td>

                        <td className="py-3 px-3 text-right font-mono tabular-nums">
                          <div
                            className={
                              t.currentStop >= t.entryPrice
                                ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                : 'text-red-700 dark:text-red-400 font-medium'
                            }
                          >
                            {formatPrice(t.currentStop, t.currency)}
                          </div>
                          {t.currentStop !== t.initialStop && (
                            <div className="text-[10px] text-slate-400 dark:text-slate-500">
                              Init {formatPrice(t.initialStop, t.currency)}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          <div>
                            {isOpen ? `${t.sharesRemaining}/${t.sharesInitial}` : t.sharesInitial} sh
                          </div>
                          <div className="text-[11px] text-slate-400 dark:text-slate-500">
                            {formatGbp(t.positionCostGbp)}
                          </div>
                        </td>

                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {formatGbp(t.riskGbp)}
                        </td>

                        <td className="py-3 px-3 text-right">
                          {isOpen ? (
                            <div className="font-mono tabular-nums">
                              <span className="text-teal-700 dark:text-teal-400 font-medium">
                                {t.status === 'partial' ? 'Partial Open' : 'Open'}
                              </span>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                Day {daysHeld}/{timeLimit}
                              </div>
                            </div>
                          ) : (
                            <div>
                              <div className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                                {t.exitPrice !== null ? formatPrice(t.exitPrice, t.currency) : '—'}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {t.exitReason}
                              </div>
                            </div>
                          )}
                        </td>

                        <td
                          className={`py-3 px-3 text-right font-mono tabular-nums font-medium ${
                            quietMode
                              ? 'text-slate-400 dark:text-slate-500'
                              : t.realizedPnlGbp > 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : t.realizedPnlGbp < 0
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {quietMode
                            ? '—'
                            : t.realizedPnlGbp === 0 && isOpen
                            ? '—'
                            : formatGbp(t.realizedPnlGbp, true)}
                        </td>

                        <td
                          className={`py-3 px-3 text-right font-mono tabular-nums font-semibold ${
                            t.resultR > 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : t.resultR < 0
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {t.status === 'open' && t.partials.length === 0 ? '—' : formatR(t.resultR)}
                        </td>

                        <td className="py-3 pl-3 pr-4 text-right whitespace-nowrap">
                          {isOpen ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openRaiseStopModal(t)}
                                className="px-2 py-1 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                              >
                                Raise Stop
                              </button>
                              {t.sharesRemaining >= 2 && (
                                <button
                                  type="button"
                                  onClick={() => openPartialModal(t)}
                                  className="px-2 py-1 text-[11px] font-medium rounded border border-teal-300 dark:border-teal-800 text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 transition-colors"
                                >
                                  +2R Half
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openCloseModal(t)}
                                className="px-2 py-1 text-[11px] font-medium rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200 transition-colors"
                              >
                                Close
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setExpandedId(isExpanded ? null : t.id)}
                              className="text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
                            >
                              {isExpanded ? 'Hide' : 'Details'}
                            </button>
                          )}
                        </td>
                      </tr>

                      {/* Expanded Journal Drawer */}
                      {isExpanded && (
                        <tr className="bg-slate-50/60 dark:bg-slate-900/40">
                          <td colSpan={10} className="px-6 py-4">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
                              <div className="md:col-span-2 space-y-2">
                                <p className="font-semibold text-slate-800 dark:text-slate-200">
                                  Journal Notes
                                </p>
                                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                                  {t.notes || 'No thesis notes recorded for this trade.'}
                                </p>

                                {t.partials.length > 0 && (
                                  <div className="pt-2">
                                    <p className="font-semibold text-slate-800 dark:text-slate-200 mb-1">
                                      Partial Exits
                                    </p>
                                    <ul className="space-y-1 font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-400">
                                      {t.partials.map((p) => (
                                        <li key={p.id}>
                                          {p.date} · Sold {p.shares} sh @ {formatPrice(p.price, t.currency)} ·{' '}
                                          <span className="text-emerald-700 dark:text-emerald-400">
                                            {formatGbp(p.pnlGbp, true)} ({formatR(p.rMultiple)})
                                          </span>
                                          {p.note ? ` · ${p.note}` : ''}
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                              </div>

                              <div className="space-y-2 border-t md:border-t-0 md:border-l border-slate-200 dark:border-slate-800 pt-3 md:pt-0 md:pl-5">
                                <div className="flex justify-between">
                                  <span className="text-slate-500 dark:text-slate-400">Checklist</span>
                                  <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                                    {t.checklistCount}/{t.checklistTotal} · {t.rulesFollowed ? 'Clean' : 'Override'}
                                  </span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-slate-500 dark:text-slate-400">Planned R:R</span>
                                  <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                                    {t.plannedRR !== null ? `${t.plannedRR.toFixed(2)}R` : '—'}
                                  </span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-slate-500 dark:text-slate-400">Highest R (MFE)</span>
                                  <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                                    {t.highestR !== null ? formatR(t.highestR) : '—'}
                                  </span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-slate-500 dark:text-slate-400">FX Rate</span>
                                  <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                                    {t.currency === 'USD' ? `£1 = $${t.fxRate}` : 'GBP'}
                                  </span>
                                </div>

                                <div className="pt-3 flex justify-end">
                                  {confirmDeleteId === t.id ? (
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteId(null)}
                                        className="px-2 py-1 text-[11px] rounded border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onDeleteTrade(t.id);
                                          setConfirmDeleteId(null);
                                        }}
                                        className="px-2 py-1 text-[11px] font-medium rounded bg-red-700 hover:bg-red-800 text-white"
                                      >
                                        Confirm Delete
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(t.id)}
                                      className="inline-flex items-center gap-1 text-[11px] text-red-700 dark:text-red-400 hover:underline"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                      <span>Delete Entry</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* MODAL 1: Raise Stop (Ratchet-Only Guardrail) */}
      {stopModalTrade && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Raise stop-loss"
        >
          <form
            onSubmit={submitRaiseStop}
            className="w-full max-w-md p-6 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Raise Hard Stop — {stopModalTrade.ticker}
              </h3>
              <button
                type="button"
                onClick={() => setStopModalTrade(null)}
                aria-label="Close modal"
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Current resting stop:{' '}
              <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                {formatPrice(stopModalTrade.currentStop, stopModalTrade.currency)}
              </span>{' '}
              · Entry:{' '}
              <span className="font-mono tabular-nums">
                {formatPrice(stopModalTrade.entryPrice, stopModalTrade.currency)}
              </span>
              . Per handbook rules, this field accepts strictly higher values only.
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                New Higher Stop Price ({stopModalTrade.currency === 'USD' ? '$' : '£'})
              </label>
              <input
                type="number"
                step="0.01"
                value={newStopInput}
                onChange={(e) => {
                  setNewStopInput(e.target.value);
                  setStopError(null);
                }}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
            </div>
            {stopError && (
              <p className="text-xs font-medium text-red-700 dark:text-red-400">{stopError}</p>
            )}
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setNewStopInput(stopModalTrade.entryPrice.toFixed(2))}
                className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
              >
                Set to Breakeven ({formatPrice(stopModalTrade.entryPrice, stopModalTrade.currency)})
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStopModalTrade(null)}
                  className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-medium rounded-md bg-teal-700 hover:bg-teal-800 text-white"
                >
                  Update Stop
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 2: +2R Sell Half & Move Stop to Breakeven */}
      {partialModalTrade && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Log partial profit exit"
        >
          <form
            onSubmit={submitPartialExit}
            className="w-full max-w-md p-6 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Take Partial Profit (+2R Half) — {partialModalTrade.ticker}
              </h3>
              <button
                type="button"
                onClick={() => setPartialModalTrade(null)}
                aria-label="Close modal"
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Handbook First Exit: at +2R, sell half and move the resting stop on the remaining shares up to entry (
              {formatPrice(partialModalTrade.entryPrice, partialModalTrade.currency)}).
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Exit Fill Price ({partialModalTrade.currency === 'USD' ? '$' : '£'})
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={partialPrice}
                  onChange={(e) => setPartialPrice(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Shares to Sell (of {partialModalTrade.sharesRemaining})
                </label>
                <input
                  type="number"
                  min={1}
                  max={partialModalTrade.sharesRemaining - 1}
                  required
                  value={partialShares}
                  onChange={(e) => setPartialShares(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Exit Date
              </label>
              <input
                type="date"
                value={partialDate}
                onChange={(e) => setPartialDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={moveStopToBe}
                onChange={(e) => setMoveStopToBe(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-700 text-teal-700"
              />
              <span>Automatically move remaining stop to breakeven ({formatPrice(partialModalTrade.entryPrice, partialModalTrade.currency)})</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPartialModalTrade(null)}
                className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-teal-700 hover:bg-teal-800 text-white"
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                <span>Record Partial Exit</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 3: Close Position */}
      {closeModalTrade && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Close trade"
        >
          <form
            onSubmit={submitCloseTrade}
            className="w-full max-w-lg p-6 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Close Position — {closeModalTrade.ticker} ({closeModalTrade.sharesRemaining} sh remaining)
              </h3>
              <button
                type="button"
                onClick={() => setCloseModalTrade(null)}
                aria-label="Close modal"
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Exit Fill Price ({closeModalTrade.currency === 'USD' ? '$' : '£'})
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={closePrice}
                  onChange={(e) => setClosePrice(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Exit Date
                </label>
                <input
                  type="date"
                  required
                  value={closeDate}
                  onChange={(e) => setCloseDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Exit Reason
                </label>
                <select
                  value={closeReason}
                  onChange={(e) => setCloseReason(e.target.value as ExitReason)}
                  className="w-full px-3 py-2 text-sm rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                >
                  {EXIT_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Highest R Reached (MFE)
                </label>
                <input
                  type="number"
                  step="0.05"
                  placeholder="e.g. 2.40"
                  value={closeHighestR}
                  onChange={(e) => setCloseHighestR(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={closeReason === 'Early Manual Override' ? false : closeRulesFollowed}
                disabled={closeReason === 'Early Manual Override'}
                onChange={(e) => setCloseRulesFollowed(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-700 text-teal-700"
              />
              <span>All handbook rules followed (following rules and losing is still a good trade)</span>
            </label>

            {(closeReason === 'Early Manual Override' || !closeRulesFollowed) && (
              <div className="p-3 rounded-md border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 space-y-2">
                <div className="flex items-center gap-2 text-xs font-medium text-amber-900 dark:text-amber-200">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>Override Reason (Logged to Rule-Break Audit)</span>
                </div>
                <input
                  type="text"
                  placeholder="Why did you exit early or deviate from the plan?"
                  value={closeOverrideReason}
                  onChange={(e) => setCloseOverrideReason(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs rounded-md bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 text-slate-900 dark:text-slate-100"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Post-Trade Review Notes
              </label>
              <textarea
                rows={2}
                value={closeNotes}
                onChange={(e) => setCloseNotes(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
            </div>

            {closeError && (
              <p className="text-xs font-medium text-red-700 dark:text-red-400">{closeError}</p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCloseModalTrade(null)}
                className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-medium rounded-md bg-teal-700 hover:bg-teal-800 text-white"
              >
                Close &amp; Update Equity
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
