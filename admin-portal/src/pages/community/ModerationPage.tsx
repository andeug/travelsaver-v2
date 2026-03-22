import { useState, useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  AlertCircle,
  Trash2,
  Ban,
  MessageCircle,
  CheckCircle,
  Star,
  Loader2,
  Shield,
  Search,
  AlertTriangle,
  Eye,
  Flag,
} from 'lucide-react'
import { downloadCSV } from '../../utils/csv'
import { communityApi, communicationsApi, supportApi } from '../../services/api'

interface WarningEntry {
  userId: string
  reason: string
  date: string
  postId: string
}

export default function ModerationPage() {
  const [filterStatus, setFilterStatus] = useState('all')
  const [selectedPost, setSelectedPost] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [warningText, setWarningText] = useState('')
  const [showWarningFor, setShowWarningFor] = useState<string | null>(null)
  const [warningsHistory, setWarningsHistory] = useState<WarningEntry[]>([])
  const [showWarningsPanel, setShowWarningsPanel] = useState(false)
  const [previewPost, setPreviewPost] = useState<any>(null)
  const [contactAuthorPost, setContactAuthorPost] = useState<any>(null)
  const [contactMessage, setContactMessage] = useState('')
  const [sendingContact, setSendingContact] = useState(false)
  const [showCreateTicket, setShowCreateTicket] = useState(false)
  const [ticketUserId, setTicketUserId] = useState('')
  const [ticketSubject, setTicketSubject] = useState('')
  const [ticketDesc, setTicketDesc] = useState('')
  const [creatingTicket, setCreatingTicket] = useState(false)
  const queryClient = useQueryClient()

  const { data, isLoading, error } = useQuery({
    queryKey: ['community-posts'],
    queryFn: () => communityApi.posts({ limit: 50 }),
  })

  const approveMutation = useMutation({
    mutationFn: (id: string) => communityApi.approvePost(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['community-posts'] })
    },
  })

  const featureMutation = useMutation({
    mutationFn: (id: string) => communityApi.featurePost(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['community-posts'] })
    },
  })

  const rejectMutation = useMutation({
    mutationFn: (id: string) => communityApi.rejectPost(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['community-posts'] })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => communityApi.deletePost(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['community-posts'] })
      if (selectedPost) setSelectedPost(null)
    },
  })

  const _rawPosts = data?.data
  const _postsRaw = Array.isArray(_rawPosts) ? _rawPosts : (_rawPosts?.items ?? _rawPosts?.data ?? [])
  // Normalize: backend returns is_approved/is_featured booleans, derive status string
  const posts = _postsRaw.map((p: any) => ({
    ...p,
    author_id: p.author_id || p.user_id,
    status: p.status || (
      p.is_featured ? 'featured' :
      p.is_approved === false ? (p.is_rejected ? 'rejected' : 'pending') :
      p.is_approved ? 'approved' : 'pending'
    ),
  }))

  // Search filter
  const searchedPosts = useMemo(() => {
    if (!searchTerm.trim()) return posts
    const term = searchTerm.toLowerCase()
    return posts.filter((p: any) =>
      (p.title?.toLowerCase().includes(term)) ||
      (p.content?.toLowerCase().includes(term)) ||
      (p.author_id?.toLowerCase().includes(term))
    )
  }, [posts, searchTerm])

  // Status filter
  const filteredPosts = searchedPosts.filter(
    (post: any) => filterStatus === 'all' || post.status === filterStatus
  )

  // Stats
  const totalPosts = posts.length
  const pendingCount = posts.filter((p: any) => p.status === 'pending').length
  const approvedCount = posts.filter((p: any) => p.status === 'approved' || p.status === 'published').length
  const rejectedCount = posts.filter((p: any) => p.status === 'rejected').length
  const featuredCount = posts.filter((p: any) => p.status === 'featured').length
  const flaggedCount = posts.filter((p: any) => p.is_flagged || p.report_count > 0).length

  // Content stats
  const flaggedRate = totalPosts > 0 ? ((flaggedCount / totalPosts) * 100).toFixed(1) : '0.0'
  const removedRate = totalPosts > 0 ? ((rejectedCount / totalPosts) * 100).toFixed(1) : '0.0'

  // Flagged content queue
  const flaggedPosts = useMemo(() => {
    return posts.filter((p: any) => p.is_flagged || (p.report_count ?? 0) > 0)
  }, [posts])

  const getStatusColor = (status: string | undefined) => {
    switch (status) {
      case 'pending':
        return 'badge-warning'
      case 'approved':
      case 'published':
        return 'badge-success'
      case 'rejected':
        return 'badge-danger'
      case 'featured':
        return 'badge-info'
      default:
        return 'badge-info'
    }
  }

  const handleWarnUser = async (postId: string, authorId: string) => {
    if (!warningText.trim()) return
    const newWarning: WarningEntry = {
      userId: authorId,
      reason: warningText,
      date: new Date().toISOString(),
      postId,
    }
    // Persist warning notification to backend
    try {
      await communicationsApi.adminSend({
        user_id: authorId,
        message: `Warning: ${warningText}`,
        type: 'warning',
      })
    } catch {
      // Non-fatal: still record locally
    }
    setWarningsHistory((prev) => [newWarning, ...prev])
    setWarningText('')
    setShowWarningFor(null)
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-96">
        <Loader2 className="animate-spin text-primary-700" size={48} />
      </div>
    )
  }

  if (error) {
    return (
      <div className="card text-center py-12">
        <p className="text-red-600 text-lg mb-2">Failed to load community posts</p>
        <p className="text-secondary-500 dark:text-gray-400 text-sm">
          {(error as Error).message}
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">
            Community Moderation
          </h1>
          <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
            Review and manage community posts and flagged content
          </p>
        </div>
        <button
          onClick={() => setShowWarningsPanel(!showWarningsPanel)}
          className="btn-secondary flex items-center gap-2"
        >
          <AlertTriangle size={18} />
          Warnings History
          {warningsHistory.length > 0 && (
            <span className="bg-red-500 text-white text-xs px-1.5 py-0.5 rounded-full">
              {warningsHistory.length}
            </span>
          )}
        </button>
      </div>

      {/* Content Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="card">
          <p className="text-secondary-500 dark:text-gray-400 text-sm mb-2">Total Posts</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">{totalPosts}</p>
        </div>
        <div className="card">
          <p className="text-secondary-500 dark:text-gray-400 text-sm mb-2">Pending Review</p>
          <p className="text-3xl font-bold text-yellow-600">{pendingCount}</p>
        </div>
        <div className="card">
          <p className="text-secondary-500 dark:text-gray-400 text-sm mb-2">Approved</p>
          <p className="text-3xl font-bold text-green-600">{approvedCount}</p>
        </div>
        <div className="card">
          <p className="text-secondary-500 dark:text-gray-400 text-sm mb-2">Flagged</p>
          <p className="text-3xl font-bold text-orange-600">{flaggedCount}</p>
          <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">{flaggedRate}% rate</p>
        </div>
        <div className="card">
          <p className="text-secondary-500 dark:text-gray-400 text-sm mb-2">Removed</p>
          <p className="text-3xl font-bold text-red-600">{rejectedCount}</p>
          <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">{removedRate}% rate</p>
        </div>
        <div className="card">
          <p className="text-secondary-500 dark:text-gray-400 text-sm mb-2">Featured</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">{featuredCount}</p>
        </div>
      </div>

      {/* Flagged Content Queue */}
      {flaggedPosts.length > 0 && (
        <div className="card border-l-4 border-orange-500">
          <div className="flex items-center gap-3 mb-4">
            <Flag size={20} className="text-orange-600" />
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white">
              Flagged Content Queue
            </h3>
            <span className="badge badge-warning text-xs">{flaggedPosts.length} items</span>
          </div>
          <div className="space-y-3">
            {flaggedPosts.slice(0, 5).map((post: any) => (
              <div
                key={`flag-${post.id}`}
                className="flex items-center justify-between p-3 bg-orange-50 dark:bg-orange-900/20 rounded-lg"
              >
                <div className="flex items-center gap-3 flex-1">
                  <AlertTriangle size={16} className="text-orange-600 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-secondary-900 dark:text-white text-sm truncate">
                      {post.title || 'Untitled Post'}
                    </p>
                    <p className="text-xs text-secondary-500 dark:text-gray-400">
                      Reports: {post.report_count ?? 1} | Author: {post.author_id}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2 flex-shrink-0">
                  <button
                    onClick={() => approveMutation.mutate(String(post.id))}
                    className="p-1.5 bg-green-100 dark:bg-green-900 rounded-lg hover:bg-green-200 dark:hover:bg-green-800 transition-all"
                    title="Approve"
                  >
                    <CheckCircle size={16} className="text-green-600" />
                  </button>
                  <button
                    onClick={() => deleteMutation.mutate(String(post.id))}
                    disabled={deleteMutation.isPending}
                    className="p-1.5 bg-red-100 dark:bg-red-900 rounded-lg hover:bg-red-200 dark:hover:bg-red-800 transition-all"
                    title="Remove"
                  >
                    <Trash2 size={16} className="text-red-600" />
                  </button>
                  <button
                    onClick={() => {
                      setShowWarningFor(String(post.id))
                      setWarningText('')
                    }}
                    className="p-1.5 bg-yellow-100 dark:bg-yellow-900 rounded-lg hover:bg-yellow-200 dark:hover:bg-yellow-800 transition-all"
                    title="Warn user"
                  >
                    <AlertTriangle size={16} className="text-yellow-600" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Warning Modal */}
      {showWarningFor && (
        <div className="card border-2 border-yellow-400 dark:border-yellow-600">
          <div className="flex items-center gap-3 mb-4">
            <AlertTriangle size={20} className="text-yellow-600" />
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white">
              Warn User
            </h3>
          </div>
          <div className="space-y-4">
            <textarea
              value={warningText}
              onChange={(e) => setWarningText(e.target.value)}
              placeholder="Enter warning message for the user..."
              className="input-field w-full"
              rows={3}
            />
            <div className="flex gap-3">
              <button
                onClick={() => {
                  const post = posts.find((p: any) => String(p.id) === showWarningFor)
                  if (post) {
                    handleWarnUser(showWarningFor, post.author_id)
                  }
                }}
                disabled={!warningText.trim()}
                className="btn-primary flex items-center gap-2"
              >
                <AlertTriangle size={16} />
                Send Warning
              </button>
              <button
                onClick={() => setShowWarningFor(null)}
                className="btn-ghost border border-gray-300 dark:border-secondary-600"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Warnings History Panel */}
      {showWarningsPanel && (
        <div className="card border-2 border-orange-300 dark:border-orange-600">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <Shield size={20} className="text-orange-600" />
              <h3 className="text-lg font-bold text-secondary-900 dark:text-white">
                User Warnings History
              </h3>
            </div>
            <button
              onClick={() => setShowWarningsPanel(false)}
              className="text-secondary-500 hover:text-secondary-700 dark:hover:text-gray-300"
            >
              Close
            </button>
          </div>
          {warningsHistory.length === 0 ? (
            <p className="text-secondary-500 dark:text-gray-400 text-center py-6">
              No warnings issued yet.
            </p>
          ) : (
            <div className="space-y-3">
              {warningsHistory.map((warning, idx) => (
                <div
                  key={idx}
                  className="p-3 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-semibold text-secondary-900 dark:text-white text-sm">
                        User: {warning.userId}
                      </p>
                      <p className="text-sm text-secondary-700 dark:text-gray-300 mt-1">
                        {warning.reason}
                      </p>
                    </div>
                    <span className="text-xs text-secondary-500 dark:text-gray-400 whitespace-nowrap ml-4">
                      {new Date(warning.date).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
                    Post: {warning.postId}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Search & Filters */}
      <div className="card">
        <div className="flex flex-col md:flex-row gap-4">
          <div className="relative flex-1">
            <Search size={18} className="absolute left-4 top-3 text-gray-400" />
            <input
              type="text"
              placeholder="Search posts by title, content, or author..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="input-field pl-12 w-full"
            />
          </div>
          <div className="flex gap-2 flex-wrap">
            {['all', 'pending', 'approved', 'published', 'rejected', 'featured'].map((status) => (
              <button
                key={status}
                onClick={() => setFilterStatus(status)}
                className={`px-4 py-2 rounded-lg font-medium text-sm transition-all whitespace-nowrap ${
                  filterStatus === status
                    ? 'bg-primary-700 text-white'
                    : 'bg-gray-100 dark:bg-secondary-700 text-secondary-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-secondary-600'
                }`}
              >
                {status === 'all' ? 'All Posts' : status.charAt(0).toUpperCase() + status.slice(1)}
                {status === 'pending' && pendingCount > 0 && (
                  <span className="ml-1.5 bg-red-500 text-white text-xs px-1.5 py-0.5 rounded-full">
                    {pendingCount}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Posts */}
      <div className="space-y-4">
        {filteredPosts.map((post: any) => (
          <div
            key={post.id}
            className={`card border-l-4 cursor-pointer transition-all hover:shadow-lg ${
              post.status === 'pending'
                ? 'border-yellow-500 bg-yellow-50 dark:bg-yellow-900/20'
                : post.status === 'rejected'
                  ? 'border-red-500 bg-red-50 dark:bg-red-900/20'
                  : post.status === 'featured'
                    ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
                    : 'border-green-500'
            }`}
            onClick={() => setSelectedPost(selectedPost === post.id ? null : post.id)}
          >
            <div className="flex items-start justify-between mb-3">
              <div className="flex items-start gap-3 flex-1">
                <AlertCircle
                  size={24}
                  className={
                    post.status === 'pending'
                      ? 'text-yellow-600'
                      : post.status === 'rejected'
                        ? 'text-red-600'
                        : post.status === 'featured'
                          ? 'text-blue-600'
                          : 'text-green-600'
                  }
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <h3 className="font-semibold text-secondary-900 dark:text-white">
                      {post.title || 'Untitled Post'}
                    </h3>
                    <span className={`badge text-xs ${getStatusColor(post.status)}`}>
                      {post.status ? post.status.charAt(0).toUpperCase() + post.status.slice(1) : 'Unknown'}
                    </span>
                    {(post.is_flagged || (post.report_count ?? 0) > 0) && (
                      <span className="badge badge-danger text-xs flex items-center gap-1">
                        <Flag size={10} />
                        Flagged ({post.report_count ?? 1})
                      </span>
                    )}
                  </div>
                  <p className="text-secondary-700 dark:text-gray-300 text-sm mb-2 line-clamp-2">
                    {post.content}
                  </p>
                  <div className="flex items-center gap-4 text-xs text-secondary-500 dark:text-gray-400">
                    <span>Author: {post.author_id}</span>
                    <span>Likes: {post.likes_count ?? 0}</span>
                    <span>Comments: {post.comments_count ?? 0}</span>
                    <span>
                      {post.created_at
                        ? new Date(post.created_at).toLocaleDateString()
                        : '-'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Expanded Details */}
            {selectedPost === post.id && (
              <div className="pt-4 border-t border-gray-200 dark:border-secondary-700 space-y-4">
                <div>
                  <p className="text-sm font-semibold text-secondary-900 dark:text-white mb-2">
                    Full Content
                  </p>
                  <div className="p-3 bg-white dark:bg-secondary-700 rounded-lg text-sm">
                    <p className="text-secondary-700 dark:text-gray-300">{post.content}</p>
                  </div>
                </div>

                {/* Content Review Actions */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                  {post.status === 'pending' && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        approveMutation.mutate(String(post.id))
                      }}
                      disabled={approveMutation.isPending}
                      className="btn-primary flex items-center justify-center gap-2 text-sm"
                    >
                      <CheckCircle size={16} />
                      {approveMutation.isPending ? 'Approving...' : 'Approve'}
                    </button>
                  )}
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      if (post.status === 'featured' || post.is_featured) {
                        // Unfeature: approve brings it back to normal
                        approveMutation.mutate(String(post.id))
                      } else {
                        featureMutation.mutate(String(post.id))
                      }
                    }}
                    disabled={featureMutation.isPending || approveMutation.isPending}
                    className={`flex items-center justify-center gap-2 text-sm ${
                      post.status === 'featured' || post.is_featured
                        ? 'btn-ghost border border-amber-400 text-amber-600'
                        : 'btn-secondary'
                    }`}
                  >
                    <Star size={16} className={post.status === 'featured' || post.is_featured ? 'fill-amber-400' : ''} />
                    {post.status === 'featured' || post.is_featured ? 'Unfeature' : 'Feature'}
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      setShowWarningFor(String(post.id))
                      setWarningText('')
                    }}
                    className="btn-ghost border border-yellow-300 dark:border-yellow-600 text-yellow-600 flex items-center justify-center gap-2 text-sm"
                  >
                    <AlertTriangle size={16} />
                    Warn User
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      setPreviewPost(post)
                    }}
                    className="btn-ghost border border-blue-300 dark:border-blue-600 text-blue-600 flex items-center justify-center gap-2 text-sm"
                  >
                    <Eye size={16} />
                    Preview
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      setContactAuthorPost(post)
                      setContactMessage('')
                    }}
                    className="btn-ghost border border-yellow-300 dark:border-yellow-600 text-yellow-600 flex items-center justify-center gap-2 text-sm"
                  >
                    <MessageCircle size={16} />
                    Contact Author
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      rejectMutation.mutate(String(post.id))
                    }}
                    disabled={rejectMutation.isPending}
                    className="btn-ghost border border-red-300 dark:border-red-600 text-red-600 flex items-center justify-center gap-2 text-sm"
                  >
                    <Ban size={16} />
                    {rejectMutation.isPending ? 'Rejecting...' : 'Reject Post'}
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      deleteMutation.mutate(String(post.id))
                    }}
                    disabled={deleteMutation.isPending}
                    className="btn-ghost border border-red-300 dark:border-red-600 text-red-600 flex items-center justify-center gap-2 text-sm"
                  >
                    <Trash2 size={16} />
                    {deleteMutation.isPending ? 'Deleting...' : 'Delete Post'}
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Empty State */}
      {filteredPosts.length === 0 && (
        <div className="card text-center py-12">
          <CheckCircle size={48} className="mx-auto text-green-600 mb-4" />
          <p className="text-secondary-600 dark:text-gray-400 text-lg mb-2">
            No posts found
          </p>
          <p className="text-secondary-500 dark:text-gray-500 text-sm">
            {filterStatus === 'pending'
              ? 'No posts pending review. Great job!'
              : searchTerm
                ? 'No posts match your search criteria.'
                : 'No posts match the current filter.'}
          </p>
        </div>
      )}

      {/* Preview Modal */}
      {previewPost && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setPreviewPost(null)}>
          <div className="bg-white dark:bg-secondary-800 rounded-2xl w-full max-w-2xl max-h-[80vh] overflow-y-auto p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-start mb-4">
              <div>
                <h2 className="text-xl font-bold dark:text-white">{previewPost.title || 'Untitled Post'}</h2>
                <p className="text-sm text-secondary-500 mt-1">By {previewPost.author_name || previewPost.author_id} &middot; {previewPost.created_at ? new Date(previewPost.created_at).toLocaleDateString() : ''}</p>
              </div>
              <button onClick={() => setPreviewPost(null)} className="text-secondary-400 hover:text-secondary-600 text-xl">&times;</button>
            </div>
            {previewPost.image_url && <img src={previewPost.image_url} alt="" className="w-full h-48 object-cover rounded-lg mb-4" />}
            <div className="prose dark:prose-invert max-w-none">
              <p className="text-secondary-700 dark:text-gray-300 whitespace-pre-wrap">{previewPost.content}</p>
            </div>
            <div className="flex gap-2 mt-4 pt-4 border-t border-gray-200 dark:border-secondary-700">
              <span className={`px-3 py-1 rounded-full text-xs font-semibold ${previewPost.status === 'featured' ? 'bg-amber-100 text-amber-700' : previewPost.status === 'approved' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>{previewPost.status}</span>
              <span className="text-sm text-secondary-500">Likes: {previewPost.like_count || 0}</span>
              <span className="text-sm text-secondary-500">Comments: {previewPost.comment_count || 0}</span>
            </div>
          </div>
        </div>
      )}

      {/* Contact Author Modal */}
      {contactAuthorPost && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setContactAuthorPost(null)}>
          <div className="bg-white dark:bg-secondary-800 rounded-2xl w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-bold dark:text-white mb-2">Contact Author</h2>
            <p className="text-sm text-secondary-500 mb-4">Send a message to the author of "{contactAuthorPost.title || 'this post'}"</p>
            <textarea
              className="input-field w-full min-h-[100px] mb-3"
              placeholder="Type your message to the author..."
              value={contactMessage}
              onChange={(e) => setContactMessage(e.target.value)}
            />
            <div className="flex gap-3">
              <button onClick={() => setContactAuthorPost(null)} className="btn-secondary flex-1">Cancel</button>
              <button
                disabled={!contactMessage.trim() || sendingContact}
                className="btn-primary flex-1 disabled:opacity-50"
                onClick={async () => {
                  setSendingContact(true)
                  try {
                    await communicationsApi.adminSend({
                      user_id: contactAuthorPost.author_id || contactAuthorPost.user_id,
                      message: contactMessage,
                      type: 'moderation',
                    })
                    setContactAuthorPost(null)
                    setContactMessage('')
                  } catch { /* ignore */ }
                  setSendingContact(false)
                }}
              >
                {sendingContact ? 'Sending...' : 'Send Message'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Support Ticket for Customer */}
      {showCreateTicket && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setShowCreateTicket(false)}>
          <div className="bg-white dark:bg-secondary-800 rounded-2xl w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-bold dark:text-white mb-4">Create Ticket for Customer</h2>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">Customer User ID or Email</label>
                <input className="input-field" value={ticketUserId} onChange={(e) => setTicketUserId(e.target.value)} placeholder="user@example.com or UUID" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">Subject</label>
                <input className="input-field" value={ticketSubject} onChange={(e) => setTicketSubject(e.target.value)} placeholder="Issue summary" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">Description</label>
                <textarea className="input-field min-h-[80px]" value={ticketDesc} onChange={(e) => setTicketDesc(e.target.value)} placeholder="Describe the customer's issue..." />
              </div>
              <div className="flex gap-3 pt-2">
                <button onClick={() => setShowCreateTicket(false)} className="btn-secondary flex-1">Cancel</button>
                <button
                  disabled={!ticketSubject.trim() || !ticketDesc.trim() || creatingTicket}
                  className="btn-primary flex-1 disabled:opacity-50"
                  onClick={async () => {
                    setCreatingTicket(true)
                    try {
                      await supportApi.createTicket({
                        subject: ticketSubject,
                        description: ticketDesc,
                        priority: 'medium',
                        category: 'general',
                      })
                      setShowCreateTicket(false)
                      setTicketUserId('')
                      setTicketSubject('')
                      setTicketDesc('')
                    } catch { /* ignore */ }
                    setCreatingTicket(false)
                  }}
                >
                  {creatingTicket ? 'Creating...' : 'Create Ticket'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
