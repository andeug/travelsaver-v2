import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Heart, MessageCircle, Send, MapPin, TrendingUp, Users,
  Filter, Plus, X, Image, Globe,
} from 'lucide-react'
import { communityApi, buddiesApi } from '../services/api'
import { useAuth } from '../contexts/AuthContext'
import { SEOHead } from '../components/shared/SEOHead'

interface CommunityPost {
  id: string
  title: string
  content: string
  image_url?: string
  destination?: string
  author: {
    id: string
    first_name: string
    last_name: string
    avatar?: string
  }
  likes_count: number
  comments_count: number
  is_liked?: boolean
  comments?: PostComment[]
  created_at: string
}

interface PostComment {
  id: string
  content: string
  author: {
    id: string
    first_name: string
    last_name: string
    avatar?: string
  }
  created_at: string
}

interface BuddyRequest {
  id: string
  destination: string
  travel_dates: string
  description: string
  user: {
    id: string
    first_name: string
    last_name: string
    avatar?: string
  }
}

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.08 },
  },
}

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.5 } },
}

const DESTINATIONS_FILTER = [
  'All', 'Bali', 'Paris', 'Tokyo', 'Mombasa', 'Cape Town',
  'New York', 'London', 'Barcelona', 'Dubai', 'Nairobi',
]

