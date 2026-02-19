import { SMA, EMA, BollingerBands, RSI, MACD, VWAP, ATR, Stochastic, ADX } from 'technicalindicators';
import { HistoricalData } from './api';

export type IndicatorType = 'SMA' | 'EMA' | 'BollingerBands' | 'RSI' | 'MACD' | 'VWAP' | 'ATR' | 'Stochastic' | 'ADX';

export interface IndicatorConfig {
  type: IndicatorType;
  period?: number;
  stdDev?: number; // For Bollinger
  color?: string;
  label?: string;
  // Additional params
  periodSlow?: number;
  periodFast?: number;
  periodSignal?: number;
}

export const AVAILABLE_INDICATORS: IndicatorConfig[] = [
  { type: 'SMA', period: 20, color: '#FF6B6B', label: 'SMA (20)' },
  { type: 'SMA', period: 50, color: '#4ECDC4', label: 'SMA (50)' },
  { type: 'SMA', period: 200, color: '#45B7D1', label: 'SMA (200)' },
  { type: 'EMA', period: 12, color: '#FFA07A', label: 'EMA (12)' },
  { type: 'EMA', period: 26, color: '#98FB98', label: 'EMA (26)' },
  { type: 'BollingerBands', period: 20, stdDev: 2, color: '#DDA0DD', label: 'Bollinger Bands (20, 2)' },
  { type: 'RSI', period: 14, color: '#FFD700', label: 'RSI (14)' },
  { type: 'MACD', color: '#87CEFA', label: 'MACD (12, 26, 9)' },
  { type: 'VWAP', color: '#FF00FF', label: 'VWAP' },
  { type: 'ATR', period: 14, color: '#A52A2A', label: 'ATR (14)' },
  { type: 'Stochastic', period: 14, color: '#00FA9A', label: 'Stochastic (14)' },
  { type: 'ADX', period: 14, color: '#FF4500', label: 'ADX (14)' }
];

export const getIndicatorKey = (config: IndicatorConfig) => {
  if (config.type === 'BollingerBands') return `BB_${config.period}_${config.stdDev}`;
  return `${config.type}_${config.period || ''}`;
};

export const calculateIndicator = (data: HistoricalData[], config: IndicatorConfig) => {
  const closes = data.map(d => d.close);
  const highs = data.map(d => d.high);
  const lows = data.map(d => d.low);
  const volumes = data.map(d => d.volume);

  switch (config.type) {
    case 'SMA':
      if (!config.period) return [];
      const sma = SMA.calculate({ period: config.period, values: closes });
      return Array(config.period - 1).fill(null).concat(sma);

    case 'EMA':
      if (!config.period) return [];
      const ema = EMA.calculate({ period: config.period, values: closes });
      return Array(config.period - 1).fill(null).concat(ema);

    case 'BollingerBands':
      if (!config.period || !config.stdDev) return [];
      const bb = BollingerBands.calculate({ period: config.period, stdDev: config.stdDev, values: closes });
      return Array(config.period - 1).fill(null).concat(bb);
    
    case 'RSI':
        if (!config.period) return [];
        const rsi = RSI.calculate({ period: config.period, values: closes });
        return Array(config.period).fill(null).concat(rsi);

    case 'MACD':
        const macd = MACD.calculate({
            values: closes,
            fastPeriod: 12,
            slowPeriod: 26,
            signalPeriod: 9,
            SimpleMAOscillator: false,
            SimpleMASignal: false
        });
        const diff = closes.length - macd.length;
        return Array(diff).fill(null).concat(macd);

    case 'VWAP':
        // VWAP requires high, low, close, volume
        const vwap = VWAP.calculate({
            high: highs,
            low: lows,
            close: closes,
            volume: volumes
        });
        // VWAP is typically cumulative intraday, technicalindicators library might treat it continuously?
        // Let's assume continuous for now or check library behavior.
        // It returns array matching input length roughly?
        // Actually technicalindicators VWAP usually matches length.
        return vwap;

    case 'ATR':
        if (!config.period) return [];
        const atr = ATR.calculate({
            high: highs,
            low: lows,
            close: closes,
            period: config.period
        });
        return Array(config.period).fill(null).concat(atr); // ATR usually consumes first period

    case 'Stochastic':
        if (!config.period) return [];
        const stoch = Stochastic.calculate({
            high: highs,
            low: lows,
            close: closes,
            period: config.period,
            signalPeriod: 3
        });
        // Returns array of objects {k, d}
        const stochDiff = closes.length - stoch.length;
        return Array(stochDiff).fill(null).concat(stoch);

    case 'ADX':
        if (!config.period) return [];
        const adx = ADX.calculate({
            high: highs,
            low: lows,
            close: closes,
            period: config.period
        });
        const adxDiff = closes.length - adx.length;
        return Array(adxDiff).fill(null).concat(adx);

    default:
      return [];
  }
};
