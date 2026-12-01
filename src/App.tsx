import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Calculator,
  Eye,
  EyeOff,
  LayoutDashboard,
  Link2,
  ListChecks,
  Menu,
  Moon,
  Plus,
  Radar,
  RotateCcw,
  Shield,
  Sun,
  X,
} from 'lucide-react';
import {
  AccountSettings,
  CalculatorPrefill,
  DailyRoutineState,
  IbkrPosition,
  IbkrSyncPayload,
  IntegrationStatus,
  OverrideLogEntry,
  TradeRecord,
  WorkspaceTab,
} from './types/trading';
import {
  DEFAULT_SETTINGS,
  SAMPLE_OVERRIDES,
  SAMPLE_TRADES,
} from './data/strategyHandbook';
import {
  computePerformanceMetrics,
  computeRiskBrakes,
  formatGbp,
  round2,
} from './utils/tradingEngine';
import { OverviewView } from './components/OverviewView';
import { ScreenerView } from './components/ScreenerView';
import { CalculatorView } from './components/CalculatorView';
import { TradeLogView } from './components/TradeLogView';
import { PortfolioSyncView } from './components/PortfolioSyncView';
import { ChartGuideView } from './components/ChartGuideView';
import { RulesGuardrailsView } from './components/RulesGuardrailsView';

const STORAGE_KEYS = {
  trades: 'meridian_trades_v1',
  settings: 'meridian_settings_v1',
  overrides: 'meridian_overrides_v1',
  routine: 'meridian_routine_v1',
  quiet: 'meridian_quiet_v1',
  theme: 'meridian_theme_v1',
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const NAV_ITEMS: { id: WorkspaceTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'screener', label: 'Setup Screener', icon: Radar },
  { id: 'calculator', label: 'Position Calculator', icon: Calculator },
  { id: 'tradelog', label: 'Trade Log', icon: ListChecks },
  { id: 'portfolio', label: 'IBKR Sync', icon: Link2 },
  { id: 'guide', label: 'Chart & Indicators', icon: BookOpen },
  { id: 'rules', label: 'Rules & Guardrails', icon: Shield },
];