// Fallback mock data for when API is unavailable
const MOCK_POSTS: CommunityPost[] = [
  {
    id: '1',
    title: 'Sunrise at Mount Batur, Bali',
    content: 'Woke up at 2 AM for this incredible sunrise hike. The view from the top was absolutely breathtaking - you can see the entire caldera and Lake Batur below. Highly recommend booking a local guide through TravelSaver!',
    image_url: 'https://picsum.photos/id/92/800/600',
    destination: 'Bali',
    author: { id: '1', first_name: 'Alice', last_name: 'Wanderer', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=alice' },
    likes_count: 42,
    comments_count: 8,
    is_liked: false,
    created_at: '2026-03-15T10:00:00Z',
  },
  {
    id: '2',
    title: 'Street Food Tour in Tokyo',
    content: 'Spent the day exploring Tsukiji Outer Market and Asakusa. The takoyaki and fresh sushi were out of this world. Pro tip: save with TravelSaver goals and you can eat like royalty!',
    image_url: 'https://picsum.photos/id/56/800/600',
    destination: 'Tokyo',
    author: { id: '2', first_name: 'Ben', last_name: 'Explorer', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=ben' },
    likes_count: 35,
    comments_count: 12,
    is_liked: true,
    created_at: '2026-03-14T14:30:00Z',
  },
  {
    id: '3',
    title: 'Hidden Gem in Mombasa',
    content: 'Discovered this amazing secluded beach near Diani. Crystal clear water, white sand, and barely any tourists. The local resort offered an incredible deal through TravelSaver rewards. This is what saving for travel is all about!',
    image_url: 'https://picsum.photos/id/204/800/600',
    destination: 'Mombasa',
    author: { id: '3', first_name: 'Clara', last_name: 'Nomad', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=clara' },
    likes_count: 58,
    comments_count: 15,
    is_liked: false,
    created_at: '2026-03-13T09:15:00Z',
  },
  {
    id: '4',
    title: 'Romantic Evening at the Eiffel Tower',
    content: 'There is nothing quite like watching the Eiffel Tower light up at night. We saved for 8 months using our TravelSaver family goal and it was worth every penny. The kids loved the boat cruise on the Seine too!',
    image_url: 'https://picsum.photos/id/240/800/600',
    destination: 'Paris',
    author: { id: '4', first_name: 'Diana', last_name: 'Traveler', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=diana' },
    likes_count: 73,
    comments_count: 20,
    is_liked: true,
    created_at: '2026-03-12T18:45:00Z',
  },
  {
    id: '5',
    title: 'Safari Adventure in Nairobi',
    content: 'Just got back from the Maasai Mara and I am still speechless. Saw the Big Five in a single game drive! Our group savings pool made this trip possible - 6 friends, one unforgettable experience.',
    image_url: 'https://picsum.photos/id/167/800/600',
    destination: 'Nairobi',
    author: { id: '5', first_name: 'Eric', last_name: 'Safari', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=eric' },
    likes_count: 91,
    comments_count: 25,
    is_liked: false,
    created_at: '2026-03-11T07:00:00Z',
  },
]

const MOCK_BUDDIES: BuddyRequest[] = [
  {
    id: '1',
    destination: 'Bali',
    travel_dates: 'April 2026',
    description: 'Looking for a travel buddy for a 2-week Bali adventure. Planning to visit Ubud, Seminyak, and Nusa Penida.',
    user: { id: '10', first_name: 'Sam', last_name: 'Adventure', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=sam' },
  },
  {
    id: '2',
    destination: 'Tokyo',
    travel_dates: 'May 2026',
    description: 'Solo traveler looking for companions to explore Tokyo. Cherry blossom season!',
    user: { id: '11', first_name: 'Mia', last_name: 'Sakura', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=mia' },
  },
  {
    id: '3',
    destination: 'Cape Town',
    travel_dates: 'June 2026',
    description: 'Planning a Cape Town trip - Table Mountain, wine country, and Great White Shark diving!',
    user: { id: '12', first_name: 'Jake', last_name: 'Diver', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=jake' },
  },
]

function formatDate(dateStr: string): string {
  const d = new Date(dateStr)
  const now = new Date()
  const diffMs = now.getTime() - d.getTime()
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60))
  if (diffHours < 1) return 'Just now'
  if (diffHours < 24) return `${diffHours}h ago`
  const diffDays = Math.floor(diffHours / 24)
  if (diffDays < 7) return `${diffDays}d ago`
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function PostCard({
  post,
  onLike,
  onComment,
}: {
  post: CommunityPost
  onLike: (id: string) => void
  onComment: (id: string, content: string) => void
}) {
  const [showComments, setShowComments] = useState(false)
  const [commentText, setCommentText] = useState('')
  const { isAuthenticated } = useAuth()

  const handleSubmitComment = () => {
    if (!commentText.trim()) return
    onComment(post.id, commentText)
    setCommentText('')
  }

  return (
    <motion.div
      variants={itemVariants}
      className="bg-white dark:bg-gray-800 rounded-2xl overflow-hidden shadow-sm border border-gray-100 dark:border-gray-700 hover:shadow-md transition-shadow"
    >
      {/* Image */}
      {post.image_url && (
        <div className="aspect-video bg-gray-100 dark:bg-gray-700 overflow-hidden">
          <img
            src={post.image_url}
            alt={post.title}
            className="w-full h-full object-cover hover:scale-105 transition-transform duration-500"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = 'none'
            }}
          />
        </div>
      )}

      <div className="p-6">
        {/* Author */}
        <div className="flex items-center gap-3 mb-4">
          <img
            src={post.author.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${post.author.first_name}`}
            alt={post.author.first_name}
            className="w-10 h-10 rounded-full bg-gray-200 dark:bg-gray-700"
          />
          <div className="flex-1">
            <p className="font-semibold dark:text-white">{post.author.first_name} {post.author.last_name}</p>
            <p className="text-sm text-gray-500 dark:text-gray-400">{formatDate(post.created_at)}</p>
          </div>
          {post.destination && (
            <span className="flex items-center gap-1 px-3 py-1 bg-teal-50 dark:bg-teal-900/30 text-teal-600 dark:text-teal-400 rounded-full text-sm font-medium">
              <MapPin className="w-3.5 h-3.5" />
              {post.destination}
            </span>
          )}
        </div>

        {/* Content */}
        <h3 className="text-xl font-bold mb-2 dark:text-white">{post.title}</h3>
        <p className="text-gray-700 dark:text-gray-300 leading-relaxed mb-4">{post.content}</p>

        {/* Actions */}
        <div className="flex items-center gap-6 pt-4 border-t border-gray-100 dark:border-gray-700">
          <button
            onClick={() => onLike(post.id)}
            className={`flex items-center gap-2 text-sm font-medium transition-colors ${
              post.is_liked
                ? 'text-rose-500'
                : 'text-gray-500 dark:text-gray-400 hover:text-rose-500'
            }`}
          >
            <Heart className={`w-5 h-5 ${post.is_liked ? 'fill-current' : ''}`} />
            {post.likes_count}
          </button>
          <button
            onClick={() => setShowComments(!showComments)}
            className="flex items-center gap-2 text-sm font-medium text-gray-500 dark:text-gray-400 hover:text-teal-600 transition-colors"
          >
            <MessageCircle className="w-5 h-5" />
            {post.comments_count} Comments
          </button>
        </div>

        {/* Comments */}
        {showComments && (
          <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-700 space-y-4">
            {post.comments && post.comments.length > 0 ? (
              post.comments.map((comment) => (
                <div key={comment.id} className="flex items-start gap-3">
                  <img
                    src={comment.author.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${comment.author.first_name}`}
                    alt={comment.author.first_name}
                    className="w-8 h-8 rounded-full bg-gray-200 dark:bg-gray-700 flex-shrink-0"
                  />
                  <div className="bg-gray-50 dark:bg-gray-700 rounded-xl px-4 py-3 flex-1">
                    <p className="font-semibold text-sm dark:text-white">
                      {comment.author.first_name} {comment.author.last_name}
                    </p>
                    <p className="text-sm text-gray-700 dark:text-gray-300">{comment.content}</p>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-sm text-gray-500 dark:text-gray-400 text-center py-2">No comments yet. Be the first!</p>
            )}

            {isAuthenticated && (
              <div className="flex items-center gap-3 mt-3">
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSubmitComment()}
                  placeholder="Write a comment..." aria-label="Write a comment"
                  className="flex-1 px-4 py-2.5 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 dark:text-white"
                />
                <button
                  onClick={handleSubmitComment}
                  disabled={!commentText.trim()}
                  className="p-2.5 bg-teal-600 text-white rounded-xl hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </motion.div>
  )
}

export function CommunityPage() {
  const { isAuthenticated } = useAuth()
  const queryClient = useQueryClient()
  const [activeFilter, setActiveFilter] = useState('All')
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [page, setPage] = useState(1)

  // Form state
  const [newPost, setNewPost] = useState({
    title: '',
    content: '',
    image_url: '',
    destination: '',
  })

  // Fetch posts
  const { data: postsData, isLoading: postsLoading } = useQuery({
    queryKey: ['community-posts', activeFilter, page],
    queryFn: () =>
      communityApi.posts({
        destination: activeFilter === 'All' ? undefined : activeFilter,
        page,
        limit: 10,
      }),
    select: (res) => res.data,
  })

  // Fetch buddies
  const { data: buddiesData } = useQuery({
    queryKey: ['travel-buddies'],
    queryFn: () => buddiesApi.list({ limit: 5 }),
    select: (res) => res.data,
  })

  const rawPosts: any[] = postsData?.items || (Array.isArray(postsData) ? postsData : null) || MOCK_POSTS
  const posts: CommunityPost[] = rawPosts.map((p: any) => {
    if (p.author) return p as CommunityPost
    // Backend returns user_name (flat string) — normalize to author shape
    const nameParts = (p.user_name || 'Community Member').split(' ')
    return {
      ...p,
      author: {
        id: p.user_id || '',
        first_name: nameParts[0] || 'Community',
        last_name: nameParts.slice(1).join(' ') || 'Member',
        avatar: undefined,
      },
      destination: p.destination_name || p.destination,
    } as CommunityPost
  })
  const buddies: BuddyRequest[] = buddiesData?.items || buddiesData || MOCK_BUDDIES

  // Filter posts client-side as fallback
  const filteredPosts = activeFilter === 'All'
    ? posts
    : posts.filter((p) => p.destination === activeFilter)

  // Mutations
  const likeMutation = useMutation({
    mutationFn: (id: string) => communityApi.likePost(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['community-posts'] }),
  })

  const commentMutation = useMutation({
    mutationFn: ({ id, content }: { id: string; content: string }) =>
      communityApi.addComment(id, { content }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['community-posts'] }),
  })

  const createMutation = useMutation({
    mutationFn: (data: typeof newPost) => communityApi.createPost(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['community-posts'] })
      setShowCreateForm(false)
      setNewPost({ title: '', content: '', image_url: '', destination: '' })
    },
  })

  const handleLike = (id: string) => {
    if (!isAuthenticated) return
    likeMutation.mutate(id)
  }

  const handleComment = (id: string, content: string) => {
    commentMutation.mutate({ id, content })
  }

  const handleCreatePost = () => {
    if (!newPost.title.trim() || !newPost.content.trim()) return
    createMutation.mutate(newPost)
  }

  // Trending destinations from posts
  const trendingDestinations = DESTINATIONS_FILTER
    .filter((d) => d !== 'All')
    .map((dest) => ({
      name: dest,
      count: posts.filter((p) => p.destination === dest).length,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <SEOHead
        title="Community"
        description="Join the TravelSaver travel community. Share stories, find travel buddies, and get inspired for your next adventure."
      />

      {/* Hero */}
      <section className="relative bg-gradient-to-br from-teal-700 via-teal-600 to-emerald-600 py-20 overflow-hidden">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-10 left-10 w-64 h-64 bg-white dark:bg-gray-800 rounded-full blur-3xl" />
          <div className="absolute bottom-5 right-20 w-80 h-80 bg-emerald-300 rounded-full blur-3xl" />
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center relative z-10">
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <h1 className="text-4xl md:text-5xl font-bold text-white mb-4">
              Travel Community
            </h1>
            <p className="text-xl text-teal-100 max-w-2xl mx-auto mb-8">
              Share your adventures, find travel buddies, and get inspired by fellow travelers from around the world.
            </p>
            {isAuthenticated && (
              <button
                onClick={() => setShowCreateForm(true)}
                className="inline-flex items-center gap-2 px-6 py-3 bg-white dark:bg-gray-800 text-teal-700 font-bold rounded-xl hover:bg-gray-100 dark:hover:bg-gray-700 transition-all shadow-lg"
              >
                <Plus className="w-5 h-5" />
                Share Your Story
              </button>
            )}
          </motion.div>
        </div>
      </section>

      {/* Filters */}
      <section className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-hide">
            <Filter className="w-5 h-5 text-gray-400 flex-shrink-0" />
            {DESTINATIONS_FILTER.map((dest) => (
              <button
                key={dest}
                onClick={() => { setActiveFilter(dest); setPage(1) }}
                className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                  activeFilter === dest
                    ? 'bg-teal-600 text-white'
                    : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                }`}
              >
                {dest}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Main Content */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid lg:grid-cols-3 gap-8">
          {/* Posts Feed */}
          <div className="lg:col-span-2 space-y-8">
            {/* Create Post Form */}
            {showCreateForm && isAuthenticated && (
              <motion.div
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white dark:bg-gray-800 rounded-2xl p-6 shadow-sm border border-gray-100 dark:border-gray-700"
              >
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-bold dark:text-white">Share Your Travel Story</h3>
                  <button
                    onClick={() => setShowCreateForm(false)}
                    className="p-1.5 text-gray-400 hover:text-gray-600 transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="space-y-4">
                  <input
                    type="text"
                    value={newPost.title}
                    onChange={(e) => setNewPost({ ...newPost, title: e.target.value })}
                    placeholder="Give your story a title..."
                    className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500 dark:text-white"
                  />

                  <textarea
                    value={newPost.content}
                    onChange={(e) => setNewPost({ ...newPost, content: e.target.value })}
                    placeholder="Tell us about your adventure..."
                    rows={4}
                    className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500 resize-none dark:text-white"
                  />

                  <div className="grid grid-cols-2 gap-4">
                    <div className="relative">
                      <Image className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                      <input
                        type="url"
                        value={newPost.image_url}
                        onChange={(e) => setNewPost({ ...newPost, image_url: e.target.value })}
                        placeholder="Image URL (optional)"
                        className="w-full pl-10 pr-4 py-3 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 dark:text-white"
                      />
                    </div>
                    <div className="relative">
                      <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                      <select
                        value={newPost.destination}
                        onChange={(e) => setNewPost({ ...newPost, destination: e.target.value })}
                        className="w-full pl-10 pr-4 py-3 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 appearance-none dark:text-white"
                      >
                        <option value="">Select destination</option>
                        {DESTINATIONS_FILTER.filter((d) => d !== 'All').map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      onClick={handleCreatePost}
                      disabled={!newPost.title.trim() || !newPost.content.trim() || createMutation.isPending}
                      className="px-6 py-3 bg-teal-600 text-white font-bold rounded-xl hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      {createMutation.isPending ? 'Publishing...' : 'Publish Story'}
                    </button>
                  </div>
                </div>
              </motion.div>
            )}

            {/* Post List */}
            <motion.div
              variants={containerVariants}
              initial="hidden"
              animate="visible"
              className="space-y-8"
            >
              {postsLoading ? (
                <div className="space-y-6">
                  {[1,2,3].map(i => (
                    <div key={i} className="bg-white dark:bg-gray-800 rounded-2xl p-6 animate-pulse">
                      <div className="flex items-center gap-3 mb-4">
                        <div className="w-10 h-10 bg-gray-200 dark:bg-gray-700 rounded-full" />
                        <div className="flex-1"><div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-1/3 mb-2" /><div className="h-3 bg-gray-200 dark:bg-gray-700 rounded w-1/4" /></div>
                      </div>
                      <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-full mb-2" />
                      <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-2/3" />
                    </div>
                  ))}
                </div>
              ) : filteredPosts.length > 0 ? (
                filteredPosts.map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    onLike={handleLike}
                    onComment={handleComment}
                  />
                ))
              ) : (
                <div className="text-center py-16 bg-white dark:bg-gray-800 rounded-2xl">
                  <Globe className="w-16 h-16 text-gray-300 dark:text-gray-600 mx-auto mb-4" />
                  <h3 className="text-xl font-bold text-gray-500 dark:text-gray-400 mb-2">No stories yet</h3>
                  <p className="text-gray-400 dark:text-gray-500">Be the first to share a story about {activeFilter}!</p>
                </div>
              )}
            </motion.div>

            {/* Pagination */}
            <div className="flex justify-center gap-3 pt-8">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="px-5 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors dark:text-white"
              >
                Previous
              </button>
              <span className="px-5 py-2.5 bg-teal-600 text-white rounded-xl text-sm font-medium">
                Page {page}
              </span>
              <button
                onClick={() => setPage((p) => p + 1)}
                disabled={filteredPosts.length < 10}
                className="px-5 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors dark:text-white"
              >
                Next
              </button>
            </div>
          </div>

          {/* Sidebar */}
          <div className="space-y-8">
            {/* Trending Destinations */}
            <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 shadow-sm border border-gray-100 dark:border-gray-700">
              <div className="flex items-center gap-2 mb-4">
                <TrendingUp className="w-5 h-5 text-teal-600" />
                <h3 className="font-bold dark:text-white">Trending Destinations</h3>
              </div>
              <div className="space-y-3">
                {trendingDestinations.map((dest, idx) => (
                  <button
                    key={dest.name}
                    onClick={() => { setActiveFilter(dest.name); setPage(1) }}
                    className="w-full flex items-center justify-between p-3 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors group"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-7 h-7 rounded-full bg-teal-50 dark:bg-teal-900/30 flex items-center justify-center text-xs font-bold text-teal-600">
                        {idx + 1}
                      </span>
                      <span className="font-medium text-gray-700 dark:text-gray-300 group-hover:text-teal-600 transition-colors">
                        {dest.name}
                      </span>
                    </div>
                    <span className="text-sm text-gray-400 dark:text-gray-500">{dest.count} posts</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Travel Buddies */}
            <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 shadow-sm border border-gray-100 dark:border-gray-700">
              <div className="flex items-center gap-2 mb-4">
                <Users className="w-5 h-5 text-teal-600" />
                <h3 className="font-bold dark:text-white">Travel Buddies</h3>
              </div>
              <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
                Find companions for your next adventure
              </p>

              <div className="space-y-4">
                {buddies.slice(0, 3).map((buddy) => (
                  <div key={buddy.id} className="p-4 bg-gray-50 dark:bg-gray-700 rounded-xl">
                    <div className="flex items-center gap-3 mb-2">
                      <img
                        src={buddy.user.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${buddy.user.first_name}`}
                        alt={buddy.user.first_name}
                        className="w-8 h-8 rounded-full bg-gray-200 dark:bg-gray-700"
                      />
                      <div>
                        <p className="font-semibold text-sm dark:text-white">
                          {buddy.user.first_name} {buddy.user.last_name}
                        </p>
                        <div className="flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400">
                          <MapPin className="w-3 h-3" />
                          {buddy.destination}
                        </div>
                      </div>
                    </div>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mb-2 line-clamp-2">{buddy.description}</p>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-teal-600 dark:text-teal-400 font-medium">{buddy.travel_dates}</span>
                      {isAuthenticated && (
                        <button
                          onClick={() => buddiesApi.create({ destination: buddy.destination, travel_dates: buddy.travel_dates, buddy_id: buddy.user.id }).catch(() => {})}
                          className="text-xs font-medium text-teal-600 hover:text-teal-700 transition-colors"
                        >
                          Connect
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {isAuthenticated && (
                <Link
                  to="/community?tab=buddies"
                  className="block w-full mt-4 px-4 py-2.5 bg-teal-50 dark:bg-teal-900/30 text-teal-600 font-medium rounded-xl text-sm hover:bg-teal-100 dark:hover:bg-teal-900/50 transition-colors text-center"
                >
                  Find More Buddies
                </Link>
              )}

              {!isAuthenticated && (
                <p className="mt-4 text-xs text-center text-gray-400 dark:text-gray-500">
                  <Link to="/login" className="text-teal-600 hover:underline">Sign in</Link> to connect with travel buddies
                </p>
              )}
            </div>

            {/* Community Stats */}
            <div className="bg-gradient-to-br from-teal-600 to-emerald-600 rounded-2xl p-6 text-white">
              <h3 className="font-bold mb-4">Community Stats</h3>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-2xl font-bold">5.2K</div>
                  <div className="text-sm text-teal-200">Members</div>
                </div>
                <div>
                  <div className="text-2xl font-bold">850</div>
                  <div className="text-sm text-teal-200">Stories</div>
                </div>
                <div>
                  <div className="text-2xl font-bold">150+</div>
                  <div className="text-sm text-teal-200">Destinations</div>
                </div>
                <div>
                  <div className="text-2xl font-bold">320</div>
                  <div className="text-sm text-teal-200">Buddy Matches</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
