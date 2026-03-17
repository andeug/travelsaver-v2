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
    const response = await ApiClient.get<{ history: RateHistoryEntry[] }>(
      `/currency/history?from_currency=${encodeURIComponent(from)}&to_currency=${encodeURIComponent(to)}`
    );

    if (!response.success || !response.data) {
      // If endpoint doesn't exist yet, return empty
      return [];
    }

    return response.data.history || [];
  }

  /**
   * Set a rate alert (placeholder — backend TBD)
   */
  static async setAlert(data: SetAlertRequest): Promise<RateAlert> {
    const response = await ApiClient.post<RateAlert>('/currency/alerts', data);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to set rate alert');
    }

    return response.data;
  }

  /**
   * Get user's rate alerts (placeholder — backend TBD)
   */
  static async getAlerts(): Promise<RateAlert[]> {
    const response = await ApiClient.get<{ items: RateAlert[] }>('/currency/alerts');

    if (!response.success || !response.data) {
      return [];
    }

    return response.data.items || [];
  }
}
