import { NextRequest, NextResponse } from 'next/server';
import { getStockHistory } from '@/lib/api';
import {
  getDefaultIntervalForRange,
  normalizeRangeInterval,
  parseInterval,
  parseRange,
  sanitizeSymbol,
} from '@/lib/validation';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const symbol = sanitizeSymbol(searchParams.get('symbol'));
  const range = parseRange(searchParams.get('range'), '1y');
  const interval = normalizeRangeInterval(
    range,
    parseInterval(searchParams.get('interval'), getDefaultIntervalForRange(range))
  );

  if (!symbol) {
    return NextResponse.json(
      { error: 'A valid stock symbol is required (example: AAPL, BRK.B).' },
      { status: 400 }
    );
  }

  try {
    const data = await getStockHistory(symbol, range, interval);
    return NextResponse.json(data);
  } catch (error) {
    console.error('API Error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch historical data for this symbol.' },
      { status: 500 }
    );
  }
}
