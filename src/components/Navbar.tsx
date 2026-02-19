import Link from 'next/link';
import { TrendingUp, BarChart3, PieChart } from 'lucide-react';
import Search from './Search';

export default function Navbar() {
  return (
    <nav className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container mx-auto flex h-16 items-center justify-between px-4">
        <Link href="/" className="flex items-center space-x-2 text-xl font-bold tracking-tight hover:opacity-90 transition-opacity">
          <div className="bg-primary/10 p-1.5 rounded-lg">
            <TrendingUp className="h-6 w-6 text-primary" />
          </div>
          <span className="hidden sm:inline-block bg-gradient-to-r from-primary to-emerald-400 bg-clip-text text-transparent">StockPredictor</span>
          <span className="sm:hidden text-foreground">StockPredictor</span>
        </Link>

        <div className="flex-1 mx-6 flex justify-center max-w-md">
            <Search />
        </div>

        <div className="flex items-center space-x-6 text-sm font-medium">
          <Link
            href="/"
            className="flex items-center space-x-2 text-foreground/60 hover:text-foreground transition-colors"
          >
            <BarChart3 className="h-4 w-4" />
            <span>Dashboard</span>
          </Link>
          <Link
            href="/#market"
            className="flex items-center space-x-2 text-foreground/60 hover:text-foreground transition-colors"
          >
            <PieChart className="h-4 w-4" />
            <span>Market</span>
          </Link>
        </div>
      </div>
    </nav>
  );
}
