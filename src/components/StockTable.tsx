'use client';

import { AnalysisResult } from '@/lib/prediction';
import { useMemo, useState } from 'react';
import { ArrowUpDown, Minus, TrendingDown, TrendingUp } from 'lucide-react';
import clsx from 'clsx';
import Link from 'next/link';
import { formatCompactCurrency, formatPercent } from '@/lib/format';

interface StockTableProps {
  data: AnalysisResult[];
}

type SortField =
  | 'symbol'
  | 'price'
  | 'marketCap'
  | 'score'
  | 'recommendation'
  | 'rsi'
  | 'confidence'
  | 'threeMonth'
  | 'risk';

type SortDirection = 'asc' | 'desc';

const RISK_RANK: Record<AnalysisResult['risk']['riskLevel'], number> = {
  Low: 1,
  Medium: 2,
  High: 3,
};

export default function StockTable({ data }: StockTableProps) {
  const [sortField, setSortField] = useState<SortField>('score');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [query, setQuery] = useState('');

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((value) => (value === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
  };

  const filteredData = useMemo(() => {
    const normalizedQuery = query.trim().toUpperCase();
    if (!normalizedQuery) {
      return data;
    }
    return data.filter((stock) => stock.symbol.includes(normalizedQuery));
  }, [data, query]);

  const sortedData = useMemo(() => {
    const sorted = [...filteredData];
    sorted.sort((a, b) => {
      let aValue: number | string = 0;
      let bValue: number | string = 0;

      switch (sortField) {
        case 'symbol':
          aValue = a.symbol;
          bValue = b.symbol;
          break;
        case 'price':
          aValue = a.price;
          bValue = b.price;
          break;
        case 'marketCap':
          aValue = a.fundamental?.marketCap ?? 0;
          bValue = b.fundamental?.marketCap ?? 0;
          break;
        case 'score':
          aValue = a.score;
          bValue = b.score;
          break;
        case 'recommendation':
          aValue = a.recommendation;
          bValue = b.recommendation;
          break;
        case 'rsi':
          aValue = a.indicators.rsi;
          bValue = b.indicators.rsi;
          break;
        case 'confidence':
          aValue = a.confidence;
          bValue = b.confidence;
          break;
        case 'threeMonth':
          aValue = a.performance.threeMonth ?? -999;
          bValue = b.performance.threeMonth ?? -999;
          break;
        case 'risk':
          aValue = RISK_RANK[a.risk.riskLevel];
          bValue = RISK_RANK[b.risk.riskLevel];
          break;
      }

      if (aValue < bValue) return sortDirection === 'asc' ? -1 : 1;
      if (aValue > bValue) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });
    return sorted;
  }, [filteredData, sortDirection, sortField]);

  const getScoreColor = (score: number) => {
    if (score >= 6) return 'bg-green-500/15 text-green-500 border-green-500/20';
    if (score >= 3) return 'bg-green-500/10 text-green-400 border-green-500/10';
    if (score <= -6) return 'bg-red-500/15 text-red-500 border-red-500/20';
    if (score <= -3) return 'bg-red-500/10 text-red-400 border-red-500/10';
    return 'bg-secondary text-muted-foreground border-transparent';
  };

  const getRiskColor = (riskLevel: AnalysisResult['risk']['riskLevel']) => {
    if (riskLevel === 'Low') return 'text-green-400';
    if (riskLevel === 'Medium') return 'text-yellow-400';
    return 'text-red-400';
  };

  return (
    <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border/60 px-4 py-3">
        <p className="text-sm text-muted-foreground">
          Showing <span className="font-semibold text-foreground">{sortedData.length}</span> stocks
        </p>
        <input
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Filter symbol..."
          className="h-9 w-full sm:w-56 rounded-md border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        />
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-muted/50 text-muted-foreground uppercase text-xs font-semibold">
            <tr>
              {[
                { label: 'Symbol', field: 'symbol' },
                { label: 'Price', field: 'price' },
                { label: '3M Return', field: 'threeMonth' },
                { label: 'Risk', field: 'risk' },
                { label: 'Confidence', field: 'confidence' },
                { label: 'Score', field: 'score' },
                { label: 'Recommendation', field: 'recommendation' },
                { label: 'Market Cap', field: 'marketCap' },
                { label: 'RSI', field: 'rsi' },
              ].map((column) => (
                <th
                  key={column.field}
                  className="px-4 py-3 cursor-pointer hover:bg-muted/50 transition-colors select-none group whitespace-nowrap"
                  onClick={() => handleSort(column.field as SortField)}
                >
                  <div className="flex items-center gap-1">
                    {column.label}
                    <ArrowUpDown
                      className={clsx(
                        'h-3 w-3 transition-opacity',
                        sortField === column.field ? 'opacity-100 text-primary' : 'opacity-0 group-hover:opacity-50'
                      )}
                    />
                  </div>
                </th>
              ))}
              <th className="px-4 py-3 whitespace-nowrap">Trend</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {sortedData.map((stock) => (
              <tr key={stock.symbol} className="hover:bg-muted/30 transition-colors group">
                <td className="px-4 py-3 font-semibold text-foreground group-hover:text-primary transition-colors">
                  <Link
                    href={`/stock/${stock.symbol}`}
                    className="hover:underline focus:outline-none focus:ring-2 focus:ring-primary rounded"
                  >
                    {stock.symbol}
                  </Link>
                </td>
                <td className="px-4 py-3 font-mono text-foreground/90">${stock.price.toFixed(2)}</td>
                <td
                  className={clsx(
                    'px-4 py-3 font-mono',
                    stock.performance.threeMonth === null
                      ? 'text-foreground/80'
                      : stock.performance.threeMonth >= 0
                        ? 'text-green-400'
                        : 'text-red-400'
                  )}
                >
                  {formatPercent(stock.performance.threeMonth)}
                </td>
                <td className={clsx('px-4 py-3 font-medium', getRiskColor(stock.risk.riskLevel))}>
                  {stock.risk.riskLevel}
                </td>
                <td className="px-4 py-3 font-mono text-foreground/80">{stock.confidence}%</td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium border ${getScoreColor(stock.score)}`}
                  >
                    {stock.score > 0 ? '+' : ''}
                    {stock.score}
                  </span>
                </td>
                <td className="px-4 py-3 text-foreground/80 whitespace-nowrap">{stock.recommendation}</td>
                <td className="px-4 py-3 font-mono text-muted-foreground">
                  {formatCompactCurrency(stock.fundamental?.marketCap)}
                </td>
                <td className="px-4 py-3 font-mono text-foreground/80">
                  <span
                    className={clsx(
                      stock.indicators.rsi > 70
                        ? 'text-red-400'
                        : stock.indicators.rsi < 30
                          ? 'text-green-400'
                          : 'text-foreground/80'
                    )}
                  >
                    {stock.indicators.rsi.toFixed(1)}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {stock.indicators.sma200 !== null ? (
                    stock.price > stock.indicators.sma200 ? (
                      <div className="flex items-center text-green-500 text-xs font-medium">
                        <TrendingUp className="mr-1 h-3 w-3" /> Bullish
                      </div>
                    ) : (
                      <div className="flex items-center text-red-500 text-xs font-medium">
                        <TrendingDown className="mr-1 h-3 w-3" /> Bearish
                      </div>
                    )
                  ) : (
                    <div className="flex items-center text-muted-foreground text-xs font-medium">
                      <Minus className="mr-1 h-3 w-3" /> Neutral
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {sortedData.length === 0 && (
              <tr>
                <td colSpan={10} className="px-4 py-10 text-center text-muted-foreground">
                  No symbols match the current filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
