import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Modal,
  TextInput,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Image,
  Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { COLORS, SHADOWS } from '../../constants/colors';
import { useTheme } from '../../contexts/ThemeContext';
import { useRefreshControl } from '../../hooks/useRefreshControl';
import { SkeletonLoader } from '../../components/SkeletonLoader';
import {
  CommunityService,
  CommunityPost,
  Comment,
  PostListFilters,
} from '../../services/community';
import { ApiClient } from '../../services/api';

const SORT_OPTIONS: { label: string; value: 'recent' | 'popular' }[] = [
  { label: 'Recent', value: 'recent' },
  { label: 'Popular', value: 'popular' },
];

// SEED DATA: Stories are not yet supported by the community API.
// These represent realistic active community members and will be replaced
// with a proper /community/stories endpoint once the backend supports it.
const SEED_STORIES = [
  { id: '1', name: 'Sarah M.', color: '#0F766E', location: 'Diani Beach' },
  { id: '2', name: 'James O.', color: '#8B5CF6', location: 'Masai Mara' },
  { id: '3', name: 'Amina K.', color: '#F59E0B', location: 'Zanzibar' },
  { id: '4', name: 'David W.', color: '#EF4444', location: 'Nairobi' },
  { id: '5', name: 'Grace N.', color: '#3B82F6', location: 'Lamu Island' },
  { id: '6', name: 'Kevin T.', color: '#10B981', location: 'Amboseli' },
  { id: '7', name: 'Wanjiku P.', color: '#EC4899', location: 'Lake Nakuru' },
];

// SEED DATA: Trending topics are not yet supported by the community API.
// These will be replaced with a /community/trending endpoint that returns
// dynamically computed trending tags/topics based on recent post activity.
const SEED_TRENDING_TOPICS = [
  'Diani Beach', 'Safari Tips', 'Budget Travel', 'Zanzibar',
  'Mombasa', 'Nairobi Eats', 'Masai Mara', 'Camping',
  'Road Trips', 'Hidden Gems',
];

const POST_TYPE_BADGES: Record<string, { label: string; color: string }> = {
  review: { label: 'Review', color: '#8B5CF6' },
  question: { label: 'Question', color: '#3B82F6' },
  story: { label: 'Story', color: '#10B981' },
  tip: { label: 'Tip', color: '#F59E0B' },
};

function guessPostType(post: CommunityPost): string {
  const content = (post.title + ' ' + post.content).toLowerCase();
  if (content.includes('?') || content.includes('how') || content.includes('where') || content.includes('recommend')) return 'question';
  if (content.includes('review') || content.includes('rating') || content.includes('stars')) return 'review';
  if (content.includes('tip') || content.includes('advice') || content.includes('hack')) return 'tip';
  return 'story';
}

interface StoryItem {
  id: string;
  name: string;
  color: string;
  location: string;
}