const TAB_TITLES: Record<WorkspaceTab, string> = {
  overview: 'Overview & Milestone',
  screener: 'Setup Screener',
  calculator: 'Position Calculator',
  tradelog: 'Trade Log',
  portfolio: 'IBKR Portfolio Sync',
  guide: 'Chart & Indicator Guide',
  rules: 'Rules & Guardrails',
};

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [settings, setSettings] = useState<AccountSettings>(() =>
    readStorage<AccountSettings>(STORAGE_KEYS.settings, DEFAULT_SETTINGS)
  );
  const [trades, setTrades] = useState<TradeRecord[]>(() =>
    readStorage<TradeRecord[]>(STORAGE_KEYS.trades, [])
  );
  const [overrides, setOverrides] = useState<OverrideLogEntry[]>(() =>
    readStorage<OverrideLogEntry[]>(STORAGE_KEYS.overrides, [])
  );
  const [routine, setRoutine] = useState<DailyRoutineState>(() =>
    readStorage<DailyRoutineState>(STORAGE_KEYS.routine, {
      dateKey: new Date().toISOString().slice(0, 10),
      completedIds: [],
    })
  );
  const [quietMode, setQuietMode] = useState<boolean>(() =>
    readStorage<boolean>(STORAGE_KEYS.quiet, false)
  );
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.theme) === 'dark';
    } catch {
      return false;
    }
  });

  const [toast, setToast] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [integrationStatus, setIntegrationStatus] = useState<IntegrationStatus | null>(null);
  const [calcPrefill, setCalcPrefill] = useState<CalculatorPrefill | null>(null);
  const [ibkrPayload, setIbkrPayload] = useState<IbkrSyncPayload | null>(null);
  const [ibkrLoading, setIbkrLoading] = useState(false);
  const [ibkrProgressMsg, setIbkrProgressMsg] = useState<string | null>(null);
  const [ibkrError, setIbkrError] = useState<string | null>(null);
  const ibkrRunIdRef = useRef(0);
  const autoAppliedNavRef = useRef(false);

  const parseJsonSafe = async (res: Response): Promise<Record<string, unknown>> => {
    const raw = await res.text();
    try {
      return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    } catch {
      throw new Error(`Server returned HTTP ${res.status} (non-JSON response).`);
    }
  };

  const fetchIntegrationStatus = async () => {
    try {
      const res = await fetch('/api/integrations/status');
      if (res.ok) {
        const data = (await res.json()) as IntegrationStatus;
        setIntegrationStatus(data);
      }
    } catch {
      // Backend status unavailable
    }
  };

  const applyIbkrPayload = useCallback(
    (nextPayload: IbkrSyncPayload) => {
      setIbkrPayload(nextPayload);
      if (
        !autoAppliedNavRef.current &&
        nextPayload.account.netAssetValue > 0 &&
        trades.length === 0 &&
        settings.startingCapital === DEFAULT_SETTINGS.startingCapital
      ) {
        autoAppliedNavRef.current = true;
        setSettings((prev) => ({
          ...prev,
          startingCapital: nextPayload.account.netAssetValue,
        }));
      }
    },
    [trades.length, settings.startingCapital]
  );

  const runIbkrSync = useCallback(
    async (forceRefresh = false) => {
      const runId = ++ibkrRunIdRef.current;
      setIbkrLoading(true);
      setIbkrError(null);
      setIbkrProgressMsg('Requesting Flex statement from IBKR...');
      try {
        const startRes = await fetch(`/api/ibkr/sync/start${forceRefresh ? '?refresh=1' : ''}`);
        const startData = await parseJsonSafe(startRes);
        if (!startRes.ok) {
          setIbkrError(String(startData.error || 'Could not start IBKR Flex sync.'));
          return;
        }

        if (startData.status === 'ready' && startData.payload) {
          if (ibkrRunIdRef.current === runId) {
            applyIbkrPayload(startData.payload as IbkrSyncPayload);
          }
          return;
        }

        const ref = String(startData.referenceCode || '');
        if (!ref) {
          setIbkrError('IBKR did not return a Flex reference code.');
          return;
        }

        for (let attempt = 1; attempt <= 15; attempt++) {
          if (ibkrRunIdRef.current !== runId) return;
          setIbkrProgressMsg(`IBKR is compiling your Flex statement (check ${attempt}/15)...`);
          await new Promise((r) => setTimeout(r, 3000));
          if (ibkrRunIdRef.current !== runId) return;

          const pollRes = await fetch(`/api/ibkr/sync/poll?ref=${encodeURIComponent(ref)}`);
          const pollData = await parseJsonSafe(pollRes);
          if (!pollRes.ok) {
            setIbkrError(String(pollData.error || 'Could not retrieve IBKR Flex statement.'));
            return;
          }
          if (pollData.status === 'ready' && pollData.payload) {
            applyIbkrPayload(pollData.payload as IbkrSyncPayload);
            return;
          }
        }

        setIbkrError(
          'IBKR is taking longer than expected to compile your statement. Click Sync IBKR to retry.'
        );
      } catch (err) {
        setIbkrError(
          err instanceof Error
            ? err.message
            : 'Network error while contacting the IBKR Flex sync proxy.'
        );
      } finally {
        if (ibkrRunIdRef.current === runId) {
          setIbkrLoading(false);
          setIbkrProgressMsg(null);
        }
      }
    },
    [applyIbkrPayload]
  );

  const handleUploadIbkrXml = useCallback(
    async (file: File) => {
      setIbkrLoading(true);
      setIbkrError(null);
      setIbkrProgressMsg('Parsing uploaded Flex XML...');
      try {
        const xml = await file.text();
        const res = await fetch('/api/ibkr/parse-xml', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ xml }),
        });
        const data = await parseJsonSafe(res);
        if (!res.ok) {
          setIbkrError(String(data.error || 'Could not parse uploaded IBKR XML file.'));
        } else {
          applyIbkrPayload(data as unknown as IbkrSyncPayload);
          showToast('Loaded IBKR Flex XML statement.');
        }
      } catch (err) {
        setIbkrError(err instanceof Error ? err.message : 'Could not read uploaded XML file.');
      } finally {
        setIbkrLoading(false);
        setIbkrProgressMsg(null);
      }
    },
    [applyIbkrPayload]
  );

  useEffect(() => {
    void fetchIntegrationStatus();
    return () => {
      ibkrRunIdRef.current++;
    };
  }, []);

  useEffect(() => {
    if (integrationStatus?.ibkr.configured && !ibkrPayload && !ibkrLoading) {
      void runIbkrSync(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [integrationStatus?.ibkr.configured]);

  const showToast = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // Persist to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.trades, JSON.stringify(trades));
    } catch {}
  }, [trades]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
    } catch {}
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.overrides, JSON.stringify(overrides));
    } catch {}
  }, [overrides]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.routine, JSON.stringify(routine));
    } catch {}
  }, [routine]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.quiet, JSON.stringify(quietMode));
    } catch {}
  }, [quietMode]);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      try {
        localStorage.setItem(STORAGE_KEYS.theme, 'dark');
      } catch {}
    } else {
      root.classList.remove('dark');
      try {
        localStorage.setItem(STORAGE_KEYS.theme, 'light');
      } catch {}
    }
  }, [darkMode]);

  const brakes = useMemo(() => computeRiskBrakes(trades, settings), [trades, settings]);
  const metrics = useMemo(
    () => computePerformanceMetrics(trades, overrides, settings),
    [trades, overrides, settings]
  );
  const openTrades = useMemo(
    () => trades.filter((t) => t.status !== 'closed'),
    [trades]
  );

  const handleLogTrade = (trade: TradeRecord, override?: OverrideLogEntry) => {
    setTrades((prev) => [trade, ...prev]);
    if (override) {
      setOverrides((prev) => [override, ...prev]);
      showToast(`Logged ${trade.ticker} with rule override recorded.`);
    } else {
      showToast(`Logged clean ${trade.ticker} position (${trade.sharesInitial} sh).`);
    }
    setActiveTab('tradelog');
  };

  const handleUpdateTrade = (updated: TradeRecord, override?: OverrideLogEntry) => {
    setTrades((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    if (override) {
      setOverrides((prev) => [override, ...prev]);
    }
    if (updated.status === 'closed') {
      showToast(`Closed ${updated.ticker} · Equity now ${formatGbp(metrics.currentEquity + (updated.realizedPnlGbp - (trades.find((x) => x.id === updated.id)?.realizedPnlGbp || 0)))}.`);
    } else if (updated.status === 'partial') {
      showToast(`Recorded partial exit on ${updated.ticker} and updated stop.`);
    } else {
      showToast(`Raised stop-loss on ${updated.ticker}.`);
    }
  };

  const handleDeleteTrade = (tradeId: string) => {
    setTrades((prev) => prev.filter((t) => t.id !== tradeId));
    showToast('Trade removed from ledger.');
  };

  const buildTradeFromIbkrPosition = (pos: IbkrPosition): TradeRecord => {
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

    const placeholderStop = round2(pos.costBasisPrice * 0.95);
    const riskGbp = round2(((pos.costBasisPrice - placeholderStop) * pos.quantity) / fx);
    const costGbp = round2((pos.costBasisPrice * pos.quantity) / fx);

    return {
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
      notes: `Imported from IBKR (${ibkrPayload?.account.accountId || 'IBKR'}). Update your exact IBKR GTC hard stop in Trade Log if different from the 5% placeholder.`,
    };
  };

  const handleImportIbkrPosition = (pos: IbkrPosition) => {
    const existingOpen = new Set(
      trades.filter((t) => t.status !== 'closed').map((t) => t.ticker.toUpperCase())
    );
    if (existingOpen.has(pos.symbol.toUpperCase())) return;
    const trade = buildTradeFromIbkrPosition(pos);
    setTrades((prev) => [trade, ...prev]);
    showToast(`Imported ${trade.ticker} from IBKR into your Trade Log.`);
  };

  const handleImportAllIbkrPositions = (positions: IbkrPosition[]) => {
    const existingOpen = new Set(
      trades.filter((t) => t.status !== 'closed').map((t) => t.ticker.toUpperCase())
    );
    const toImport = positions
      .filter((p) => !existingOpen.has(p.symbol.toUpperCase()))
      .map(buildTradeFromIbkrPosition);
    if (toImport.length === 0) return;
    setTrades((prev) => [...toImport, ...prev]);
    showToast(`Imported ${toImport.length} open IBKR position${toImport.length > 1 ? 's' : ''} into your Trade Log.`);
  };

  const handleLoadSampleData = () => {
    setTrades(SAMPLE_TRADES);
    setOverrides(SAMPLE_OVERRIDES);
    showToast('Loaded sample IBKR swing journal (6 trades).');
  };

  const handleResetClean = () => {
    setTrades([]);
    setOverrides([]);
    setConfirmClearOpen(false);
    showToast(`Ledger cleared back to clean ${formatGbp(settings.startingCapital)} balance.`);
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'Meridian Desk',
      settings,
      trades,
      overrides,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meridian-desk-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup JSON downloaded.');
  };

  const handleImportJson = (raw: string) => {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.trades)) {
        setTrades(parsed.trades);
      }
      if (parsed.settings && typeof parsed.settings.startingCapital === 'number') {
        setSettings({ ...DEFAULT_SETTINGS, ...parsed.settings });
      }
      if (Array.isArray(parsed.overrides)) {
        setOverrides(parsed.overrides);
      }
      showToast('Backup restored successfully.');
    } catch {
      showToast('Could not parse backup file. Ensure it is a valid Meridian Desk JSON.');
    }
  };

  const handleToggleRoutineTask = (taskId: string) => {
    setRoutine((prev) => {
      const exists = prev.completedIds.includes(taskId);
      return {
        dateKey: new Date().toISOString().slice(0, 10),
        completedIds: exists
          ? prev.completedIds.filter((id) => id !== taskId)
          : [...prev.completedIds, taskId],
      };
    });
  };

  const handleResetRoutine = () => {
    setRoutine({
      dateKey: new Date().toISOString().slice(0, 10),
      completedIds: [],
    });
  };

  const navigateTo = (tab: WorkspaceTab) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Brand Wordmark (single element) */}
      <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
        <button
          type="button"
          onClick={() => navigateTo('overview')}
          className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Meridian Desk
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation"
          className="lg:hidden p-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Primary Workspace Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`w-full flex items-center justify-between px-3 py-2 text-sm rounded-md transition-colors whitespace-nowrap ${
                active
                  ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 font-medium'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'tradelog' && openTrades.length > 0 && (
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {openTrades.length}/{settings.maxOpenTrades}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Account Pot Summary */}
      <div className="px-4 py-3.5 border-t border-slate-200 dark:border-slate-800 space-y-2">
        <div className="flex items-baseline justify-between text-xs">
          <span className="text-slate-500 dark:text-slate-400">Invest Pot</span>
          <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
            {formatGbp(metrics.currentEquity)}
          </span>
        </div>
        <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-teal-700 dark:bg-teal-500 transition-all duration-300"
            style={{ width: `${Math.min(100, Math.max(0, metrics.milestoneProgressPercent))}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
          <span>{metrics.milestoneProgressPercent.toFixed(0)}% to cap</span>
          <span>Goal {formatGbp(settings.milestoneTarget)}</span>
        </div>
      </div>

      {/* Workspace Controls (Quiet Mode, Theme, Reset) */}
      <div className="px-3 py-3 border-t border-slate-200 dark:border-slate-800 space-y-1">
        <button
          type="button"
          onClick={() => setQuietMode((q) => !q)}
          className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
        >
          <span className="flex items-center gap-2">
            {quietMode ? (
              <EyeOff className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
            ) : (
              <Eye className="w-3.5 h-3.5" />
            )}
            <span>Quiet Mode</span>
          </span>
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            {quietMode ? 'On' : 'Off'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setDarkMode((d) => !d)}
          className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
        >
          <span className="flex items-center gap-2">
            {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{darkMode ? 'Light Theme' : 'Dark Theme'}</span>
          </span>
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            {darkMode ? 'Dark' : 'Light'}
          </span>
        </button>

        {trades.length > 0 && (
          <div className="pt-1">
            {confirmClearOpen ? (
              <div className="flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900">
                <span className="text-[11px] text-red-800 dark:text-red-300">Reset to £4.5k?</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setConfirmClearOpen(false)}
                    className="px-1.5 py-0.5 text-[11px] text-slate-600 dark:text-slate-300"
                  >
                    No
                  </button>
                  <button
                    type="button"
                    onClick={handleResetClean}
                    className="px-1.5 py-0.5 text-[11px] font-medium rounded bg-red-700 text-white"
                  >
                    Yes
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearOpen(true)}
                className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-slate-500 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear Ledger to {formatGbp(settings.startingCapital)}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9]">
      {/* Fixed Desktop Sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 bg-white dark:bg-[#111827] border-r border-slate-200 dark:border-slate-800 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-[264px] max-w-[85vw] bg-white dark:bg-[#111827] border-r border-slate-200 dark:border-slate-800 h-full">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb Left + 1 Primary Action Right */}
        <header className="h-14 px-4 sm:px-8 flex items-center justify-between gap-4 bg-white dark:bg-[#111827] border-b border-slate-200 dark:border-slate-800 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-1.5 -ml-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-2 text-xs sm:text-sm min-w-0 whitespace-nowrap"
            >
              <span className="text-slate-500 dark:text-slate-400 hidden sm:inline">
                Interactive Brokers (IBKR)
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700 hidden sm:inline">
                /
              </span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                {TAB_TITLES[activeTab]}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activeTab !== 'calculator' ? (
              <button
                type="button"
                onClick={() => navigateTo('calculator')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Trade Plan</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigateTo('tradelog')}
                className="px-3.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                Open Trade Log
              </button>
            )}
          </div>
        </header>

        {/* Active Viewport */}
        <main className="flex-1 px-4 sm:px-8 py-6 sm:py-8 max-w-[1240px] w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewView
              metrics={metrics}
              brakes={brakes}
              openTrades={openTrades}
              settings={settings}
              quietMode={quietMode}
              onNavigate={navigateTo}
              onLoadSampleData={handleLoadSampleData}
              hasAnyTrades={trades.length > 0}
              ibkrConfigured={integrationStatus?.ibkr.configured ?? false}
              ibkrPayload={ibkrPayload}
              ibkrLoading={ibkrLoading}
              ibkrError={ibkrError}
              onSyncIbkr={() => void runIbkrSync(true)}
              onMatchIbkrNav={(navGbp) => {
                setSettings((prev) => ({
                  ...prev,
                  startingCapital: navGbp,
                }));
                showToast(`Synced Overview baseline to live IBKR NAV (${formatGbp(navGbp)}).`);
              }}
              onImportAllIbkrPositions={handleImportAllIbkrPositions}
            />
          )}

          {activeTab === 'screener' && (
            <ScreenerView
              integrationStatus={integrationStatus}
              brakes={brakes}
              openTrades={openTrades}
              onRefreshStatus={() => {
                void fetchIntegrationStatus();
                showToast('Checked environment secret status.');
              }}
              onSendToCalculator={(prefill) => {
                setCalcPrefill(prefill);
                setActiveTab('calculator');
                showToast(`Loaded ${prefill.ticker} setup into Position Calculator.`);
              }}
            />
          )}

          {activeTab === 'calculator' && (
            <CalculatorView
              settings={settings}
              brakes={brakes}
              prefill={calcPrefill}
              onClearPrefill={() => setCalcPrefill(null)}
              onLogTrade={handleLogTrade}
            />
          )}

          {activeTab === 'tradelog' && (
            <TradeLogView
              trades={trades}
              settings={settings}
              quietMode={quietMode}
              onUpdateTrade={handleUpdateTrade}
              onDeleteTrade={handleDeleteTrade}
              onExportJson={handleExportJson}
              onImportJson={handleImportJson}
              onNavigate={navigateTo}
            />
          )}

          {activeTab === 'portfolio' && (
            <PortfolioSyncView
              integrationStatus={integrationStatus}
              existingTrades={trades}
              quietMode={quietMode}
              payload={ibkrPayload}
              loading={ibkrLoading}
              progressMsg={ibkrProgressMsg}
              error={ibkrError}
              onSyncIbkr={(forceRefresh) => void runIbkrSync(forceRefresh)}
              onUploadXml={handleUploadIbkrXml}
              onRefreshStatus={() => {
                void fetchIntegrationStatus();
                showToast('Checked IBKR Flex secret status.');
              }}
              onImportPosition={handleImportIbkrPosition}
              onSyncLiveBalance={(totalValueGbp) => {
                setSettings((prev) => ({
                  ...prev,
                  startingCapital: totalValueGbp,
                }));
                showToast(`Updated pot baseline to live IBKR NAV (${formatGbp(totalValueGbp)}).`);
              }}
            />
          )}

          {activeTab === 'guide' && (
            <ChartGuideView
              routine={routine}
              onToggleRoutineTask={handleToggleRoutineTask}
              onResetRoutine={handleResetRoutine}
            />
          )}

          {activeTab === 'rules' && (
            <RulesGuardrailsView
              settings={settings}
              brakes={brakes}
              metrics={metrics}
              overrides={overrides}
              onSaveSettings={(next) => {
                setSettings(next);
                showToast('Quarterly plan parameters saved.');
              }}
              onAddOverride={(entry) => {
                setOverrides((prev) => [entry, ...prev]);
                showToast(`Override entry logged for ${entry.ticker}.`);
              }}
            />
          )}
        </main>
      </div>

      {/* Subtle Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium shadow-md border border-slate-700 dark:border-slate-300"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
