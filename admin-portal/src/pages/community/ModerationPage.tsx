import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, Trash2, Ban, MessageCircle, CheckCircle, Star, Loader2 } from 'lucide-react'
import { communityApi } from '../../services/api'

export default function ModerationPage() {
  const [filterStatus, setFilterStatus] = useState('all')
  const [selectedPost, setSelectedPost] = useState<string | null>(null)
  const queryClient = useQueryClient()

  const { data, isLoading, error } = useQuery({
    queryKey: ['community-posts'],
    queryFn: () => communityApi.posts({ limit: 20 }),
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

  const posts = data?.data ?? []

  const filteredPosts = posts.filter(
    (post: any) => filterStatus === 'all' || post.status === filterStatus
  )

  const pendingCount = posts.filter((p: any) => p.status === 'pending').length
  const approvedCount = posts.filter((p: any) => p.status === 'approved' || p.status === 'published').length

  const getStatusColor = (status: string) => {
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
      <div>
        <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">
          Community Moderation
        </h1>
        <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
          Review and manage community posts
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Total Posts</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">{posts.length}</p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Pending Review</p>
          <p className="text-3xl font-bold text-red-600">{pendingCount}</p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Approved</p>
          <p className="text-3xl font-bold text-green-600">{approvedCount}</p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Featured</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">
            {posts.filter((p: any) => p.status === 'featured').length}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="card">
        <div className="flex gap-2">
          {['all', 'pending', 'approved', 'published', 'rejected'].map((status) => (
            <button
              key={status}
              onClick={() => setFilterStatus(status)}
              className={`px-4 py-2 rounded-lg font-medium text-sm transition-all ${
                filterStatus === status
                  ? 'bg-primary-700 text-white'
                  : 'bg-gray-100 dark:bg-secondary-700 text-secondary-700 dark:text-gray-300'
              }`}
            >
              {status === 'all' ? 'All Posts' : status.charAt(0).toUpperCase() + status.slice(1)}
            </button>
          ))}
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
                        : 'text-green-600'
                  }
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="font-semibold text-secondary-900 dark:text-white">
                      {post.title || 'Untitled Post'}
                    </h3>
                    <span className={`badge text-xs ${getStatusColor(post.status)}`}>
                      {post.status.charAt(0).toUpperCase() + post.status.slice(1)}
                    </span>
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

                <div className="flex gap-2">
                  {post.status === 'pending' && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        approveMutation.mutate(String(post.id))
                      }}
                      disabled={approveMutation.isPending}
                      className="flex-1 btn-primary flex items-center justify-center gap-2 text-sm"
                    >
                      <CheckCircle size={16} />
                      {approveMutation.isPending ? 'Approving...' : 'Approve Post'}
                    </button>
                  )}
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      featureMutation.mutate(String(post.id))
                    }}
                    disabled={featureMutation.isPending}
                    className="flex-1 btn-secondary flex items-center justify-center gap-2 text-sm"
                  >
                    <Star size={16} />
                    {featureMutation.isPending ? 'Featuring...' : 'Feature Post'}
                  </button>
                </div>

                <div className="flex gap-2">
                  <button className="flex-1 btn-ghost border border-yellow-300 dark:border-yellow-600 text-yellow-600 flex items-center justify-center gap-2 text-sm">
                    <MessageCircle size={16} />
                    Contact Author
                  </button>
                  <button className="flex-1 btn-ghost border border-red-300 dark:border-red-600 text-red-600 flex items-center justify-center gap-2 text-sm">
                    <Ban size={16} />
                    Reject Post
                  </button>
                  <button className="flex-1 btn-ghost border border-red-300 dark:border-red-600 text-red-600 flex items-center justify-center gap-2 text-sm">
                    <Trash2 size={16} />
                    Delete Post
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
              : 'No posts match the current filter.'}
          </p>
        </div>
      )}
    </div>
  )
}
