import { ApiClient } from './api';

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface WeatherForecast {
  date: string | null;
  temp_high: number;
  temp_low: number;
  condition: string;
  humidity: number;
  wind_speed: number;
  rain_chance: number;
}

export interface WeatherForecastResponse {
  forecasts: WeatherForecast[];
}

export interface TravelAdvisory {
  id: string;
  type: string;
  title: string;
  description: string;
  severity: string;
}

export interface TravelAdvisoryResponse {
  advisories: TravelAdvisory[];
}

// ── Service ─────────────────────────────────────────────────────────────────

export class WeatherService {
  /**
   * Get current weather / forecasts for a destination
   */
  static async getCurrent(destinationId: string): Promise<WeatherForecast | null> {
    const response = await ApiClient.get<WeatherForecastResponse>(
      `/weather/destinations/${destinationId}`
    );

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch weather');
    }

    const forecasts = response.data.forecasts || [];
    return forecasts.length > 0 ? forecasts[0] : null;
  }

  /**
   * Get weather forecast for a destination (up to 30 days)
   */
  static async getForecast(destinationId: string): Promise<WeatherForecast[]> {
    const response = await ApiClient.get<WeatherForecastResponse>(
      `/weather/destinations/${destinationId}`
    );

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch forecast');
    }

    return response.data.forecasts || [];
  }

  /**
   * Get travel advisories for a destination
   */
  static async getAdvisories(destinationId: string): Promise<TravelAdvisory[]> {
    const response = await ApiClient.get<TravelAdvisoryResponse>(
      `/weather/destinations/${destinationId}/advisories`
    );

    if (!response.success || !response.data) {
      return [];
    }

    return response.data.advisories || [];
  }

  /**
   * Get alerts for upcoming trips (placeholder — backend TBD)
   */
  static async getAlerts(): Promise<TravelAdvisory[]> {
    // NOTE: Backend does not yet have /weather/alerts endpoint
    try {
      const response = await ApiClient.get<any>('/weather/alerts');
      if (response.success && response.data) {
        return response.data.items || response.data.advisories || [];
      }
    } catch {
      // endpoint not implemented
    }
    return [];
  }
}
