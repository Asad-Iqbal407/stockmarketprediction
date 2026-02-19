'use client';

import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { HistoricalData, TimeRange } from '@/lib/api';
import { IndicatorConfig, getIndicatorKey } from '@/lib/indicators';

type ChartDatum = HistoricalData | Record<string, unknown>;

interface PriceChartProps {
  data: ChartDatum[];
  symbol: string;
  range: TimeRange;
  activeIndicators?: IndicatorConfig[];
}

function PriceChartComponent({
  data,
  symbol,
  range,
  activeIndicators = [],
}: PriceChartProps) {
  const hasOscillator = useMemo(
    () => activeIndicators.some((indicator) => ['RSI', 'MACD', 'ATR', 'ADX', 'Stochastic'].includes(indicator.type)),
    [activeIndicators]
  );

  const xTickFormatter = useMemo(() => {
    return (value: string) => {
      const date = new Date(value);
      if (range === '1d' || range === '5d') {
        return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      }
      return date.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: range === 'max' || range === '5y' || range === '10y' ? '2-digit' : undefined,
      });
    };
  }, [range]);

  const tooltipLabelFormatter = useMemo(() => {
    return (label: string) => new Date(label).toLocaleString();
  }, []);

  if (data.length === 0) {
    return (
      <div className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">
        No chart data for this range.
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data}>
        <defs>
          <linearGradient id={`colorPrice-${symbol}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
            <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
          </linearGradient>
        </defs>

        <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />

        <XAxis
          dataKey="date"
          tickFormatter={xTickFormatter}
          minTickGap={40}
          stroke="#52525b"
          tick={{ fontSize: 12 }}
          tickMargin={10}
          axisLine={false}
        />

        <YAxis
          yAxisId="left"
          domain={['auto', 'auto']}
          stroke="#52525b"
          tickFormatter={(value) => `$${value}`}
          tick={{ fontSize: 12 }}
          axisLine={false}
          tickLine={false}
          width={60}
        />

        <YAxis
          yAxisId="right"
          orientation="right"
          domain={['auto', 'auto']}
          stroke="#71717a"
          tickFormatter={(value: number) => value.toFixed(1)}
          tick={{ fontSize: 10 }}
          axisLine={false}
          tickLine={false}
          width={40}
          hide={!hasOscillator}
        />

        <Tooltip
          contentStyle={{
            backgroundColor: '#18181b',
            borderRadius: '8px',
            border: '1px solid #27272a',
            color: '#fafafa',
          }}
          itemStyle={{ color: '#10b981' }}
          labelStyle={{ color: '#a1a1aa', marginBottom: '0.25rem' }}
          formatter={(value, name) => {
            const label = typeof name === 'string' ? name : 'Value';
            if (value === undefined || value === null) return ['N/A', label];
            if (typeof value !== 'number') return ['N/A', label];
            return [value.toFixed(2), label];
          }}
          labelFormatter={tooltipLabelFormatter}
        />

        <Legend verticalAlign="top" height={36} iconType="circle" />

        <Area
          yAxisId="left"
          name="Price"
          type="monotone"
          dataKey="close"
          stroke="#10b981"
          strokeWidth={2}
          fillOpacity={1}
          fill={`url(#colorPrice-${symbol})`}
          isAnimationActive={false}
        />

        {activeIndicators.map((indicator) => {
          const key = getIndicatorKey(indicator);

          if (indicator.type === 'BollingerBands') {
            return (
              <React.Fragment key={key}>
                <Line
                  yAxisId="left"
                  name={`${indicator.label} Upper`}
                  dataKey={`${key}_upper`}
                  stroke={indicator.color}
                  dot={false}
                  strokeDasharray="3 3"
                  strokeWidth={1}
                  isAnimationActive={false}
                />
                <Line
                  yAxisId="left"
                  name={`${indicator.label} Middle`}
                  dataKey={`${key}_middle`}
                  stroke={indicator.color}
                  dot={false}
                  strokeWidth={1}
                  isAnimationActive={false}
                />
                <Line
                  yAxisId="left"
                  name={`${indicator.label} Lower`}
                  dataKey={`${key}_lower`}
                  stroke={indicator.color}
                  dot={false}
                  strokeDasharray="3 3"
                  strokeWidth={1}
                  isAnimationActive={false}
                />
              </React.Fragment>
            );
          }

          if (['SMA', 'EMA', 'VWAP'].includes(indicator.type)) {
            return (
              <Line
                yAxisId="left"
                key={key}
                name={indicator.label}
                type="monotone"
                dataKey={key}
                stroke={indicator.color}
                strokeWidth={1.5}
                dot={false}
                isAnimationActive={false}
              />
            );
          }

          if (indicator.type === 'Stochastic') {
            return (
              <React.Fragment key={key}>
                <Line
                  yAxisId="right"
                  name={`${indicator.label} %K`}
                  dataKey={`${key}_k`}
                  stroke={indicator.color}
                  dot={false}
                  strokeWidth={1.5}
                  isAnimationActive={false}
                />
                <Line
                  yAxisId="right"
                  name={`${indicator.label} %D`}
                  dataKey={`${key}_d`}
                  stroke={indicator.color}
                  dot={false}
                  strokeDasharray="3 3"
                  strokeWidth={1.5}
                  opacity={0.7}
                  isAnimationActive={false}
                />
              </React.Fragment>
            );
          }

          return (
            <Line
              yAxisId="right"
              key={key}
              name={indicator.label}
              type="monotone"
              dataKey={key}
              stroke={indicator.color}
              strokeWidth={1.5}
              dot={false}
              isAnimationActive={false}
            />
          );
        })}
      </AreaChart>
    </ResponsiveContainer>
  );
}

const PriceChart = React.memo(PriceChartComponent);
PriceChart.displayName = 'PriceChart';

export default PriceChart;
