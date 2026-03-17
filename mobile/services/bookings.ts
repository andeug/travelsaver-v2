import { ApiClient } from './api';

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface Booking {
  id: string;
  user_id: string;
  destination_id: string;
  destination_name: string;
  status: 'pending' | 'confirmed' | 'in_progress' | 'completed' | 'cancelled';
  check_in: string;
  check_out: string;
  guests: number;
  total_amount: number;
  currency: string;
  payment_status: 'unpaid' | 'partial' | 'paid' | 'refunded';
  accommodation?: {
    name: string;
    type: string;
    address: string;
    image_url?: string;
  };
  traveler_details?: {
    name: string;
    email: string;
    phone?: string;
  };
  notes?: string;
  created_at: string;
  updated_at: string;
}

export interface CreateBookingRequest {
  destination_id: string;
  check_in: string;
  check_out: string;
  guests: number;
  accommodation_type?: string;
  traveler_details?: {
    name: string;
    email: string;
    phone?: string;
  };
  notes?: string;
  payment_method?: string;
}

export interface BookingListResponse {
  bookings: Booking[];
  total: number;
  skip: number;
  limit: number;
}

// ── Service ─────────────────────────────────────────────────────────────────

export class BookingsService {
  /**
   * List bookings with optional filters
   */
  static async list(
    skip?: number,
    limit?: number,
    status?: string
  ): Promise<BookingListResponse> {
    const params = new URLSearchParams();
    if (skip !== undefined) params.append('skip', String(skip));
    if (limit !== undefined) params.append('limit', String(limit));
    if (status) params.append('status', status);

    const query = params.toString();
    const endpoint = `/bookings${query ? `?${query}` : ''}`;

    const response = await ApiClient.get<BookingListResponse>(endpoint);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch bookings');
    }

    return response.data;
  }

  /**
   * Get a single booking by ID
   */
  static async get(id: string): Promise<Booking> {
    const response = await ApiClient.get<Booking>(`/bookings/${id}`);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch booking');
    }

    return response.data;
  }

  /**
   * Create a new booking
   */
  static async create(data: CreateBookingRequest): Promise<Booking> {
    const response = await ApiClient.post<Booking>('/bookings', data);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to create booking');
    }

    return response.data;
  }
}
