import YahooFinance from 'yahoo-finance2';
import { withCache } from './cache';
import { sanitizeSymbol } from './validation';

const yahooFinance = new YahooFinance({
  suppressNotices: ['ripHistorical', 'yahooSurvey'],
  validation: { logErrors: false },
  versionCheck: false,
});

const shouldLog = process.env.NODE_ENV !== 'production';

export interface FundamentalData {
  symbol: string;
  peRatio: number | null;
  eps: number | null;
  pbRatio: number | null;
  pegRatio: number | null;
  roe: number | null;
  debtToEquity: number | null;
  currentRatio: number | null;
  dividendYield: number | null;
  freeCashFlow: number | null;
  profitMargin: number | null;
  operatingMargin: number | null;
  revenueGrowth: number | null;
  earningsGrowth: number | null;
  marketCap: number | null;
  beta: number | null;
  sector: string | null;
  industry: string | null;
}

const FUNDAMENTAL_TTL_MS = 10 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 12_000;

function normalizeNullableNumber(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  return value;
}

function parseFundamentalSnapshot(
  symbol: string,
  quoteSummary: Record<string, unknown> | undefined
): FundamentalData | null {
  if (!quoteSummary) {
    return null;
  }

  const financialData = (quoteSummary.financialData ?? {}) as Record<string, unknown>;
  const keyStatistics = (quoteSummary.defaultKeyStatistics ?? {}) as Record<string, unknown>;
  const summaryDetail = (quoteSummary.summaryDetail ?? {}) as Record<string, unknown>;
  const price = (quoteSummary.price ?? {}) as Record<string, unknown>;
  const summaryProfile = (quoteSummary.summaryProfile ?? {}) as Record<string, unknown>;

  return {
    symbol,
    peRatio: normalizeNullableNumber(summaryDetail.trailingPE),
    eps: normalizeNullableNumber(keyStatistics.trailingEps),
    pbRatio: normalizeNullableNumber(keyStatistics.priceToBook),
    pegRatio: normalizeNullableNumber(keyStatistics.pegRatio),
    roe: normalizeNullableNumber(financialData.returnOnEquity),
    debtToEquity: normalizeNullableNumber(financialData.debtToEquity),
    currentRatio: normalizeNullableNumber(financialData.currentRatio),
    dividendYield: normalizeNullableNumber(summaryDetail.dividendYield),
    freeCashFlow: normalizeNullableNumber(financialData.freeCashflow),
    profitMargin: normalizeNullableNumber(financialData.profitMargins),
    operatingMargin: normalizeNullableNumber(financialData.operatingMargins),
    revenueGrowth: normalizeNullableNumber(financialData.revenueGrowth),
    earningsGrowth: normalizeNullableNumber(financialData.earningsGrowth),
    marketCap: normalizeNullableNumber(price.marketCap),
    beta: normalizeNullableNumber(summaryDetail.beta),
    sector:
      typeof summaryProfile.sector === 'string' && summaryProfile.sector.trim().length > 0
        ? summaryProfile.sector
        : null,
    industry:
      typeof summaryProfile.industry === 'string' && summaryProfile.industry.trim().length > 0
        ? summaryProfile.industry
        : null,
  };
}

export async function getFundamentalData(symbol: string): Promise<FundamentalData | null> {
  const safeSymbol = sanitizeSymbol(symbol);
  if (!safeSymbol) {
    return null;
  }

  return withCache(`fundamental:${safeSymbol}`, FUNDAMENTAL_TTL_MS, async () => {
    try {
      const quoteSummary = (await Promise.race([
        yahooFinance.quoteSummary(safeSymbol, {
          modules: [
            'financialData',
            'defaultKeyStatistics',
            'summaryDetail',
            'price',
            'summaryProfile',
          ],
        }),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error(`quoteSummary timed out after ${REQUEST_TIMEOUT_MS}ms`)), REQUEST_TIMEOUT_MS)
        ),
      ])) as Record<string, unknown>;

      return parseFundamentalSnapshot(safeSymbol, quoteSummary);
    } catch (error: unknown) {
      const maybeError = error as {
        message?: string;
        result?: Record<string, unknown>;
      };

      if (
        typeof maybeError?.message === 'string' &&
        maybeError.message.includes('validate with schema') &&
        maybeError.result
      ) {
        const parsedFromPartial = parseFundamentalSnapshot(safeSymbol, maybeError.result);
        if (parsedFromPartial) {
          return parsedFromPartial;
        }
      }

      if (shouldLog) {
        console.warn(
          `Warning: Error fetching fundamental data for ${safeSymbol}:`,
          error instanceof Error ? error.message : error
        );
      }
      return null;
    }
  });
}
