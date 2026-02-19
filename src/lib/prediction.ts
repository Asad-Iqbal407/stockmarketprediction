import { MACD, RSI, SMA } from 'technicalindicators';
import { withCache } from './cache';
import { getStockHistory, Interval, TimeRange } from './api';
import { FundamentalData, getFundamentalData } from './fundamental';
import { SP500_TICKERS } from './sp500';
import { normalizeRangeInterval, sanitizeSymbol } from './validation';

type Recommendation = 'Strong Buy' | 'Buy' | 'Hold' | 'Sell' | 'Strong Sell';
type RiskLevel = 'Low' | 'Medium' | 'High';
type DataQuality = 'Low' | 'Medium' | 'High';

export interface AnalysisResult {
  symbol: string;
  score: number;
  recommendation: Recommendation;
  confidence: number;
  price: number;
  indicators: {
    rsi: number;
    sma50: number | null;
    sma200: number | null;
    macd: {
      MACD: number | null;
      signal: number | null;
      histogram: number | null;
    };
  };
  fundamental: FundamentalData | null;
  reasons: string[];
  strengths: string[];
  cautions: string[];
  scoreBreakdown: {
    technical: number;
    fundamental: number;
    risk: number;
    total: number;
  };
  performance: {
    oneWeek: number | null;
    oneMonth: number | null;
    threeMonth: number | null;
    oneYear: number | null;
  };
  risk: {
    annualizedVolatility: number | null;
    maxDrawdown: number | null;
    riskLevel: RiskLevel;
    dataQuality: DataQuality;
    warnings: string[];
  };
  meta: {
    generatedAt: string;
    range: TimeRange;
    interval: Interval;
    dataPoints: number;
  };
}

type ScoreDetail = {
  score: number;
  reasons: string[];
  strengths: string[];
  cautions: string[];
};

const ANALYSIS_TTL_MS = 2 * 60 * 1000;
const MARKET_SCAN_TTL_MS = 3 * 60 * 1000;
const DEFAULT_UNIVERSE_SIZE = 60;
const MAX_UNIVERSE_SIZE = 200;

const INTRADAY_FETCH_RANGE: Partial<Record<TimeRange, TimeRange>> = {
  '1d': '1mo',
  '5d': '1mo',
};

const INTERVALS_PER_YEAR: Record<Interval, number> = {
  '1m': 252 * 390,
  '2m': 252 * 195,
  '5m': 252 * 78,
  '15m': 252 * 26,
  '30m': 252 * 13,
  '60m': 252 * 6.5,
  '90m': 252 * 4.33,
  '1h': 252 * 6.5,
  '1d': 252,
  '5d': 52,
  '1wk': 52,
  '1mo': 12,
  '3mo': 4,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function computeReturnPercent(closes: number[], periodsAgo: number): number | null {
  if (closes.length < periodsAgo + 1 || periodsAgo <= 0) {
    return null;
  }
  const latest = closes[closes.length - 1];
  const baseline = closes[closes.length - 1 - periodsAgo];
  if (baseline <= 0) {
    return null;
  }
  return ((latest - baseline) / baseline) * 100;
}

function standardDeviation(values: number[]): number {
  if (values.length < 2) {
    return 0;
  }
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance =
    values.reduce((sum, value) => sum + Math.pow(value - mean, 2), 0) / (values.length - 1);
  return Math.sqrt(variance);
}

function computeAnnualizedVolatility(closes: number[], interval: Interval): number | null {
  if (closes.length < 20) {
    return null;
  }
  const returns: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    const previous = closes[i - 1];
    const current = closes[i];
    if (previous <= 0 || current <= 0) {
      continue;
    }
    returns.push(Math.log(current / previous));
  }
  if (returns.length < 20) {
    return null;
  }
  const volatility = standardDeviation(returns) * Math.sqrt(INTERVALS_PER_YEAR[interval]);
  return volatility * 100;
}

