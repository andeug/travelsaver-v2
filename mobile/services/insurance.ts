import { ApiClient } from './api';

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface InsuranceQuote {
  tier: string;
  premium: number;
  currency: string;
  duration_days: number;
  travelers: number;
  risk_factor: number;
  coverage: string;
}

export interface InsuranceQuoteRequest {
  destination_id: string;
  duration_days: number;
  travelers?: number;
  tier?: string;
}

export interface InsurancePurchaseRequest {
  booking_id: string;
  destination_id: string;
  duration_days: number;
  travelers?: number;
  tier?: string;
}

export interface InsurancePurchaseResponse {
  policy_id: string;
  premium: number;
  tier: string;
  status: string;
}

export interface InsurancePolicy {
  id: string;
  booking_id: string;
  tier: string;
  premium: number;
  status: string;
  coverage_start: string | null;
  coverage_end: string | null;
}

export interface InsurancePoliciesResponse {
  items: InsurancePolicy[];
}

export interface InsuranceClaim {
  id: string;
  policy_id: string;
  description: string;
  amount: number;
  status: string;
  created_at: string;
}

export interface SubmitClaimRequest {
  policy_id: string;
  description: string;
  amount: number;
}

// ── Service ─────────────────────────────────────────────────────────────────

export class InsuranceService {
  /**
   * Get insurance plans/quotes for all tiers
   */
  static async getPlans(destinationId: string, durationDays: number, travelers: number = 1): Promise<InsuranceQuote[]> {
    const tiers = ['basic', 'standard', 'premium'];
    const quotes = await Promise.all(
      tiers.map((tier) =>
        InsuranceService.getQuote({
          destination_id: destinationId,
          duration_days: durationDays,
          travelers,
          tier,
        })
      )
    );
    return quotes;
  }

  /**
   * Get a quote for a specific tier
   */
  static async getQuote(data: InsuranceQuoteRequest): Promise<InsuranceQuote> {
    const response = await ApiClient.post<InsuranceQuote>('/insurance/quote', data);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to get insurance quote');
    }

    return response.data;
  }

  /**
   * Purchase an insurance policy
   */
  static async purchase(data: InsurancePurchaseRequest): Promise<InsurancePurchaseResponse> {
    const response = await ApiClient.post<InsurancePurchaseResponse>('/insurance/purchase', data);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to purchase insurance');
    }

    return response.data;
  }

  /**
   * Get user's insurance policies
   */
  static async getPolicies(): Promise<InsurancePolicy[]> {
    const response = await ApiClient.get<InsurancePoliciesResponse>('/insurance/policies');

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch policies');
    }

    const data = response.data;
    return data.items || (data as unknown as InsurancePolicy[]) || [];
  }

  /**
   * Get user's insurance claims (placeholder — backend TBD)
   */
  static async getClaims(): Promise<InsuranceClaim[]> {
    // NOTE: Backend does not yet have /insurance/claims endpoint
    try {
      const response = await ApiClient.get<any>('/insurance/claims');
      if (response.success && response.data) {
        const data = response.data;
        return data.items || (Array.isArray(data) ? data : []);
      }
    } catch {
      // endpoint not implemented
    }
    return [];
  }

  /**
   * Submit an insurance claim
   * NOTE: Backend does not yet have /insurance/claims POST endpoint
   */
  static async submitClaim(data: SubmitClaimRequest): Promise<InsuranceClaim> {
    const response = await ApiClient.post<InsuranceClaim>('/insurance/claims', data);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Insurance claims feature is not yet available');
    }

    return response.data;
  }
}
