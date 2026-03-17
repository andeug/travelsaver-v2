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
   * Save (create or update) an itinerary for a booking
   */
  static async saveItinerary(
    bookingId: string,
    days: ItineraryDay[]
  ): Promise<Itinerary> {
    const response = await ApiClient.post<Itinerary>(
      `/bookings/${bookingId}/itinerary`,
      { days }
    );

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to save itinerary');
    }

    return response.data;
  }

  /**
   * Get itinerary for a booking
   */
  static async getItinerary(bookingId: string): Promise<Itinerary | null> {
    const response = await ApiClient.get<Itinerary>(
      `/bookings/${bookingId}/itinerary`
    );

    if (!response.success) {
      // 404 means no itinerary yet — not an error
      return null;
    }

    return response.data ?? null;
  }

  /**
   * Get AI-suggested activities for a destination on a specific date
   */
  static async suggestActivities(
    destinationId: string,
    date: string,
    preferences?: string[]
  ): Promise<SuggestedActivity[]> {
    const response = await ApiClient.post<SuggestedActivity[]>(
      '/ai/suggest-activities',
      {
        destination_id: destinationId,
        date,
        preferences: preferences ?? [],
      }
    );

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to get activity suggestions');
    }

    return response.data;
  }
}
