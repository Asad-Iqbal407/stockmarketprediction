'use client';

import { AnalysisResult } from '@/lib/prediction';
import { AlertTriangle, ArrowDown, ArrowUp, Gauge, Shield, Sparkles } from 'lucide-react';
import clsx from 'clsx';
import { formatCompactCurrency, formatPercent } from '@/lib/format';

interface PredictionCardProps {
  analysis: AnalysisResult;
}

const RISK_BADGE_STYLE: Record<AnalysisResult['risk']['riskLevel'], string> = {
  Low: 'text-green-400 bg-green-500/10 border-green-500/20',
  Medium: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20',
  High: 'text-red-400 bg-red-500/10 border-red-500/20',
};

function recommendationClass(recommendation: AnalysisResult['recommendation']): string {
  if (recommendation === 'Strong Buy') return 'text-green-500 bg-green-500/10 border-green-500/20';
  if (recommendation === 'Buy') return 'text-green-400 bg-green-500/10 border-green-500/20';
  if (recommendation === 'Strong Sell') return 'text-red-500 bg-red-500/10 border-red-500/20';
  if (recommendation === 'Sell') return 'text-red-400 bg-red-500/10 border-red-500/20';
  return 'text-yellow-500 bg-yellow-500/10 border-yellow-500/20';
}

function confidenceTone(confidence: number): string {
  if (confidence >= 75) return 'text-green-400';
  if (confidence >= 55) return 'text-yellow-400';
  return 'text-red-400';
}

