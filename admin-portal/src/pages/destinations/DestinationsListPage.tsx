import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Search, MapPin, Star, Users, Loader2 } from 'lucide-react'
import { destinationsApi } from '../../services/api'

export default function DestinationsListPage() {
  const [searchTerm, setSearchTerm] = useState('')
  const navigate = useNavigate()

  const { data, isLoading, isError } = useQuery({
    queryKey: ['destinations', searchTerm],
    queryFn: () =>
      destinationsApi.list({ search: searchTerm || undefined, limit: 50 }),
  })

  const destinations: any[] = data?.data?.items ?? data?.data ?? []

  const totalDestinations = destinations.length
  const avgRating =
    destinations.length > 0
      ? (
          destinations.reduce((sum: number, d: any) => sum + (d.rating || 0), 0) /
          destinations.length
        ).toFixed(2)
      : '0.00'
  const featuredCount = destinations.filter((d: any) => d.is_featured).length

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">
            Destinations
          </h1>
          <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
            Manage all travel destinations
          </p>
        </div>
        <button className="btn-primary">Add Destination</button>
      </div>

      {/* Search */}
      <div className="card">
        <div className="relative">
          <Search size={18} className="absolute left-4 top-3 text-gray-400" />
          <input
            type="text"
            placeholder="Search destinations..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="input-field pl-12 w-full"
          />
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Total Destinations</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">
            {totalDestinations}
          </p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Avg Rating</p>
          <p className="text-3xl font-bold text-primary-700">{avgRating} ⭐</p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Featured</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">
            {featuredCount}
          </p>
        </div>
      </div>

      {/* Loading State */}
      {isLoading && (
        <div className="flex items-center justify-center py-16">
          <Loader2 size={32} className="animate-spin text-primary-700" />
          <span className="ml-3 text-secondary-600 dark:text-gray-400">
            Loading destinations...
          </span>
        </div>
      )}

      {/* Error State */}
      {isError && (
        <div className="card text-center py-8">
          <p className="text-red-600 dark:text-red-400 font-medium">
            Failed to load destinations. Please try again later.
          </p>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !isError && destinations.length === 0 && (
        <div className="card text-center py-8">
          <p className="text-secondary-600 dark:text-gray-400">
            No destinations found.
          </p>
        </div>
      )}

      {/* Grid View */}
      {!isLoading && !isError && destinations.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {destinations.map((dest: any) => {
            const imageUrl =
              dest.images?.[0] ||
              'https://images.unsplash.com/photo-1488646953014-85cb44e25828?w=400&h=300&fit=crop'

            return (
              <div
                key={dest.id}
                onClick={() => navigate(`/destinations/${dest.id}`)}
                className="card cursor-pointer hover:shadow-lg transition-all group overflow-hidden"
              >
                {/* Image */}
                <div className="relative mb-4 overflow-hidden rounded-lg h-40 bg-gray-200 dark:bg-secondary-700">
                  <img
                    src={imageUrl}
                    alt={dest.name}
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-black/20 group-hover:bg-black/30 transition-colors"></div>
                  {dest.is_featured && (
                    <span className="absolute top-2 right-2 bg-yellow-500 text-white text-xs font-bold px-2 py-1 rounded">
                      Featured
                    </span>
                  )}
                </div>

                {/* Info */}
                <h3 className="text-lg font-bold text-secondary-900 dark:text-white">
                  {dest.name}
                </h3>
                <div className="flex items-center gap-1 text-secondary-600 dark:text-gray-400 text-sm mb-4">
                  <MapPin size={16} />
                  {dest.country}
                </div>

                {/* Stats */}
                <div className="space-y-2 pt-4 border-t border-gray-200 dark:border-secondary-700">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1">
                      <Star
                        size={16}
                        className="text-yellow-500"
                        fill="currentColor"
                      />
                      <span className="font-semibold text-secondary-900 dark:text-white">
                        {dest.rating?.toFixed(1) ?? 'N/A'}
                      </span>
                      <span className="text-xs text-secondary-500 dark:text-gray-400">
                        ({dest.review_count ?? 0})
                      </span>
                    </div>
                    {dest.price_per_night != null && (
                      <span className="text-sm font-semibold text-primary-700">
                        {dest.currency ?? '$'}
                        {dest.price_per_night}/night
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                        dest.is_active
                          ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300'
                          : 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300'
                      }`}
                    >
                      {dest.is_active ? 'Active' : 'Inactive'}
                    </span>
                    {dest.category && (
                      <span className="text-xs text-secondary-500 dark:text-gray-400">
                        {dest.category}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
