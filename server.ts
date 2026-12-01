import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  DailyBar,
  evaluateMarketRegime,
  evaluateTickerSetup,
  ScreenedCandidate,
  UNIVERSE_PRESETS,
} from './server/screenerEngine.ts';
import {
  parseIbkrFlexXml,
  pollIbkrFlexStatement,
  startIbkrFlexRequest,
} from './server/ibkrFlex.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const TICKER_REGEX = /^[A-Z]{1,5}(\.[A-Z])?$/;

// In-memory rate-limit protection cache for IBKR Flex and Alpaca
const cache = new Map<string, { expiresAt: number; data: unknown }>();
const pendingIbkrRefs = new Map<string, { statementBase: string; expiresAt: number }>();

function getCached<T>(key: string): T | null {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    cache.delete(key);
    return null;
  }
  return hit.data as T;
}

function setCached(key: string, data: unknown, ttlMs: number): void {
  cache.set(key, { expiresAt: Date.now() + ttlMs, data });
}

function getIbkrConfig() {
  const flexToken = (process.env.IBKR_FLEX_TOKEN || '').trim();
  const queryId = (process.env.IBKR_FLEX_QUERY_ID || '').trim();
  return {
    configured: flexToken.length > 0 && queryId.length > 0,
    flexToken,
    queryId,
  };
}

function getAlpacaConfig() {
  const apiKey = (process.env.ALPACA_API_KEY || '').trim();
  const apiSecret = (process.env.ALPACA_API_SECRET || '').trim();
  const rawFeed = (process.env.ALPACA_DATA_FEED || 'sip').trim().toLowerCase();
  const feed: 'iex' | 'sip' = rawFeed === 'iex' ? 'iex' : 'sip';
  return {
    configured: apiKey.length > 0 && apiSecret.length > 0,
    apiKey,
    apiSecret,
    feed,
  };
}

