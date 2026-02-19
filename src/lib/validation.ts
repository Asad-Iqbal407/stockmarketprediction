import type { Interval, TimeRange } from './api';

const RANGE_SET = new Set<TimeRange>([
  '1d',
  '5d',
  '1mo',
  '3mo',
  '6mo',
  '1y',
  '2y',
  '5y',
  '10y',
  'ytd',
  'max',
]);

const INTERVAL_SET = new Set<Interval>([
  '1m',
  '2m',
  '5m',
  '15m',
  '30m',
  '60m',
  '90m',
  '1h',
  '1d',
  '5d',
  '1wk',
  '1mo',
  '3mo',
]);

const RANGE_DEFAULT_INTERVAL: Record<TimeRange, Interval> = {
  '1d': '5m',
  '5d': '15m',
  '1mo': '1d',
  '3mo': '1d',
  '6mo': '1d',
  '1y': '1d',
  '2y': '1wk',
  '5y': '1wk',
  '10y': '1mo',
  ytd: '1d',
  max: '1mo',
};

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

const LONG_RANGE_BLOCKED_INTRADAY = new Set<TimeRange>([
  '1mo',
  '3mo',
  '6mo',
  '1y',
  '2y',
  '5y',
  '10y',
  'ytd',
  'max',
]);

export function sanitizeSymbol(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  const normalized = value.trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9.-]{0,9}$/.test(normalized)) {
    return null;
  }
  return normalized;
}

export function parseRange(value: string | null | undefined, fallback: TimeRange = '1y'): TimeRange {
  if (!value) {
    return fallback;
  }
  if (RANGE_SET.has(value as TimeRange)) {
    return value as TimeRange;
  }
  return fallback;
}

export function parseInterval(
  value: string | null | undefined,
  fallback: Interval = '1d'
): Interval {
  if (!value) {
    return fallback;
  }
  if (INTERVAL_SET.has(value as Interval)) {
    return value as Interval;
  }
  return fallback;
}

export function normalizeRangeInterval(range: TimeRange, interval: Interval): Interval {
  if (LONG_RANGE_BLOCKED_INTRADAY.has(range) && INTRADAY_INTERVALS.has(interval)) {
    return RANGE_DEFAULT_INTERVAL[range];
  }
  return interval;
}

export function getDefaultIntervalForRange(range: TimeRange): Interval {
  return RANGE_DEFAULT_INTERVAL[range];
}
