import { ApiClient } from './api';

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface FAQ {
  id: string;
  question: string;
  answer: string;
  category: string;
  helpful_count: number;
  created_at: string;
}

export interface SupportTicket {
  id: string;
  user_id: string;
  subject: string;
  description: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  category?: string;
  status: 'open' | 'in_progress' | 'waiting' | 'resolved' | 'closed';
  assigned_to?: string;
  created_at: string;
  updated_at: string;
}

export interface CreateTicketRequest {
  subject: string;
  description: string;
  priority?: 'low' | 'medium' | 'high' | 'urgent';
  category?: string;
}

export interface ChatSession {
  id: string;
  user_id: string;
  status: 'active' | 'waiting' | 'closed';
  agent_name?: string;
  rating?: number;
  created_at: string;
  closed_at?: string;
}

export interface ChatMessage {
  id: string;
  session_id: string;
  sender_id: string;
  sender?: 'user' | 'agent' | 'system';
  sender_name?: string;
  content: string;
  message_type?: string;
  created_at: string;
}

export interface FAQListResponse {
  faqs: FAQ[];
  total: number;
}

export interface TicketListResponse {
  tickets: SupportTicket[];
  total: number;
}

export interface ChatMessageListResponse {
  messages: ChatMessage[];
  total: number;
}

// ── Service ─────────────────────────────────────────────────────────────────

export class SupportService {
  /**
   * List FAQs with optional filters
   */
  static async listFAQs(category?: string, search?: string): Promise<FAQListResponse> {
    const params = new URLSearchParams();
    if (category) params.append('category', category);
    if (search) params.append('search', search);

    const query = params.toString();
    const endpoint = `/support/faqs${query ? `?${query}` : ''}`;

    const response = await ApiClient.get<any>(endpoint);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch FAQs');
    }

    // Backend returns { items, total, skip, limit } — normalize to { faqs, total }
    const data = response.data;
    return {
      faqs: data.faqs || data.items || [],
      total: data.total || 0,
    };
  }

  /**
   * Create a support ticket
   */
  static async createTicket(
    subject: string,
    description: string,
    priority?: 'low' | 'medium' | 'high' | 'urgent',
    category?: string
  ): Promise<SupportTicket> {
    const body: CreateTicketRequest = { subject, description };
    if (priority) body.priority = priority;
    if (category) body.category = category;

    const response = await ApiClient.post<SupportTicket>('/support/tickets', body);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to create ticket');
    }

    return response.data;
  }

  /**
   * List user's support tickets
   */
  static async listTickets(): Promise<TicketListResponse> {
    const response = await ApiClient.get<any>('/support/tickets');

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch tickets');
    }

    // Backend returns { items, total, skip, limit } — normalize to { tickets, total }
    const data = response.data;
    return {
      tickets: data.tickets || data.items || [],
      total: data.total || 0,
    };
  }

  /**
   * List current user's own chat sessions
   */
  static async listMySessions(): Promise<ChatSession[]> {
    const response = await ApiClient.get<any>('/support/chat/my-sessions');
    if (!response.success || !response.data) {
      return [];
    }
    const items = response.data.items || response.data || [];
    return Array.isArray(items) ? items : [];
  }

  /**
   * Create a new chat session
   */
  static async createChatSession(): Promise<ChatSession> {
    const response = await ApiClient.post<ChatSession>('/support/chat/sessions');

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to create chat session');
    }

    return response.data;
  }

  /**
   * Get messages for a chat session
   */
  static async getChatMessages(sessionId: string): Promise<ChatMessageListResponse> {
    const response = await ApiClient.get<any>(
      `/support/chat/sessions/${sessionId}/messages`
    );

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch chat messages');
    }

    // Backend returns array directly — normalize to { messages, total }
    const data = response.data;
    const messages = Array.isArray(data) ? data : (data.messages || data.items || []);
    return {
      messages,
      total: messages.length,
    };
  }

  /**
   * Send a message in a chat session
   */
  static async sendChatMessage(sessionId: string, content: string): Promise<ChatMessage> {
    const response = await ApiClient.post<ChatMessage>(
      `/support/chat/sessions/${sessionId}/messages`,
      { content }
    );

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to send message');
    }

    return response.data;
  }

  /**
   * Close a chat session with optional rating
   */
  static async closeChatSession(sessionId: string, rating?: number): Promise<ChatSession> {
    // Backend takes satisfaction_rating as a query param, not in the body
    const params = rating !== undefined ? `?satisfaction_rating=${rating}` : '';

    const response = await ApiClient.put<any>(
      `/support/chat/sessions/${sessionId}/close${params}`
    );

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to close chat session');
    }

    return response.data;
  }
}
