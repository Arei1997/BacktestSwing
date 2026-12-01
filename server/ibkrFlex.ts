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
  currency: 'USD' | 'GBP';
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
  currency: 'USD' | 'GBP';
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

export interface IbkrStartResult {
  referenceCode: string;
  statementBase: string;
}

export type IbkrPollResult =
  | { ready: false; message: string }
  | { ready: true; payload: IbkrSyncPayload };

const ALLOWED_IBKR_HOSTS = new Set([
  'ndcdyn.interactivebrokers.com',
  'gdcdyn.interactivebrokers.com',
]);

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function getTagText(xml: string, tag: string): string | null {
  const re = new RegExp(`<${tag}[^>]*>([^<]*)</${tag}>`, 'i');
  const m = xml.match(re);
  return m ? decodeXmlEntities(m[1].trim()) : null;
}

/**
 * Safe flat attribute extractor for IBKR Flex XML elements (no external parser, zero XXE risk).
 */
function extractElements(xml: string, tagName: string): Record<string, string>[] {
  const results: Record<string, string>[] = [];
  const tagRe = new RegExp(`<${tagName}\\b([^>]*?)\\/?\\s*>`, 'g');
  const attrRe = /([A-Za-z0-9_:-]+)\s*=\s*(["'])([^"']*)\2/g;

  let tagMatch: RegExpExecArray | null;
  while ((tagMatch = tagRe.exec(xml)) !== null) {
    const attrBlob = tagMatch[1];
    const attrs: Record<string, string> = {};
    let attrMatch: RegExpExecArray | null;
    attrRe.lastIndex = 0;
    while ((attrMatch = attrRe.exec(attrBlob)) !== null) {
      attrs[attrMatch[1]] = decodeXmlEntities(attrMatch[3]);
    }
    results.push(attrs);
  }
  return results;
}

function num(val: string | undefined, fallback = 0): number {
  if (!val) return fallback;
  const parsed = parseFloat(val.replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : fallback;
}

function formatIbkrDate(raw: string | undefined): string {
  if (!raw) return '';
  const digits = raw.replace(/[^0-9]/g, '');
  if (digits.length >= 8) {
    return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
  }
  return raw.slice(0, 10);
}

function normalizeCurrency(raw: string | undefined): 'USD' | 'GBP' {
  return raw && raw.toUpperCase() === 'GBP' ? 'GBP' : 'USD';
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function parseIbkrFlexXml(
  xml: string,
  source: 'flex-api' | 'uploaded-xml'
): IbkrSyncPayload {
  const flexStatementsList = extractElements(xml, 'FlexStatements');
  const flexStatements = extractElements(xml, 'FlexStatement');
  const accountInfos = extractElements(xml, 'AccountInformation');
  const equitySummaries = extractElements(xml, 'EquitySummaryByReportDateInBase');
  const cashReportCurrencies = extractElements(xml, 'CashReportCurrency');
  const cashReportNodes = extractElements(xml, 'CashReport');
  const cashReports = cashReportCurrencies.length > 0 ? cashReportCurrencies : cashReportNodes;
  const openPosEls = extractElements(xml, 'OpenPosition');
  const tradeEls = extractElements(xml, 'Trade');

  const sectionsFound: string[] = [];
  if (flexStatementsList[0]?.count === '0' || flexStatements.length === 0) {
    sectionsFound.push(`FlexStatements(count=${flexStatementsList[0]?.count ?? '0'})`);
  }
  if (flexStatements.length > 0) sectionsFound.push('FlexStatement');
  if (accountInfos.length > 0) sectionsFound.push('AccountInformation');
  if (equitySummaries.length > 0) sectionsFound.push('Net Asset Value (NAV) In Base');
  if (cashReports.length > 0) sectionsFound.push('Cash Report');
  if (openPosEls.length > 0) sectionsFound.push('Open Positions');
  if (tradeEls.length > 0) sectionsFound.push('Trades');

  const stmtInfo = flexStatements[0] || {};
  const acctInfo = accountInfos[0] || {};
  const accountId =
    acctInfo.accountId ||
    stmtInfo.accountId ||
    openPosEls[0]?.accountId ||
    tradeEls[0]?.accountId ||
    'IBKR';
  const baseCurrency = acctInfo.currency || stmtInfo.currency || 'GBP';

  const latestEquity =
    equitySummaries.length > 0
      ? [...equitySummaries].sort((a, b) =>
          (a.reportDate || '').localeCompare(b.reportDate || '')
        )[equitySummaries.length - 1]
      : null;

  const baseCash =
    cashReports.find((r) => r.currency === 'BASE_SUMMARY') ||
    cashReports.find((r) => r.currency === baseCurrency) ||
    cashReports[0] ||
    null;

  const seenSymbols = new Map<string, IbkrPosition>();
  for (const el of openPosEls) {
    const symbol = (el.symbol || '').trim().toUpperCase();
    const level = (el.levelOfDetail || 'SUMMARY').toUpperCase();
    if (!symbol) continue;
    if (level === 'LOT' && seenSymbols.has(symbol)) continue;

    const quantity = num(el.position ?? el.quantity);
    if (quantity === 0) continue;

    const pos: IbkrPosition = {
      symbol,
      description: el.description || symbol,
      assetCategory: el.assetCategory || 'STK',
      currency: normalizeCurrency(el.currency),
      quantity: round2(quantity),
      costBasisPrice: round2(num(el.costBasisPrice ?? el.openPrice)),
      costBasisMoney: round2(num(el.costBasisMoney)),
      markPrice: round2(num(el.markPrice ?? el.closePrice)),
      positionValue: round2(num(el.positionValue)),
      fifoPnlUnrealized: round2(num(el.fifoPnlUnrealized)),
      fxRateToBase: num(el.fxRateToBase, 1) || 1,
      reportDate: formatIbkrDate(el.reportDate),
    };

    if (level === 'SUMMARY' || !seenSymbols.has(symbol)) {
      seenSymbols.set(symbol, pos);
    }
  }
  const positions = Array.from(seenSymbols.values());

  const trades: IbkrExecutedTrade[] = [];
  for (let i = 0; i < tradeEls.length; i++) {
    const el = tradeEls[i];
    const symbol = (el.symbol || '').trim().toUpperCase();
    const level = (el.levelOfDetail || 'EXECUTION').toUpperCase();
    if (!symbol || level === 'SYMBOL_SUMMARY' || level === 'ASSET_SUMMARY') continue;

    const rawQty = num(el.quantity);
    const sideStr = (el.buySell || '').toUpperCase();
    const buySell: 'BUY' | 'SELL' =
      sideStr === 'SELL' || rawQty < 0 ? 'SELL' : 'BUY';

    trades.push({
      tradeId: el.tradeID || el.ibOrderID || `ibkr-trd-${i}`,
      symbol,
      description: el.description || symbol,
      buySell,
      quantity: round2(Math.abs(rawQty)),
      tradePrice: round2(num(el.tradePrice ?? el.price)),
      currency: normalizeCurrency(el.currency),
      fxRateToBase: num(el.fxRateToBase, 1) || 1,
      fifoPnlRealized: round2(num(el.fifoPnlRealized)),
      ibCommission: round2(num(el.ibCommission)),
      tradeDate: formatIbkrDate(el.tradeDate || el.dateTime),
      openCloseIndicator: (el.openCloseIndicator || '').toUpperCase(),
    });
  }

  trades.sort((a, b) => b.tradeDate.localeCompare(a.tradeDate));

  const positionsStockBase = positions.reduce(
    (sum, p) => sum + p.positionValue * p.fxRateToBase,
    0
  );
  const positionsUnrealizedBase = positions.reduce(
    (sum, p) => sum + p.fifoPnlUnrealized * p.fxRateToBase,
    0
  );
  const tradesRealizedBase = trades.reduce(
    (sum, t) => sum + t.fifoPnlRealized * t.fxRateToBase,
    0
  );

  const cashBalance = round2(
    num(latestEquity?.cash) || num(baseCash?.endingCash) || 0
  );
  const stockValue = round2(
    num(latestEquity?.stock) || positionsStockBase
  );
  const netAssetValue = round2(
    num(latestEquity?.total) || cashBalance + stockValue
  );

  return {
    configured: true,
    source,
    syncedAt: new Date().toISOString(),
    account: {
      accountId,
      baseCurrency,
      asOfDate:
        formatIbkrDate(latestEquity?.reportDate) ||
        formatIbkrDate(stmtInfo.toDate) ||
        positions[0]?.reportDate ||
        new Date().toISOString().slice(0, 10),
      netAssetValue,
      cashBalance,
      stockValue,
      unrealizedPnl: round2(positionsUnrealizedBase),
      realizedPnl: round2(tradesRealizedBase),
    },
    positions,
    trades: trades.slice(0, 50),
    sectionsFound,
  };
}

async function fetchIbkrText(url: string): Promise<string> {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || !ALLOWED_IBKR_HOSTS.has(parsed.hostname)) {
    throw new Error('Blocked non-IBKR host in Flex Web Service request.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'User-Agent': 'Node.js/22',
        Accept: 'application/xml, text/xml, */*',
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`IBKR Flex Web Service returned HTTP ${res.status}.`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

export async function startIbkrFlexRequest(
  token: string,
  queryId: string
): Promise<IbkrStartResult> {
  const sendParams = new URLSearchParams({
    t: token,
    q: queryId,
    v: '3',
  });
  const sendUrl = `https://ndcdyn.interactivebrokers.com/AccountManagement/FlexWebService/SendRequest?${sendParams.toString()}`;
  const sendXml = await fetchIbkrText(sendUrl);

  const status = getTagText(sendXml, 'Status');
  if (status !== 'Success') {
    const errCode = getTagText(sendXml, 'ErrorCode') || '';
    const errMsg =
      getTagText(sendXml, 'ErrorMessage') || 'IBKR rejected the Flex SendRequest call.';
    throw new Error(errCode ? `IBKR Flex error ${errCode}: ${errMsg}` : errMsg);
  }

  const referenceCode = getTagText(sendXml, 'ReferenceCode');
  if (!referenceCode || !/^[0-9A-Za-z_-]{4,40}$/.test(referenceCode)) {
    throw new Error('IBKR Flex SendRequest did not return a valid ReferenceCode.');
  }

  const returnedUrl = getTagText(sendXml, 'Url') || getTagText(sendXml, 'url');
  let statementBase =
    'https://ndcdyn.interactivebrokers.com/AccountManagement/FlexWebService/GetStatement';
  if (returnedUrl) {
    try {
      const candidate = new URL(returnedUrl);
      if (
        candidate.protocol === 'https:' &&
        ALLOWED_IBKR_HOSTS.has(candidate.hostname) &&
        candidate.pathname.includes('GetStatement')
      ) {
        statementBase = `${candidate.origin}${candidate.pathname}`;
      }
    } catch {
      // Keep default allowlisted base
    }
  }

  return { referenceCode, statementBase };
}

export async function pollIbkrFlexStatement(
  token: string,
  referenceCode: string,
  statementBase: string
): Promise<IbkrPollResult> {
  const getParams = new URLSearchParams({
    t: token,
    q: referenceCode,
    v: '3',
  });
  const statementUrl = `${statementBase}?${getParams.toString()}`;
  const statementXml = await fetchIbkrText(statementUrl);

  if (statementXml.includes('<FlexQueryResponse') || statementXml.includes('<FlexStatement')) {
    return {
      ready: true,
      payload: parseIbkrFlexXml(statementXml, 'flex-api'),
    };
  }

  const code = getTagText(statementXml, 'ErrorCode');
  if (code === '1019' || code === '1004' || code === '1018') {
    return {
      ready: false,
      message: 'IBKR is compiling your Flex statement...',
    };
  }

  const errMsg =
    getTagText(statementXml, 'ErrorMessage') ||
    'IBKR Flex GetStatement returned an unexpected response.';
  throw new Error(code ? `IBKR Flex error ${code}: ${errMsg}` : errMsg);
}
