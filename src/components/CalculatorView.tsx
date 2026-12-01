import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import {
  AccountSettings,
  CalcInputs,
  CalculatorPrefill,
  OverrideLogEntry,
  RiskBrakeStatus,
  SetupType,
  TradeRecord,
} from '../types/trading';
import { SECTORS, SETUP_TYPES, SWING_CHECKLIST } from '../data/strategyHandbook';
import {
  calculatePosition,
  formatGbp,
  formatPrice,
  round2,
} from '../utils/tradingEngine';

interface CalculatorViewProps {
  settings: AccountSettings;
  brakes: RiskBrakeStatus;
  prefill?: CalculatorPrefill | null;
  onClearPrefill?: () => void;
  onLogTrade: (trade: TradeRecord, override?: OverrideLogEntry) => void;
}

export const CalculatorView: React.FC<CalculatorViewProps> = ({
  settings,
  brakes,
  prefill,
  onClearPrefill,
  onLogTrade,
}) => {
  const defaultRiskStr = String(
    brakes.effectiveRiskPercent > 0 ? brakes.effectiveRiskPercent : settings.baseRiskPercent
  );

  const [inputs, setInputs] = useState<CalcInputs>({
    ticker: '',
    pot: 'swing',
    sector: 'Technology',
    currency: 'USD',
    fxRate: settings.defaultFxRate,
    setupType: 'Pullback to 20 EMA',
    mode: 'capital-stop',
    entryPrice: '125.00',
    allocationPercent: '20',
    customRiskPercent: defaultRiskStr,
    chartStopPrice: '119.37',
    atr14: '3.20',
    nextResistance: '142.00',
    notes: '',
  });

  // Apply screener prefill whenever a candidate is sent from Setup Screener
  useEffect(() => {
    if (!prefill) return;
    setInputs((prev) => ({
      ...prev,
      ticker: prefill.ticker,
      pot: prefill.pot,
      sector: SECTORS.includes(prefill.sector) ? prefill.sector : prev.sector,
      currency: prefill.currency,
      fxRate: prefill.currency === 'GBP' ? 1 : settings.defaultFxRate,
      setupType: prefill.setupType,
      mode: 'chart-stop',
      entryPrice: prefill.entryPrice,
      chartStopPrice: prefill.chartStopPrice,
      atr14: prefill.atr14,
      nextResistance: prefill.nextResistance,
      notes: prefill.notes,
    }));
    onClearPrefill?.();
  }, [prefill, onClearPrefill, settings.defaultFxRate]);

  // Keep default FX / risk in sync if brakes change
  useEffect(() => {
    setInputs((prev) => ({
      ...prev,
      fxRate: prev.currency === 'GBP' ? 1 : settings.defaultFxRate,
      customRiskPercent: String(
        brakes.effectiveRiskPercent > 0 ? brakes.effectiveRiskPercent : settings.baseRiskPercent
      ),
    }));
  }, [brakes.effectiveRiskPercent, settings.defaultFxRate, settings.baseRiskPercent]);

  const [manualChecks, setManualChecks] = useState<Record<string, boolean>>({});
  const [showOverridePanel, setShowOverridePanel] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);

  const calc = useMemo(
    () =>
      calculatePosition(
        inputs,
        brakes.currentEquity,
        brakes.effectiveRiskPercent > 0 ? brakes.effectiveRiskPercent : settings.baseRiskPercent,
        settings
      ),
    [inputs, brakes.currentEquity, brakes.effectiveRiskPercent, settings]
  );

  const sectorConflict =
    inputs.sector !== '' && brakes.openSectors.includes(inputs.sector);
  const openSlotsFull = brakes.openCount >= settings.maxOpenTrades;
  const nasdaqLimitHit =
    inputs.pot === 'nasdaq' &&
    (brakes.nasdaqOpenCount >= 1 || brakes.nasdaqMonthCount >= settings.maxNasdaqPerMonth);

  // Determine automatic checklist evaluations
  const checklistStates = useMemo(() => {
    const map: Record<string, { checked: boolean; auto: boolean; failReason?: string }> = {};
    for (const item of SWING_CHECKLIST) {
      if (item.autoRule === 'stop-written') {
        const ok = calc.valid && calc.stopPrice > 0 && !calc.isRoundNumberStop;
        map[item.id] = {
          checked: ok,
          auto: true,
          failReason: !calc.valid
            ? 'Enter valid entry & stop'
            : calc.isRoundNumberStop
            ? 'Stop sits on a round number (.00/.50)'
            : undefined,
        };
      } else if (item.autoRule === 'size-cap') {
        const riskLimit =
          brakes.effectiveRiskPercent > 0 ? brakes.effectiveRiskPercent : settings.baseRiskPercent;
        const ok =
          calc.valid &&
          calc.shares >= 1 &&
          calc.potAllocationPercent <= settings.maxPositionPercent + 0.05 &&
          calc.actualRiskPercent <= riskLimit + 0.05;
        map[item.id] = {
          checked: ok,
          auto: true,
          failReason: !calc.valid
            ? 'Position not yet sized'
            : calc.actualRiskPercent > riskLimit + 0.05
            ? `Risk (${calc.actualRiskPercent}%) exceeds ${riskLimit}% limit`
            : calc.potAllocationPercent > settings.maxPositionPercent + 0.05
            ? `Allocation exceeds ${settings.maxPositionPercent}% cap`
            : undefined,
        };
      } else if (item.autoRule === 'reward-2r') {
        const ok = calc.valid && calc.passesRewardCheck === true;
        map[item.id] = {
          checked: ok,
          auto: true,
          failReason:
            calc.plannedRR === null
              ? 'Enter Next Resistance price to verify ≥ 2R'
              : calc.plannedRR < 2
              ? `Only ${calc.plannedRR.toFixed(2)}R to resistance (need ≥ 2.0R)`
              : undefined,
        };
      } else if (item.autoRule === 'open-sector') {
        const ok = !openSlotsFull && !sectorConflict && !nasdaqLimitHit;
        map[item.id] = {
          checked: ok,
          auto: true,
          failReason: openSlotsFull
            ? `Already at max ${settings.maxOpenTrades} open trades`
            : sectorConflict
            ? `Already holding an open ${inputs.sector} position`
            : nasdaqLimitHit
            ? 'Nasdaq ETF limit reached (max 1 open, 2/month)'
            : undefined,
        };
      } else if (item.autoRule === 'loss-limit') {
        map[item.id] = {
          checked: !brakes.isTradingPaused,
          auto: true,
          failReason: brakes.pauseReason || undefined,
        };
      } else if (item.id === 'journal-started') {
        const ok = inputs.ticker.trim().length > 0 && calc.valid;
        map[item.id] = {
          checked: ok,
          auto: true,
          failReason: !inputs.ticker.trim() ? 'Enter a ticker symbol' : undefined,
        };
      } else {
        map[item.id] = {
          checked: Boolean(manualChecks[item.id]),
          auto: false,
        };
      }
    }
    return map;
  }, [
    calc,
    brakes,
    settings,
    openSlotsFull,
    sectorConflict,
    nasdaqLimitHit,
    inputs.sector,
    inputs.ticker,
    manualChecks,
  ]);

  const totalChecked = Object.values(checklistStates).filter((s) => s.checked).length;
  const allChecksPassed = totalChecked === SWING_CHECKLIST.length;

  const handlePotChange = (pot: 'swing' | 'nasdaq') => {
    if (pot === 'nasdaq') {
      setInputs((prev) => ({
        ...prev,
        pot: 'nasdaq',
        ticker: prev.ticker || 'EQQQ',
        sector: 'Index ETF (Nasdaq-100)',
        currency: 'GBP',
        fxRate: 1,
        setupType: 'Nasdaq 50-Day Pullback',
      }));
    } else {
      setInputs((prev) => ({
        ...prev,
        pot: 'swing',
        ticker: prev.ticker === 'EQQQ' ? '' : prev.ticker,
        sector: prev.sector === 'Index ETF (Nasdaq-100)' ? 'Technology' : prev.sector,
        currency: 'USD',
        fxRate: settings.defaultFxRate,
        setupType: 'Pullback to 20 EMA',
      }));
    }
  };

  const handleNudgeRoundStop = () => {
    if (!calc.suggestedOffRoundStop) return;
    if (inputs.mode === 'chart-stop') {
      setInputs((prev) => ({
        ...prev,
        chartStopPrice: calc.suggestedOffRoundStop!.toFixed(2),
      }));
    } else {
      // Switch cleanly to chart-stop using the nudged price so the exact off-round stop locks in
      setInputs((prev) => ({
        ...prev,
        mode: 'chart-stop',
        chartStopPrice: calc.suggestedOffRoundStop!.toFixed(2),
      }));
    }
  };

  const commitTrade = (isOverride: boolean) => {
    setSubmitError(null);
    const ticker = inputs.ticker.trim().toUpperCase();
    if (!ticker) {
      setSubmitError('Enter a stock or ETF ticker before logging.');
      return;
    }
    if (!calc.valid) {
      setSubmitError(calc.error || 'Fix calculation inputs before logging.');
      return;
    }
    if (isOverride && overrideReason.trim().length < 8) {
      setSubmitError('Type a clear reason (at least 8 characters) for overriding handbook rules.');
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const tradeId = `trd-${Date.now()}`;
    const resistanceNum = parseFloat(inputs.nextResistance);
    const atrNum = parseFloat(inputs.atr14);

    const newTrade: TradeRecord = {
      id: tradeId,
      ticker,
      pot: inputs.pot,
      sector: inputs.sector,
      currency: inputs.currency,
      fxRate: inputs.currency === 'USD' ? Number(inputs.fxRate) || settings.defaultFxRate : 1,
      setupType: inputs.setupType,
      status: 'open',
      entryDate: today,
      entryPrice: calc.entryPrice,
      initialStop: calc.stopPrice,
      currentStop: calc.stopPrice,
      sharesInitial: calc.shares,
      sharesRemaining: calc.shares,
      riskGbp: calc.actualRiskGbp,
      positionCostGbp: calc.positionCostGbp,
      targetResistance: Number.isFinite(resistanceNum) && resistanceNum > 0 ? round2(resistanceNum) : null,
      plannedRR: calc.plannedRR,
      atrAtEntry: Number.isFinite(atrNum) && atrNum > 0 ? round2(atrNum) : null,
      partials: [],
      exitDate: null,
      exitPrice: null,
      exitReason: null,
      realizedPnlGbp: 0,
      resultR: 0,
      highestR: 0,
      rulesFollowed: !isOverride,
      checklistCount: totalChecked,
      checklistTotal: SWING_CHECKLIST.length,
      notes: inputs.notes.trim(),
    };

    let overrideEntry: OverrideLogEntry | undefined;
    if (isOverride) {
      const failedLabels = SWING_CHECKLIST.filter((c) => !checklistStates[c.id]?.checked)
        .map((c) => c.label)
        .slice(0, 2)
        .join('; ');
      overrideEntry = {
        id: `ov-${Date.now()}`,
        date: today,
        tradeId,
        ticker,
        type: 'rule-break',
        ruleAffected: failedLabels || 'Pre-trade checklist incomplete',
        reason: overrideReason.trim(),
        outcomeNote: 'Open position — score outcome against rules on exit.',
      };
    }

    onLogTrade(newTrade, overrideEntry);
    setInputs((prev) => ({ ...prev, ticker: '', notes: '' }));
    setManualChecks({});
    setShowOverridePanel(false);
    setOverrideReason('');
  };

  const handlePrimarySubmit = () => {
    setSubmitError(null);
    if (!inputs.ticker.trim()) {
      setSubmitError('Enter a ticker symbol (e.g. AAPL, NVDA, EQQQ) to log this trade.');
      return;
    }
    if (!calc.valid) {
      setSubmitError(calc.error || 'Verify entry and stop values.');
      return;
    }
    if (!allChecksPassed) {
      setShowOverridePanel(true);
      return;
    }
    commitTrade(false);
  };

  const currencySymbol = inputs.currency === 'USD' ? '$' : '£';

  return (
    <div className="space-y-6">
      {/* Header summary strip */}
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Position Sizing &amp; Automatic Stop-Loss Calculator
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Current Equity:{' '}
            <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
              {formatGbp(brakes.currentEquity)}
            </span>{' '}
            · Allowed Risk:{' '}
            <span className="font-mono tabular-nums font-medium text-teal-700 dark:text-teal-400">
              {brakes.effectiveRiskPercent}% ({formatGbp(brakes.currentEquity * (brakes.effectiveRiskPercent / 100))})
            </span>{' '}
            · Max Position Cap ({settings.maxPositionPercent}%):{' '}
            <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
              {formatGbp(brakes.currentEquity * (settings.maxPositionPercent / 100))}
            </span>
          </p>
        </div>

        {/* Calculation Mode Switcher */}
        <div
          className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700"
          role="tablist"
          aria-label="Calculation mode"
        >
          <button
            role="tab"
            aria-selected={inputs.mode === 'capital-stop'}
            onClick={() => setInputs((p) => ({ ...p, mode: 'capital-stop' }))}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              inputs.mode === 'capital-stop'
                ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Auto Stop from Capital %
          </button>
          <button
            role="tab"
            aria-selected={inputs.mode === 'chart-stop'}
            onClick={() => setInputs((p) => ({ ...p, mode: 'chart-stop' }))}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              inputs.mode === 'chart-stop'
                ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Size from Chart Stop
          </button>
        </div>
      </div>

      {/* Main 2-Column Workbench */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT: Calculator Inputs & Live Output */}
        <div className="xl:col-span-7 space-y-6">
          {/* Input Card */}
          <section className="p-6 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Trade Parameters
                </h2>
              </div>

              {/* Pot Toggle */}
              <div className="inline-flex items-center p-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => handlePotChange('swing')}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    inputs.pot === 'swing'
                      ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  Pot 2 · Swing Stock
                </button>
                <button
                  type="button"
                  onClick={() => handlePotChange('nasdaq')}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    inputs.pot === 'nasdaq'
                      ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  Pot 3 · Nasdaq ETF
                </button>
              </div>
            </div>

            {/* Mode Explainer */}
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {inputs.mode === 'capital-stop'
                ? 'Automatic Capital-% Stop Mode: enter your Entry Price, desired capital allocation (≤ 25% of pot), and Risk % of Capital. Meridian Desk automatically solves for exact shares and your exact stop-loss price.'
                : 'Handbook Chart-Stop Mode (Kovner rule): the chart sets the stop below the pullback low, and exact share count is derived from your £ risk budget divided by (Entry − Stop).'}
            </p>

            {/* Row 1: Ticker, Sector, Setup */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="calc-ticker"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Ticker
                </label>
                <input
                  id="calc-ticker"
                  type="text"
                  placeholder={inputs.pot === 'nasdaq' ? 'EQQQ' : 'e.g. NVDA'}
                  value={inputs.ticker}
                  onChange={(e) =>
                    setInputs((p) => ({ ...p, ticker: e.target.value.toUpperCase() }))
                  }
                  className="w-full px-3 py-2 text-sm font-mono uppercase rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                />
              </div>

              <div>
                <label
                  htmlFor="calc-sector"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Sector
                </label>
                <select
                  id="calc-sector"
                  value={inputs.sector}
                  onChange={(e) => setInputs((p) => ({ ...p, sector: e.target.value }))}
                  className="w-full px-3 py-2 text-sm rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                >
                  {SECTORS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                {sectorConflict && (
                  <p className="mt-1 text-[11px] font-medium text-red-700 dark:text-red-400">
                    Duplicate sector: open position already held
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="calc-setup"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Setup Type
                </label>
                <select
                  id="calc-setup"
                  value={inputs.setupType}
                  onChange={(e) =>
                    setInputs((p) => ({ ...p, setupType: e.target.value as SetupType }))
                  }
                  className="w-full px-3 py-2 text-sm rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                >
                  {SETUP_TYPES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Row 2: Currency, FX Rate, Risk % */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="calc-currency"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Stock Currency
                </label>
                <select
                  id="calc-currency"
                  value={inputs.currency}
                  onChange={(e) => {
                    const next = e.target.value as 'USD' | 'GBP';
                    setInputs((p) => ({
                      ...p,
                      currency: next,
                      fxRate: next === 'GBP' ? 1 : settings.defaultFxRate,
                    }));
                  }}
                  className="w-full px-3 py-2 text-sm rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                >
                  <option value="USD">USD ($) — US Equities</option>
                  <option value="GBP">GBP (£) — UK / LSE ETFs</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="calc-fx"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  GBP / USD Rate
                </label>
                <input
                  id="calc-fx"
                  type="number"
                  step="0.01"
                  disabled={inputs.currency === 'GBP'}
                  value={inputs.currency === 'GBP' ? 1 : inputs.fxRate}
                  onChange={(e) =>
                    setInputs((p) => ({ ...p, fxRate: parseFloat(e.target.value) || 1.27 }))
                  }
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 disabled:opacity-50"
                />
              </div>

              <div>
                <label
                  htmlFor="calc-risk"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Capital Risk % (1R)
                </label>
                <input
                  id="calc-risk"
                  type="number"
                  step="0.25"
                  min="0.1"
                  max="5"
                  value={inputs.customRiskPercent}
                  onChange={(e) =>
                    setInputs((p) => ({ ...p, customRiskPercent: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
                <p className="mt-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  Budget: {formatGbp(calc.plannedRiskGbp)}
                </p>
              </div>
            </div>

            {/* Row 3: Entry + Mode-Specific Field */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="calc-entry"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Planned Entry Price ({currencySymbol})
                </label>
                <input
                  id="calc-entry"
                  type="number"
                  step="0.01"
                  min="0"
                  value={inputs.entryPrice}
                  onChange={(e) => setInputs((p) => ({ ...p, entryPrice: e.target.value }))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Buy-stop 1 tick above the turn-up candle’s high
                </p>
              </div>

              {inputs.mode === 'capital-stop' ? (
                <div>
                  <label
                    htmlFor="calc-alloc"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Target Position Size (% of Pot · max {settings.maxPositionPercent}%)
                  </label>
                  <input
                    id="calc-alloc"
                    type="number"
                    step="1"
                    min="5"
                    max="25"
                    value={inputs.allocationPercent}
                    onChange={(e) =>
                      setInputs((p) => ({ ...p, allocationPercent: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  />
                  <p className="mt-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    Target capital: {formatGbp(brakes.currentEquity * (Math.min(25, parseFloat(inputs.allocationPercent) || 0) / 100))}
                  </p>
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="calc-stop"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Technical Stop-Loss Price ({currencySymbol})
                  </label>
                  <input
                    id="calc-stop"
                    type="number"
                    step="0.01"
                    min="0"
                    value={inputs.chartStopPrice}
                    onChange={(e) =>
                      setInputs((p) => ({ ...p, chartStopPrice: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  />
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    Just below the pullback low, never on .00 / .50
                  </p>
                </div>
              )}
            </div>

            {/* Row 4: Optional Next Resistance + ATR(14) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800/80">
              <div>
                <label
                  htmlFor="calc-resistance"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Next Overhead Resistance ({currencySymbol}) — ≥ 2R Gate
                </label>
                <input
                  id="calc-resistance"
                  type="number"
                  step="0.01"
                  placeholder="Optional"
                  value={inputs.nextResistance}
                  onChange={(e) =>
                    setInputs((p) => ({ ...p, nextResistance: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="calc-atr"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  14-Day ATR ({currencySymbol}) — App Spec Helper
                </label>
                <input
                  id="calc-atr"
                  type="number"
                  step="0.01"
                  placeholder="Optional"
                  value={inputs.atr14}
                  onChange={(e) => setInputs((p) => ({ ...p, atr14: e.target.value }))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            {/* Setup Thesis Notes */}
            <div>
              <label
                htmlFor="calc-notes"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Setup Thesis &amp; Chart Context
              </label>
              <textarea
                id="calc-notes"
                rows={2}
                placeholder="e.g. 5-day light-volume pullback to rising 20 EMA, hammer close, RS above 50-day..."
                value={inputs.notes}
                onChange={(e) => setInputs((p) => ({ ...p, notes: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              />
            </div>
          </section>

          {/* Live Calculation Output Panel */}
          <section className="p-6 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Calculated Order &amp; Risk Plan
              </h2>
              {calc.valid && (
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  Risk/share: {formatPrice(calc.riskPerShareNative, inputs.currency)} ({calc.stopDistancePercent.toFixed(2)}%)
                </span>
              )}
            </div>

            {!calc.valid ? (
              <p className="text-sm text-amber-800 dark:text-amber-300 py-4">{calc.error}</p>
            ) : (
              <>
                {/* 4 Primary Order Numbers */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-5">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Exact Shares</p>
                    <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
                      {calc.shares}
                    </p>
                    <p className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {calc.potCapBound ? '25% pot cap bound' : 'Rounded down'}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {inputs.mode === 'capital-stop' ? 'Auto Stop-Loss' : 'Hard Stop-Loss'}
                    </p>
                    <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-red-700 dark:text-red-400">
                      {formatPrice(calc.stopPrice, inputs.currency)}
                    </p>
                    <p className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      -{calc.stopDistancePercent.toFixed(2)}%
                      {calc.atrMultiple !== null ? ` · ${calc.atrMultiple.toFixed(2)} ATR` : ''}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Actual £ Risk</p>
                    <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
                      {formatGbp(calc.actualRiskGbp)}
                    </p>
                    <p className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {calc.actualRiskPercent.toFixed(2)}% of equity
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Position Cost</p>
                    <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
                      {formatGbp(calc.positionCostGbp)}
                    </p>
                    <p className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {calc.potAllocationPercent.toFixed(1)}% of pot
                      {inputs.currency === 'USD'
                        ? ` · ${formatPrice(calc.positionCostNative, 'USD')}`
                        : ''}
                    </p>
                  </div>
                </div>

                {/* Warnings: Round Number & ATR */}
                {calc.isRoundNumberStop && calc.suggestedOffRoundStop && (
                  <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-md border border-amber-300 dark:border-amber-800/80 bg-amber-50/70 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700 dark:text-amber-400" />
                      <span>
                        Stop sits on a round number ({formatPrice(calc.stopPrice, inputs.currency)}). Murphy/Kovner rule: place stops beyond round numbers, never on them.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleNudgeRoundStop}
                      className="px-2.5 py-1 text-xs font-medium rounded border border-amber-400 dark:border-amber-700 bg-white dark:bg-slate-900 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-colors whitespace-nowrap"
                    >
                      Nudge to {formatPrice(calc.suggestedOffRoundStop, inputs.currency)}
                    </button>
                  </div>
                )}

                {calc.atrWarning && (
                  <div className="flex items-start gap-2 p-3.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs text-slate-700 dark:text-slate-300">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                    <div>
                      <p>{calc.atrWarning}</p>
                      {calc.appSpecSuggestedStop !== null && calc.appSpecSuggestedStop > 0 && (
                        <p className="mt-0.5 text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          App Spec v1 reference stop (lower of Entry − 2 ATR and Low − 0.25 ATR):{' '}
                          {formatPrice(calc.appSpecSuggestedStop, inputs.currency)}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* R-Multiple Execution Ladder */}
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex items-baseline justify-between mb-3">
                    <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Handbook Exit &amp; R-Multiple Ladder
                    </h3>
                    {calc.plannedRR !== null && (
                      <span
                        className={`text-xs font-mono tabular-nums font-medium ${
                          calc.passesRewardCheck
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        Room to resistance: {calc.plannedRR.toFixed(2)}R{' '}
                        {calc.passesRewardCheck ? '(Pass ≥ 2R)' : '(Fail < 2R)'}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
                      <p className="text-slate-500 dark:text-slate-400">+1R · Time Stop</p>
                      <p className="mt-1 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {formatPrice(calc.target1R, inputs.currency)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        Must hit within {inputs.pot === 'nasdaq' ? settings.nasdaqTimeStopDays : settings.timeStopDays}d
                      </p>
                    </div>

                    <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
                      <p className="text-slate-500 dark:text-slate-400">+1.5R · Spec BE</p>
                      <p className="mt-1 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {formatPrice(calc.target15R, inputs.currency)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        App Spec stop to entry
                      </p>
                    </div>

                    <div className="p-3 rounded-md bg-teal-50/60 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-900/70">
                      <p className="text-teal-800 dark:text-teal-300 font-medium">+2R · Sell Half</p>
                      <p className="mt-1 font-mono tabular-nums font-semibold text-teal-900 dark:text-teal-200">
                        {formatPrice(calc.target2R, inputs.currency)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-teal-700 dark:text-teal-400">
                        Sell {Math.max(1, Math.floor(calc.shares / 2))} sh · Stop → Entry
                      </p>
                    </div>

                    <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
                      <p className="text-slate-500 dark:text-slate-400">+3R · Runner</p>
                      <p className="mt-1 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {formatPrice(calc.target3R, inputs.currency)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        Trail on {inputs.pot === 'nasdaq' ? '50-day' : '20-day'} close
                      </p>
                    </div>
                  </div>
                </div>
              </>
            )}
          </section>
        </div>

        {/* RIGHT: 12-Point Swing Pre-Trade Checklist & Commit Action */}
        <section className="xl:col-span-5 p-6 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-5">
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                12-Point Swing Pre-Trade Checklist
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Every box ticked, or no trade (Pots 2 &amp; 3, never the ISA)
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`text-xs font-mono tabular-nums font-semibold ${
                  allChecksPassed
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                {totalChecked} / {SWING_CHECKLIST.length}
              </span>
              <button
                type="button"
                onClick={() => {
                  setManualChecks({});
                  setShowOverridePanel(false);
                }}
                title="Reset manual ticks"
                aria-label="Reset manual checklist items"
                className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {SWING_CHECKLIST.map((item, idx) => {
              const state = checklistStates[item.id];
              const isChecked = state?.checked ?? false;
              const isAuto = state?.auto ?? false;

              return (
                <div key={item.id} className="py-2.5 flex items-start gap-3">
                  {isAuto ? (
                    <div
                      className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                        isChecked
                          ? 'bg-teal-700 dark:bg-teal-600 border-teal-700 dark:border-teal-600 text-white'
                          : 'bg-slate-50 dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-transparent'
                      }`}
                      aria-label={isChecked ? 'Automatically passed' : 'Automatically failed'}
                    >
                      <Check className="w-3 h-3" />
                    </div>
                  ) : (
                    <input
                      id={`chk-${item.id}`}
                      type="checkbox"
                      checked={isChecked}
                      onChange={(e) =>
                        setManualChecks((prev) => ({
                          ...prev,
                          [item.id]: e.target.checked,
                        }))
                      }
                      className="mt-0.5 w-4 h-4 rounded border-slate-300 dark:border-slate-700 text-teal-700 focus:ring-teal-600 cursor-pointer shrink-0"
                    />
                  )}

                  <div className="min-w-0 flex-1">
                    <label
                      htmlFor={isAuto ? undefined : `chk-${item.id}`}
                      className={`block text-xs leading-snug ${
                        isAuto ? '' : 'cursor-pointer'
                      } ${
                        isChecked
                          ? 'text-slate-900 dark:text-slate-100 font-medium'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500 mr-1.5">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      {item.label}
                    </label>
                    {isAuto && state?.failReason ? (
                      <p className="mt-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                        {state.failReason}
                      </p>
                    ) : (
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {isAuto ? 'Auto-verified by rules engine' : item.handbookNote}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Submit error */}
          {submitError && (
            <div className="p-3 rounded-md border border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/30 text-xs text-red-800 dark:text-red-300">
              {submitError}
            </div>
          )}

          {/* Override panel if user attempts to log with unchecked items */}
          {showOverridePanel && !allChecksPassed && (
            <div className="p-4 rounded-md border border-amber-300 dark:border-amber-800/80 bg-amber-50/60 dark:bg-amber-950/30 space-y-3">
              <div className="flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-700 dark:text-amber-400 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-amber-950 dark:text-amber-200">
                    Checklist Incomplete ({totalChecked}/{SWING_CHECKLIST.length}) — Rule Override Required
                  </p>
                  <p className="text-[11px] text-amber-800 dark:text-amber-300 mt-0.5">
                    Handbook guardrail: logging a trade without all 12 checks requires a typed reason and will be recorded in your Rule-Break &amp; Override Log.
                  </p>
                </div>
              </div>
              <textarea
                rows={2}
                placeholder="Explain why you are overriding the checklist (logged for quarterly audit)..."
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-md bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 text-slate-900 dark:text-slate-100"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowOverridePanel(false)}
                  className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel &amp; Wait
                </button>
                <button
                  type="button"
                  onClick={() => commitTrade(true)}
                  className="px-3 py-1.5 text-xs font-medium rounded-md bg-amber-700 hover:bg-amber-800 text-white"
                >
                  Log as Rule Override
                </button>
              </div>
            </div>
          )}

          {/* Primary Log Action */}
          <div className="pt-2">
            <button
              type="button"
              onClick={handlePrimarySubmit}
              disabled={!calc.valid}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-md bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-40 disabled:cursor-not-allowed text-white transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {allChecksPassed
                  ? `Log Clean Trade (${inputs.ticker || 'Enter Ticker'})`
                  : `Log Trade to Ledger (${totalChecked}/${SWING_CHECKLIST.length} checks)`}
              </span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
