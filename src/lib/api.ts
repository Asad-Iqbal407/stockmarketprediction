import YahooFinance from 'yahoo-finance2';
import { withCache } from './cache';
import { SP500_TICKERS } from './sp500';
import { sanitizeSymbol } from './validation';

const yahooFinance = new YahooFinance({
  suppressNotices: ['ripHistorical', 'yahooSurvey'],
  validation: { logErrors: false },
  versionCheck: false,
});

const shouldLog = process.env.NODE_ENV !== 'production';

export interface StockQuote {
  symbol: string;
  shortName: string;
  regularMarketPrice: number;
  regularMarketChangePercent: number;
  marketCap: number;
}

export interface HistoricalData {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export type TimeRange =
  | '1d'
  | '5d'
  | '1mo'
  | '3mo'
  | '6mo'
  | '1y'
  | '2y'
  | '5y'
  | '10y'
  | 'ytd'
  | 'max';

export type Interval =
  | '1m'
  | '2m'
  | '5m'
  | '15m'
  | '30m'
  | '60m'
  | '90m'
  | '1h'
  | '1d'
  | '5d'
  | '1wk'
  | '1mo'
  | '3mo';

const QUOTE_TTL_MS = 45_000;
const HISTORY_TTL_MS = 60_000;
const REQUEST_TIMEOUT_MS = 12_000;
const MAX_HISTORY_POINTS = 3_000;
const INTRADAY_INTERVALS = new Set<Interval>([
  '1m',
  '2m',
  '5m',
  '15m',
  '30m',
  '60m',
  '90m',
  '1h',
]);

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function normalizeNumber(value: unknown, fallback = 0): number {
  return isFiniteNumber(value) ? value : fallback;
}

function toDate(value: unknown): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

function normalizeHistoricalRows(rows: unknown[]): HistoricalData[] {
  const normalized: HistoricalData[] = [];

  for (const row of rows) {
    const record = row as Record<string, unknown>;
    const date = toDate(record.date);
    const close = normalizeNumber(record.close, Number.NaN);
    if (!date || !Number.isFinite(close) || close <= 0) {
      continue;
    }

    const open = normalizeNumber(record.open, close);
    const high = normalizeNumber(record.high, Math.max(open, close));
    const low = normalizeNumber(record.low, Math.min(open, close));
    const volume = Math.max(0, Math.trunc(normalizeNumber(record.volume, 0)));

    normalized.push({
      date: date.toISOString(),
      open,
      high,
      low,
      close,
      volume,
    });
  }

  normalized.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  if (normalized.length > MAX_HISTORY_POINTS) {
    return normalized.slice(normalized.length - MAX_HISTORY_POINTS);
  }

  return normalized;
}

function getStartDateFromRange(range: TimeRange): Date {
  const start = new Date();
  switch (range) {
    case '1d':
      start.setDate(start.getDate() - 2);
      return start;
    case '5d':
      start.setDate(start.getDate() - 10);
      return start;
    case '1mo':
      start.setMonth(start.getMonth() - 1);
      return start;
    case '3mo':
      start.setMonth(start.getMonth() - 3);
      return start;
    case '6mo':
      start.setMonth(start.getMonth() - 6);
      return start;
    case '1y':
      start.setFullYear(start.getFullYear() - 1);
      return start;
    case '2y':
      start.setFullYear(start.getFullYear() - 2);
      return start;
    case '5y':
      start.setFullYear(start.getFullYear() - 5);
      return start;
    case '10y':
      start.setFullYear(start.getFullYear() - 10);
      return start;
    case 'ytd':
      return new Date(start.getFullYear(), 0, 1);
    case 'max':
      start.setFullYear(start.getFullYear() - 30);
      return start;
    default:
      start.setFullYear(start.getFullYear() - 1);
      return start;
  }
}

async function fetchQuotesInBatches(symbols: string[]): Promise<unknown[]> {
  const BATCH_SIZE = 40;
  const responses: unknown[] = [];

  for (let i = 0; i < symbols.length; i += BATCH_SIZE) {
    const batch = symbols.slice(i, i + BATCH_SIZE);
    try {
      const batchQuotes = (await yahooFinance.quote(batch)) as unknown;
      if (Array.isArray(batchQuotes)) {
        responses.push(...batchQuotes);
      }
    } catch (error) {
      if (shouldLog) {
        console.warn(
          `Warning: Quote batch failed (${batch[0]}...${batch[batch.length - 1]}):`,
          error instanceof Error ? error.message : error
        );
      }
    }
  }

  return responses;
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timeoutHandle: NodeJS.Timeout | null = null;
  const timeoutPromise = new Promise<T>((_, reject) => {
    timeoutHandle = setTimeout(() => {
      reject(new Error(`${label} timed out after ${ms}ms`));
    }, ms);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timeoutHandle) {
      clearTimeout(timeoutHandle);
    }
  }
}

async function fetchChartHistory(
  symbol: string,
  periodDaysOrRange: number | TimeRange,
  interval: Interval
): Promise<HistoricalData[]> {
  const period2 = new Date();
  const period1 =
    typeof periodDaysOrRange === 'number'
      ? (() => {
          const start = new Date();
          start.setDate(start.getDate() - Math.max(periodDaysOrRange * 2, 7));
          return start;
        })()
      : getStartDateFromRange(periodDaysOrRange);

  const chartOptions: Parameters<typeof yahooFinance.chart>[1] = {
    period1,
    period2,
    interval,
    includePrePost: false,
  } as Parameters<typeof yahooFinance.chart>[1];

  const result = (await withTimeout(
    yahooFinance.chart(symbol, chartOptions),
    REQUEST_TIMEOUT_MS,
    `chart:${symbol}`
  )) as {
    quotes?: unknown[];
  };
  const quotes = Array.isArray(result.quotes) ? result.quotes : [];
  return normalizeHistoricalRows(quotes);
}

export async function getSP500Quotes(): Promise<StockQuote[]> {
  return withCache('quotes:sp500', QUOTE_TTL_MS, async () => {
    try {
      const universe = Array.from(
        new Set(SP500_TICKERS.map((ticker) => sanitizeSymbol(ticker)).filter(Boolean))
      ) as string[];

      const quotes = await fetchQuotesInBatches(universe);
      const parsed: StockQuote[] = [];

      for (const quote of quotes) {
        const record = quote as Record<string, unknown>;
        const symbol = sanitizeSymbol(typeof record.symbol === 'string' ? record.symbol : null);
        if (!symbol) {
          continue;
        }

        parsed.push({
          symbol,
          shortName:
            typeof record.shortName === 'string' && record.shortName.trim().length > 0
              ? record.shortName
              : symbol,
          regularMarketPrice: normalizeNumber(record.regularMarketPrice, 0),
          regularMarketChangePercent: normalizeNumber(record.regularMarketChangePercent, 0),
          marketCap: normalizeNumber(record.marketCap, 0),
        });
      }

      return parsed;
    } catch (error) {
      if (shouldLog) {
        console.warn(
          'Warning: Error fetching S&P 500 quotes:',
          error instanceof Error ? error.message : error
        );
      }
      return [];
    }
  });
}

export async function getStockHistory(
  symbol: string,
  periodDaysOrRange: number | TimeRange = 200,
  interval: Interval = '1d'
): Promise<HistoricalData[]> {
  const safeSymbol = sanitizeSymbol(symbol);
  if (!safeSymbol) {
    return [];
  }

  const cacheKey = `history:${safeSymbol}:${periodDaysOrRange}:${interval}`;
  return withCache(cacheKey, HISTORY_TTL_MS, async () => {
    try {
      const isIntraday = INTRADAY_INTERVALS.has(interval);
      const shouldPreferChart = isIntraday || typeof periodDaysOrRange === 'string';

      if (shouldPreferChart) {
        try {
          const chartData = await fetchChartHistory(safeSymbol, periodDaysOrRange, interval);
          if (chartData.length > 0) {
            return chartData;
          }
        } catch (chartError) {
          if (shouldLog) {
            console.warn(
              `Warning: Chart fallback failed for ${safeSymbol}:`,
              chartError instanceof Error ? chartError.message : chartError
            );
          }
          if (isIntraday) {
            return [];
          }
        }
      }

      const period2 = new Date();
      let period1: Date;
      if (typeof periodDaysOrRange === 'number') {
        period1 = new Date();
        period1.setDate(period1.getDate() - Math.max(periodDaysOrRange * 2, 30));
      } else {
        period1 = getStartDateFromRange(periodDaysOrRange);
      }

      const historicalQuery: Parameters<typeof yahooFinance.historical>[1] = {
        period1,
        period2,
        interval,
      } as Parameters<typeof yahooFinance.historical>[1];

      const historical = (await withTimeout(
        yahooFinance.historical(safeSymbol, historicalQuery),
        REQUEST_TIMEOUT_MS,
        `historical:${safeSymbol}`
      )) as unknown;

      if (!Array.isArray(historical)) {
        return [];
      }

      return normalizeHistoricalRows(historical);
    } catch (error) {
      if (shouldLog) {
        console.warn(
          `Warning: Error fetching history for ${safeSymbol}:`,
          error instanceof Error ? error.message : error
        );
      }
      return [];
    }
  });
}