function computeMaxDrawdown(closes: number[]): number | null {
  if (closes.length < 2) {
    return null;
  }
  let peak = closes[0];
  let maxDrawdown = 0;

  for (const close of closes) {
    if (close > peak) {
      peak = close;
      continue;
    }
    const drawdown = ((close - peak) / peak) * 100;
    if (drawdown < maxDrawdown) {
      maxDrawdown = drawdown;
    }
  }

  return maxDrawdown;
}

function getDataQuality(points: number): DataQuality {
  if (points >= 200) {
    return 'High';
  }
  if (points >= 80) {
    return 'Medium';
  }
  return 'Low';
}

function getRiskLevel(volatility: number | null, maxDrawdown: number | null): RiskLevel {
  if ((volatility ?? 0) >= 45 || (maxDrawdown ?? 0) <= -40) {
    return 'High';
  }
  if ((volatility ?? 0) >= 30 || (maxDrawdown ?? 0) <= -25) {
    return 'Medium';
  }
  return 'Low';
}

function scoreTechnicalSignals(
  currentPrice: number,
  rsi: number,
  sma50: number | null,
  sma200: number | null,
  macdHistogram: number | null
): ScoreDetail {
  const reasons: string[] = [];
  const strengths: string[] = [];
  const cautions: string[] = [];
  let score = 0;

  if (rsi < 30) {
    score += 2;
    reasons.push(`RSI ${rsi.toFixed(1)} is oversold, which can precede rebounds.`);
    strengths.push(`RSI indicates oversold conditions (${rsi.toFixed(1)}).`);
  } else if (rsi > 70) {
    score -= 2;
    reasons.push(`RSI ${rsi.toFixed(1)} is overbought, which raises pullback risk.`);
    cautions.push(`RSI is overbought (${rsi.toFixed(1)}).`);
  } else {
    reasons.push(`RSI ${rsi.toFixed(1)} is in a neutral range.`);
  }

  if (sma50 !== null) {
    if (currentPrice > sma50) {
      score += 1;
      strengths.push('Price is trading above the 50-period average.');
    } else {
      score -= 1;
      cautions.push('Price is trading below the 50-period average.');
    }
  } else {
    reasons.push('50-period SMA unavailable for this timeframe.');
  }

  if (sma200 !== null) {
    if (currentPrice > sma200) {
      score += 1;
      strengths.push('Price is trading above the 200-period average.');
    } else {
      score -= 1;
      cautions.push('Price is trading below the 200-period average.');
    }
  } else {
    reasons.push('200-period SMA unavailable for this timeframe.');
  }

  if (sma50 !== null && sma200 !== null) {
    if (sma50 > sma200) {
      score += 1;
      strengths.push('50-period average is above 200-period (long-term uptrend).');
    } else {
      score -= 1;
      cautions.push('50-period average is below 200-period (long-term downtrend).');
    }
  }

  if (macdHistogram !== null) {
    if (macdHistogram > 0) {
      score += 1;
      strengths.push('MACD momentum is positive.');
    } else {
      score -= 1;
      cautions.push('MACD momentum is negative.');
    }
  } else {
    reasons.push('MACD unavailable due to limited data points.');
  }

  return { score, reasons, strengths, cautions };
}

