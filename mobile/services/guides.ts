import { ApiClient } from './api';

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface Guide {
  id: string;
  name: string;
  title: string;
  bio: string;
  avatar_url?: string;
  cover_image?: string;
  destination_id?: string;
  destination_name?: string;
  country?: string;
  languages: string[];
  specialties: string[];
  rating: number;
  review_count: number;
  price_per_day: number;
  currency: string;
  is_featured: boolean;
  is_available: boolean;
  experience_years: number;
  created_at: string;
  updated_at: string;
}

export interface GuideListParams {
  search?: string;
  destination_id?: string;
  featured_only?: boolean;
  sort_by?: string;
  skip?: number;
  limit?: number;
}

export interface GuideListResponse {
  guides: Guide[];
  total: number;
  skip: number;
  limit: number;
}

export interface GuideBookingRequest {
  guide_id: string;
  start_date: string;
  end_date: string;
  notes?: string;
}

export interface GuideBooking {
  id: string;
  guide_id: string;
  guide_name: string;
  status: string;
  start_date: string;
  end_date: string;
  total_cost: number;
  created_at: string;
}

// ── Service ─────────────────────────────────────────────────────────────────

export class GuidesService {
  /**
   * List travel guides with optional filters
   */
  static async listGuides(params?: GuideListParams): Promise<GuideListResponse> {
    const searchParams = new URLSearchParams();

    if (params) {
      if (params.search) searchParams.append('search', params.search);
      if (params.destination_id) searchParams.append('destination_id', params.destination_id);
      if (params.featured_only !== undefined) searchParams.append('featured_only', String(params.featured_only));
      if (params.sort_by) searchParams.append('sort_by', params.sort_by);
      if (params.skip !== undefined) searchParams.append('skip', String(params.skip));
      if (params.limit !== undefined) searchParams.append('limit', String(params.limit));
    }

    const query = searchParams.toString();
    const endpoint = `/guides${query ? `?${query}` : ''}`;

    const response = await ApiClient.get<any>(endpoint);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch guides');
    }

    // Backend returns { items, total, skip, limit } — normalize to { guides, total, skip, limit }
    const data = response.data;
    return {
      guides: data.guides || data.items || [],
      total: data.total || 0,
      skip: data.skip ?? 0,
      limit: data.limit ?? 20,
    };
  }

  /**
   * Get a single guide by ID
   */
  static async getGuide(id: string): Promise<Guide> {
    const response = await ApiClient.get<Guide>(`/guides/${id}`);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch guide');
    }

    return response.data;
  }

  /**
   * Book a guide
   */
  static async bookGuide(id: string, data?: Partial<GuideBookingRequest>): Promise<GuideBooking> {
    const response = await ApiClient.post<GuideBooking>(`/guides/${id}/book`, data);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to book guide');
    }

    return response.data;
  }
}
