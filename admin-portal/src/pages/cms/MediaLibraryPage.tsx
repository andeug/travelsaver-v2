import React, { useState } from 'react'
import { Upload, Trash2, Download, Search } from 'lucide-react'

const mockMedia = [
  {
    id: 1,
    name: 'Paris Hero Banner',
    type: 'image',
    size: '2.4 MB',
    url: 'https://images.unsplash.com/photo-1502632928485-3c6ce0f3e149?w=200',
    uploaded: '2024-03-10',
  },
  {
    id: 2,
    name: 'Tokyo Guide Video',
    type: 'video',
    size: '45.2 MB',
    url: 'video-thumbnail.jpg',
    uploaded: '2024-03-08',
  },
  {
    id: 3,
    name: 'Barcelona Collection',
    type: 'image',
    size: '1.8 MB',
    url: 'https://images.unsplash.com/photo-1583422409516-2895a77efded?w=200',
    uploaded: '2024-03-05',
  },
  {
    id: 4,
    name: 'Travel Guide PDF',
    type: 'document',
    size: '3.1 MB',
    url: 'guide.pdf',
    uploaded: '2024-03-01',
  },
  {
    id: 5,
    name: 'New York Skyline',
    type: 'image',
    size: '1.5 MB',
    url: 'https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?w=200',
    uploaded: '2024-02-28',
  },
  {
    id: 6,
    name: 'Dubai Desert Tour',
    type: 'video',
    size: '52.8 MB',
    url: 'video-thumbnail.jpg',
    uploaded: '2024-02-25',
  },
]

export default function MediaLibraryPage() {
  const [searchTerm, setSearchTerm] = useState('')
  const [filterType, setFilterType] = useState('all')

  const filteredMedia = mockMedia.filter((item) => {
    const matchesSearch = item.name.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesType = filterType === 'all' || item.type === filterType
    return matchesSearch && matchesType
  })

  const getMediaIcon = (type: string) => {
    switch (type) {
      case 'image':
        return '🖼️'
      case 'video':
        return '🎬'
      case 'document':
        return '📄'
      default:
        return '📁'
    }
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
            {mockMedia.length}
          </p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Storage Used</p>
          <p className="text-3xl font-bold text-primary-700">110.8 MB</p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Storage Limit</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">500 MB</p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Usage</p>
          <div className="w-full bg-gray-200 dark:bg-secondary-700 rounded-full h-2 mt-2">
            <div className="bg-primary-700 h-2 rounded-full" style={{ width: '22.16%' }}></div>
          </div>
          <p className="text-sm text-secondary-600 dark:text-gray-400 mt-2">22.16%</p>
        </div>
      </div>

      {/* Media Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredMedia.map((media) => (
          <div
            key={media.id}
            className="card overflow-hidden group hover:shadow-lg transition-all"
          >
            {/* Preview */}
            <div className="relative mb-4 overflow-hidden rounded-lg h-40 bg-gray-200 dark:bg-secondary-700">
              {media.type === 'image' ? (
                <img
                  src={media.url}
                  alt={media.name}
                  className="w-full h-full object-cover group-hover:scale-110 transition-transform"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-6xl">
                  {getMediaIcon(media.type)}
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
              {media.name}
            </h3>
            <div className="flex items-center justify-between text-sm text-secondary-600 dark:text-gray-400 mt-2">
              <span className="capitalize">{media.type}</span>
              <span>{media.size}</span>
            </div>
            <p className="text-xs text-secondary-500 dark:text-gray-500 mt-2">
              Uploaded {media.uploaded}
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