async function fetchAlpacaDailyBars(
  symbols: string[],
  apiKey: string,
  apiSecret: string,
  feed: 'iex' | 'sip'
): Promise<Record<string, DailyBar[]>> {
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - 370);
  const startIso = startDate.toISOString().slice(0, 10);
  // End 16 minutes before now so Alpaca's free Basic plan unlocks full consolidated SIP data
  // (all US exchanges + true consolidated volume) without hitting the 15-minute live SIP wall.
  const delayedEndIso = new Date(Date.now() - 16 * 60_000).toISOString();

  const grouped: Record<string, DailyBar[]> = {};
  const chunkSize = 35;

  for (let i = 0; i < symbols.length; i += chunkSize) {
    const chunk = symbols.slice(i, i + chunkSize);
    let pageToken: string | null = null;
    let safetyPages = 0;

    do {
      const params = new URLSearchParams({
        symbols: chunk.join(','),
        timeframe: '1Day',
        start: startIso,
        adjustment: 'split',
        feed,
        limit: '10000',
      });
      if (feed === 'sip') {
        params.set('end', delayedEndIso);
      }
      if (pageToken) params.set('page_token', pageToken);

      const url = `https://data.alpaca.markets/v2/stocks/bars?${params.toString()}`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15_000);

      try {
        const res = await fetch(url, {
          method: 'GET',
          headers: {
            'APCA-API-KEY-ID': apiKey,
            'APCA-API-SECRET-KEY': apiSecret,
            Accept: 'application/json',
          },
          signal: controller.signal,
        });

        if (!res.ok) {
          const errText = await res.text();
          throw new Error(
            res.status === 401 || res.status === 403
              ? 'Alpaca rejected the API credentials. Verify ALPACA_API_KEY and ALPACA_API_SECRET.'
              : `Alpaca data error (${res.status}): ${errText.slice(0, 140)}`
          );
        }

        const payload = (await res.json()) as {
          bars?: Record<string, DailyBar[]>;
          next_page_token?: string | null;
        };

        if (payload.bars) {
          for (const [sym, arr] of Object.entries(payload.bars)) {
            if (!grouped[sym]) grouped[sym] = [];
            grouped[sym].push(...arr);
          }
        }
        pageToken = payload.next_page_token || null;
        safetyPages++;
      } finally {
        clearTimeout(timer);
      }
    } while (pageToken && safetyPages < 8);
  }

  return grouped;
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // 1. Integration configuration status (booleans only — never leaks secrets)
  app.get('/api/integrations/status', (_req, res) => {
    const ibkr = getIbkrConfig();
    const alpaca = getAlpacaConfig();
    res.json({
      ibkr: {
        configured: ibkr.configured,
      },
      alpaca: {
        configured: alpaca.configured,
        feed: alpaca.feed,
      },
    });
  });

  // 2a. IBKR Read-Only Flex Web Service — Step 1 (fast <2s SendRequest)
  app.get('/api/ibkr/sync/start', async (req, res) => {
    const cfg = getIbkrConfig();
    if (!cfg.configured) {
      res.status(400).json({
        configured: false,
        error: 'IBKR_FLEX_TOKEN and IBKR_FLEX_QUERY_ID are not configured in environment secrets.',
      });
      return;
    }

    const forceRefresh = req.query.refresh === '1';
    const cacheKey = 'ibkr:flex:statement';
    if (!forceRefresh) {
      const cached = getCached<unknown>(cacheKey);
      if (cached) {
        res.json({ status: 'ready', payload: cached });
        return;
      }
    }

    try {
      const started = await startIbkrFlexRequest(cfg.flexToken, cfg.queryId);
      pendingIbkrRefs.set(started.referenceCode, {
        statementBase: started.statementBase,
        expiresAt: Date.now() + 10 * 60_000,
      });
      res.json({
        status: 'pending',
        referenceCode: started.referenceCode,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to start Interactive Brokers Flex request.';
      res.status(502).json({ configured: true, error: message });
    }
  });

  // 2b. IBKR Read-Only Flex Web Service — Step 2 (fast <2s GetStatement poll)
  app.get('/api/ibkr/sync/poll', async (req, res) => {
    const cfg = getIbkrConfig();
    if (!cfg.configured) {
      res.status(400).json({
        configured: false,
        error: 'IBKR_FLEX_TOKEN and IBKR_FLEX_QUERY_ID are not configured.',
      });
      return;
    }

    const ref = typeof req.query.ref === 'string' ? req.query.ref.trim() : '';
    if (!/^[0-9A-Za-z_-]{4,40}$/.test(ref)) {
      res.status(400).json({ error: 'Invalid IBKR reference code.' });
      return;
    }

    const refRecord = pendingIbkrRefs.get(ref);
    const statementBase =
      refRecord && Date.now() <= refRecord.expiresAt
        ? refRecord.statementBase
        : 'https://ndcdyn.interactivebrokers.com/AccountManagement/FlexWebService/GetStatement';

    try {
      const result = await pollIbkrFlexStatement(cfg.flexToken, ref, statementBase);
      if (!result.ready) {
        res.json({ status: 'pending', message: result.message });
        return;
      }

      pendingIbkrRefs.delete(ref);
      setCached('ibkr:flex:statement', result.payload, 60_000);
      res.json({ status: 'ready', payload: result.payload });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to retrieve IBKR Flex statement.';
      res.status(502).json({ configured: true, error: message });
    }
  });

  // 3. IBKR Manual Flex XML Statement Upload Parser (zero-key offline option)
  app.post('/api/ibkr/parse-xml', (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      xml?: unknown;
    };
    if (typeof body.xml !== 'string' || body.xml.trim().length < 20) {
      res.status(400).json({ error: 'Upload a valid IBKR Flex Query XML file.' });
      return;
    }
    if (!body.xml.includes('<FlexQueryResponse') && !body.xml.includes('<FlexStatement')) {
      res.status(400).json({
        error: 'File does not look like an Interactive Brokers Flex XML statement.',
      });
      return;
    }

    try {
      const parsed = parseIbkrFlexXml(body.xml, 'uploaded-xml');
      res.json(parsed);
    } catch {
      res.status(400).json({ error: 'Could not parse IBKR Flex XML statement.' });
    }
  });

  // 4. Alpaca Market Data Setup Screener
  app.post('/api/screener/scan', async (req, res) => {
    const alpaca = getAlpacaConfig();
    if (!alpaca.configured) {
      res.status(400).json({
        configured: false,
        error: 'Alpaca Market Data credentials (ALPACA_API_KEY and ALPACA_API_SECRET) are not configured.',
      });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      preset?: string;
      customTickers?: unknown;
      forceRefresh?: boolean;
    };

    const presetKey: 'leaders' | 'tech' | 'industrials' | 'nasdaq' =
      body.preset === 'tech' || body.preset === 'industrials' || body.preset === 'nasdaq'
        ? body.preset
        : 'leaders';

    const tickerMeta = new Map<string, string>();
    for (const entry of UNIVERSE_PRESETS[presetKey]) {
      tickerMeta.set(entry.ticker, entry.sector);
    }

    if (Array.isArray(body.customTickers)) {
      for (const raw of body.customTickers) {
        if (typeof raw !== 'string') continue;
        const clean = raw.trim().toUpperCase();
        if (TICKER_REGEX.test(clean) && !tickerMeta.has(clean)) {
          tickerMeta.set(clean, 'Custom Watchlist');
        }
        if (tickerMeta.size >= 80) break;
      }
    }

    const fetchSymbols = Array.from(new Set(['SPY', 'QQQ', ...tickerMeta.keys()])).slice(0, 82);
    const cacheKey = `alpaca:scan:${alpaca.feed}:${fetchSymbols.join(',')}`;

    if (!body.forceRefresh) {
      const cached = getCached<unknown>(cacheKey);
      if (cached) {
        res.json(cached);
        return;
      }
    }

    try {
      const barsMap = await fetchAlpacaDailyBars(
        fetchSymbols,
        alpaca.apiKey,
        alpaca.apiSecret,
        alpaca.feed
      );

      const spyBars = barsMap['SPY'] || [];
      const qqqBars = barsMap['QQQ'] || [];
      const marketRegime = evaluateMarketRegime(spyBars, qqqBars);

      let spy6mReturnPct = 0;
      if (spyBars.length > 20) {
        const idx = Math.max(0, spyBars.length - 1 - Math.min(126, spyBars.length - 1));
        const base = spyBars[idx].c;
        const cur = spyBars[spyBars.length - 1].c;
        spy6mReturnPct = base > 0 ? ((cur - base) / base) * 100 : 0;
      }

      const candidates: ScreenedCandidate[] = [];
      for (const [ticker, sector] of tickerMeta.entries()) {
        const bars = barsMap[ticker];
        if (!bars || bars.length < 60) continue;
        const result = evaluateTickerSetup(ticker, sector, bars, spy6mReturnPct);
        if (result) candidates.push(result);
      }

      candidates.sort((a, b) => {
        if (Boolean(a.setupMatch) !== Boolean(b.setupMatch)) {
          return a.setupMatch ? -1 : 1;
        }
        if (b.score !== a.score) return b.score - a.score;
        return b.rs6mVsSpy - a.rs6mVsSpy;
      });

      const responseData = {
        configured: true,
        feed: alpaca.feed,
        scannedAt: new Date().toISOString(),
        scannedCount: candidates.length,
        matchCount: candidates.filter((c) => c.setupMatch !== null).length,
        marketRegime,
        candidates,
      };

      setCached(cacheKey, responseData, 5 * 60_000);
      res.json(responseData);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Market data scan failed.';
      res.status(502).json({ configured: true, error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Meridian Desk server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start Meridian Desk server:', err);
  process.exit(1);
});
