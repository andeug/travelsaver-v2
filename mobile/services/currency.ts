import { ApiClient } from './api';

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface ExchangeRates {
  base: string;
  rates: Record<string, number>;
  updated_at: string | null;
}

export interface ConversionResult {
  amount: number;
  converted: number;
  from: string;
  to: string;
  rate: number;
}

export interface RateHistoryEntry {
  date: string;
  rate: number;
}

export interface RateAlert {
  id: string;
  from_currency: string;
  to_currency: string;
  target_rate: number;
  direction: 'above' | 'below';
  active: boolean;
  created_at: string;
}

export interface SetAlertRequest {
  from_currency: string;
  to_currency: string;
  target_rate: number;
  direction: 'above' | 'below';
}

// ── Service ─────────────────────────────────────────────────────────────────

export class CurrencyService {
  /**
   * Get exchange rates for a base currency
   */
  static async getRates(base: string = 'KES'): Promise<ExchangeRates> {
    const response = await ApiClient.get<ExchangeRates>(`/currency/rates?base=${encodeURIComponent(base)}`);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch exchange rates');
    }

    return response.data;
  }

  /**
   * Convert currency
   */
  static async convert(from: string, to: string, amount: number): Promise<ConversionResult> {
    const params = new URLSearchParams({
      amount: String(amount),
      from_currency: from,
      to_currency: to,
    });

    const response = await ApiClient.get<ConversionResult>(`/currency/convert?${params.toString()}`);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to convert currency');
    }

    return response.data;
  }

  /**
   * Get rate history for a currency pair (placeholder — backend TBD)
   */
  static async getHistory(from: string, to: string): Promise<RateHistoryEntry[]> {
    // NOTE: Backend does not yet have /currency/history endpoint
    try {
      const response = await ApiClient.get<any>(
        `/currency/history?from_currency=${encodeURIComponent(from)}&to_currency=${encodeURIComponent(to)}`
      );
      if (response.success && response.data) {
        return response.data.history || response.data.items || [];
      }
    } catch {
      // endpoint not implemented
    }
    return [];
  }

  /**
   * Set a rate alert
   * NOTE: Backend does not yet have /currency/alerts endpoint
   */
  static async setAlert(data: SetAlertRequest): Promise<RateAlert> {
    const response = await ApiClient.post<RateAlert>('/currency/alerts', data);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Rate alert feature is not yet available');
    }

    return response.data;
  }

  /**
   * Get user's rate alerts
   * NOTE: Backend does not yet have /currency/alerts endpoint
   */
  static async getAlerts(): Promise<RateAlert[]> {
    try {
      const response = await ApiClient.get<any>('/currency/alerts');
      if (response.success && response.data) {
        return response.data.items || [];
      }
    } catch {
      // endpoint not implemented
    }
    return [];
  }
}
