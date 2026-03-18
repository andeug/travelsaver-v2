import { ApiClient } from './api';

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface DestinationImage {
  id: string;
  url: string;
  alt_text: string | null;
  is_primary: boolean;
}

export interface Destination {
  id: string;
  name: string;
  slug: string;
  country: string;
  continent: string;
  description: string;
  short_description?: string;
  image_url: string;
  images?: DestinationImage[];
  gallery?: string[];
  price_from: number;
  average_cost: number;
  currency: string;
  min_tier: string;
  best_season: string;
  rating: number;
  review_count: number;
  safety_score: number;
  climate?: string;
  visa_required: boolean;
  visa_info?: string;
  activities?: string;
  tags: string[] | string;
  featured: boolean;
  is_featured: boolean;
  is_active: boolean;
  latitude?: number;
  longitude?: number;
  timezone_name?: string;
  local_currency?: string;
  language?: string;
  avg_daily_cost?: number;
  health_advisory?: string;
  local_emergency_number?: string;
  airport_code?: string;
  coordinates?: {
    latitude: number;
    longitude: number;
  };
  created_at: string;
  updated_at: string;
}

export interface Review {
  id: string;
  destination_id: string;
  user_id: string;
  user_name?: string;
  user_avatar?: string;
  rating: number;
  title: string | null;
  content: string | null;
  is_approved?: boolean;
  helpful_count?: number;
  photos?: string[];
  created_at: string;
}

export interface WishlistItem {
  id: string;
  destination_id: string;
  destination_name: string;
  country: string;
  added_at: string | null;
}

export interface DestinationListParams {
  search?: string;
  continent?: string;
  featured_only?: boolean;
  sort_by?: string;
  skip?: number;
  limit?: number;
}

export interface DestinationListResponse {
  destinations: Destination[];
  total: number;
  skip: number;
  limit: number;
}

export interface ReviewListResponse {
  reviews: Review[];
  total: number;
  average_rating: number;
}

// ── Service ─────────────────────────────────────────────────────────────────

export class DestinationsService {
  /**
   * List destinations with optional filters
   */
  static async list(params?: DestinationListParams): Promise<DestinationListResponse> {
    const searchParams = new URLSearchParams();

    if (params) {
      if (params.search) searchParams.append('search', params.search);
      if (params.continent) searchParams.append('continent', params.continent);
      if (params.featured_only !== undefined) searchParams.append('featured_only', String(params.featured_only));
      if (params.sort_by) searchParams.append('sort_by', params.sort_by);
      if (params.skip !== undefined) searchParams.append('skip', String(params.skip));
      if (params.limit !== undefined) searchParams.append('limit', String(params.limit));
    }

    const query = searchParams.toString();
    const endpoint = `/destinations${query ? `?${query}` : ''}`;

    const response = await ApiClient.get<any>(endpoint);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch destinations');
    }

    // Backend returns { items, total, skip, limit } — normalize to { destinations, total, skip, limit }
    const data = response.data;
    return {
      destinations: data.destinations || data.items || [],
      total: data.total || 0,
      skip: data.skip ?? 0,
      limit: data.limit ?? 20,
    };
  }

  /**
   * Get a single destination by ID
   */
  static async get(id: string): Promise<Destination> {
    const response = await ApiClient.get<Destination>(`/destinations/${id}`);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch destination');
    }

    return response.data;
  }

  /**
   * Get reviews for a destination
   */
  static async getReviews(id: string): Promise<Review[]> {
    const response = await ApiClient.get<any>(`/destinations/${id}/reviews`);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch reviews');
    }

    // Backend returns list[ReviewResponse] directly (array)
    const data = response.data;
    return Array.isArray(data) ? data : (data.reviews || data.items || []);
  }

  /**
   * Submit a review for a destination
   */
  static async submitReview(
    destinationId: string,
    rating: number,
    title?: string,
    content?: string
  ): Promise<Review> {
    const params = new URLSearchParams();
    params.append('rating', String(rating));
    if (title) params.append('title', title);
    if (content) params.append('content', content);

    const response = await ApiClient.post<Review>(
      `/destinations/${destinationId}/reviews?${params.toString()}`
    );

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to submit review');
    }

    return response.data;
  }

  /**
   * Get user's wishlist
   */
  static async getWishlist(): Promise<WishlistItem[]> {
    const response = await ApiClient.get<{ items: WishlistItem[] }>('/wishlist');

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch wishlist');
    }

    return response.data.items;
  }

  /**
   * Add destination to wishlist
   */
  static async addToWishlist(destinationId: string): Promise<void> {
    const response = await ApiClient.post(`/wishlist/${destinationId}`);

    if (!response.success) {
      throw new Error(response.error || 'Failed to add to wishlist');
    }
  }

  /**
   * Remove destination from wishlist
   */
  static async removeFromWishlist(destinationId: string): Promise<void> {
    const response = await ApiClient.delete(`/wishlist/${destinationId}`);

    if (!response.success) {
      throw new Error(response.error || 'Failed to remove from wishlist');
    }
  }
}
