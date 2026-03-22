import { ApiClient } from './api';

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface Booking {
  id: string;
  user_id: string;
  destination_id: string;
  destination_name: string;
  booking_type?: 'trip' | 'hotel' | 'flight' | 'package';
  status: 'pending' | 'confirmed' | 'in_progress' | 'completed' | 'cancelled';
  check_in: string;
  check_out: string;
  guests: number;
  total_amount: number;
  currency: string;
  payment_status: 'unpaid' | 'partial' | 'paid' | 'refunded';
  payment_method?: string;
  booking_reference?: string;
  accommodation?: {
    name: string;
    type: string;
    room_type?: string;
    star_rating?: number;
    address: string;
    image_url?: string;
    price_per_night?: number;
  };
  traveler_details?: {
    name: string;
    email: string;
    phone?: string;
  };
  promo_code?: string;
  discount_amount?: number;
  wallet_applied?: number;
  savings_applied?: number;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export interface Destination {
  id: string;
  name: string;
  country: string;
  description?: string;
  image_url?: string;
  rating?: number;
  base_price?: number;
  currency?: string;
}

export interface Hotel {
  id: string;
  name: string;
  destination_id: string;
  star_rating: number;
  address: string;
  image_url?: string;
  amenities: string[];
  price_per_night: number;
  currency: string;
  room_types: RoomType[];
  rating?: number;
  reviews_count?: number;
}

export interface RoomType {
  id: string;
  name: string;
  description?: string;
  max_guests: number;
  price_per_night: number;
  amenities?: string[];
}

export interface PriceCalculation {
  base_price: number;
  accommodation_cost: number;
  nights: number;
  guests: number;
  subtotal: number;
  taxes: number;
  service_fee: number;
  discount: number;
  wallet_applied: number;
  savings_applied: number;
  total: number;
  currency: string;
}

export interface CreateBookingRequest {
  destination_id: string;
  check_in: string;
  check_out: string;
  guests: number;
  booking_type?: string;
  accommodation_type?: string;
  accommodation_id?: string;
  room_type_id?: string;
  traveler_details?: {
    name: string;
    email: string;
    phone?: string;
  };
  promo_code?: string;
  wallet_amount?: number;
  savings_goal_id?: string;
  savings_amount?: number;
  payment_method?: string;
  notes?: string;
}

export interface GroupBookingParticipant {
  id: string;
  user_id?: string;
  email: string;
  name?: string;
  status: 'invited' | 'joined' | 'declined';
  amount?: number;
  paid?: boolean;
}

export interface GroupBooking {
  id: string;
  booking_id: string;
  organizer_id: string;
  invite_code: string;
  participants: GroupBookingParticipant[];
  split_type: 'even' | 'custom';
  total_amount: number;
  currency: string;
  created_at: string;
  updated_at: string;
}

export interface CreateGroupBookingRequest {
  destination_id: string;
  check_in: string;
  check_out: string;
  guests: number;
  booking_type?: string;
  participant_emails: string[];
  split_type: 'even' | 'custom';
  custom_amounts?: Record<string, number>;
  payment_method?: string;
  notes?: string;
}

export interface BookingListResponse {
  bookings: Booking[];
  total: number;
  skip: number;
  limit: number;
}

export interface PromoValidation {
  valid: boolean;
  discount_percent?: number;
  discount_amount?: number;
  message?: string;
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
    if (status && status !== 'all') params.append('status', status);

    const query = params.toString();
    const endpoint = `/bookings${query ? `?${query}` : ''}`;

    const response = await ApiClient.get<any>(endpoint);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch bookings');
    }

    // Backend returns { items, total, skip, limit } — normalize to frontend shape
    const data = response.data;
    const rawItems: any[] = data.bookings || data.items || [];
    const bookings: Booking[] = rawItems.map((b: any) => ({
      ...b,
      // Map backend field names to frontend field names
      check_in: b.check_in || b.start_date || '',
      check_out: b.check_out || b.end_date || '',
      guests: b.guests ?? b.travelers_count ?? 1,
      destination_name: b.destination_name || b.destination?.name || `Booking #${b.booking_reference || b.id?.slice(0, 8) || ''}`,
      currency: b.currency || 'KES',
      payment_status: b.payment_status || (b.paid_amount >= b.total_amount ? 'paid' : b.paid_amount > 0 ? 'partial' : 'unpaid'),
    }));

    return {
      bookings,
      total: data.total || bookings.length,
      skip: data.skip ?? 0,
      limit: data.limit ?? 20,
    };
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
   *
   * Maps the mobile-friendly field names to the backend BookingCreate schema:
   *   check_in -> start_date, check_out -> end_date, guests -> travelers_count
   */
  static async create(data: CreateBookingRequest): Promise<Booking> {
    // Calculate a fallback total_amount from dates if not provided
    const checkIn = new Date(data.check_in);
    const checkOut = new Date(data.check_out);
    const nights = Math.max(1, Math.ceil((checkOut.getTime() - checkIn.getTime()) / (1000 * 60 * 60 * 24)));
    const fallbackTotal = nights * 15000; // default price per night

    const backendPayload: Record<string, any> = {
      destination_id: data.destination_id || undefined,
      booking_type: data.booking_type || 'trip',
      start_date: data.check_in,
      end_date: data.check_out,
      travelers_count: data.guests || 1,
      total_amount: fallbackTotal,
      special_requests: data.notes || undefined,
      payment_method: data.payment_method || undefined,
    };

    const response = await ApiClient.post<Booking>('/bookings', backendPayload);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to create booking');
    }

    return response.data;
  }

  /**
   * Cancel a booking
   */
  static async cancel(id: string): Promise<Booking> {
    const response = await ApiClient.put<Booking>(`/bookings/${id}/cancel`);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to cancel booking');
    }

    return response.data;
  }

  /**
   * Get available destinations
   */
  static async getDestinations(): Promise<Destination[]> {
    const response = await ApiClient.get<any>('/destinations');

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch destinations');
    }

    const items = response.data.items || response.data.destinations || response.data || [];
    return Array.isArray(items) ? items : [];
  }

  /**
   * Get available hotels for a destination
   */
  static async getHotels(
    destinationId: string,
    checkIn?: string,
    checkOut?: string,
    guests?: number
  ): Promise<Hotel[]> {
    const params = new URLSearchParams();
    params.append('destination_id', destinationId);
    if (checkIn) params.append('check_in', checkIn);
    if (checkOut) params.append('check_out', checkOut);
    if (guests) params.append('guests', String(guests));

    const response = await ApiClient.get<any>(`/search?${params.toString()}`);

    if (!response.success || !response.data) {
      // Return empty array — UI will show empty state
      return [];
    }

    const items = response.data.items || response.data.hotels || response.data || [];
    return Array.isArray(items) ? items : [];
  }

  /**
   * Calculate price for a booking
   */
  static async calculatePrice(params: {
    destination_id: string;
    check_in: string;
    check_out: string;
    guests: number;
    accommodation_id?: string;
    room_type_id?: string;
    promo_code?: string;
    wallet_amount?: number;
    savings_amount?: number;
  }): Promise<PriceCalculation> {
    const response = await ApiClient.post<PriceCalculation>('/bookings/calculate', params);

    if (!response.success || !response.data) {
      // Calculate locally as fallback
      return BookingsService.calculatePriceLocally(params);
    }

    return response.data;
  }

  /**
   * Validate a promo code
   */
  static async validatePromo(code: string): Promise<PromoValidation> {
    const response = await ApiClient.post<PromoValidation>('/bookings/validate-promo', { code });

    if (!response.success || !response.data) {
      return { valid: false, message: 'Invalid promo code' };
    }

    return response.data;
  }

  /**
   * Process payment for a booking
   */
  static async processPayment(bookingId: string, paymentData: {
    payment_method: string;
    amount: number;
    phone_number?: string;
    card_token?: string;
  }): Promise<{ success: boolean; reference?: string; message?: string }> {
    const response = await ApiClient.put<any>(`/bookings/${bookingId}/payment?amount=${paymentData.amount}&payment_method=${paymentData.payment_method || 'card'}`);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Payment failed');
    }

    return response.data;
  }

  /**
   * Get wallet balance
   */
  static async getWalletBalance(): Promise<{ balance: number; currency: string }> {
    const response = await ApiClient.get<any>('/wallet');

    if (!response.success || !response.data) {
      return { balance: 0, currency: 'KES' };
    }

    return {
      balance: response.data.balance || 0,
      currency: response.data.currency || 'KES',
    };
  }

  /**
   * Get savings goals
   */
  static async getSavingsGoals(): Promise<any[]> {
    const response = await ApiClient.get<any>('/savings');

    if (!response.success || !response.data) {
      return [];
    }

    const items = response.data.items || response.data || [];
    return Array.isArray(items) ? items : [];
  }

  // ── Group Bookings ──────────────────────────────────────────────────────

  /**
   * Create a group booking with participants
   */
  static async createGroupBooking(data: CreateGroupBookingRequest): Promise<GroupBooking> {
    const response = await ApiClient.post<GroupBooking>('/bookings/group', data);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to create group booking');
    }

    return response.data;
  }

  /**
   * Get a group booking by ID
   */
  static async getGroupBooking(id: string): Promise<GroupBooking> {
    const response = await ApiClient.get<GroupBooking>(`/bookings/group/${id}`);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch group booking');
    }

    return response.data;
  }

  /**
   * Join a group booking via invite code
   */
  static async joinGroupBooking(id: string, inviteCode: string): Promise<GroupBooking> {
    const response = await ApiClient.post<GroupBooking>(`/bookings/group/${id}/join`, {
      invite_code: inviteCode,
    });

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to join group booking');
    }

    return response.data;
  }

  /**
   * Get participants for a group booking
   */
  static async getParticipants(id: string): Promise<GroupBookingParticipant[]> {
    const response = await ApiClient.get<GroupBookingParticipant[]>(
      `/bookings/group/${id}/participants`
    );

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch participants');
    }

    return response.data;
  }

  // ── Fallback helpers ────────────────────────────────────────────────────

  private static calculatePriceLocally(params: {
    check_in: string;
    check_out: string;
    guests: number;
    wallet_amount?: number;
    savings_amount?: number;
  }): PriceCalculation {
    const checkIn = new Date(params.check_in);
    const checkOut = new Date(params.check_out);
    const nights = Math.max(1, Math.ceil((checkOut.getTime() - checkIn.getTime()) / (1000 * 60 * 60 * 24)));
    const basePricePerNight = 15000;
    const accommodationCost = basePricePerNight * nights;
    const subtotal = accommodationCost;
    const taxes = Math.round(subtotal * 0.16);
    const serviceFee = Math.round(subtotal * 0.05);
    const walletApplied = params.wallet_amount || 0;
    const savingsApplied = params.savings_amount || 0;
    const total = subtotal + taxes + serviceFee - walletApplied - savingsApplied;

    return {
      base_price: basePricePerNight,
      accommodation_cost: accommodationCost,
      nights,
      guests: params.guests,
      subtotal,
      taxes,
      service_fee: serviceFee,
      discount: 0,
      wallet_applied: walletApplied,
      savings_applied: savingsApplied,
      total: Math.max(0, total),
      currency: 'KES',
    };
  }
}
