import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Upload, Trash2, Download, Search, Loader2 } from 'lucide-react'
import { cmsApi } from '../../services/api'

export default function MediaLibraryPage() {
  const [searchTerm, setSearchTerm] = useState('')
  const [filterType, setFilterType] = useState('all')

  const { data, isLoading, error } = useQuery({
    queryKey: ['cms-media'],
    queryFn: () => cmsApi.media(),
  })

  const mediaItems = data?.data ?? []

  const filteredMedia = mediaItems.filter((item: any) => {
    const matchesSearch = (item.name || item.filename || '')
      .toLowerCase()
      .includes(searchTerm.toLowerCase())
    const matchesType = filterType === 'all' || item.type === filterType
    return matchesSearch && matchesType
  })

  const getMediaIcon = (type: string) => {
    switch (type) {
      case 'image':
        return 'IMG'
      case 'video':
        return 'VID'
      case 'document':
        return 'DOC'
      default:
        return 'FILE'
    }
  }

  const totalSize = mediaItems.reduce((sum: number, item: any) => sum + (item.size || 0), 0)
  const formatSize = (bytes: number) => {
    if (bytes === 0) return '0 B'
    const k = 1024
    const sizes = ['B', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`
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
        <p className="text-red-600 text-lg mb-2">Failed to load media</p>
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
            Media Library
          </h1>
          <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
            Manage images, videos, and documents
          </p>
        </div>
        <button className="btn-primary flex items-center gap-2">
          <Upload size={18} />
          Upload Files
        </button>
      </div>

      {/* Search and Filters */}
      <div className="card">
        <div className="flex gap-4">
          <div className="flex-1 relative">
            <Search size={18} className="absolute left-3 top-3 text-gray-400" />
            <input
              type="text"
              placeholder="Search media..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="input-field pl-10 w-full"
            />
          </div>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="input-field"
          >
            <option value="all">All Types</option>
            <option value="image">Images</option>
            <option value="video">Videos</option>
            <option value="document">Documents</option>
          </select>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Total Files</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">
            {mediaItems.length}
          </p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Images</p>
          <p className="text-3xl font-bold text-primary-700">
            {mediaItems.filter((m: any) => m.type === 'image').length}
          </p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Videos</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">
            {mediaItems.filter((m: any) => m.type === 'video').length}
          </p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Total Size</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">
            {formatSize(totalSize)}
          </p>
        </div>
      </div>

      {/* Media Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredMedia.map((media: any) => (
          <div
            key={media.id}
            className="card overflow-hidden group hover:shadow-lg transition-all"
          >
            {/* Preview */}
            <div className="relative mb-4 overflow-hidden rounded-lg h-40 bg-gray-200 dark:bg-secondary-700">
              {media.type === 'image' && media.url ? (
                <img
                  src={media.url}
                  alt={media.name || media.filename}
                  className="w-full h-full object-cover group-hover:scale-110 transition-transform"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <span className="text-2xl font-bold text-secondary-500 dark:text-gray-400">
                    {getMediaIcon(media.type)}
                  </span>
                </div>
              )}
              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
                <div className="flex gap-2">
                  <button className="p-2 bg-white rounded-lg hover:bg-gray-100">
                    <Download size={18} className="text-primary-700" />
                  </button>
                  <button className="p-2 bg-white rounded-lg hover:bg-gray-100">
                    <Trash2 size={18} className="text-red-600" />
                  </button>
                </div>
              </div>
            </div>

            {/* Info */}
            <h3 className="font-semibold text-secondary-900 dark:text-white truncate">
              {media.name || media.filename || 'Untitled'}
            </h3>
            <div className="flex items-center justify-between text-sm text-secondary-600 dark:text-gray-400 mt-2">
              <span className="capitalize">{media.type || 'file'}</span>
              <span>{media.size ? formatSize(media.size) : '-'}</span>
            </div>
            <p className="text-xs text-secondary-500 dark:text-gray-500 mt-2">
              {media.created_at
                ? `Uploaded ${new Date(media.created_at).toLocaleDateString()}`
                : media.uploaded
                  ? `Uploaded ${media.uploaded}`
                  : ''}
            </p>
          </div>
        ))}
      </div>

      {/* Empty State */}
      {filteredMedia.length === 0 && (
        <div className="card text-center py-12">
          <p className="text-secondary-600 dark:text-gray-400 text-lg mb-4">
            No media found matching your criteria
          </p>
          <button className="btn-primary">Upload Files</button>
        </div>
      )}
    </div>
  )
}