export default function CommunityTabScreen() {
  const { theme, isDark } = useTheme();
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<'recent' | 'popular'>('recent');
  const [searchQuery, setSearchQuery] = useState('');

  // Stories & trending state
  const [stories, setStories] = useState<StoryItem[]>(SEED_STORIES);
  const [trendingTopics, setTrendingTopics] = useState<string[]>(SEED_TRENDING_TOPICS);
  const [storiesAreSeed, setStoriesAreSeed] = useState(true);
  const [trendingIsSeed, setTrendingIsSeed] = useState(true);

  // Create post modal
  const [showCreatePost, setShowCreatePost] = useState(false);
  const [postTitle, setPostTitle] = useState('');
  const [postContent, setPostContent] = useState('');
  const [postImageUrl, setPostImageUrl] = useState('');
  const [postDestinationTag, setPostDestinationTag] = useState('');
  const [creating, setCreating] = useState(false);

  // Comments modal
  const [showComments, setShowComments] = useState(false);
  const [selectedPost, setSelectedPost] = useState<CommunityPost | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [newComment, setNewComment] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);

  // Fetch stories from API, fall back to seed
  const fetchStoriesAndTrending = useCallback(async () => {
    // Try fetching stories
    try {
      const storiesResp = await ApiClient.get<any>('/community/stories');
      if (storiesResp.success && storiesResp.data) {
        const items = storiesResp.data.stories || storiesResp.data.items || storiesResp.data;
        if (Array.isArray(items) && items.length > 0) {
          setStories(items.map((s: any, i: number) => ({
            id: s.id || String(i),
            name: s.user_name || s.name || `User ${i + 1}`,
            color: s.color || SEED_STORIES[i % SEED_STORIES.length].color,
            location: s.location || s.destination_name || '',
          })));
          setStoriesAreSeed(false);
        }
      }
    } catch {
      // API unavailable, keep seed data
    }

    // Try fetching trending topics
    try {
      const trendingResp = await ApiClient.get<any>('/community/trending');
      if (trendingResp.success && trendingResp.data) {
        const topics = trendingResp.data.topics || trendingResp.data.items || trendingResp.data;
        if (Array.isArray(topics) && topics.length > 0) {
          setTrendingTopics(topics.map((t: any) => typeof t === 'string' ? t : t.name || t.topic || ''));
          setTrendingIsSeed(false);
        }
      }
    } catch {
      // API unavailable, keep seed data
    }
  }, []);

  const fetchPosts = useCallback(async () => {
    try {
      setError(null);
      const filters: PostListFilters = { sort_by: sortBy };
      const response = await CommunityService.listPosts(0, filters);
      const items = response.posts || response || [];
      setPosts(Array.isArray(items) ? items : []);
    } catch (e: any) {
      console.error('Community fetch error:', e);
      setError(e.message || 'Failed to load posts');
    } finally {
      setLoading(false);
    }
  }, [sortBy]);

  useEffect(() => {
    fetchPosts();
    fetchStoriesAndTrending();
  }, [fetchPosts, fetchStoriesAndTrending]);

  const { refreshControlProps } = useRefreshControl(async () => {
    await fetchPosts();
    await fetchStoriesAndTrending();
  });

  // Filter posts by search query
  const filteredPosts = useMemo(() => {
    if (!searchQuery.trim()) return posts;
    const q = searchQuery.toLowerCase();
    return posts.filter(
      (p) =>
        p.title?.toLowerCase().includes(q) ||
        p.content?.toLowerCase().includes(q)
    );
  }, [posts, searchQuery]);

  const handleLike = async (postId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      const result = await CommunityService.likePost(postId);
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, is_liked: result.liked, likes_count: result.likes_count }
            : p
        )
      );
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to like post');
    }
  };

  const handleShare = async (post: CommunityPost) => {
    try {
      await Share.share({
        title: post.title || 'Check out this post on TravelSaver',
        message: `${post.title || 'Community Post'}\n\n${post.content?.substring(0, 200) || ''}${(post.content?.length || 0) > 200 ? '...' : ''}\n\nShared from TravelSaver`,
      });
    } catch (e: any) {
      if (e.message !== 'User did not share') {
        console.error('Share error:', e);
      }
    }
  };

  const handleCreatePost = async () => {
    if (!postTitle.trim() || !postContent.trim()) {
      Alert.alert('Error', 'Please enter a title and content');
      return;
    }
    setCreating(true);
    try {
      const createData: any = {
        title: postTitle.trim(),
        content: postContent.trim(),
      };
      if (postImageUrl.trim()) {
        createData.images = [postImageUrl.trim()];
      }
      if (postDestinationTag.trim()) {
        createData.tags = [postDestinationTag.trim()];
      }
      await CommunityService.createPost(createData);
      Alert.alert('Success', 'Post created!');
      setPostTitle('');
      setPostContent('');
      setPostImageUrl('');
      setPostDestinationTag('');
      setShowCreatePost(false);
      fetchPosts();
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to create post');
    } finally {
      setCreating(false);
    }
  };

  const openComments = async (post: CommunityPost) => {
    setSelectedPost(post);
    setShowComments(true);
    setLoadingComments(true);
    try {
      const response = await CommunityService.getComments(post.id);
      const items = response.comments || response || [];
      setComments(Array.isArray(items) ? items : []);
    } catch (e: any) {
      console.error('Comments fetch error:', e);
    } finally {
      setLoadingComments(false);
    }
  };

  const handleAddComment = async () => {
    if (!newComment.trim() || !selectedPost) return;
    setSubmittingComment(true);
    try {
      const comment = await CommunityService.addComment(selectedPost.id, newComment.trim());
      setComments((prev) => [...prev, comment]);
      setNewComment('');
      setPosts((prev) =>
        prev.map((p) =>
          p.id === selectedPost.id
            ? { ...p, comments_count: p.comments_count + 1 }
            : p
        )
      );
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to add comment');
    } finally {
      setSubmittingComment(false);
    }
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  const renderPost = (post: CommunityPost) => {
    const postType = guessPostType(post);
    const badge = POST_TYPE_BADGES[postType];

    return (
      <View key={post.id} style={[styles.postCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={styles.postHeader}>
          <View style={styles.avatarContainer}>
            <MaterialCommunityIcons name="account-circle" size={40} color={theme.textSecondary} />
          </View>
          <View style={styles.postHeaderInfo}>
            <Text style={[styles.postAuthor, { color: theme.text }]}>{post.user_name}</Text>
            <Text style={[styles.postTime, { color: theme.textSecondary }]}>{formatDate(post.created_at)}</Text>
          </View>
          <View style={styles.postHeaderBadges}>
            {badge && (
              <View style={[styles.postTypeBadge, { backgroundColor: `${badge.color}18` }]}>
                <Text style={[styles.postTypeBadgeText, { color: badge.color }]}>{badge.label}</Text>
              </View>
            )}
            {post.destination_name ? (
              <View style={styles.destinationBadge}>
                <MaterialCommunityIcons name="map-marker" size={12} color={theme.primary} />
                <Text style={[styles.destinationBadgeText, { color: theme.primary }]}>{post.destination_name}</Text>
              </View>
            ) : null}
          </View>
        </View>

        <Text style={[styles.postTitle, { color: theme.text }]}>{post.title}</Text>
        <Text style={[styles.postContent, { color: theme.textSecondary }]} numberOfLines={4}>
          {post.content}
        </Text>

        {post.images && post.images.length > 0 ? (
          post.images[0] && post.images[0].startsWith('http') ? (
            <Image
              source={{ uri: post.images[0] }}
              style={styles.postImage}
              resizeMode="cover"
            />
          ) : (
            <View style={[styles.postImagePlaceholder, { backgroundColor: isDark ? theme.background : theme.border }]}>
              <MaterialCommunityIcons name="image-multiple" size={32} color={theme.textSecondary} />
              <Text style={[styles.postImageCount, { color: theme.textSecondary }]}>
                {post.images.length} photo{post.images.length !== 1 ? 's' : ''}
              </Text>
            </View>
          )
        ) : null}

        {post.tags && post.tags.length > 0 ? (
          <View style={styles.tagsRow}>
            {post.tags.slice(0, 3).map((tag) => (
              <View key={tag} style={[styles.tagChip, { backgroundColor: isDark ? theme.background : theme.border }]}>
                <Text style={[styles.tagText, { color: theme.textSecondary }]}>#{tag}</Text>
              </View>
            ))}
          </View>
        ) : null}

        <View style={[styles.postActions, { borderTopColor: theme.border }]}>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => handleLike(post.id)}
            activeOpacity={0.7}
          >
            <MaterialCommunityIcons
              name={post.is_liked ? 'heart' : 'heart-outline'}
              size={20}
              color={post.is_liked ? COLORS.error : theme.textSecondary}
            />
            <Text style={[styles.actionText, { color: theme.textSecondary }, post.is_liked && { color: COLORS.error }]}>
              {post.likes_count}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => openComments(post)}
            activeOpacity={0.7}
          >
            <MaterialCommunityIcons name="comment-outline" size={20} color={theme.textSecondary} />
            <Text style={[styles.actionText, { color: theme.textSecondary }]}>{post.comments_count}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => handleShare(post)}
            activeOpacity={0.7}
          >
            <MaterialCommunityIcons name="share-variant-outline" size={20} color={theme.textSecondary} />
            <Text style={[styles.actionText, { color: theme.textSecondary }]}>Share</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const renderPostSkeleton = () => (
    <View style={[styles.postCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={styles.postHeader}>
        <SkeletonLoader width={40} height={40} borderRadius={20} />
        <View style={{ flex: 1, marginLeft: 10 }}>
          <SkeletonLoader width="50%" height={14} borderRadius={4} />
          <SkeletonLoader width="30%" height={10} borderRadius={4} style={{ marginTop: 6 }} />
        </View>
      </View>
      <SkeletonLoader width="80%" height={16} borderRadius={4} style={{ marginTop: 12 }} />
      <SkeletonLoader width="100%" height={12} borderRadius={4} style={{ marginTop: 8 }} />
      <SkeletonLoader width="90%" height={12} borderRadius={4} style={{ marginTop: 6 }} />
      <SkeletonLoader width="70%" height={12} borderRadius={4} style={{ marginTop: 6 }} />
      <View style={[styles.postActions, { borderTopColor: theme.border, marginTop: 12 }]}>
        <SkeletonLoader width={50} height={14} borderRadius={4} />
        <SkeletonLoader width={50} height={14} borderRadius={4} />
        <SkeletonLoader width={50} height={14} borderRadius={4} />
      </View>
    </View>
  );

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={[styles.header, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
          <Text style={[styles.headerTitle, { color: theme.text }]}>Community</Text>
        </View>
        <ScrollView showsVerticalScrollIndicator={false}>
          {/* Stories skeleton */}
          <View style={styles.storiesSection}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.storiesScroll}>
              {Array.from({ length: 5 }).map((_, i) => (
                <View key={i} style={styles.storyItem}>
                  <SkeletonLoader width={64} height={64} borderRadius={32} />
                  <SkeletonLoader width={48} height={10} borderRadius={4} style={{ marginTop: 6 }} />
                </View>
              ))}
            </ScrollView>
          </View>
          {/* Post skeletons */}
          {renderPostSkeleton()}
          {renderPostSkeleton()}
          {renderPostSkeleton()}
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Community</Text>
      </View>

      {/* Search Bar */}
      <View style={[styles.searchRow, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <View style={[styles.searchBar, { backgroundColor: isDark ? theme.background : theme.border, borderColor: theme.border }]}>
          <MaterialCommunityIcons name="magnify" size={20} color={theme.textSecondary} />
          <TextInput
            style={[styles.searchInput, { color: theme.text }]}
            placeholder="Search posts..."
            placeholderTextColor={theme.textSecondary}
            value={searchQuery}
            onChangeText={setSearchQuery}
            returnKeyType="search"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <MaterialCommunityIcons name="close-circle" size={18} color={theme.textSecondary} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      <View style={[styles.sortRow, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        {SORT_OPTIONS.map((opt) => (
          <TouchableOpacity
            key={opt.value}
            style={[
              styles.sortButton,
              { borderColor: theme.border, backgroundColor: isDark ? theme.background : theme.background },
              sortBy === opt.value && styles.sortButtonActive,
            ]}
            onPress={() => setSortBy(opt.value)}
          >
            <Text style={[styles.sortText, { color: theme.textSecondary }, sortBy === opt.value && styles.sortTextActive]}>
              {opt.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {error ? (
        <View style={styles.errorContainer}>
          <MaterialCommunityIcons name="alert-circle-outline" size={48} color={COLORS.error} />
          <Text style={[styles.errorText, { color: theme.textSecondary }]}>{error}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={fetchPosts}>
            <Text style={styles.retryText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl {...refreshControlProps} />}
        >
          {/* Stories Section */}
          <View style={[styles.storiesSection, storiesAreSeed && { opacity: 0.7 }]}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.storiesScroll}
            >
              {stories.map((story) => (
                <TouchableOpacity key={story.id} style={styles.storyItem} activeOpacity={0.7}>
                  <View style={[styles.storyRing, { borderColor: story.color }]}>
                    <View style={[styles.storyAvatar, { backgroundColor: `${story.color}20` }]}>
                      <Text style={[styles.storyInitial, { color: story.color }]}>
                        {(story.name ?? '?').charAt(0)}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.storyName, { color: theme.text }]} numberOfLines={1}>
                    {story.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          {/* Trending Topics */}
          <View style={[styles.trendingSection, trendingIsSeed && { opacity: 0.7 }]}>
            <Text style={[styles.trendingSectionTitle, { color: theme.text }]}>Trending</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.trendingScroll}
            >
              {trendingTopics.map((topic) => (
                <TouchableOpacity
                  key={topic}
                  style={[styles.trendingChip, { backgroundColor: isDark ? theme.surface : theme.border, borderColor: theme.border }]}
                  activeOpacity={0.7}
                  onPress={() => setSearchQuery(topic)}
                >
                  <MaterialCommunityIcons name="trending-up" size={14} color={theme.primary} />
                  <Text style={[styles.trendingChipText, { color: theme.text }]}>{topic}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          {filteredPosts.length === 0 ? (
            <View style={styles.emptyState}>
              <MaterialCommunityIcons name="account-group-outline" size={48} color={theme.textSecondary} />
              <Text style={[styles.emptyTitle, { color: theme.textSecondary }]}>
                {searchQuery.trim() ? 'No matching posts' : 'No posts yet'}
              </Text>
              <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
                {searchQuery.trim()
                  ? 'Try a different search term.'
                  : 'Be the first to share your travel experience!'}
              </Text>
            </View>
          ) : (
            filteredPosts.map(renderPost)
          )}
          <View style={{ height: 100 }} />
        </ScrollView>
      )}

      {/* Extended FAB - Create Post */}
      <TouchableOpacity
        style={styles.fab}
        onPress={() => setShowCreatePost(true)}
        activeOpacity={0.8}
      >
        <MaterialCommunityIcons name="plus" size={22} color="#FFFFFF" />
        <Text style={styles.fabLabel}>New Post</Text>
      </TouchableOpacity>

      {/* Create Post Modal */}
      <Modal
        visible={showCreatePost}
        animationType="slide"
        transparent
        onRequestClose={() => setShowCreatePost(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={[styles.modalContent, { backgroundColor: theme.surface }]}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setShowCreatePost(false)}>
                <MaterialCommunityIcons name="close" size={24} color={theme.textSecondary} />
              </TouchableOpacity>
              <Text style={[styles.modalTitle, { color: theme.text }]}>Create Post</Text>
              <View style={{ width: 24 }} />
            </View>

            <View style={styles.modalForm}>
              <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Title</Text>
              <TextInput
                style={[styles.input, { borderColor: theme.border, color: theme.text, backgroundColor: isDark ? theme.background : theme.background }]}
                placeholder="Give your post a title..."
                placeholderTextColor={theme.textSecondary}
                value={postTitle}
                onChangeText={setPostTitle}
                maxLength={100}
              />

              <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>What's on your mind?</Text>
              <TextInput
                style={[styles.input, styles.textArea, { borderColor: theme.border, color: theme.text, backgroundColor: isDark ? theme.background : theme.background }]}
                placeholder="Share your travel experience, tips, or ask a question..."
                placeholderTextColor={theme.textSecondary}
                value={postContent}
                onChangeText={setPostContent}
                multiline
                numberOfLines={6}
                textAlignVertical="top"
                maxLength={2000}
              />

              <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Image URL (optional)</Text>
              <TextInput
                style={[styles.input, { borderColor: theme.border, color: theme.text, backgroundColor: isDark ? theme.background : theme.background }]}
                placeholder="https://example.com/image.jpg"
                placeholderTextColor={theme.textSecondary}
                value={postImageUrl}
                onChangeText={setPostImageUrl}
                autoCapitalize="none"
                keyboardType="url"
                maxLength={500}
              />

              <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Destination Tag (optional)</Text>
              <TextInput
                style={[styles.input, { borderColor: theme.border, color: theme.text, backgroundColor: isDark ? theme.background : theme.background }]}
                placeholder="e.g. Mombasa, Nairobi, Zanzibar..."
                placeholderTextColor={theme.textSecondary}
                value={postDestinationTag}
                onChangeText={setPostDestinationTag}
                maxLength={50}
              />

              <TouchableOpacity
                style={[
                  styles.submitButton,
                  (!postTitle.trim() || !postContent.trim()) && styles.submitButtonDisabled,
                ]}
                onPress={handleCreatePost}
                disabled={creating || !postTitle.trim() || !postContent.trim()}
              >
                {creating ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.submitButtonText}>Post</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Comments Modal */}
      <Modal
        visible={showComments}
        animationType="slide"
        transparent
        onRequestClose={() => setShowComments(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={[styles.modalContent, { backgroundColor: theme.surface, maxHeight: '80%' }]}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setShowComments(false)}>
                <MaterialCommunityIcons name="close" size={24} color={theme.textSecondary} />
              </TouchableOpacity>
              <Text style={[styles.modalTitle, { color: theme.text }]}>
                Comments {selectedPost ? `(${selectedPost.comments_count})` : ''}
              </Text>
              <View style={{ width: 24 }} />
            </View>

            {loadingComments ? (
              <View style={[styles.centered, { paddingVertical: 40 }]}>
                <ActivityIndicator size="large" color={theme.primary} />
              </View>
            ) : comments.length === 0 ? (
              <View style={{ padding: 32, alignItems: 'center' }}>
                <MaterialCommunityIcons name="comment-outline" size={40} color={theme.textSecondary} />
                <Text style={{ marginTop: 12, color: theme.textSecondary, fontSize: 14 }}>
                  No comments yet. Be the first!
                </Text>
              </View>
            ) : (
              <FlatList
                data={comments}
                keyExtractor={(item) => item.id}
                style={{ maxHeight: 400 }}
                renderItem={({ item }) => (
                  <View style={[styles.commentItem, { borderBottomColor: theme.border }]}>
                    <View style={styles.commentAvatar}>
                      <MaterialCommunityIcons
                        name="account-circle"
                        size={32}
                        color={theme.textSecondary}
                      />
                    </View>
                    <View style={styles.commentBody}>
                      <View style={styles.commentHeaderRow}>
                        <Text style={[styles.commentAuthor, { color: theme.text }]}>{item.user_name}</Text>
                        <Text style={[styles.commentTime, { color: theme.textSecondary }]}>{formatDate(item.created_at)}</Text>
                      </View>
                      <Text style={[styles.commentText, { color: theme.textSecondary }]}>{item.content}</Text>
                    </View>
                  </View>
                )}
              />
            )}

            <View style={[styles.commentInputRow, { borderTopColor: theme.border }]}>
              <TextInput
                style={[styles.commentInput, { borderColor: theme.border, color: theme.text, backgroundColor: isDark ? theme.background : theme.background }]}
                placeholder="Write a comment..."
                placeholderTextColor={theme.textSecondary}
                value={newComment}
                onChangeText={setNewComment}
                maxLength={500}
              />
              <TouchableOpacity
                style={[styles.sendButton, !newComment.trim() && { opacity: 0.5 }]}
                onPress={handleAddComment}
                disabled={submittingComment || !newComment.trim()}
              >
                {submittingComment ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <MaterialCommunityIcons name="send" size={20} color="#FFFFFF" />
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { justifyContent: 'center', alignItems: 'center' },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: 28, fontWeight: '700' },

  // Stories
  storiesSection: {
    paddingVertical: 12,
    borderBottomWidth: 0,
  },
  storiesScroll: {
    paddingHorizontal: 12,
    gap: 16,
  },
  storyItem: {
    alignItems: 'center',
    width: 72,
  },
  storyRing: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 2.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  storyAvatar: {
    width: 58,
    height: 58,
    borderRadius: 29,
    justifyContent: 'center',
    alignItems: 'center',
  },
  storyInitial: {
    fontSize: 22,
    fontWeight: '700',
  },
  storyName: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 4,
  },

  // Trending
  trendingSection: {
    paddingTop: 4,
    paddingBottom: 8,
  },
  trendingSectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  trendingScroll: {
    paddingHorizontal: 12,
    gap: 8,
  },
  trendingChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
  },
  trendingChipText: {
    fontSize: 12,
    fontWeight: '600',
  },

  searchRow: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 6,
    borderBottomWidth: 1,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
  },
  sortRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
    borderBottomWidth: 1,
  },
  sortButton: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
  },
  sortButtonActive: {
    borderColor: COLORS.primary,
    backgroundColor: `${COLORS.primary}10`,
  },
  sortText: { fontSize: 13, fontWeight: '600' },
  sortTextActive: { color: COLORS.primary },

  // Error / Empty
  errorContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  errorText: { fontSize: 15, marginTop: 12, textAlign: 'center' },
  retryButton: {
    marginTop: 16,
    paddingHorizontal: 24,
    paddingVertical: 10,
    backgroundColor: COLORS.primary,
    borderRadius: 8,
  },
  retryText: { color: '#FFFFFF', fontWeight: '600', fontSize: 14 },
  emptyState: { alignItems: 'center', paddingVertical: 60 },
  emptyTitle: { fontSize: 16, fontWeight: '600', marginTop: 16 },
  emptySubtitle: { fontSize: 13, marginTop: 4 },

  // Post Card
  postCard: {
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
  },
  postHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  avatarContainer: { marginRight: 10 },
  postHeaderInfo: { flex: 1 },
  postHeaderBadges: { flexDirection: 'column', alignItems: 'flex-end', gap: 4 },
  postTypeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  postTypeBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  postAuthor: { fontSize: 14, fontWeight: '700' },
  postTime: { fontSize: 12, marginTop: 1 },
  destinationBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: `${COLORS.primary}10`,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 2,
  },
  destinationBadgeText: { fontSize: 11, fontWeight: '600' },
  postTitle: { fontSize: 16, fontWeight: '700', marginBottom: 6 },
  postContent: { fontSize: 14, lineHeight: 20, marginBottom: 8 },
  postImage: {
    width: '100%',
    height: 200,
    borderRadius: 10,
    marginBottom: 8,
  },
  postImagePlaceholder: {
    height: 160,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  postImageCount: { fontSize: 12, marginTop: 4 },
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  tagChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  tagText: { fontSize: 11, fontWeight: '500' },
  postActions: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 10,
    gap: 24,
  },
  actionButton: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  actionText: { fontSize: 13, fontWeight: '500' },

  // Extended FAB
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 28,
    backgroundColor: COLORS.primary,
    ...SHADOWS.large,
  },
  fabLabel: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },

  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 20,
    paddingBottom: 40,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  modalTitle: { fontSize: 18, fontWeight: '700' },
  modalForm: { paddingHorizontal: 20 },
  inputLabel: { fontSize: 14, fontWeight: '600', marginBottom: 8 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    marginBottom: 16,
  },
  textArea: { height: 120, textAlignVertical: 'top' },
  addImageButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    marginBottom: 16,
  },
  addImageText: { fontSize: 14, fontWeight: '600' },
  submitButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  submitButtonDisabled: { opacity: 0.5 },
  submitButtonText: { fontSize: 16, fontWeight: '700', color: '#FFFFFF' },

  // Comments
  commentItem: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  commentAvatar: { marginRight: 8 },
  commentBody: { flex: 1 },
  commentHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  commentAuthor: { fontSize: 13, fontWeight: '700' },
  commentTime: { fontSize: 11 },
  commentText: { fontSize: 13, lineHeight: 18 },
  commentInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    gap: 8,
  },
  commentInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
