import React, { useState, useEffect, useCallback } from 'react';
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
  Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { COLORS, SHADOWS } from '../constants/colors';
import {
  CommunityService,
  CommunityPost,
  Comment,
  PostListFilters,
} from '../services/community';
import { ErrorFallback } from '../components/ErrorFallback';
import { SkeletonLoader } from '../components/SkeletonLoader';

const SORT_OPTIONS: { label: string; value: 'recent' | 'popular' }[] = [
  { label: 'Recent', value: 'recent' },
  { label: 'Popular', value: 'popular' },
];

export default function CommunityScreen() {
  const router = useRouter();
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<'recent' | 'popular'>('recent');

  // Create post modal
  const [showCreatePost, setShowCreatePost] = useState(false);
  const [postTitle, setPostTitle] = useState('');
  const [postContent, setPostContent] = useState('');
  const [creating, setCreating] = useState(false);

  // Comments modal
  const [showComments, setShowComments] = useState(false);
  const [selectedPost, setSelectedPost] = useState<CommunityPost | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [newComment, setNewComment] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);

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
      setRefreshing(false);
    }
  }, [sortBy]);

  useEffect(() => {
    fetchPosts();
  }, [fetchPosts]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    fetchPosts();
  }, [fetchPosts]);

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

  const handleCreatePost = async () => {
    if (!postTitle.trim() || !postContent.trim()) {
      Alert.alert('Error', 'Please enter a title and content');
      return;
    }
    setCreating(true);
    try {
      await CommunityService.createPost({
        title: postTitle.trim(),
        content: postContent.trim(),
      });
      Alert.alert('Success', 'Post created!');
      setPostTitle('');
      setPostContent('');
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

  const renderPost = (post: CommunityPost) => (
    <View key={post.id} style={styles.postCard}>
      <View style={styles.postHeader}>
        <View style={styles.avatarContainer}>
          <MaterialCommunityIcons name="account-circle" size={40} color={COLORS.gray400} />
        </View>
        <View style={styles.postHeaderInfo}>
          <Text style={styles.postAuthor}>{post.user_name}</Text>
          <Text style={styles.postTime}>{formatDate(post.created_at)}</Text>
        </View>
        {post.destination_name ? (
          <View style={styles.destinationBadge}>
            <MaterialCommunityIcons name="map-marker" size={12} color={COLORS.primary} />
            <Text style={styles.destinationBadgeText}>{post.destination_name}</Text>
          </View>
        ) : null}
      </View>

      <Text style={styles.postTitle}>{post.title}</Text>
      <Text style={styles.postContent} numberOfLines={4}>
        {post.content}
      </Text>

      {post.images && post.images.length > 0 ? (
        <View style={styles.postImagePlaceholder}>
          <MaterialCommunityIcons name="image-multiple" size={32} color={COLORS.gray400} />
          <Text style={styles.postImageCount}>{post.images.length} photo{post.images.length !== 1 ? 's' : ''}</Text>
        </View>
      ) : null}

      {post.tags && post.tags.length > 0 ? (
        <View style={styles.tagsRow}>
          {post.tags.slice(0, 3).map((tag) => (
            <View key={tag} style={styles.tagChip}>
              <Text style={styles.tagText}>#{tag}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.postActions}>
        <TouchableOpacity
          style={styles.actionButton}
          onPress={() => handleLike(post.id)}
          activeOpacity={0.7}
        >
          <MaterialCommunityIcons
            name={post.is_liked ? 'heart' : 'heart-outline'}
            size={20}
            color={post.is_liked ? COLORS.error : COLORS.gray500}
          />
          <Text style={[styles.actionText, post.is_liked && { color: COLORS.error }]}>
            {post.likes_count}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionButton}
          onPress={() => openComments(post)}
          activeOpacity={0.7}
        >
          <MaterialCommunityIcons name="comment-outline" size={20} color={COLORS.gray500} />
          <Text style={styles.actionText}>{post.comments_count}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionButton}
          activeOpacity={0.7}
          onPress={async () => {
            try {
              await Share.share({
                message: `${post.title}\n\n${post.content}\n\nShared from TravelSaver Community`,
              });
            } catch {
              // User cancelled share
            }
          }}
        >
          <MaterialCommunityIcons name="share-variant-outline" size={20} color={COLORS.gray500} />
          <Text style={styles.actionText}>Share</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const header = (
    <View style={styles.header}>
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={COLORS.gray900} />
        </TouchableOpacity>
        <Text style={styles.title}>Community</Text>
        <View style={{ width: 40 }} />
      </View>
    </View>
  );

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        {header}
        <View style={{ padding: 16 }}>
          <SkeletonLoader variant="card" count={3} />
        </View>
      </SafeAreaView>
    );
  }

  if (error && posts.length === 0) {
    return (
      <SafeAreaView style={styles.container}>
        {header}
        <ErrorFallback
          message={error}
          onRetry={() => {
            setLoading(true);
            fetchPosts();
          }}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {header}

      <View style={styles.sortRow}>
        {SORT_OPTIONS.map((opt) => (
          <TouchableOpacity
            key={opt.value}
            style={[styles.sortButton, sortBy === opt.value && styles.sortButtonActive]}
            onPress={() => setSortBy(opt.value)}
          >
            <Text style={[styles.sortText, sortBy === opt.value && styles.sortTextActive]}>
              {opt.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={COLORS.primary}
          />
        }
      >
        {posts.length === 0 ? (
          <View style={styles.emptyState}>
            <MaterialCommunityIcons name="account-group-outline" size={48} color={COLORS.gray400} />
            <Text style={styles.emptyTitle}>No posts yet</Text>
            <Text style={styles.emptySubtitle}>Be the first to share your travel experience!</Text>
          </View>
        ) : (
          posts.map(renderPost)
        )}
        <View style={{ height: 100 }} />
      </ScrollView>

      {/* FAB - Create Post */}
      <TouchableOpacity
        style={styles.fab}
        onPress={() => setShowCreatePost(true)}
        activeOpacity={0.8}
      >
        <MaterialCommunityIcons name="plus" size={28} color={COLORS.white} />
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
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setShowCreatePost(false)}>
                <MaterialCommunityIcons name="close" size={24} color={COLORS.gray700} />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>Create Post</Text>
              <View style={{ width: 24 }} />
            </View>

            <View style={styles.modalForm}>
              <Text style={styles.inputLabel}>Title</Text>
              <TextInput
                style={styles.input}
                placeholder="Give your post a title..."
                placeholderTextColor={COLORS.gray400}
                value={postTitle}
                onChangeText={setPostTitle}
                maxLength={100}
              />

              <Text style={styles.inputLabel}>What's on your mind?</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                placeholder="Share your travel experience, tips, or ask a question..."
                placeholderTextColor={COLORS.gray400}
                value={postContent}
                onChangeText={setPostContent}
                multiline
                numberOfLines={6}
                textAlignVertical="top"
                maxLength={2000}
              />

              <TouchableOpacity style={styles.addImageButton}>
                <MaterialCommunityIcons name="image-plus" size={20} color={COLORS.primary} />
                <Text style={styles.addImageText}>Add Photo</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.submitButton, (!postTitle.trim() || !postContent.trim()) && styles.submitButtonDisabled]}
                onPress={handleCreatePost}
                disabled={creating || !postTitle.trim() || !postContent.trim()}
              >
                {creating ? (
                  <ActivityIndicator color={COLORS.white} />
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
          <View style={[styles.modalContent, { maxHeight: '80%' }]}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setShowComments(false)}>
                <MaterialCommunityIcons name="close" size={24} color={COLORS.gray700} />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>
                Comments {selectedPost ? `(${selectedPost.comments_count})` : ''}
              </Text>
              <View style={{ width: 24 }} />
            </View>

            {loadingComments ? (
              <View style={[styles.centered, { paddingVertical: 40 }]}>
                <ActivityIndicator size="large" color={COLORS.primary} />
              </View>
            ) : comments.length === 0 ? (
              <View style={{ padding: 32, alignItems: 'center' }}>
                <MaterialCommunityIcons name="comment-outline" size={40} color={COLORS.gray400} />
                <Text style={{ marginTop: 12, color: COLORS.gray500, fontSize: 14 }}>
                  No comments yet. Be the first!
                </Text>
              </View>
            ) : (
              <FlatList
                data={comments}
                keyExtractor={(item) => item.id}
                style={{ maxHeight: 400 }}
                renderItem={({ item }) => (
                  <View style={styles.commentItem}>
                    <View style={styles.commentAvatar}>
                      <MaterialCommunityIcons name="account-circle" size={32} color={COLORS.gray400} />
                    </View>
                    <View style={styles.commentBody}>
                      <View style={styles.commentHeaderRow}>
                        <Text style={styles.commentAuthor}>{item.user_name}</Text>
                        <Text style={styles.commentTime}>{formatDate(item.created_at)}</Text>
                      </View>
                      <Text style={styles.commentText}>{item.content}</Text>
                    </View>
                  </View>
                )}
              />
            )}

            <View style={styles.commentInputRow}>
              <TextInput
                style={styles.commentInput}
                placeholder="Write a comment..."
                placeholderTextColor={COLORS.gray400}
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
                  <ActivityIndicator size="small" color={COLORS.white} />
                ) : (
                  <MaterialCommunityIcons name="send" size={20} color={COLORS.white} />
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
  container: { flex: 1, backgroundColor: COLORS.gray50 },
  centered: { justifyContent: 'center', alignItems: 'center' },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.gray100,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: { fontSize: 20, fontWeight: '700', color: COLORS.gray900 },
  sortRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.gray100,
  },
  sortButton: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.gray200,
    backgroundColor: COLORS.gray50,
  },
  sortButtonActive: {
    borderColor: COLORS.primary,
    backgroundColor: `${COLORS.primary}10`,
  },
  sortText: { fontSize: 13, fontWeight: '600', color: COLORS.gray700 },
  sortTextActive: { color: COLORS.primary },

  // Error / Empty
  errorContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  errorText: { fontSize: 15, color: COLORS.gray600, marginTop: 12, textAlign: 'center' },
  retryButton: {
    marginTop: 16,
    paddingHorizontal: 24,
    paddingVertical: 10,
    backgroundColor: COLORS.primary,
    borderRadius: 8,
  },
  retryText: { color: COLORS.white, fontWeight: '600', fontSize: 14 },
  emptyState: { alignItems: 'center', paddingVertical: 60 },
  emptyTitle: { fontSize: 16, fontWeight: '600', color: COLORS.gray700, marginTop: 16 },
  emptySubtitle: { fontSize: 13, color: COLORS.gray500, marginTop: 4 },

  // Post Card
  postCard: {
    backgroundColor: COLORS.white,
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.gray100,
  },
  postHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  avatarContainer: { marginRight: 10 },
  postHeaderInfo: { flex: 1 },
  postAuthor: { fontSize: 14, fontWeight: '700', color: COLORS.gray900 },
  postTime: { fontSize: 12, color: COLORS.gray500, marginTop: 1 },
  destinationBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: `${COLORS.primary}10`,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 2,
  },
  destinationBadgeText: { fontSize: 11, fontWeight: '600', color: COLORS.primary },
  postTitle: { fontSize: 16, fontWeight: '700', color: COLORS.gray900, marginBottom: 6 },
  postContent: { fontSize: 14, color: COLORS.gray700, lineHeight: 20, marginBottom: 8 },
  postImagePlaceholder: {
    height: 160,
    backgroundColor: COLORS.gray100,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  postImageCount: { fontSize: 12, color: COLORS.gray500, marginTop: 4 },
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  tagChip: {
    backgroundColor: COLORS.gray100,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  tagText: { fontSize: 11, color: COLORS.gray600, fontWeight: '500' },
  postActions: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: COLORS.gray100,
    paddingTop: 10,
    gap: 24,
  },
  actionButton: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  actionText: { fontSize: 13, color: COLORS.gray500, fontWeight: '500' },

  // FAB
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    ...SHADOWS.large,
  },

  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: {
    backgroundColor: COLORS.white,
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
  modalTitle: { fontSize: 18, fontWeight: '700', color: COLORS.gray900 },
  modalForm: { paddingHorizontal: 20 },
  inputLabel: { fontSize: 14, fontWeight: '600', color: COLORS.gray700, marginBottom: 8 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.gray200,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: COLORS.gray900,
    marginBottom: 16,
    backgroundColor: COLORS.gray50,
  },
  textArea: { height: 120, textAlignVertical: 'top' },
  addImageButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    marginBottom: 16,
  },
  addImageText: { fontSize: 14, fontWeight: '600', color: COLORS.primary },
  submitButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  submitButtonDisabled: { opacity: 0.5 },
  submitButtonText: { fontSize: 16, fontWeight: '700', color: COLORS.white },

  // Comments
  commentItem: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.gray100,
  },
  commentAvatar: { marginRight: 8 },
  commentBody: { flex: 1 },
  commentHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  commentAuthor: { fontSize: 13, fontWeight: '700', color: COLORS.gray900 },
  commentTime: { fontSize: 11, color: COLORS.gray400 },
  commentText: { fontSize: 13, color: COLORS.gray700, lineHeight: 18 },
  commentInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.gray100,
    gap: 8,
  },
  commentInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.gray200,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.gray900,
    backgroundColor: COLORS.gray50,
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
