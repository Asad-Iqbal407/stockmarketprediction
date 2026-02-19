import Navbar from '@/components/Navbar';
import StockDashboard from '@/components/StockDashboard';
import { analyzeStock } from '@/lib/prediction';
import { getStockHistory } from '@/lib/api';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { sanitizeSymbol } from '@/lib/validation';

export const revalidate = 60;

export default async function StockPage({ params }: { params: Promise<{ symbol: string }> }) {
  const { symbol } = await params;
  const upperSymbol = sanitizeSymbol(symbol);

  if (!upperSymbol) {
    notFound();
  }
  
  // Parallel fetch for efficiency
  const [analysis, history] = await Promise.all([
    analyzeStock(upperSymbol, '1y', '1d'),
    getStockHistory(upperSymbol, '1y', '1d'),
  ]);

  if (!analysis) {
    // If analysis fails (e.g. invalid symbol or no data), show error or 404
    // We could check if history exists to differentiate
    if (history.length === 0) {
        notFound();
    }
  }

  return (
    <main className="min-h-screen bg-background flex flex-col">
      <Navbar />
      
      <div className="container mx-auto px-4 py-8 flex-grow">
        <div className="mb-6">
            <Link href="/" className="inline-flex items-center text-muted-foreground hover:text-primary transition-colors">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back to Market Overview
            </Link>
        </div>

        <StockDashboard 
            symbol={upperSymbol} 
            initialAnalysis={analysis} 
            initialHistory={history} 
        />
      </div>
    </main>
  );
}
