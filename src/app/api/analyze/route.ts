
import { NextRequest, NextResponse } from 'next/server';
import { analyzeStock } from '@/lib/prediction';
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
    const analysis = await analyzeStock(symbol, range, interval);
    
    if (!analysis) {
      return NextResponse.json(
        {
          error: 'Analysis unavailable for this symbol and timeframe.',
          symbol,
          range,
          interval,
        },
        { status: 404 }
      );
    }

    return NextResponse.json(analysis);
  } catch (error) {
    console.error('API Error:', error);
    return NextResponse.json(
      { error: 'Internal server error while analyzing the symbol.' },
      { status: 500 }
    );
  }
}
