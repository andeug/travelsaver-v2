import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Search, Star, MapPin, Users, Loader2 } from 'lucide-react'
import { guidesApi } from '../../services/api'

export default function GuidesListPage() {
  const [searchTerm, setSearchTerm] = useState('')
  const navigate = useNavigate()

  const { data, isLoading, isError } = useQuery({
    queryKey: ['guides', searchTerm],
    queryFn: () =>
      guidesApi.list({ search: searchTerm || undefined, limit: 50 }),
  })

  const guides: any[] = data?.data?.items ?? data?.data ?? []

  const totalGuides = guides.length
  const avgRating =
    guides.length > 0
      ? (
          guides.reduce((sum: number, g: any) => sum + (g.rating || 0), 0) /
          guides.length
        ).toFixed(2)
      : '0.00'
  const availableCount = guides.filter((g: any) => g.is_available).length

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">
          Guides
        </h1>
        <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
          Manage travel guides and local experts on the platform
        </p>
      </div>

      {/* Search */}
      <div className="card">
        <div className="relative">
          <Search size={18} className="absolute left-4 top-3 text-gray-400" />
          <input
            type="text"
            placeholder="Search by name, specialty, or location..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="input-field pl-12 w-full"
          />
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Total Guides</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">
            {totalGuides}
          </p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Avg Rating</p>
          <p className="text-3xl font-bold text-primary-700">{avgRating} ⭐</p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Available</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">
            {availableCount}
          </p>
        </div>
      </div>

      {/* Loading State */}
      {isLoading && (
        <div className="flex items-center justify-center py-16">
          <Loader2 size={32} className="animate-spin text-primary-700" />
          <span className="ml-3 text-secondary-600 dark:text-gray-400">
            Loading guides...
          </span>
        </div>
      )}

      {/* Error State */}
      {isError && (
        <div className="card text-center py-8">
          <p className="text-red-600 dark:text-red-400 font-medium">
            Failed to load guides. Please try again later.
          </p>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !isError && guides.length === 0 && (
        <div className="card text-center py-8">
          <p className="text-secondary-600 dark:text-gray-400">
            No guides found.
          </p>
        </div>
      )}

      {/* Grid View */}
      {!isLoading && !isError && guides.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {guides.map((guide: any) => {
            const status = guide.is_available ? 'active' : 'inactive'
            const avatarUrl = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(guide.name)}`

            return (
              <div
                key={guide.id}
                onClick={() => navigate(`/guides/${guide.id}`)}
                className="card cursor-pointer hover:shadow-lg transition-all group"
              >
                {/* Header */}
                <div className="flex items-start justify-between mb-4">
                  <img
                    src={avatarUrl}
                    alt={guide.name}
                    className="w-16 h-16 rounded-full border-3 border-primary-700"
                  />
                  <span
                    className={`badge text-xs ${
                      status === 'active' ? 'badge-success' : 'badge-info'
                    }`}
                  >
                    {status.charAt(0).toUpperCase() + status.slice(1)}
                  </span>
                </div>

                {/* Info */}
                <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-1">
                  {guide.name}
                </h3>
                <p className="text-sm text-secondary-600 dark:text-gray-400 mb-3">
                  {guide.specialty}
                </p>

                {/* Location */}
                <div className="flex items-center gap-2 text-sm text-secondary-600 dark:text-gray-400 mb-4">
                  <MapPin size={16} />
                  {guide.location || 'Location not set'}
                </div>

                {/* Stats */}
                <div className="space-y-2 pt-4 border-t border-gray-200 dark:border-secondary-700">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1">
                      <Star size={16} className="text-yellow-500" />
                      <span className="font-semibold text-secondary-900 dark:text-white">
                        {guide.rating?.toFixed(1) ?? 'N/A'}
                      </span>
                      <span className="text-xs text-secondary-500 dark:text-gray-400">
                        ({guide.review_count ?? 0} reviews)
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <Users size={16} className="text-primary-700" />
                      <span className="text-secondary-700 dark:text-gray-300">
                        {guide.experience_years ?? 0} yrs experience
                      </span>
                    </div>
                    {guide.hourly_rate != null && (
                      <span className="font-semibold text-primary-700">
                        {guide.currency ?? '$'}
                        {guide.hourly_rate}/hr
                      </span>
                    )}
                  </div>
                  {guide.languages && guide.languages.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {guide.languages.slice(0, 3).map((lang: string) => (
                        <span
                          key={lang}
                          className="text-xs bg-primary-100 dark:bg-primary-900 text-primary-700 dark:text-primary-300 px-2 py-0.5 rounded-full"
                        >
                          {lang}
                        </span>
                      ))}
                      {guide.languages.length > 3 && (
                        <span className="text-xs text-secondary-500 dark:text-gray-400">
                          +{guide.languages.length - 3} more
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
