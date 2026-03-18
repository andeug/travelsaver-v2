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
      const rawPosts = data.posts || data.items || [];
      return {
        posts: rawPosts.map((p: any) => ({
          ...p,
          // Backend returns image_url (string), mobile expects images (array)
          images: p.images || (p.image_url ? [p.image_url] : []),
          user_name: p.user_name || 'Community Member',
          is_liked: p.is_liked ?? false,
          tags: p.tags || [],
        })),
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
    // Backend expects { title, content, image_url?, destination_id? }
    // Mobile sends { title, content, images?, destination_id?, tags? }
    const backendBody: any = {
      title: data.title,
      content: data.content,
    };
    if (data.destination_id) backendBody.destination_id = data.destination_id;
    // Map first image to image_url (backend supports single image_url)
    if (data.images && data.images.length > 0) {
      backendBody.image_url = data.images[0];
    }

    const response = await ApiClient.post<CommunityPost>('/community/posts', backendBody);

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to create post');
    }

    return response.data;
  }

  /**
   * Like or unlike a post
   */
  static async likePost(id: string): Promise<{ liked: boolean; likes_count: number }> {
    const response = await ApiClient.post<any>(
      `/community/posts/${id}/like`
    );

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to like post');
    }

    // Backend returns { message, likes_count } — normalize
    const data = response.data;
    return {
      liked: true,
      likes_count: data.likes_count ?? 0,
    };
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
    const response = await ApiClient.get<any>(
      `/community/posts/${postId}/comments`
    );

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Failed to fetch comments');
    }

    // Backend returns array directly — normalize to { comments, total }
    const data = response.data;
    const comments = Array.isArray(data) ? data : (data.comments || data.items || []);
    return {
      comments,
      total: comments.length,
    };
  }

  /**
   * Report a post
   */
  static async reportPost(id: string, reason: string): Promise<void> {
    // Backend uses /flag not /report, and takes reason as query param
    const response = await ApiClient.post(
      `/community/posts/${id}/flag?reason=${encodeURIComponent(reason)}`
    );

    if (!response.success) {
      throw new Error(response.error || 'Failed to report post');
    }
  }
}
