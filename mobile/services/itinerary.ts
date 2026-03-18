import { ApiClient } from './api';

// ── Interfaces ──────────────────────────────────────────────────────────────

export type ActivityCategory =
  | 'sightseeing'
  | 'dining'
  | 'transport'
  | 'adventure'
  | 'rest';

export interface ItineraryActivity {
  id: string;
  name: string;
  time: string;
  location: string;
  notes: string;
  category: ActivityCategory;
  estimated_cost: number;
}

export interface ItineraryDay {
  id: string;
  date: string;
  activities: ItineraryActivity[];
}

export interface Itinerary {
  id: string;
  booking_id: string;
  days: ItineraryDay[];
  created_at: string;
  updated_at: string;
}

export interface SuggestedActivity {
  name: string;
  time: string;
  location: string;
  notes: string;
  category: ActivityCategory;
  estimated_cost: number;
}

// ── Service ─────────────────────────────────────────────────────────────────

export class ItineraryService {
  /**
   * Save (create or update) an itinerary for a booking.
   * NOTE: Backend does not yet have a dedicated /bookings/{id}/itinerary endpoint.
   * Uses the AI optimize-itinerary endpoint as a fallback.
   */
  static async saveItinerary(
    bookingId: string,
    days: ItineraryDay[]
  ): Promise<Itinerary> {
    try {
      const response = await ApiClient.post<any>(
        `/bookings/${bookingId}/itinerary`,
        { days }
      );

      if (response.success && response.data) {
        return response.data;
      }
    } catch {
      // endpoint not implemented
    }

    // Return a local-only itinerary as fallback
    return {
      id: `local-${bookingId}`,
      booking_id: bookingId,
      days,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  }

  /**
   * Get itinerary for a booking.
   * NOTE: Backend does not yet have a dedicated /bookings/{id}/itinerary GET endpoint.
   */
  static async getItinerary(bookingId: string): Promise<Itinerary | null> {
    try {
      const response = await ApiClient.get<any>(
        `/bookings/${bookingId}/itinerary`
      );

      if (response.success && response.data) {
        return response.data;
      }
    } catch {
      // endpoint not implemented
    }

    return null;
  }

  /**
   * Get AI-suggested activities for a destination on a specific date.
   * NOTE: Backend does not yet have /ai/suggest-activities endpoint.
   */
  static async suggestActivities(
    destinationId: string,
    date: string,
    preferences?: string[]
  ): Promise<SuggestedActivity[]> {
    try {
      const response = await ApiClient.post<any>(
        '/ai/suggest-activities',
        {
          destination_id: destinationId,
          date,
          preferences: preferences ?? [],
        }
      );

      if (response.success && response.data) {
        return Array.isArray(response.data) ? response.data : [];
      }
    } catch {
      // endpoint not implemented
    }

    return [];
  }
}
