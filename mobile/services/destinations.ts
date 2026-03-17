import { ApiClient } from './api';

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface Destination {
  id: string;
  name: string;
  country: string;
  continent: string;
  description: string;
  image_url: string;
  gallery?: string[];
  average_cost: number;
  currency: string;
  best_season: string;
  rating: number;
  review_count: number;
  featured: boolean;
  tags: string[];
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
  user_name: string;
  user_avatar?: string;
  rating: number;
  title: string;
  content: string;
  photos?: string[];
  created_at: string;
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

    const response = await ApiClient.get<DestinationListResponse>(endpoint);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch destinations');
    }

    return response.data;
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
  static async getReviews(id: string): Promise<ReviewListResponse> {
    const response = await ApiClient.get<ReviewListResponse>(`/destinations/${id}/reviews`);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch reviews');
    }

    return response.data;
  }
}
