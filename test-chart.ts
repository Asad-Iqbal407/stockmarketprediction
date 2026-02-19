import YahooFinance from 'yahoo-finance2';

const yahooFinance = new YahooFinance({
    suppressNotices: ['ripHistorical', 'yahooSurvey'],
    validation: { logErrors: false },
    versionCheck: false,
});

async function testChart() {
  console.log('Testing chart for 1d (5m)...');
  try {
    const oneDayAgo = new Date();
    oneDayAgo.setDate(oneDayAgo.getDate() - 1);
    const query: Parameters<typeof yahooFinance.chart>[1] = {
      period1: oneDayAgo,
      period2: new Date(),
      interval: '5m' as const,
    } as Parameters<typeof yahooFinance.chart>[1];

    const result = (await yahooFinance.chart('AAPL', query)) as {
      meta?: unknown;
      quotes?: unknown[];
    };
    
    console.log('Result meta:', result.meta);
    console.log('Result quotes length:', result.quotes ? result.quotes.length : 0);
    if (result.quotes && result.quotes.length > 0) {
        console.log('Sample quote:', result.quotes[0]);
    }
  } catch (e) {
    console.error('Chart 1d error:', e);
  }
}

testChart();
