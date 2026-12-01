import {
  AccountSettings,
  BrakeItem,
  CalcInputs,
  CalcResult,
  EquityPoint,
  OverrideLogEntry,
  PerformanceMetrics,
  RiskBrakeStatus,
  SetupExpectancyRow,
  TradeRecord,
} from '../types/trading';

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function formatGbp(amount: number, showSign = false): string {
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString('en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (amount < 0) return `-£${formatted}`;
  if (showSign && amount > 0) return `+£${formatted}`;
  return `£${formatted}`;
}

export function formatPrice(amount: number, currency: 'USD' | 'GBP'): string {
  const symbol = currency === 'USD' ? '$' : '£';
  return `${symbol}${amount.toLocaleString('en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatR(r: number, showSign = true): string {
  const rounded = round2(r);
  if (showSign && rounded > 0) return `+${rounded.toFixed(2)}R`;
  return `${rounded.toFixed(2)}R`;
}

/**
 * Checks whether a stop sits directly on a whole (.00) or half (.50) round number.
 * Murphy & Kovner: round numbers act as magnets; put stops beyond them, never on them.
 */
export function isRoundNumberPrice(price: number): boolean {
  const cents = Math.round(price * 100) % 100;
  return cents === 0 || cents === 50;
}

export function suggestOffRoundStop(price: number): number {
  // Nudge 0.13 below a .00 or .50 level (or 0.03 for stocks under $20)
  const nudge = price < 20 ? 0.03 : 0.13;
  const candidate = round2(price - nudge);
  return candidate > 0 ? candidate : round2(price * 0.995);
}

/**
 * Dual-mode position sizing & automatic stop-loss engine:
 * - 'capital-stop': Given entry, desired capital allocation % (capped at 25%), and % capital risk (default 1%),
 *   automatically computes exact shares and the exact stop-loss price that limits loss to that % of capital.
 * - 'chart-stop': Given entry and technical pullback stop price, computes exact shares
 *   Shares = floor((£ risk × FX) ÷ (entry − stop)), capped at 25% of pot.
 */
export function calculatePosition(
  inputs: CalcInputs,
  currentEquity: number,
  effectiveRiskPercent: number,
  settings: AccountSettings
): CalcResult {
  const entry = parseFloat(inputs.entryPrice);
  const fx = inputs.currency === 'USD' ? Math.max(0.1, Number(inputs.fxRate) || settings.defaultFxRate) : 1;
  const riskPct = parseFloat(inputs.customRiskPercent);
  const activeRiskPct = Number.isFinite(riskPct) && riskPct > 0 ? riskPct : effectiveRiskPercent;
  const atr = parseFloat(inputs.atr14);
  const hasAtr = Number.isFinite(atr) && atr > 0;
  const resistance = parseFloat(inputs.nextResistance);
  const hasResistance = Number.isFinite(resistance) && resistance > 0;

  const emptyInvalid = (error: string): CalcResult => ({
    valid: false,
    error,
    entryPrice: Number.isFinite(entry) ? entry : 0,
    stopPrice: 0,
    shares: 0,
    riskPerShareNative: 0,
    stopDistancePercent: 0,
    plannedRiskGbp: round2(currentEquity * (activeRiskPct / 100)),
    actualRiskGbp: 0,
    actualRiskPercent: 0,
    positionCostNative: 0,
    positionCostGbp: 0,
    potAllocationPercent: 0,
    potCapBound: false,
    isRoundNumberStop: false,
    suggestedOffRoundStop: null,
    atrMultiple: null,
    atrWarning: null,
    appSpecSuggestedStop: null,
    target1R: 0,
    target15R: 0,
    target2R: 0,
    target3R: 0,
    plannedRR: null,
    passesRewardCheck: null,
  });

  if (!Number.isFinite(entry) || entry <= 0) {
    return emptyInvalid('Enter a valid entry price above 0.');
  }

  const plannedRiskGbp = round2(currentEquity * (activeRiskPct / 100));
  const plannedRiskNative = plannedRiskGbp * fx;
  const maxPositionGbp = currentEquity * (settings.maxPositionPercent / 100);
  const maxPositionNative = maxPositionGbp * fx;
  const maxSharesByCap = Math.floor(maxPositionNative / entry);

  if (maxSharesByCap < 1) {
    return emptyInvalid(
      `Share price exceeds the ${settings.maxPositionPercent}% pot cap (${formatGbp(maxPositionGbp)}).`
    );
  }

  let stopPrice = 0;
  let shares = 0;
  let potCapBound = false;

  if (inputs.mode === 'capital-stop') {
    const rawAlloc = parseFloat(inputs.allocationPercent);
    if (!Number.isFinite(rawAlloc) || rawAlloc <= 0) {
      return emptyInvalid('Enter a target capital allocation % (e.g. 20%).');
    }
    const cappedAlloc = Math.min(rawAlloc, settings.maxPositionPercent);
    if (rawAlloc > settings.maxPositionPercent) {
      potCapBound = true;
    }
    const targetCostNative = currentEquity * (cappedAlloc / 100) * fx;
    shares = Math.max(1, Math.min(maxSharesByCap, Math.floor(targetCostNative / entry)));
    const riskPerShareNative = plannedRiskNative / shares;
    stopPrice = round2(entry - riskPerShareNative);
    if (stopPrice <= 0) {
      return emptyInvalid('Calculated stop is at or below 0. Increase capital allocation % or reduce risk %.');
    }
  } else {
    const chartStop = parseFloat(inputs.chartStopPrice);
    if (!Number.isFinite(chartStop) || chartStop <= 0) {
      return emptyInvalid('Enter a technical stop-loss price below entry.');
    }
    if (chartStop >= entry) {
      return emptyInvalid('Stop-loss must sit strictly below your long entry price.');
    }
    stopPrice = round2(chartStop);
    const riskPerShareNative = entry - stopPrice;
    const rawShares = Math.floor(plannedRiskNative / riskPerShareNative);
    if (rawShares < 1) {
      return emptyInvalid(
        `Stop distance (${formatPrice(riskPerShareNative, inputs.currency)}/share) exceeds your ${formatGbp(plannedRiskGbp)} risk budget for 1 share.`
      );
    }
    if (rawShares > maxSharesByCap) {
      shares = maxSharesByCap;
      potCapBound = true;
    } else {
      shares = rawShares;
    }
  }

  const riskPerShareNative = round2(entry - stopPrice);
  const stopDistancePercent = round2((riskPerShareNative / entry) * 100);
  const actualRiskNative = riskPerShareNative * shares;
  const actualRiskGbp = round2(actualRiskNative / fx);
  const actualRiskPercent = currentEquity > 0 ? round2((actualRiskGbp / currentEquity) * 100) : 0;
  const positionCostNative = round2(entry * shares);
  const positionCostGbp = round2(positionCostNative / fx);
  const potAllocationPercent = currentEquity > 0 ? round2((positionCostGbp / currentEquity) * 100) : 0;

  const isRound = isRoundNumberPrice(stopPrice);
  const suggestedOffRoundStop = isRound ? suggestOffRoundStop(stopPrice) : null;

  let atrMultiple: number | null = null;
  let atrWarning: string | null = null;
  let appSpecSuggestedStop: number | null = null;
  if (hasAtr) {
    atrMultiple = round2(riskPerShareNative / atr);
    const twoAtrStop = round2(entry - 2 * atr);
    const pullbackBufferStop = round2(stopPrice - 0.25 * atr);
    appSpecSuggestedStop = Math.min(twoAtrStop, pullbackBufferStop);
    if (atrMultiple > 3) {
      atrWarning = `Stop is ${atrMultiple.toFixed(2)}× ATR (Handbook App Spec v1 skips setups wider than 3 ATR).`;
    } else if (atrMultiple < 0.75) {
      atrWarning = `Stop is tight (${atrMultiple.toFixed(2)}× ATR) — verify it sits below the true pullback low to avoid intraday noise.`;
    }
  }

  const target1R = round2(entry + riskPerShareNative);
  const target15R = round2(entry + 1.5 * riskPerShareNative);
  const target2R = round2(entry + 2 * riskPerShareNative);
  const target3R = round2(entry + 3 * riskPerShareNative);

  let plannedRR: number | null = null;
  let passesRewardCheck: boolean | null = null;
  if (hasResistance && resistance > entry) {
    plannedRR = round2((resistance - entry) / riskPerShareNative);
    passesRewardCheck = plannedRR >= 2;
  } else if (hasResistance && resistance <= entry) {
    plannedRR = 0;
    passesRewardCheck = false;
  }

  return {
    valid: true,
    entryPrice: round2(entry),
    stopPrice,
    shares,
    riskPerShareNative,
    stopDistancePercent,
    plannedRiskGbp,
    actualRiskGbp,
    actualRiskPercent,
    positionCostNative,
    positionCostGbp,
    potAllocationPercent,
    potCapBound,
    isRoundNumberStop: isRound,
    suggestedOffRoundStop,
    atrMultiple,
    atrWarning,
    appSpecSuggestedStop,
    target1R,
    target15R,
    target2R,
    target3R,
    plannedRR,
    passesRewardCheck,
  };
}

/**
 * Evaluates all Trading Strategy Handbook risk brakes in real time.
 */
export function computeRiskBrakes(
  trades: TradeRecord[],
  settings: AccountSettings
): RiskBrakeStatus {
  const closedTrades = trades
    .filter((t) => t.status === 'closed')
    .sort((a, b) => (a.exitDate || a.entryDate).localeCompare(b.exitDate || b.entryDate));

  const openTrades = trades.filter((t) => t.status !== 'closed');

  let runningEquity = settings.startingCapital;
  let peakEquity = settings.startingCapital;

  // Include partial realized P&L from open/partial trades in current equity too
  for (const t of closedTrades) {
    runningEquity += t.realizedPnlGbp;
    if (runningEquity > peakEquity) peakEquity = runningEquity;
  }
  const openRealizedPartialPnl = openTrades.reduce((sum, t) => sum + t.realizedPnlGbp, 0);
  const currentEquity = round2(runningEquity + openRealizedPartialPnl);
  if (currentEquity > peakEquity) peakEquity = currentEquity;

  const drawdownPercent =
    peakEquity > 0 ? round2(((peakEquity - currentEquity) / peakEquity) * 100) : 0;

  // Consecutive losses from most recent closed trades
  let consecutiveLosses = 0;
  for (let i = closedTrades.length - 1; i >= 0; i--) {
    if (closedTrades[i].realizedPnlGbp < 0) {
      consecutiveLosses++;
    } else {
      break;
    }
  }

  // Monthly P&L (current calendar month YYYY-MM)
  const now = new Date();
  const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const todayIso = now.toISOString().slice(0, 10);

  const monthClosed = closedTrades.filter((t) => (t.exitDate || '').startsWith(currentMonthPrefix));
  const monthlyPnlGbp = round2(monthClosed.reduce((s, t) => s + t.realizedPnlGbp, 0));
  const startOfMonthEquity = Math.max(1, currentEquity - monthlyPnlGbp);
  const monthlyPnlPercent = round2((monthlyPnlGbp / startOfMonthEquity) * 100);

  // Daily stops hit today
  const dailyStopsHit = closedTrades.filter(
    (t) =>
      t.exitDate === todayIso &&
      (t.exitReason === 'Hard Stop Hit' || t.exitReason === 'Gap Below Stop (Open)' || t.realizedPnlGbp < 0)
  ).length;

  // Nasdaq ETF limits
  const nasdaqOpenCount = openTrades.filter((t) => t.pot === 'nasdaq').length;
  const nasdaqMonthCount = trades.filter(
    (t) => t.pot === 'nasdaq' && t.entryDate.startsWith(currentMonthPrefix)
  ).length;

  const openSectors = Array.from(new Set(openTrades.map((t) => t.sector)));

  // Determine risk multiplier & pause status
  let riskMultiplier: 1 | 0.5 | 0 = 1;
  let pauseReason: string | null = null;

  if (drawdownPercent >= settings.drawdownStopPercent) {
    riskMultiplier = 0;
    pauseReason = `Drawdown hit -${drawdownPercent.toFixed(1)}% (limit -${settings.drawdownStopPercent}%). Stop trading and run a full review.`;
  } else if (monthlyPnlPercent <= -settings.monthlyLossCapPercent) {
    riskMultiplier = 0;
    pauseReason = `Monthly P&L is ${monthlyPnlPercent.toFixed(1)}% (cap -${settings.monthlyLossCapPercent}%). No new entries until the 1st of next month.`;
  } else if (dailyStopsHit >= settings.dailyStopLimit) {
    riskMultiplier = 0;
    pauseReason = `${dailyStopsHit} stops hit today (daily limit ${settings.dailyStopLimit}). No new entries until next session.`;
  } else if (
    drawdownPercent >= settings.drawdownHalfRiskPercent ||
    consecutiveLosses >= settings.losingStreakTrigger
  ) {
    riskMultiplier = 0.5;
  }

  const effectiveRiskPercent = round2(settings.baseRiskPercent * riskMultiplier);

  const brakes: BrakeItem[] = [
    {
      id: 'open-slots',
      label: 'Open Positions',
      currentValue: `${openTrades.length} / ${settings.maxOpenTrades}`,
      limitValue: `Max ${settings.maxOpenTrades}, unique sectors`,
      status:
        openTrades.length >= settings.maxOpenTrades
          ? 'halted'
          : openTrades.length === settings.maxOpenTrades - 1
          ? 'caution'
          : 'nominal',
      detail:
        openSectors.length > 0
          ? `Active sectors: ${openSectors.join(', ')}`
          : 'All 4 slots available.',
    },
    {
      id: 'losing-streak',
      label: 'Losing Streak Brake',
      currentValue: `${consecutiveLosses} in a row`,
      limitValue: `${settings.losingStreakTrigger} = half risk`,
      status:
        consecutiveLosses >= settings.losingStreakTrigger
          ? 'caution'
          : consecutiveLosses >= settings.losingStreakTrigger - 1
          ? 'caution'
          : 'nominal',
      detail:
        consecutiveLosses >= settings.losingStreakTrigger
          ? 'Half risk (0.5%) active until a winning week.'
          : 'Full base risk permitted.',
    },
    {
      id: 'monthly-cap',
      label: 'Monthly Loss Cap',
      currentValue: `${monthlyPnlPercent >= 0 ? '+' : ''}${monthlyPnlPercent.toFixed(1)}%`,
      limitValue: `-${settings.monthlyLossCapPercent}% pauses month`,
      status:
        monthlyPnlPercent <= -settings.monthlyLossCapPercent
          ? 'halted'
          : monthlyPnlPercent <= -(settings.monthlyLossCapPercent * 0.65)
          ? 'caution'
          : 'nominal',
      detail: `Month realized: ${formatGbp(monthlyPnlGbp, true)}`,
    },
    {
      id: 'drawdown',
      label: 'Peak Drawdown Brake',
      currentValue: `-${drawdownPercent.toFixed(1)}%`,
      limitValue: `-${settings.drawdownHalfRiskPercent}% half · -${settings.drawdownStopPercent}% stop`,
      status:
        drawdownPercent >= settings.drawdownStopPercent
          ? 'halted'
          : drawdownPercent >= settings.drawdownHalfRiskPercent
          ? 'caution'
          : 'nominal',
      detail: `Peak equity: ${formatGbp(peakEquity)}`,
    },
    {
      id: 'nasdaq-cap',
      label: 'Nasdaq ETF Quota',
      currentValue: `${nasdaqMonthCount} / ${settings.maxNasdaqPerMonth} this mo`,
      limitValue: `Max 1 open · ${settings.maxNasdaqPerMonth}/month`,
      status:
        nasdaqOpenCount >= 1 || nasdaqMonthCount >= settings.maxNasdaqPerMonth
          ? 'caution'
          : 'nominal',
      detail:
        nasdaqOpenCount >= 1
          ? '1 Nasdaq ETF trade currently open.'
          : 'Nasdaq ETF slot open if NDX > 200-day.',
    },
    {
      id: 'daily-stops',
      label: 'Session Stop Limit',
      currentValue: `${dailyStopsHit} / ${settings.dailyStopLimit} today`,
      limitValue: `${settings.dailyStopLimit} stops = done for day`,
      status:
        dailyStopsHit >= settings.dailyStopLimit
          ? 'halted'
          : dailyStopsHit === 1
          ? 'caution'
          : 'nominal',
      detail:
        dailyStopsHit >= settings.dailyStopLimit
          ? 'Session locked until tomorrow.'
          : 'Session open for planned setups.',
    },
  ];

  return {
    currentEquity,
    peakEquity: round2(peakEquity),
    drawdownPercent,
    effectiveRiskPercent,
    riskMultiplier,
    isTradingPaused: riskMultiplier === 0,
    pauseReason,
    openCount: openTrades.length,
    openSectors,
    nasdaqOpenCount,
    nasdaqMonthCount,
    dailyStopsHit,
    consecutiveLosses,
    monthlyPnlPercent,
    monthlyPnlGbp,
    brakes,
    marketWarningFlag: consecutiveLosses >= 5,
  };
}

export function computePerformanceMetrics(
  trades: TradeRecord[],
  _overrides: OverrideLogEntry[],
  settings: AccountSettings
): PerformanceMetrics {
  const closedTrades = trades
    .filter((t) => t.status === 'closed')
    .sort((a, b) => (a.exitDate || a.entryDate).localeCompare(b.exitDate || b.entryDate));
  const openTrades = trades.filter((t) => t.status !== 'closed');

  const equityCurve: EquityPoint[] = [
    {
      index: 0,
      date: settings.lastReviewDate,
      label: 'Start (£4,500)',
      equity: settings.startingCapital,
      tradePnl: 0,
      resultR: 0,
    },
  ];

  let runningEquity = settings.startingCapital;
  let peakEquity = settings.startingCapital;
  let maxDrawdownPercent = 0;

  closedTrades.forEach((t, idx) => {
    runningEquity = round2(runningEquity + t.realizedPnlGbp);
    if (runningEquity > peakEquity) peakEquity = runningEquity;
    const dd = peakEquity > 0 ? ((peakEquity - runningEquity) / peakEquity) * 100 : 0;
    if (dd > maxDrawdownPercent) maxDrawdownPercent = dd;

    equityCurve.push({
      index: idx + 1,
      date: t.exitDate || t.entryDate,
      label: `${t.ticker} (${formatR(t.resultR)})`,
      equity: runningEquity,
      tradePnl: t.realizedPnlGbp,
      resultR: t.resultR,
    });
  });

  // Include partial realized profits from active trades in current equity
  const openPartialsPnl = openTrades.reduce((s, t) => s + t.realizedPnlGbp, 0);
  const currentEquity = round2(runningEquity + openPartialsPnl);
  const realizedPnlGbp = round2(currentEquity - settings.startingCapital);
  const realizedPnlPercent =
    settings.startingCapital > 0
      ? round2((realizedPnlGbp / settings.startingCapital) * 100)
      : 0;

  const targetGain = Math.max(1, settings.milestoneTarget - settings.startingCapital);
  const remainingToMilestoneGbp = round2(Math.max(0, settings.milestoneTarget - currentEquity));
  const milestoneProgressPercent = round2(
    Math.min(100, Math.max(0, (realizedPnlGbp / targetGain) * 100))
  );
  const currentOneR = Math.max(1, currentEquity * (settings.baseRiskPercent / 100));
  const estimatedRNeeded = round2(remainingToMilestoneGbp / currentOneR);

  const winners = closedTrades.filter((t) => t.realizedPnlGbp > 0);
  const losers = closedTrades.filter((t) => t.realizedPnlGbp < 0);

  const winRate =
    closedTrades.length > 0 ? round2((winners.length / closedTrades.length) * 100) : 0;

  const avgWinR =
    winners.length > 0
      ? round2(winners.reduce((s, t) => s + t.resultR, 0) / winners.length)
      : 0;
  const avgLossR =
    losers.length > 0
      ? round2(Math.abs(losers.reduce((s, t) => s + t.resultR, 0) / losers.length))
      : 0;

  const winLossRatio = avgLossR > 0 ? round2(avgWinR / avgLossR) : avgWinR > 0 ? avgWinR : 0;

  const expectancyR =
    closedTrades.length > 0
      ? round2(closedTrades.reduce((s, t) => s + t.resultR, 0) / closedTrades.length)
      : 0;

  const grossProfit = winners.reduce((s, t) => s + t.realizedPnlGbp, 0);
  const grossLoss = Math.abs(losers.reduce((s, t) => s + t.realizedPnlGbp, 0));
  const profitFactor =
    grossLoss > 0 ? round2(grossProfit / grossLoss) : grossProfit > 0 ? 9.99 : null;

  const allTradesCount = trades.length;
  const totalRulesFollowed = trades.filter((t) => t.rulesFollowed).length;
  const ruleAdherencePercent =
    allTradesCount > 0 ? round2((totalRulesFollowed / allTradesCount) * 100) : 100;

  // Setup-by-setup edge-decay monitor
  const setupMap = new Map<string, TradeRecord[]>();
  for (const t of closedTrades) {
    const existing = setupMap.get(t.setupType) || [];
    existing.push(t);
    setupMap.set(t.setupType, existing);
  }

  const setupBreakdown: SetupExpectancyRow[] = Array.from(setupMap.entries())
    .map(([setup, list]) => {
      const w = list.filter((x) => x.realizedPnlGbp > 0).length;
      const wr = round2((w / list.length) * 100);
      const avgR = round2(list.reduce((s, x) => s + x.resultR, 0) / list.length);
      const totalPnlGbp = round2(list.reduce((s, x) => s + x.realizedPnlGbp, 0));
      const status: SetupExpectancyRow['status'] =
        avgR >= 0.25 ? 'healthy' : avgR >= 0 ? 'watch' : 'degrading';
      return { setup, trades: list.length, winRate: wr, avgR, totalPnlGbp, status };
    })
    .sort((a, b) => b.avgR - a.avgR);

  return {
    startingCapital: settings.startingCapital,
    milestoneTarget: settings.milestoneTarget,
    currentEquity,
    realizedPnlGbp,
    realizedPnlPercent,
    remainingToMilestoneGbp,
    milestoneProgressPercent,
    estimatedRNeeded,
    closedTradesCount: closedTrades.length,
    openTradesCount: openTrades.length,
    winRate,
    avgWinR,
    avgLossR,
    winLossRatio,
    expectancyR,
    profitFactor,
    maxDrawdownPercent: round2(maxDrawdownPercent),
    ruleAdherencePercent,
    totalRulesFollowed,
    equityCurve,
    setupBreakdown,
  };
}

export function tradingDaysSince(entryDateIso: string): number {
  const start = new Date(`${entryDateIso}T00:00:00`);
  const now = new Date();
  if (Number.isNaN(start.getTime())) return 0;
  let days = 0;
  const cursor = new Date(start);
  while (cursor < now) {
    cursor.setDate(cursor.getDate() + 1);
    const day = cursor.getDay();
    if (day !== 0 && day !== 6) days++;
  }
  return days;
}

export function exportTradesToCsv(trades: TradeRecord[]): string {
  const headers = [
    'Entry Date',
    'Exit Date',
    'Ticker',
    'Pot',
    'Sector',
    'Setup',
    'Status',
    'Currency',
    'FX Rate',
    'Entry Price',
    'Initial Stop',
    'Current Stop',
    'Initial Shares',
    'Remaining Shares',
    'Risk (GBP)',
    'Position Cost (GBP)',
    'Planned R:R',
    'Exit Price',
    'Exit Reason',
    'Realized P&L (GBP)',
    'Result (R)',
    'Highest R',
    'Rules Followed',
    'Notes',
  ];

  const escapeCell = (val: string | number | boolean | null | undefined) => {
    const str = val === null || val === undefined ? '' : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = trades.map((t) =>
    [
      t.entryDate,
      t.exitDate || '',
      t.ticker,
      t.pot,
      t.sector,
      t.setupType,
      t.status,
      t.currency,
      t.fxRate,
      t.entryPrice,
      t.initialStop,
      t.currentStop,
      t.sharesInitial,
      t.sharesRemaining,
      t.riskGbp,
      t.positionCostGbp,
      t.plannedRR ?? '',
      t.exitPrice ?? '',
      t.exitReason ?? '',
      t.realizedPnlGbp,
      t.resultR,
      t.highestR ?? '',
      t.rulesFollowed ? 'Yes' : 'No',
      t.notes,
    ]
      .map(escapeCell)
      .join(',')
  );

  return [headers.join(','), ...rows].join('\n');
}
