import { ApiClient } from './api';

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface CommunityPost {
  id: string;
  user_id: string;
  user_name: string;
  user_avatar?: string;
  title: string;
  content: string;
  images?: string[];
  destination_id?: string;
  destination_name?: string;
  likes_count: number;
  comments_count: number;
  is_liked: boolean;
  tags: string[];
  created_at: string;
  updated_at: string;
}

export interface Comment {
  id: string;
  post_id: string;
  user_id: string;
  user_name: string;
  user_avatar?: string;
  content: string;
  created_at: string;
}

export interface CreatePostRequest {
  title: string;
  content: string;
  images?: string[];
  destination_id?: string;
  tags?: string[];
}

export interface PostListFilters {
  tag?: string;
  destination_id?: string;
  sort_by?: 'recent' | 'popular';
}

export interface PostListResponse {
  posts: CommunityPost[];
  total: number;
  skip: number;
  limit: number;
}

export interface CommentListResponse {
  comments: Comment[];
  total: number;
}

// ── Service ─────────────────────────────────────────────────────────────────

export class CommunityService {
  /**
   * List community posts with pagination and filters
   */
  static async listPosts(
    page = 0,
    filters?: PostListFilters
  ): Promise<PostListResponse> {
    const params = new URLSearchParams();
    const limit = 20;
    params.append('skip', String(page * limit));
    params.append('limit', String(limit));

    if (filters?.tag) params.append('tag', filters.tag);
    if (filters?.destination_id) params.append('destination_id', filters.destination_id);
    if (filters?.sort_by) params.append('sort_by', filters.sort_by);

    const endpoint = `/community/posts?${params.toString()}`;
    try {
      const response = await ApiClient.get<PostListResponse>(endpoint);

      if (!response.success || !response.data) {
        console.warn('Community posts fetch failed:', response.error);
        return { posts: [], total: 0, skip: page * limit, limit };
      }

      // Normalize response - backend returns 'items', mobile expects 'posts'
      const data = response.data as any;
      return {
        posts: data.posts || data.items || [],
        total: data.total || 0,
        skip: data.skip || page * limit,
        limit: data.limit || limit,
      };
    } catch (error) {
      console.warn('Community fetch error:', error);
      return { posts: [], total: 0, skip: page * limit, limit };
    }
  }

  /**
   * Get a single post by ID
   */
  static async getPost(id: string): Promise<CommunityPost> {
    const response = await ApiClient.get<CommunityPost>(`/community/posts/${id}`);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch post');
    }

    return response.data;
  }

  /**
   * Create a new community post
   */
  static async createPost(data: CreatePostRequest): Promise<CommunityPost> {
    const response = await ApiClient.post<CommunityPost>('/community/posts', data);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to create post');
    }

    return response.data;
  }

  /**
   * Like or unlike a post
   */
  static async likePost(id: string): Promise<{ liked: boolean; likes_count: number }> {
    const response = await ApiClient.post<{ liked: boolean; likes_count: number }>(
      `/community/posts/${id}/like`
    );

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to like post');
    }

    return response.data;
  }

  /**
   * Add a comment to a post
   */
  static async addComment(postId: string, content: string): Promise<Comment> {
    const response = await ApiClient.post<Comment>(
      `/community/posts/${postId}/comments`,
      { content }
    );

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to add comment');
    }

    return response.data;
  }

  /**
   * Get comments for a post
   */
  static async getComments(postId: string): Promise<CommentListResponse> {
    const response = await ApiClient.get<CommentListResponse>(
      `/community/posts/${postId}/comments`
    );

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch comments');
    }

    return response.data;
  }

  /**
   * Report a post
   */
  static async reportPost(id: string, reason: string): Promise<void> {
    const response = await ApiClient.post(`/community/posts/${id}/report`, { reason });

    if (!response.success) {
      throw new Error(response.error || 'Failed to report post');
    }
  }
}
