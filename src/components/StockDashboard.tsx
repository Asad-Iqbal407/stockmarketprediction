'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { AlertTriangle, Loader2, Settings2 } from 'lucide-react';
import { HistoricalData, Interval, TimeRange } from '@/lib/api';
import { AnalysisResult } from '@/lib/prediction';
import {
  AVAILABLE_INDICATORS,
  calculateIndicator,
  getIndicatorKey,
} from '@/lib/indicators';
import { formatPercent } from '@/lib/format';
import PredictionCard from '@/components/PredictionCard';
import PriceChart from '@/components/PriceChart';

interface StockDashboardProps {
  symbol: string;
  initialAnalysis: AnalysisResult | null;
  initialHistory: HistoricalData[];
}

const RANGES: { label: string; value: TimeRange; interval: Interval }[] = [
  { label: '1D', value: '1d', interval: '5m' },
  { label: '1W', value: '5d', interval: '15m' },
  { label: '1M', value: '1mo', interval: '1d' },
  { label: '6M', value: '6mo', interval: '1d' },
  { label: '1Y', value: '1y', interval: '1d' },
  { label: '5Y', value: '5y', interval: '1wk' },
  { label: '10Y', value: '10y', interval: '1mo' },
  { label: 'Max', value: 'max', interval: '1mo' },
];

function downsampleData<T>(items: T[], maxPoints = 450): T[] {
  if (items.length <= maxPoints) {
    return items;
  }
  const sampled: T[] = [];
  const step = (items.length - 1) / (maxPoints - 1);

  for (let i = 0; i < maxPoints; i++) {
    const index = Math.round(i * step);
    sampled.push(items[index]);
  }

  return sampled;
}