function scoreFundamentalSignals(fundamental: FundamentalData | null): ScoreDetail {
  const reasons: string[] = [];
  const strengths: string[] = [];
  const cautions: string[] = [];
  let score = 0;

  if (!fundamental) {
    reasons.push('Fundamental data unavailable; valuation score kept neutral.');
    cautions.push('Missing fundamental data lowers confidence.');
    return { score, reasons, strengths, cautions };
  }

  if (fundamental.peRatio !== null) {
    if (fundamental.peRatio > 0 && fundamental.peRatio <= 25) {
      score += 1;
      strengths.push(`P/E ratio (${fundamental.peRatio.toFixed(1)}) is in a reasonable range.`);
    } else if (fundamental.peRatio > 40 || fundamental.peRatio <= 0) {
      score -= 1;
      cautions.push(`P/E ratio (${fundamental.peRatio.toFixed(1)}) signals valuation risk.`);
    }
  }

  if (fundamental.pegRatio !== null) {
    if (fundamental.pegRatio > 0 && fundamental.pegRatio < 1.5) {
      score += 1;
      strengths.push(`PEG ratio (${fundamental.pegRatio.toFixed(2)}) supports valuation vs growth.`);
    } else if (fundamental.pegRatio > 2.5) {
      score -= 1;
      cautions.push(`PEG ratio (${fundamental.pegRatio.toFixed(2)}) is expensive vs growth.`);
    }
  }

  if (fundamental.roe !== null) {
    if (fundamental.roe >= 0.15) {
      score += 1;
      strengths.push(`ROE ${(fundamental.roe * 100).toFixed(1)}% indicates strong efficiency.`);
    } else if (fundamental.roe < 0.05) {
      score -= 1;
      cautions.push(`ROE ${(fundamental.roe * 100).toFixed(1)}% is weak.`);
    }
  }

  if (fundamental.debtToEquity !== null) {
    if (fundamental.debtToEquity <= 100) {
      score += 1;
      strengths.push(`Debt/Equity ${fundamental.debtToEquity.toFixed(1)} suggests manageable leverage.`);
    } else if (fundamental.debtToEquity >= 200) {
      score -= 1;
      cautions.push(`Debt/Equity ${fundamental.debtToEquity.toFixed(1)} indicates high leverage.`);
    }
  }

  if (fundamental.profitMargin !== null) {
    if (fundamental.profitMargin >= 0.15) {
      score += 1;
      strengths.push(`Profit margin ${(fundamental.profitMargin * 100).toFixed(1)}% is healthy.`);
    } else if (fundamental.profitMargin < 0.05) {
      score -= 1;
      cautions.push(`Profit margin ${(fundamental.profitMargin * 100).toFixed(1)}% is thin.`);
    }
  }

  return { score, reasons, strengths, cautions };
}

function scoreRiskSignals(
  performance: AnalysisResult['performance'],
  volatility: number | null,
  maxDrawdown: number | null,
  dataQuality: DataQuality,
  riskLevel: RiskLevel
): ScoreDetail {
  const reasons: string[] = [];
  const strengths: string[] = [];
  const cautions: string[] = [];
  let score = 0;

  if (volatility !== null) {
    if (volatility < 25) {
      score += 1;
      strengths.push(`Volatility ${volatility.toFixed(1)}% is comparatively low.`);
    } else if (volatility > 45) {
      score -= 1;
      cautions.push(`Volatility ${volatility.toFixed(1)}% is elevated.`);
    } else {
      reasons.push(`Volatility ${volatility.toFixed(1)}% is moderate.`);
    }
  }

  if (maxDrawdown !== null) {
    if (maxDrawdown > -20) {
      score += 1;
      strengths.push(`Max drawdown ${maxDrawdown.toFixed(1)}% indicates resilience.`);
    } else if (maxDrawdown < -40) {
      score -= 1;
      cautions.push(`Max drawdown ${maxDrawdown.toFixed(1)}% is deep.`);
    }
  }

  if (performance.threeMonth !== null) {
    if (performance.threeMonth > 0) {
      score += 1;
      strengths.push(`3-month return is positive (${performance.threeMonth.toFixed(1)}%).`);
    } else if (performance.threeMonth < -8) {
      score -= 1;
      cautions.push(`3-month return is weak (${performance.threeMonth.toFixed(1)}%).`);
    }
  }

  if (dataQuality === 'Low') {
    score -= 1;
    cautions.push('Limited data points reduce signal reliability.');
  } else if (dataQuality === 'High') {
    score += 1;
    strengths.push('Large data sample improves reliability.');
  }

  if (riskLevel === 'High') {
    cautions.push('Overall risk classification is high.');
  }

  return { score, reasons, strengths, cautions };
}

