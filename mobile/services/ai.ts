import { ApiClient } from './api';

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface TripPlanRequest {
  budget: number;
  duration_days: number;
  interests: string[];
  travelers?: number;
  origin?: string;
}

export interface TripPlan {
  id: string;
  destination: string;
  itinerary: ItineraryDay[];
  estimated_cost: number;
  currency: string;
  tips: string[];
  warnings?: string[];
  created_at: string;
}

export interface ItineraryDay {
  day: number;
  title: string;
  activities: Activity[];
  meals?: MealSuggestion[];
  estimated_cost: number;
}

export interface Activity {
  time: string;
  name: string;
  description: string;
  location: string;
  cost: number;
  duration_minutes: number;
  category: string;
}

export interface MealSuggestion {
  type: 'breakfast' | 'lunch' | 'dinner';
  restaurant: string;
  cuisine: string;
  estimated_cost: number;
}

export interface Recommendation {
  id: string;
  destination_id: string;
  destination_name: string;
  image_url: string;
  match_score: number;
  reason: string;
  estimated_cost: number;
  best_time_to_visit: string;
}

export interface BudgetOptimization {
  destination_id: string;
  monthly_savings_target: number;
  timeline_months: number;
  total_budget: number;
  breakdown: {
    category: string;
    amount: number;
    percentage: number;
    tips: string[];
  }[];
  savings_schedule: {
    month: number;
    amount: number;
    cumulative: number;
  }[];
}

export interface SafetyAdvice {
  destination_id: string;
  overall_safety_score: number;
  advisories: {
    category: string;
    level: 'low' | 'moderate' | 'high' | 'critical';
    description: string;
  }[];
  emergency_contacts: {
    service: string;
    number: string;
  }[];
  health_tips: string[];
  travel_tips: string[];
}

export interface SmartAlert {
  id: string;
  type: 'price_drop' | 'goal_reminder' | 'travel_deal' | 'safety_update' | 'tip';
  title: string;
  message: string;
  action_url?: string;
  priority: 'low' | 'medium' | 'high';
  read: boolean;
  created_at: string;
}

// ── Service ─────────────────────────────────────────────────────────────────

export class AIService {
  /**
   * Generate an AI-powered trip plan
   */
  static async planTrip(data: TripPlanRequest): Promise<TripPlan> {
    // Backend expects { budget, duration_days, interests, travelers_count }
    const backendBody = {
      budget: data.budget,
      duration_days: data.duration_days,
      interests: data.interests,
      travelers_count: data.travelers ?? 1,
    };

    const response = await ApiClient.post<any>('/ai/trip-plan', backendBody);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to generate trip plan');
    }

    // Backend returns list[RecommendationResponse] — normalize to TripPlan
    const items = Array.isArray(response.data) ? response.data : [response.data];
    const first = items[0] || {};
    return {
      id: first.destination_id || '',
      destination: first.destination_name || '',
      itinerary: [],
      estimated_cost: first.estimated_cost || 0,
      currency: 'KES',
      tips: first.reasoning ? [first.reasoning] : [],
      created_at: new Date().toISOString(),
    };
  }

  /**
   * Get personalized destination recommendations
   */
  static async getRecommendations(interests?: string[]): Promise<Recommendation[]> {
    // Backend accepts POST with optional body { interests?, limit? }
    const body = interests ? { interests } : {};
    const response = await ApiClient.post<any>('/ai/recommendations', body);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch recommendations');
    }

    // Backend returns list[RecommendationResponse] — normalize field names
    const items = Array.isArray(response.data) ? response.data : (response.data.items || []);
    return items.map((r: any) => ({
      id: r.destination_id || r.id || '',
      destination_id: r.destination_id || '',
      destination_name: r.destination_name || '',
      image_url: r.image_url || '',
      match_score: r.match_score || 0,
      reason: r.reason || r.reasoning || '',
      estimated_cost: r.estimated_cost || 0,
      best_time_to_visit: r.best_time_to_visit || r.best_season || '',
    }));
  }

  /**
   * Get budget optimization suggestions
   */
  static async optimizeBudget(
    destination_id: string,
    budget: number,
    timeline_months: number
  ): Promise<BudgetOptimization> {
    const params = new URLSearchParams({
      destination_id,
      budget: String(budget),
      timeline_months: String(timeline_months),
    });

    const response = await ApiClient.post<BudgetOptimization>(
      `/ai/budget-optimizer?${params.toString()}`
    );

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to optimize budget');
    }

    return response.data;
  }

  /**
   * Get safety advice for a destination
   */
  static async getSafetyAdvice(destinationId: string): Promise<SafetyAdvice> {
    const response = await ApiClient.get<SafetyAdvice>(`/ai/safety-advisor/${destinationId}`);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch safety advice');
    }

    return response.data;
  }

  /**
   * Get smart alerts and notifications
   */
  static async getSmartAlerts(): Promise<SmartAlert[]> {
    const response = await ApiClient.get<SmartAlert[]>('/ai/smart-alerts');

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch smart alerts');
    }

    return response.data;
  }
}
