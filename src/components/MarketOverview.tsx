'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ShieldAlert, Sparkles } from 'lucide-react';
import PredictionCard from '@/components/PredictionCard';
import PriceChart from '@/components/PriceChart';
import StockTable from '@/components/StockTable';
import { AnalysisResult } from '@/lib/prediction';
import { HistoricalData } from '@/lib/api';
import { formatPercent } from '@/lib/format';

const DEFAULT_LIMIT = 60;

function buildQuery(params: Record<string, string>) {
  const query = new URLSearchParams(params);
  return query.toString();
}

export default function MarketOverview() {
  const [analysis, setAnalysis] = useState<AnalysisResult[]>([]);
  const [bestStock, setBestStock] = useState<AnalysisResult | null>(null);
  const [history, setHistory] = useState<HistoricalData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isCancelled = false;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    async function loadMarket() {
      setIsLoading(true);
      setError(null);

      try {
        const marketQuery = buildQuery({ limit: String(DEFAULT_LIMIT) });
        const marketRes = await fetch(`/api/market?${marketQuery}`, {
          signal: controller.signal,
          cache: 'no-store',
        });

        if (!marketRes.ok) {
          throw new Error('Failed to fetch market data.');
        }

        const marketData = (await marketRes.json()) as AnalysisResult[];
        if (!Array.isArray(marketData)) {
          throw new Error('Market data response invalid.');
        }

        if (isCancelled) return;
        setAnalysis(marketData);

        const top = marketData.length > 0 ? marketData[0] : null;
        setBestStock(top);

        if (!top) {
          setHistory([]);
          return;
        }

        const historyQuery = buildQuery({
          symbol: top.symbol,
          range: '1y',
          interval: '1d',
        });
        const historyRes = await fetch(`/api/history?${historyQuery}`, {
          signal: controller.signal,
          cache: 'no-store',
        });

        if (!historyRes.ok) {
          throw new Error('Failed to fetch history for top candidate.');
        }

        const historyData = (await historyRes.json()) as HistoricalData[];
        if (!Array.isArray(historyData)) {
          throw new Error('History response invalid.');
        }

        if (isCancelled) return;
        setHistory(historyData);
      } catch (err) {
        if (isCancelled) return;
        setError(err instanceof Error ? err.message : 'Unexpected error.');
        setAnalysis([]);
        setBestStock(null);
        setHistory([]);
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
        clearTimeout(timeout);
      }
    }

    loadMarket();

    return () => {
      isCancelled = true;
      controller.abort();
      clearTimeout(timeout);
    };
  }, []);

  const topCandidates = analysis.slice(0, 3);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-24 text-muted-foreground">
        <div className="h-2 w-32 animate-pulse rounded-full bg-muted/60" />
        <p className="text-sm">Loading market data...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center p-12 border border-dashed border-border rounded-xl bg-card/50">
        <AlertTriangle className="h-10 w-10 text-yellow-500 mb-4" />
        <h3 className="text-xl font-bold text-foreground mb-2">Market Data Unavailable</h3>
        <p className="text-muted-foreground text-center max-w-md">{error}</p>
      </div>
    );
  }

  if (!bestStock) {
    return (
      <div className="flex flex-col items-center justify-center p-12 border border-dashed border-border rounded-xl bg-card/50">
        <AlertTriangle className="h-10 w-10 text-yellow-500 mb-4" />
        <h3 className="text-xl font-bold text-foreground mb-2">No Candidates Found</h3>
        <p className="text-muted-foreground text-center max-w-md">
          Unable to rank stocks at the moment. Try again shortly.
        </p>
      </div>
    );
  }

  return (
    <>
      <section className="mb-8 rounded-xl border border-yellow-500/20 bg-yellow-500/5 p-4 flex gap-3 items-start">
        <ShieldAlert className="h-5 w-5 text-yellow-400 mt-0.5 shrink-0" />
        <p className="text-sm text-yellow-100/90">
          This is decision support, not personalized financial advice. Validate with your own risk tolerance,
          diversification plan, and fundamentals before investing.
        </p>
      </section>

      <section className="mb-16">
        <div className="flex items-center gap-3 mb-8">
          <div className="bg-primary/20 p-2 rounded-lg">
            <Sparkles className="h-5 w-5 text-primary" />
          </div>
          <h2 className="text-2xl font-bold text-foreground">Top Ranked Candidate</h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
          <PredictionCard analysis={bestStock} />

          <div className="flex flex-col gap-4 h-full">
            <div className="bg-card border border-border rounded-xl p-6 shadow-lg h-[470px]">
              <PriceChart data={history} symbol={bestStock.symbol} range="1y" />
            </div>

            <div className="bg-card border border-border rounded-xl p-4 shadow-lg">
              <h3 className="text-sm font-semibold text-foreground mb-3">Decision Context</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                <div className="rounded-md bg-secondary/30 p-3">
                  <p className="text-xs text-muted-foreground uppercase">Score</p>
                  <p className="font-semibold">{bestStock.score}</p>
                </div>
                <div className="rounded-md bg-secondary/30 p-3">
                  <p className="text-xs text-muted-foreground uppercase">Confidence</p>
                  <p className="font-semibold">{bestStock.confidence}%</p>
                </div>
                <div className="rounded-md bg-secondary/30 p-3">
                  <p className="text-xs text-muted-foreground uppercase">Risk</p>
                  <p className="font-semibold">{bestStock.risk.riskLevel}</p>
                </div>
                <div className="rounded-md bg-secondary/30 p-3">
                  <p className="text-xs text-muted-foreground uppercase">Data Quality</p>
                  <p className="font-semibold">{bestStock.risk.dataQuality}</p>
                </div>
              </div>
              <p className="text-xs text-muted-foreground mt-3">
                Updated {new Date(bestStock.meta.generatedAt).toLocaleString()} | Universe analyzed:{' '}
                {analysis.length} symbols
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="mb-12">
        <h2 className="text-2xl font-bold text-foreground mb-5">Top 3 Ranked Picks</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {topCandidates.map((candidate, index) => (
            <Link
              key={candidate.symbol}
              href={`/stock/${candidate.symbol}`}
              className="rounded-xl border border-border bg-card p-4 hover:border-primary/40 transition-colors"
            >
              <p className="text-xs uppercase text-muted-foreground">Rank #{index + 1}</p>
              <p className="text-xl font-bold mt-1">{candidate.symbol}</p>
              <p className="text-sm text-muted-foreground">{candidate.recommendation}</p>
              <div className="grid grid-cols-2 gap-2 mt-3 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">Score</p>
                  <p className="font-semibold">{candidate.score}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Confidence</p>
                  <p className="font-semibold">{candidate.confidence}%</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Risk</p>
                  <p className="font-semibold">{candidate.risk.riskLevel}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">3M Return</p>
                  <p className="font-semibold">{formatPercent(candidate.performance.threeMonth)}</p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section id="market" className="mb-12">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold text-foreground">Market Ranking Table</h2>
          <div className="text-sm text-muted-foreground">
            Ranked universe: <span className="font-mono text-foreground font-bold">{analysis.length}</span> stocks
          </div>
        </div>
        <StockTable data={analysis} />
      </section>
    </>
  );
}
