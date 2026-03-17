import { useState, useRef, useCallback } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Upload,
  Trash2,
  Search,
  Loader2,
  X,
  Copy,
  Check,
  Image,
  FileText,
  Film,
  File,
  ChevronLeft,
  ChevronRight,
  Info,
  Calendar,
  HardDrive,
  Link2,
  Maximize,
} from 'lucide-react'
import { cmsApi } from '../../services/api'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface MediaItem {
  id: string
  name?: string
  filename?: string
  url?: string
  type?: string
  size?: number
  width?: number
  height?: number
  created_at?: string
  uploaded?: string
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const ITEMS_PER_PAGE = 12

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const formatSize = (bytes: number) => {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`
}

const formatDate = (dateStr?: string) => {
  if (!dateStr) return '-'
  return new Date(dateStr).toLocaleDateString([], {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

const getDisplayName = (item: MediaItem) => item.name || item.filename || 'Untitled'

const getMediaTypeIcon = (type?: string) => {
  switch (type) {
    case 'image':
      return Image
    case 'video':
      return Film
    case 'document':
      return FileText
    default:
      return File
  }
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function MediaLibraryPage() {
  const queryClient = useQueryClient()

  // State
  const [searchTerm, setSearchTerm] = useState('')
  const [filterType, setFilterType] = useState('all')
  const [currentPage, setCurrentPage] = useState(1)
  const [selectedItem, setSelectedItem] = useState<MediaItem | null>(null)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(null)
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [isUploading, setIsUploading] = useState(false)

  const fileInputRef = useRef<HTMLInputElement>(null)

  // Data
  const { data, isLoading, error } = useQuery({
    queryKey: ['cms-media'],
    queryFn: () => cmsApi.media(),
  })

  const _rawMedia = data?.data
  const mediaItems: MediaItem[] = (Array.isArray(_rawMedia) ? _rawMedia : (_rawMedia?.items ?? _rawMedia?.data ?? [])) as MediaItem[]

  const filteredMedia = mediaItems.filter((item) => {
    const matchesSearch = getDisplayName(item)
      .toLowerCase()
      .includes(searchTerm.toLowerCase())
    const matchesType =
      filterType === 'all' || item.type === filterType
    return matchesSearch && matchesType
  })

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredMedia.length / ITEMS_PER_PAGE))
  const paginatedMedia = filteredMedia.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE
  )

  // Stats
  const totalSize = mediaItems.reduce((sum, item) => sum + (item.size || 0), 0)
  const imageCount = mediaItems.filter((m) => m.type === 'image').length
  const documentCount = mediaItems.filter((m) => m.type === 'document').length

  // Mutations
  const uploadMediaMutation = useMutation({
    mutationFn: (formData: FormData) => cmsApi.uploadMedia(formData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cms-media'] })
      setIsUploading(false)
    },
    onError: () => {
      setIsUploading(false)
    },
  })

  const deleteMediaMutation = useMutation({
    mutationFn: (id: string) => cmsApi.deleteMedia(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cms-media'] })
      setShowDeleteConfirm(null)
      if (selectedItem?.id === showDeleteConfirm) {
        setSelectedItem(null)
      }
    },
  })

  // Handlers
  const handleFileUpload = useCallback(
    (files: FileList | null) => {
      if (!files || files.length === 0) return
      setIsUploading(true)
      const formData = new FormData()
      Array.from(files).forEach((file) => {
        formData.append('files', file)
      })
      uploadMediaMutation.mutate(formData)
    },
    [uploadMediaMutation]
  )

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
  }, [])

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      setIsDragging(false)
      handleFileUpload(e.dataTransfer.files)
    },
    [handleFileUpload]
  )

  const handleCopyUrl = useCallback((url: string) => {
    navigator.clipboard.writeText(url).then(() => {
      setCopiedUrl(url)
      setTimeout(() => setCopiedUrl(null), 2000)
    })
  }, [])

  // Reset to page 1 when filters change
  const handleSearch = useCallback((term: string) => {
    setSearchTerm(term)
    setCurrentPage(1)
  }, [])

  const handleFilterType = useCallback((type: string) => {
    setFilterType(type)
    setCurrentPage(1)
  }, [])

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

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
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading}
          className="btn-primary flex items-center gap-2"
        >
          {isUploading ? (
            <Loader2 size={18} className="animate-spin" />
          ) : (
            <Upload size={18} />
          )}
          Upload Files
        </button>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,video/*,application/pdf,.doc,.docx"
          className="hidden"
          onChange={(e) => handleFileUpload(e.target.files)}
        />
      </div>

      {/* Drag & Drop Upload Zone */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`border-2 border-dashed rounded-xl p-8 text-center transition-all ${
          isDragging
            ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20'
            : 'border-gray-300 dark:border-secondary-600 hover:border-primary-400 dark:hover:border-primary-600'
        }`}
      >
        <Upload
          size={32}
          className={`mx-auto mb-3 ${
            isDragging ? 'text-primary-600' : 'text-secondary-400 dark:text-gray-500'
          }`}
        />
        <p className={`text-sm font-medium ${isDragging ? 'text-primary-600' : 'text-secondary-600 dark:text-gray-400'}`}>
          {isDragging
            ? 'Drop files here to upload'
            : 'Drag and drop files here, or click "Upload Files" above'}
        </p>
        <p className="text-xs text-secondary-400 dark:text-gray-500 mt-1">
          Supports images, videos, and documents
        </p>
        {isUploading && (
          <div className="flex items-center justify-center gap-2 mt-3">
            <Loader2 size={16} className="animate-spin text-primary-600" />
            <span className="text-sm text-primary-600 font-medium">Uploading...</span>
          </div>
        )}
      </div>

      {/* Search and Filters */}
      <div className="card">
        <div className="flex gap-4">
          <div className="flex-1 relative">
            <Search size={18} className="absolute left-3 top-3 text-gray-400" />
            <input
              type="text"
              placeholder="Search by filename..."
              value={searchTerm}
              onChange={(e) => handleSearch(e.target.value)}
              className="input-field pl-10 w-full"
            />
          </div>
          <div className="flex items-center gap-2">
            {[
              { value: 'all', label: 'All' },
              { value: 'image', label: 'Images' },
              { value: 'document', label: 'Documents' },
            ].map((opt) => (
              <button
                key={opt.value}
                onClick={() => handleFilterType(opt.value)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  filterType === opt.value
                    ? 'bg-primary-700 text-white'
                    : 'bg-gray-100 dark:bg-secondary-700 text-secondary-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-secondary-600'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="card">
          <p className="text-secondary-500 dark:text-gray-400 text-sm mb-2">Total Files</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">
            {mediaItems.length}
          </p>
        </div>
        <div className="card">
          <p className="text-secondary-500 dark:text-gray-400 text-sm mb-2">Images</p>
          <p className="text-3xl font-bold text-primary-700">{imageCount}</p>
        </div>
        <div className="card">
          <p className="text-secondary-500 dark:text-gray-400 text-sm mb-2">Documents</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">
            {documentCount}
          </p>
        </div>
        <div className="card">
          <p className="text-secondary-500 dark:text-gray-400 text-sm mb-2">Total Size</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">
            {formatSize(totalSize)}
          </p>
        </div>
      </div>

      {/* Content: Grid + Detail Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Media Grid */}
        <div className={`${selectedItem ? 'lg:col-span-8' : 'lg:col-span-12'}`}>
          {filteredMedia.length === 0 ? (
            <div className="card text-center py-12">
              <File size={48} className="mx-auto mb-4 text-secondary-300 dark:text-secondary-600" />
              <p className="text-secondary-600 dark:text-gray-400 text-lg mb-4">
                {searchTerm || filterType !== 'all'
                  ? 'No media found matching your criteria'
                  : 'No media uploaded yet'}
              </p>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="btn-primary inline-flex items-center gap-2"
              >
                <Upload size={16} />
                Upload Files
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {paginatedMedia.map((media) => {
                  const isSelected = selectedItem?.id === media.id
                  const IconComponent = getMediaTypeIcon(media.type)
                  return (
                    <div
                      key={media.id}
                      onClick={() => setSelectedItem(isSelected ? null : media)}
                      className={`card overflow-hidden group cursor-pointer transition-all p-0 ${
                        isSelected
                          ? 'ring-2 ring-primary-500 shadow-lg'
                          : 'hover:shadow-lg'
                      }`}
                    >
                      {/* Thumbnail */}
                      <div className="relative h-36 bg-gray-100 dark:bg-secondary-700 overflow-hidden">
                        {media.type === 'image' && media.url ? (
                          <img
                            src={media.url}
                            alt={getDisplayName(media)}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center">
                            <IconComponent size={32} className="text-secondary-400 dark:text-gray-500 mb-1" />
                            <span className="text-xs font-medium text-secondary-500 dark:text-gray-400 uppercase">
                              {media.type || 'file'}
                            </span>
                          </div>
                        )}
                        {/* Overlay actions */}
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
                          <div className="flex gap-2">
                            {media.url && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleCopyUrl(media.url!)
                                }}
                                className="p-2 bg-white rounded-lg hover:bg-gray-100 shadow-sm"
                                title="Copy URL"
                              >
                                {copiedUrl === media.url ? (
                                  <Check size={16} className="text-green-600" />
                                ) : (
                                  <Copy size={16} className="text-primary-700" />
                                )}
                              </button>
                            )}
                            <button
                              onClick={(e) => {
                                e.stopPropagation()
                                setShowDeleteConfirm(media.id)
                              }}
                              className="p-2 bg-white rounded-lg hover:bg-gray-100 shadow-sm"
                              title="Delete"
                            >
                              <Trash2 size={16} className="text-red-600" />
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Info */}
                      <div className="p-3">
                        <p className="font-medium text-sm text-secondary-900 dark:text-white truncate">
                          {getDisplayName(media)}
                        </p>
                        <div className="flex items-center justify-between text-xs text-secondary-500 dark:text-gray-400 mt-1">
                          <span className="capitalize">{media.type || 'file'}</span>
                          <span>{media.size ? formatSize(media.size) : '-'}</span>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between mt-6">
                  <p className="text-sm text-secondary-500 dark:text-gray-400">
                    Showing {(currentPage - 1) * ITEMS_PER_PAGE + 1}-
                    {Math.min(currentPage * ITEMS_PER_PAGE, filteredMedia.length)} of{' '}
                    {filteredMedia.length}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      className="p-2 rounded-lg border border-gray-300 dark:border-secondary-600 hover:bg-gray-50 dark:hover:bg-secondary-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      <ChevronLeft size={16} className="text-secondary-600 dark:text-gray-400" />
                    </button>
                    {Array.from({ length: totalPages }, (_, i) => i + 1)
                      .filter(
                        (p) =>
                          p === 1 ||
                          p === totalPages ||
                          Math.abs(p - currentPage) <= 1
                      )
                      .map((p, idx, arr) => {
                        const showEllipsis = idx > 0 && p - arr[idx - 1] > 1
                        return (
                          <span key={p} className="flex items-center">
                            {showEllipsis && (
                              <span className="px-2 text-secondary-400">...</span>
                            )}
                            <button
                              onClick={() => setCurrentPage(p)}
                              className={`w-8 h-8 rounded-lg text-sm font-medium transition-colors ${
                                currentPage === p
                                  ? 'bg-primary-700 text-white'
                                  : 'hover:bg-gray-100 dark:hover:bg-secondary-700 text-secondary-600 dark:text-gray-400'
                              }`}
                            >
                              {p}
                            </button>
                          </span>
                        )
                      })}
                    <button
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages}
                      className="p-2 rounded-lg border border-gray-300 dark:border-secondary-600 hover:bg-gray-50 dark:hover:bg-secondary-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      <ChevronRight size={16} className="text-secondary-600 dark:text-gray-400" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Detail Panel */}
        {selectedItem && (
          <div className="lg:col-span-4 card p-0 overflow-hidden">
            {/* Preview */}
            <div className="relative h-48 bg-gray-100 dark:bg-secondary-700">
              {selectedItem.type === 'image' && selectedItem.url ? (
                <img
                  src={selectedItem.url}
                  alt={getDisplayName(selectedItem)}
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center">
                  {(() => {
                    const IconComp = getMediaTypeIcon(selectedItem.type)
                    return <IconComp size={48} className="text-secondary-400 dark:text-gray-500 mb-2" />
                  })()}
                  <span className="text-sm font-medium text-secondary-500 dark:text-gray-400 uppercase">
                    {selectedItem.type || 'file'}
                  </span>
                </div>
              )}
              <button
                onClick={() => setSelectedItem(null)}
                className="absolute top-2 right-2 p-1.5 bg-white/80 dark:bg-secondary-800/80 rounded-lg hover:bg-white dark:hover:bg-secondary-700 transition-colors"
              >
                <X size={14} className="text-secondary-600 dark:text-gray-400" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <h3 className="font-semibold text-secondary-900 dark:text-white">
                  {getDisplayName(selectedItem)}
                </h3>
              </div>

              {/* File info */}
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <Info size={14} className="text-secondary-400 flex-shrink-0" />
                  <div>
                    <p className="text-xs text-secondary-400 dark:text-gray-500">Type</p>
                    <p className="text-sm text-secondary-700 dark:text-gray-300 capitalize">
                      {selectedItem.type || 'Unknown'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <HardDrive size={14} className="text-secondary-400 flex-shrink-0" />
                  <div>
                    <p className="text-xs text-secondary-400 dark:text-gray-500">Size</p>
                    <p className="text-sm text-secondary-700 dark:text-gray-300">
                      {selectedItem.size ? formatSize(selectedItem.size) : 'Unknown'}
                    </p>
                  </div>
                </div>

                {(selectedItem.width || selectedItem.height) && (
                  <div className="flex items-center gap-3">
                    <Maximize size={14} className="text-secondary-400 flex-shrink-0" />
                    <div>
                      <p className="text-xs text-secondary-400 dark:text-gray-500">Dimensions</p>
                      <p className="text-sm text-secondary-700 dark:text-gray-300">
                        {selectedItem.width} x {selectedItem.height}px
                      </p>
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-3">
                  <Calendar size={14} className="text-secondary-400 flex-shrink-0" />
                  <div>
                    <p className="text-xs text-secondary-400 dark:text-gray-500">Upload Date</p>
                    <p className="text-sm text-secondary-700 dark:text-gray-300">
                      {formatDate(selectedItem.created_at) !== '-'
                        ? formatDate(selectedItem.created_at)
                        : selectedItem.uploaded || '-'}
                    </p>
                  </div>
                </div>

                {selectedItem.url && (
                  <div className="flex items-start gap-3">
                    <Link2 size={14} className="text-secondary-400 flex-shrink-0 mt-0.5" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-secondary-400 dark:text-gray-500">URL</p>
                      <p className="text-sm text-secondary-700 dark:text-gray-300 font-mono truncate">
                        {selectedItem.url}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="pt-2 border-t border-gray-200 dark:border-secondary-700 space-y-2">
                {selectedItem.url && (
                  <button
                    onClick={() => handleCopyUrl(selectedItem.url!)}
                    className="w-full text-sm font-medium py-2 px-3 rounded-lg border border-gray-300 dark:border-secondary-600 text-secondary-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-secondary-700 transition-colors flex items-center justify-center gap-2"
                  >
                    {copiedUrl === selectedItem.url ? (
                      <>
                        <Check size={14} className="text-green-600" />
                        Copied!
                      </>
                    ) : (
                      <>
                        <Copy size={14} />
                        Copy URL
                      </>
                    )}
                  </button>
                )}
                <button
                  onClick={() => setShowDeleteConfirm(selectedItem.id)}
                  className="w-full text-sm font-medium py-2 px-3 rounded-lg border border-red-300 dark:border-red-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors flex items-center justify-center gap-2"
                >
                  <Trash2 size={14} />
                  Delete File
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-secondary-800 rounded-xl shadow-xl p-6 max-w-md mx-4">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center">
                <Trash2 size={20} className="text-red-600" />
              </div>
              <div>
                <h3 className="font-semibold text-secondary-900 dark:text-white">Delete File</h3>
                <p className="text-sm text-secondary-500 dark:text-gray-400">
                  This action cannot be undone.
                </p>
              </div>
            </div>
            <p className="text-sm text-secondary-600 dark:text-gray-400 mb-6">
              Are you sure you want to permanently delete this file? Any references to this file in
              your content will be broken.
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                onClick={() => setShowDeleteConfirm(null)}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-gray-300 dark:border-secondary-600 text-secondary-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-secondary-700 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (showDeleteConfirm) deleteMediaMutation.mutate(showDeleteConfirm)
                }}
                disabled={deleteMediaMutation.isPending}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-red-600 hover:bg-red-700 text-white transition-colors flex items-center gap-2"
              >
                {deleteMediaMutation.isPending ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Trash2 size={14} />
                )}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