export default function PredictionCard({ analysis }: PredictionCardProps) {
  const normalizedScore = Math.min(100, Math.max(0, ((analysis.score + 12) / 24) * 100));
  const threeMonthReturn = formatPercent(analysis.performance.threeMonth);
  const oneYearReturn = formatPercent(analysis.performance.oneYear);

  return (
    <article className="bg-card rounded-xl shadow-lg border border-border p-6 h-full flex flex-col gap-6">
      <header className="flex justify-between items-start">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <h2 className="text-4xl font-extrabold tracking-tight text-foreground">{analysis.symbol}</h2>
            <span
              className={clsx(
                'px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider border',
                recommendationClass(analysis.recommendation)
              )}
            >
              {analysis.recommendation}
            </span>
          </div>
          <p className="text-2xl font-mono text-foreground/80">${analysis.price.toFixed(2)}</p>
        </div>
        <div className="text-right">
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Confidence</p>
          <p className={clsx('text-3xl font-black', confidenceTone(analysis.confidence))}>
            {analysis.confidence}%
          </p>
        </div>
      </header>

      <section>
        <div className="flex justify-between text-xs text-muted-foreground mb-2 font-medium uppercase tracking-wide">
          <span>Bearish</span>
          <span>Neutral</span>
          <span>Bullish</span>
        </div>
        <div className="w-full bg-secondary rounded-full h-3 relative overflow-hidden">
          <div className="absolute top-0 bottom-0 left-1/2 w-px bg-background/80" />
          <div
            className={clsx(
              'h-full rounded-full transition-all duration-500',
              analysis.score >= 0
                ? 'bg-gradient-to-r from-emerald-600 to-emerald-400'
                : 'bg-gradient-to-r from-rose-600 to-rose-400'
            )}
            style={{
              width: `${Math.abs(normalizedScore - 50) * 2}%`,
              left: analysis.score >= 0 ? '50%' : `${50 - Math.abs(normalizedScore - 50) * 2}%`,
            }}
          />
        </div>
        <div className="mt-3 grid grid-cols-4 gap-2 text-center">
          <div className="rounded-md border border-border p-2">
            <p className="text-[10px] uppercase text-muted-foreground">Technical</p>
            <p className="font-semibold">{analysis.scoreBreakdown.technical}</p>
          </div>
          <div className="rounded-md border border-border p-2">
            <p className="text-[10px] uppercase text-muted-foreground">Fundamental</p>
            <p className="font-semibold">{analysis.scoreBreakdown.fundamental}</p>
          </div>
          <div className="rounded-md border border-border p-2">
            <p className="text-[10px] uppercase text-muted-foreground">Risk</p>
            <p className="font-semibold">{analysis.scoreBreakdown.risk}</p>
          </div>
          <div className="rounded-md border border-border p-2">
            <p className="text-[10px] uppercase text-muted-foreground">Total</p>
            <p className="font-semibold">{analysis.score}</p>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-lg border border-border bg-secondary/20 p-3">
          <p className="text-[11px] uppercase text-muted-foreground">3M Return</p>
          <p
            className={clsx(
              'font-mono text-lg',
              analysis.performance.threeMonth === null
                ? 'text-foreground'
                : analysis.performance.threeMonth >= 0
                  ? 'text-green-400'
                  : 'text-red-400'
            )}
          >
            {threeMonthReturn}
          </p>
        </div>
        <div className="rounded-lg border border-border bg-secondary/20 p-3">
          <p className="text-[11px] uppercase text-muted-foreground">1Y Return</p>
          <p
            className={clsx(
              'font-mono text-lg',
              analysis.performance.oneYear === null
                ? 'text-foreground'
                : analysis.performance.oneYear >= 0
                  ? 'text-green-400'
                  : 'text-red-400'
            )}
          >
            {oneYearReturn}
          </p>
        </div>
        <div className="rounded-lg border border-border bg-secondary/20 p-3">
          <div className="flex items-center justify-between">
            <p className="text-[11px] uppercase text-muted-foreground">Risk Level</p>
            <Shield className="h-3.5 w-3.5 text-muted-foreground" />
          </div>
          <span className={clsx('inline-flex mt-1 px-2 py-0.5 rounded border text-xs font-medium', RISK_BADGE_STYLE[analysis.risk.riskLevel])}>
            {analysis.risk.riskLevel}
          </span>
        </div>
        <div className="rounded-lg border border-border bg-secondary/20 p-3">
          <div className="flex items-center justify-between">
            <p className="text-[11px] uppercase text-muted-foreground">Volatility</p>
            <Gauge className="h-3.5 w-3.5 text-muted-foreground" />
          </div>
          <p className="font-mono text-lg">{formatPercent(analysis.risk.annualizedVolatility)}</p>
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <h4 className="text-sm font-semibold text-foreground flex items-center gap-2 mb-2">
            <Sparkles className="h-4 w-4 text-green-400" />
            Strengths
          </h4>
          <ul className="space-y-2 text-sm">
            {analysis.strengths.length > 0 ? (
              analysis.strengths.map((item) => (
                <li key={item} className="flex items-start gap-2 text-muted-foreground">
                  <ArrowUp className="h-3.5 w-3.5 text-green-400 mt-0.5 shrink-0" />
                  <span>{item}</span>
                </li>
              ))
            ) : (
              <li className="text-muted-foreground">No clear bullish edge in current data.</li>
            )}
          </ul>
        </div>
        <div>
          <h4 className="text-sm font-semibold text-foreground flex items-center gap-2 mb-2">
            <AlertTriangle className="h-4 w-4 text-red-400" />
            Cautions
          </h4>
          <ul className="space-y-2 text-sm">
            {analysis.cautions.length > 0 ? (
              analysis.cautions.map((item) => (
                <li key={item} className="flex items-start gap-2 text-muted-foreground">
                  <ArrowDown className="h-3.5 w-3.5 text-red-400 mt-0.5 shrink-0" />
                  <span>{item}</span>
                </li>
              ))
            ) : (
              <li className="text-muted-foreground">No major caution flags in the model output.</li>
            )}
          </ul>
        </div>
      </section>

      {analysis.fundamental && (
        <section className="border-t border-border pt-4">
          <h4 className="text-sm font-semibold text-foreground mb-3">Fundamental Snapshot</h4>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-md bg-secondary/20 p-2">
              <p className="text-muted-foreground text-xs">Market Cap</p>
              <p className="font-mono">{formatCompactCurrency(analysis.fundamental.marketCap)}</p>
            </div>
            <div className="rounded-md bg-secondary/20 p-2">
              <p className="text-muted-foreground text-xs">P/E</p>
              <p className="font-mono">
                {analysis.fundamental.peRatio !== null ? analysis.fundamental.peRatio.toFixed(1) : 'N/A'}
              </p>
            </div>
            <div className="rounded-md bg-secondary/20 p-2">
              <p className="text-muted-foreground text-xs">PEG</p>
              <p className="font-mono">
                {analysis.fundamental.pegRatio !== null ? analysis.fundamental.pegRatio.toFixed(2) : 'N/A'}
              </p>
            </div>
            <div className="rounded-md bg-secondary/20 p-2">
              <p className="text-muted-foreground text-xs">ROE</p>
              <p className="font-mono">
                {formatPercent(
                  analysis.fundamental.roe !== null ? analysis.fundamental.roe * 100 : null
                )}
              </p>
            </div>
          </div>
        </section>
      )}
    </article>
  );
}