function deriveConfidence(
  totalScore: number,
  dataQuality: DataQuality,
  riskLevel: RiskLevel,
  hasFundamentalData: boolean,
  strengthsCount: number,
  cautionsCount: number
): number {
  let confidence = 40;

  if (dataQuality === 'High') confidence += 20;
  if (dataQuality === 'Medium') confidence += 10;
  if (dataQuality === 'Low') confidence += 5;

  confidence += Math.min(25, Math.abs(totalScore) * 3);
  confidence += Math.min(10, strengthsCount * 2);
  confidence -= Math.min(12, cautionsCount * 2);

  if (!hasFundamentalData) confidence -= 8;
  if (riskLevel === 'High') confidence -= 10;
  if (riskLevel === 'Low') confidence += 5;

  return clamp(Math.round(confidence), 0, 100);
}

function deriveRecommendation(
  totalScore: number,
  confidence: number,
  riskLevel: RiskLevel
): Recommendation {
  if (totalScore >= 7 && confidence >= 65 && riskLevel !== 'High') {
    return 'Strong Buy';
  }
  if (totalScore >= 4 && confidence >= 55) {
    return 'Buy';
  }
  if (totalScore <= -7) {
    return 'Strong Sell';
  }
  if (totalScore <= -4) {
    return 'Sell';
  }
  return 'Hold';
}

function getUniverseSizeLimit(overrideLimit?: number): number {
  if (typeof overrideLimit === 'number' && Number.isFinite(overrideLimit)) {
    return clamp(Math.floor(overrideLimit), 20, MAX_UNIVERSE_SIZE);
  }

  const envSize = Number(process.env.ANALYSIS_UNIVERSE_SIZE);
  if (Number.isFinite(envSize) && envSize > 0) {
    return clamp(Math.floor(envSize), 20, MAX_UNIVERSE_SIZE);
  }

  return DEFAULT_UNIVERSE_SIZE;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const currentIndex = cursor;
      cursor += 1;
      if (currentIndex >= items.length) {
        return;
      }
      results[currentIndex] = await worker(items[currentIndex], currentIndex);
    }
  });

  await Promise.all(workers);
  return results;
}

