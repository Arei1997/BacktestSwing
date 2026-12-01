import React, { useState } from 'react';
import { Plus, RotateCcw, Save, ShieldCheck } from 'lucide-react';
import {
  AccountSettings,
  OverrideLogEntry,
  PerformanceMetrics,
  RiskBrakeStatus,
} from '../types/trading';
import { DEFAULT_SETTINGS } from '../data/strategyHandbook';
import { formatGbp } from '../utils/tradingEngine';

interface RulesGuardrailsViewProps {
  settings: AccountSettings;
  brakes: RiskBrakeStatus;
  metrics: PerformanceMetrics;
  overrides: OverrideLogEntry[];
  onSaveSettings: (next: AccountSettings) => void;
  onAddOverride: (entry: OverrideLogEntry) => void;
}

export const RulesGuardrailsView: React.FC<RulesGuardrailsViewProps> = ({
  settings,
  brakes,
  metrics,
  overrides,
  onSaveSettings,
  onAddOverride,
}) => {
  const [draft, setDraft] = useState<AccountSettings>(settings);
  const [savedFeedback, setSavedFeedback] = useState(false);

  // Manual signal-override form
  const [ovTicker, setOvTicker] = useState('');
  const [ovType, setOvType] = useState<OverrideLogEntry['type']>('signal-override');
  const [ovRule, setOvRule] = useState('');
  const [ovReason, setOvReason] = useState('');
  const [ovOutcome, setOvOutcome] = useState('');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      ...draft,
      lastReviewDate: new Date().toISOString().slice(0, 10),
    });
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 2500);
  };

  const handleResetDefaults = () => {
    setDraft(DEFAULT_SETTINGS);
    onSaveSettings(DEFAULT_SETTINGS);
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 2500);
  };

  const handleAddManualOverride = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ovTicker.trim() || !ovReason.trim()) return;
    onAddOverride({
      id: `ov-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      ticker: ovTicker.trim().toUpperCase(),
      type: ovType,
      ruleAffected: ovRule.trim() || 'System signal / checklist rule',
      reason: ovReason.trim(),
      outcomeNote: ovOutcome.trim() || 'Pending post-review score.',
    });
    setOvTicker('');
    setOvRule('');
    setOvReason('');
    setOvOutcome('');
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          Rules, Guardrails &amp; Override Audit
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Handbook rule: bracketed parameters change only at a quarterly review after 20–30 trades of evidence, never mid-trade
        </p>
      </div>

      {/* Top Grid: Risk Brakes Status + Quarterly Settings */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Quarterly-Review Bracketed Settings */}
        <form
          onSubmit={handleSave}
          className="xl:col-span-7 p-6 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Quarterly Plan Parameters (Bracketed Settings)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Last stamped: {settings.lastReviewDate} · {settings.versionLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetDefaults}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Handbook Defaults</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Starting Capital (£)
              </label>
              <input
                type="number"
                step="50"
                value={draft.startingCapital}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, startingCapital: parseFloat(e.target.value) || 4500 }))
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Milestone / Pot Cap (£)
              </label>
              <input
                type="number"
                step="50"
                value={draft.milestoneTarget}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, milestoneTarget: parseFloat(e.target.value) || 5000 }))
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Default GBP/USD FX
              </label>
              <input
                type="number"
                step="0.01"
                value={draft.defaultFxRate}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, defaultFxRate: parseFloat(e.target.value) || 1.27 }))
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Base Risk %
              </label>
              <input
                type="number"
                step="0.25"
                value={draft.baseRiskPercent}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, baseRiskPercent: parseFloat(e.target.value) || 1 }))
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Position Cap %
              </label>
              <input
                type="number"
                step="1"
                value={draft.maxPositionPercent}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, maxPositionPercent: parseFloat(e.target.value) || 25 }))
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Max Open Trades
              </label>
              <input
                type="number"
                step="1"
                value={draft.maxOpenTrades}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, maxOpenTrades: parseInt(e.target.value, 10) || 4 }))
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Time Stop (Days)
              </label>
              <input
                type="number"
                step="1"
                value={draft.timeStopDays}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, timeStopDays: parseInt(e.target.value, 10) || 10 }))
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Streak Brake (N)
              </label>
              <input
                type="number"
                step="1"
                value={draft.losingStreakTrigger}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    losingStreakTrigger: parseInt(e.target.value, 10) || 5,
                  }))
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Monthly Cap (-%)
              </label>
              <input
                type="number"
                step="0.5"
                value={draft.monthlyLossCapPercent}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    monthlyLossCapPercent: parseFloat(e.target.value) || 6,
                  }))
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                DD Half Risk (-%)
              </label>
              <input
                type="number"
                step="1"
                value={draft.drawdownHalfRiskPercent}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    drawdownHalfRiskPercent: parseFloat(e.target.value) || 10,
                  }))
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                DD Stop (-%)
              </label>
              <input
                type="number"
                step="1"
                value={draft.drawdownStopPercent}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    drawdownStopPercent: parseFloat(e.target.value) || 15,
                  }))
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-500 dark:text-slate-400">Plan Version:</label>
              <input
                type="text"
                value={draft.versionLabel}
                onChange={(e) => setDraft((d) => ({ ...d, versionLabel: e.target.value }))}
                className="px-2.5 py-1 text-xs rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 w-36"
              />
            </div>
            <div className="flex items-center gap-3">
              {savedFeedback && (
                <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  Saved
                </span>
              )}
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white transition-colors"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Plan Version</span>
              </button>
            </div>
          </div>
        </form>

        {/* Live Brake Summary */}
        <section className="xl:col-span-5 p-6 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="pb-3 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Non-Negotiable Stop &amp; Pot Guardrails
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Enforced automatically across Calculator and Trade Log
            </p>
          </div>

          <ul className="space-y-3 text-xs text-slate-700 dark:text-slate-300">
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
              <span>
                <strong>Ratchet-Only Hard Stops:</strong> Placed at IBKR (GTC) on fill; stops only ever move up. Averaging down is blocked.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
              <span>
                <strong>Pot Cap &amp; Money Flow:</strong> Active IBKR swing pot caps at {formatGbp(settings.milestoneTarget)}. Profits above cap move to your ISA at quarterly review; never refill after losses.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
              <span>
                <strong>No Leverage or Earnings Holds:</strong> Zero CFDs, spread bets, options, or margin. Exit all swing trades the day before earnings.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
              <span>
                <strong>Live Effective Risk:</strong>{' '}
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {brakes.effectiveRiskPercent}% ({formatGbp(brakes.currentEquity * (brakes.effectiveRiskPercent / 100))})
                </span>{' '}
                · Drawdown: -{brakes.drawdownPercent.toFixed(1)}%
              </span>
            </li>
          </ul>
        </section>
      </div>

      {/* Rule-Break & Override Log */}
      <section className="p-6 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-4 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Rule-Break &amp; Signal Override Log
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Tharp / Seykota rule: a mistake is breaking a rule, not losing money. Log every override and score it against the system.
            </p>
          </div>
          <div className="text-xs font-mono tabular-nums">
            <span className="text-slate-500 dark:text-slate-400">Rule-Adherence Score: </span>
            <span
              className={`font-semibold ${
                metrics.ruleAdherencePercent >= 90
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {metrics.ruleAdherencePercent.toFixed(0)}%
            </span>
          </div>
        </div>

        {/* Add Signal Override Entry */}
        <form
          onSubmit={handleAddManualOverride}
          className="grid grid-cols-1 md:grid-cols-12 gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80"
        >
          <input
            type="text"
            placeholder="Ticker (e.g. PLTR)"
            value={ovTicker}
            onChange={(e) => setOvTicker(e.target.value.toUpperCase())}
            className="md:col-span-2 px-3 py-1.5 text-xs font-mono uppercase rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
          />
          <select
            value={ovType}
            onChange={(e) => setOvType(e.target.value as OverrideLogEntry['type'])}
            className="md:col-span-2 px-3 py-1.5 text-xs rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
          >
            <option value="signal-override">Signal Override</option>
            <option value="rule-break">Rule Break</option>
            <option value="early-exit">Early Exit</option>
          </select>
          <input
            type="text"
            placeholder="Rule affected"
            value={ovRule}
            onChange={(e) => setOvRule(e.target.value)}
            className="md:col-span-3 px-3 py-1.5 text-xs rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
          />
          <input
            type="text"
            placeholder="Reason & system comparison..."
            value={ovReason}
            onChange={(e) => setOvReason(e.target.value)}
            className="md:col-span-3 px-3 py-1.5 text-xs rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
          />
          <button
            type="submit"
            className="md:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200 transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Log Entry</span>
          </button>
        </form>

        {/* Override Table */}
        {overrides.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
            No rule breaks or signal overrides logged — clean execution record.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 px-3">Ticker · Type</th>
                  <th className="py-2 px-3">Rule Affected</th>
                  <th className="py-2 px-3">Reason</th>
                  <th className="py-2 pl-3">Outcome vs System</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {overrides.map((entry) => (
                  <tr key={entry.id}>
                    <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {entry.date}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {entry.ticker}
                      </span>{' '}
                      <span
                        className={
                          entry.type === 'signal-override'
                            ? 'text-slate-500 dark:text-slate-400'
                            : 'text-amber-700 dark:text-amber-400 font-medium'
                        }
                      >
                        ·{' '}
                        {entry.type === 'rule-break'
                          ? 'Rule Break'
                          : entry.type === 'early-exit'
                          ? 'Early Exit'
                          : 'Signal Override'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                      {entry.ruleAffected}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">
                      {entry.reason}
                    </td>
                    <td className="py-2.5 pl-3 text-slate-600 dark:text-slate-400">
                      {entry.outcomeNote}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
