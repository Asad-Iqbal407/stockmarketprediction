import { NextRequest, NextResponse } from 'next/server';
import { getAllStockAnalysis } from '@/lib/prediction';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const limitParam = request.nextUrl.searchParams.get('limit');
  const parsedLimit = limitParam ? Number(limitParam) : undefined;

  try {
    const analysis = await getAllStockAnalysis(
      Number.isFinite(parsedLimit) ? parsedLimit : undefined
    );
    return NextResponse.json(analysis);
  } catch (error) {
    console.error('API Error:', error);
    return NextResponse.json(
      { error: 'Failed to load market analysis.' },
      { status: 500 }
    );
  }
}
