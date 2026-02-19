import Navbar from '@/components/Navbar';
import MarketOverview from '@/components/MarketOverview';

export default async function Home() {
  return (
    <main className="min-h-screen bg-background flex flex-col">
      <Navbar />

      <div className="container mx-auto px-4 py-8 flex-grow">
        <header className="mb-10 text-center relative">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-3/4 h-32 bg-primary/20 blur-[100px] rounded-full pointer-events-none" />
          <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight text-foreground mb-6 relative z-10">
            High-Confidence <span className="text-primary">Stock Decision Support</span>
          </h1>
          <p className="text-lg text-muted-foreground max-w-3xl mx-auto relative z-10 leading-relaxed">
            Ranked by multi-factor scoring across technical momentum, fundamentals, and downside risk.
            Each recommendation includes confidence, risk class, and signal quality so users can understand
            why a stock ranks high.
          </p>
        </header>

        <MarketOverview />
      </div>

      <footer className="border-t border-border bg-card py-8 mt-auto">
        <div className="container mx-auto px-4 flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="text-sm text-muted-foreground">
            &copy; {new Date().getFullYear()} StockPredictor AI. Educational use only.
          </div>
          <div className="text-sm text-muted-foreground text-center md:text-right">
            Model output can be wrong. Cross-check filings, earnings, and macro conditions before investing.
          </div>
        </div>
      </footer>
    </main>
  );
}