export async function analyzeStock(
  symbol: string,
  range: TimeRange = '1y',
  interval: Interval = '1d'
): Promise<AnalysisResult | null> {
  const safeSymbol = sanitizeSymbol(symbol);
  if (!safeSymbol) {
    return null;
  }

  const normalizedInterval = normalizeRangeInterval(range, interval);
  const fetchRange = INTRADAY_FETCH_RANGE[range] ?? range;
  const cacheKey = `analysis:${safeSymbol}:${range}:${normalizedInterval}`;

  return withCache(cacheKey, ANALYSIS_TTL_MS, async () => {
    const [history, fundamental] = await Promise.all([
      getStockHistory(safeSymbol, fetchRange, normalizedInterval),
      getFundamentalData(safeSymbol),
    ]);

    if (history.length < 30) {
      return null;
    }

    const closes = history.map((point) => point.close).filter((value) => Number.isFinite(value) && value > 0);
    if (closes.length < 30) {
      return null;
    }

    const currentPrice = closes[closes.length - 1];
    const rsiValues = RSI.calculate({ values: closes, period: 14 });
    const sma50Values = SMA.calculate({ values: closes, period: 50 });
    const sma200Values = SMA.calculate({ values: closes, period: 200 });
    const macdValues = MACD.calculate({
      values: closes,
      fastPeriod: 12,
      slowPeriod: 26,
      signalPeriod: 9,
      SimpleMAOscillator: false,
      SimpleMASignal: false,
    });

    const rsi = rsiValues[rsiValues.length - 1];
    if (rsi === undefined) {
      return null;
    }

    const sma50 = sma50Values[sma50Values.length - 1] ?? null;
    const sma200 = sma200Values[sma200Values.length - 1] ?? null;
    const latestMacd = macdValues[macdValues.length - 1] ?? null;

    const performance: AnalysisResult['performance'] = {
      oneWeek: computeReturnPercent(closes, Math.min(5, closes.length - 1)),
      oneMonth: computeReturnPercent(closes, Math.min(21, closes.length - 1)),
      threeMonth: computeReturnPercent(closes, Math.min(63, closes.length - 1)),
      oneYear: computeReturnPercent(closes, Math.min(252, closes.length - 1)),
    };

    const annualizedVolatility = computeAnnualizedVolatility(closes, normalizedInterval);
    const maxDrawdown = computeMaxDrawdown(closes);
    const dataQuality = getDataQuality(closes.length);
    const riskLevel = getRiskLevel(annualizedVolatility, maxDrawdown);

    const technical = scoreTechnicalSignals(
      currentPrice,
      rsi,
      sma50,
      sma200,
      latestMacd?.histogram ?? null
    );
    const fundamentalScore = scoreFundamentalSignals(fundamental);
    const riskScore = scoreRiskSignals(
      performance,
      annualizedVolatility,
      maxDrawdown,
      dataQuality,
      riskLevel
    );

    const scoreBreakdown = {
      technical: technical.score,
      fundamental: fundamentalScore.score,
      risk: riskScore.score,
      total: technical.score + fundamentalScore.score + riskScore.score,
    };

    const strengths = [...technical.strengths, ...fundamentalScore.strengths, ...riskScore.strengths];
    const cautions = [...technical.cautions, ...fundamentalScore.cautions, ...riskScore.cautions];
    const reasons = [...technical.reasons, ...fundamentalScore.reasons, ...riskScore.reasons, ...strengths, ...cautions];

    const confidence = deriveConfidence(
      scoreBreakdown.total,
      dataQuality,
      riskLevel,
      fundamental !== null,
      strengths.length,
      cautions.length
    );

    const recommendation = deriveRecommendation(scoreBreakdown.total, confidence, riskLevel);

    const warnings: string[] = [];
    if (riskLevel === 'High') {
      warnings.push('High volatility or drawdown risk detected.');
    }
    if (dataQuality !== 'High') {
      warnings.push(`Signal reliability is ${dataQuality.toLowerCase()} due to limited history.`);
    }
    if (!fundamental) {
      warnings.push('Fundamental data was unavailable for this symbol.');
    }

    return {
      symbol: safeSymbol,
      score: scoreBreakdown.total,
      recommendation,
      confidence,
      price: currentPrice,
      indicators: {
        rsi,
        sma50,
        sma200,
        macd: {
          MACD: latestMacd?.MACD ?? null,
          signal: latestMacd?.signal ?? null,
          histogram: latestMacd?.histogram ?? null,
        },
      },
      fundamental,
      reasons: Array.from(new Set(reasons)).slice(0, 12),
      strengths: Array.from(new Set(strengths)).slice(0, 6),
      cautions: Array.from(new Set(cautions)).slice(0, 6),
      scoreBreakdown,
      performance,
      risk: {
        annualizedVolatility,
        maxDrawdown,
        riskLevel,
        dataQuality,
        warnings,
      },
      meta: {
        generatedAt: new Date().toISOString(),
        range,
        interval: normalizedInterval,
        dataPoints: closes.length,
      },
    };
  });
}

export async function findBestStock(): Promise<AnalysisResult | null> {
  const all = await getAllStockAnalysis();
  return all.length > 0 ? all[0] : null;
}

export async function getAllStockAnalysis(limit?: number): Promise<AnalysisResult[]> {
  const boundedLimit = getUniverseSizeLimit(limit);
  const cacheKey = `market-scan:${boundedLimit}`;

  return withCache(cacheKey, MARKET_SCAN_TTL_MS, async () => {
    const universe = Array.from(
      new Set(SP500_TICKERS.map((ticker) => sanitizeSymbol(ticker)).filter(Boolean))
    ) as string[];

    const selected = universe.slice(0, boundedLimit);
    const results = await mapWithConcurrency(selected, 6, (ticker) =>
      analyzeStock(ticker, '1y', '1d')
    );

    const valid = results.filter((result): result is AnalysisResult => result !== null);
    const riskRank: Record<RiskLevel, number> = { Low: 3, Medium: 2, High: 1 };

    valid.sort((a, b) => {
      if (b.score !== a.score) {
        return b.score - a.score;
      }
      if (b.confidence !== a.confidence) {
        return b.confidence - a.confidence;
      }
      return riskRank[b.risk.riskLevel] - riskRank[a.risk.riskLevel];
    });

    return valid;
  });
}
