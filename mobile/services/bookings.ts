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

  /**
   * Cancel a booking
   */
  static async cancel(id: string): Promise<Booking> {
    const response = await ApiClient.post<Booking>(`/bookings/${id}/cancel`);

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
      // Return mock hotels if endpoint not available yet
      return BookingsService.getMockHotels(destinationId);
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
    const response = await ApiClient.post<any>(`/bookings/${bookingId}/pay`, paymentData);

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

  private static getMockHotels(destinationId: string): Hotel[] {
    return [
      {
        id: `hotel-1-${destinationId}`,
        name: 'Safari Lodge & Spa',
        destination_id: destinationId,
        star_rating: 5,
        address: 'Main Gate Road',
        image_url: undefined,
        amenities: ['WiFi', 'Pool', 'Spa', 'Restaurant', 'Bar', 'Gym'],
        price_per_night: 18500,
        currency: 'KES',
        rating: 4.8,
        reviews_count: 324,
        room_types: [
          { id: 'rt-1', name: 'Standard Room', max_guests: 2, price_per_night: 18500 },
          { id: 'rt-2', name: 'Deluxe Suite', max_guests: 3, price_per_night: 28000 },
          { id: 'rt-3', name: 'Presidential Suite', max_guests: 4, price_per_night: 45000 },
        ],
      },
      {
        id: `hotel-2-${destinationId}`,
        name: 'Garden View Resort',
        destination_id: destinationId,
        star_rating: 4,
        address: 'Riverside Drive',
        image_url: undefined,
        amenities: ['WiFi', 'Pool', 'Restaurant', 'Parking'],
        price_per_night: 12000,
        currency: 'KES',
        rating: 4.5,
        reviews_count: 189,
        room_types: [
          { id: 'rt-4', name: 'Standard Room', max_guests: 2, price_per_night: 12000 },
          { id: 'rt-5', name: 'Family Room', max_guests: 4, price_per_night: 18000 },
        ],
      },
      {
        id: `hotel-3-${destinationId}`,
        name: 'Budget Explorer Inn',
        destination_id: destinationId,
        star_rating: 3,
        address: 'Town Center',
        image_url: undefined,
        amenities: ['WiFi', 'Restaurant', 'Parking'],
        price_per_night: 6500,
        currency: 'KES',
        rating: 4.1,
        reviews_count: 92,
        room_types: [
          { id: 'rt-6', name: 'Single Room', max_guests: 1, price_per_night: 6500 },
          { id: 'rt-7', name: 'Double Room', max_guests: 2, price_per_night: 9000 },
        ],
      },
      {
        id: `hotel-4-${destinationId}`,
        name: 'Luxury Tented Camp',
        destination_id: destinationId,
        star_rating: 5,
        address: 'Wildlife Reserve',
        image_url: undefined,
        amenities: ['WiFi', 'Pool', 'Spa', 'Restaurant', 'Game Drives', 'Butler Service'],
        price_per_night: 35000,
        currency: 'KES',
        rating: 4.9,
        reviews_count: 156,
        room_types: [
          { id: 'rt-8', name: 'Luxury Tent', max_guests: 2, price_per_night: 35000 },
          { id: 'rt-9', name: 'Honeymoon Suite', max_guests: 2, price_per_night: 52000 },
        ],
      },
    ];
  }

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