export default function StockDashboard({
  symbol,
  initialAnalysis,
  initialHistory,
}: StockDashboardProps) {
  const [range, setRange] = useState<TimeRange>('1y');
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(initialAnalysis);
  const [history, setHistory] = useState<HistoricalData[]>(initialHistory);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedIndicators, setSelectedIndicators] = useState<Set<string>>(
    new Set(['SMA_50', 'SMA_200'])
  );
  const [showIndicators, setShowIndicators] = useState(false);

  const toggleIndicator = (key: string) => {
    setSelectedIndicators((previous) => {
      const next = new Set(previous);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const chartDataWithIndicators = useMemo(() => {
    if (!history || history.length === 0) {
      return [];
    }

    const merged = history.map((item) => ({ ...item })) as Array<Record<string, unknown>>;

    AVAILABLE_INDICATORS.forEach((indicator) => {
      const key = getIndicatorKey(indicator);
      if (!selectedIndicators.has(key)) {
        return;
      }

      const values = calculateIndicator(history, indicator);
      if (values.length !== merged.length) {
        return;
      }

      if (indicator.type === 'BollingerBands') {
        for (let i = 0; i < merged.length; i++) {
          const value = values[i] as { upper: number; middle: number; lower: number } | null;
          if (!value) continue;
          merged[i][`${key}_upper`] = value.upper;
          merged[i][`${key}_middle`] = value.middle;
          merged[i][`${key}_lower`] = value.lower;
        }
        return;
      }

      if (indicator.type === 'Stochastic') {
        for (let i = 0; i < merged.length; i++) {
          const value = values[i] as { k: number; d: number } | null;
          if (!value) continue;
          merged[i][`${key}_k`] = value.k;
          merged[i][`${key}_d`] = value.d;
        }
        return;
      }

      for (let i = 0; i < merged.length; i++) {
        merged[i][key] = values[i] as number | null;
      }
    });

    return downsampleData(merged);
  }, [history, selectedIndicators]);

  const activeIndicatorsList = useMemo(
    () => AVAILABLE_INDICATORS.filter((indicator) => selectedIndicators.has(getIndicatorKey(indicator))),
    [selectedIndicators]
  );

  const handleRangeChange = async (newRange: TimeRange, newInterval: Interval) => {
    setIsLoading(true);
    setError(null);
    setRange(newRange);

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);

      const query = new URLSearchParams({
        symbol,
        range: newRange,
        interval: newInterval,
      });

      const [historyRes, analysisRes] = await Promise.all([
        fetch(`/api/history?${query.toString()}`, { signal: controller.signal }),
        fetch(`/api/analyze?${query.toString()}`, { signal: controller.signal }),
      ]);

      clearTimeout(timeout);

      if (historyRes.ok) {
        const historyData = (await historyRes.json()) as HistoricalData[];
        if (Array.isArray(historyData) && historyData.length > 0) {
          setHistory(historyData);
        } else {
          setHistory([]);
          setError('No historical data available for this range.');
        }
      } else {
        setError('Failed to fetch historical data.');
      }

      if (analysisRes.ok) {
        const analysisData = await analysisRes.json();
        if (analysisData && !analysisData.error) {
          setAnalysis(analysisData as AnalysisResult);
        } else {
          setAnalysis(null);
          setError('Analysis unavailable for this range.');
        }
      } else {
        setAnalysis(null);
        setError('Failed to refresh analysis for this range.');
      }
    } catch (error) {
      console.error('Error updating dashboard:', error);
      setError('Request timed out. Please retry.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
      <header className="mb-8">
        <h1 className="text-3xl md:text-5xl font-bold text-foreground mb-2">
          {symbol} <span className="text-muted-foreground font-normal text-2xl">Analysis</span>
        </h1>
        <p className="text-muted-foreground">
          Multi-factor model using price trend, momentum, fundamentals, and risk diagnostics.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        <div className="lg:col-span-1">
          {analysis ? (
            <>
              <PredictionCard analysis={analysis} />

              <div className="mt-6 bg-card border border-border rounded-xl p-6 shadow-lg">
                <h3 className="text-lg font-semibold mb-4 text-foreground">Model Diagnostics</h3>
                <div className="grid grid-cols-2 gap-3 text-sm mb-4">
                  <div className="rounded-md bg-secondary/20 p-3">
                    <p className="text-xs uppercase text-muted-foreground">Data Points</p>
                    <p className="font-semibold">{analysis.meta.dataPoints}</p>
                  </div>
                  <div className="rounded-md bg-secondary/20 p-3">
                    <p className="text-xs uppercase text-muted-foreground">Data Quality</p>
                    <p className="font-semibold">{analysis.risk.dataQuality}</p>
                  </div>
                  <div className="rounded-md bg-secondary/20 p-3">
                    <p className="text-xs uppercase text-muted-foreground">Max Drawdown</p>
                    <p className="font-semibold">{formatPercent(analysis.risk.maxDrawdown)}</p>
                  </div>
                  <div className="rounded-md bg-secondary/20 p-3">
                    <p className="text-xs uppercase text-muted-foreground">Volatility</p>
                    <p className="font-semibold">{formatPercent(analysis.risk.annualizedVolatility)}</p>
                  </div>
                </div>

                <div className="space-y-2 text-sm">
                  <p className="text-muted-foreground">
                    1W: <span className="text-foreground">{formatPercent(analysis.performance.oneWeek)}</span>
                  </p>
                  <p className="text-muted-foreground">
                    1M: <span className="text-foreground">{formatPercent(analysis.performance.oneMonth)}</span>
                  </p>
                  <p className="text-muted-foreground">
                    3M: <span className="text-foreground">{formatPercent(analysis.performance.threeMonth)}</span>
                  </p>
                  <p className="text-muted-foreground">
                    1Y: <span className="text-foreground">{formatPercent(analysis.performance.oneYear)}</span>
                  </p>
                </div>

                {analysis.risk.warnings.length > 0 && (
                  <div className="mt-4 space-y-2">
                    {analysis.risk.warnings.map((warning) => (
                      <div
                        key={warning}
                        className="rounded-md border border-yellow-500/20 bg-yellow-500/5 px-3 py-2 text-xs text-yellow-100/90"
                      >
                        {warning}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center justify-center p-8 border border-dashed border-border rounded-xl bg-card/50">
              <AlertTriangle className="h-10 w-10 text-yellow-500 mb-4" />
              <h3 className="text-lg font-bold text-foreground mb-2">Analysis Unavailable</h3>
              <p className="text-sm text-muted-foreground text-center">
                Insufficient data for this symbol in the selected timeframe.
              </p>
            </div>
          )}
        </div>

        <div className="lg:col-span-2 flex flex-col h-full">
          <div className="bg-card p-6 rounded-xl shadow-lg border border-border flex flex-col h-[600px]">
            <div className="flex flex-col justify-between mb-4 gap-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <h3 className="text-xl font-bold text-foreground flex items-center gap-2">
                  <span className="text-primary">{symbol}</span> Price History
                  {isLoading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                </h3>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setShowIndicators((value) => !value)}
                    className={clsx(
                      'flex items-center gap-2 px-3 py-1 text-xs font-medium rounded-md transition-all border border-border',
                      showIndicators
                        ? 'bg-secondary text-secondary-foreground'
                        : 'bg-background text-muted-foreground hover:text-foreground'
                    )}
                  >
                    <Settings2 className="h-3 w-3" />
                    Indicators
                  </button>

                  <div className="flex flex-wrap gap-1 bg-muted/50 p-1 rounded-lg">
                    {RANGES.map((item) => (
                      <button
                        key={item.value}
                        onClick={() => handleRangeChange(item.value, item.interval)}
                        disabled={isLoading}
                        className={clsx(
                          'px-3 py-1 text-xs font-medium rounded-md transition-all',
                          range === item.value
                            ? 'bg-primary text-primary-foreground shadow-sm'
                            : 'text-muted-foreground hover:bg-background hover:text-foreground'
                        )}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {showIndicators && (
                <div className="p-4 bg-muted/20 rounded-lg border border-border animate-in fade-in slide-in-from-top-2">
                  <h4 className="text-xs font-semibold text-muted-foreground mb-3 uppercase tracking-wider">
                    Available Indicators
                  </h4>
                  <div className="flex flex-wrap gap-3">
                    {AVAILABLE_INDICATORS.map((indicator) => {
                      const key = getIndicatorKey(indicator);
                      const isSelected = selectedIndicators.has(key);
                      return (
                        <button
                          key={key}
                          onClick={() => toggleIndicator(key)}
                          className={clsx(
                            'flex items-center gap-2 px-3 py-1.5 rounded-full text-xs border transition-all',
                            isSelected
                              ? 'bg-primary/10 border-primary text-primary'
                              : 'bg-background border-border text-muted-foreground hover:border-primary/50'
                          )}
                        >
                          <div
                            className={clsx(
                              'w-2 h-2 rounded-full',
                              isSelected ? 'bg-primary' : 'bg-muted-foreground/30'
                            )}
                          />
                          {indicator.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="flex-grow w-full min-h-0">
              <PriceChart
                key={`${symbol}-${range}`}
                data={chartDataWithIndicators}
                symbol={symbol}
                range={range}
                activeIndicators={activeIndicatorsList}
              />
              {error && (
                <div className="mt-3 rounded-md border border-yellow-500/20 bg-yellow-500/5 px-3 py-2 text-xs text-yellow-100/90">
                  {error}
                </div>
              )}
            </div>
          </div>

          {analysis && (
            <div className="mt-6 space-y-4">
              <h3 className="text-lg font-semibold text-foreground">Why this score?</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {analysis.reasons.map((reason) => (
                  <div
                    key={reason}
                    className="bg-card/50 border border-border p-4 rounded-lg text-sm text-muted-foreground"
                  >
                    {reason}
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                For portfolio context, compare this symbol against other ranked names in the{' '}
                <Link href="/#market" className="text-primary hover:underline">
                  market table
                </Link>
                .
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
