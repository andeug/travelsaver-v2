import React, { useState } from 'react'
import { motion } from 'framer-motion'
import { Star, MapPin, Globe, Award, Search, Filter, Loader2 } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { guidesApi } from '../services/api'

export function GuidesPage() {
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedLocation, setSelectedLocation] = useState('')

  const { data, isLoading, isError } = useQuery({
    queryKey: ['guides', searchQuery, selectedLocation],
    queryFn: () =>
      guidesApi.list({
        search: searchQuery || undefined,
        location: selectedLocation || undefined,
        limit: 50,
      }),
  })

  const guides = data?.data ?? []

  const locations = Array.from(
    new Set(
      guides
        .map((g: any) => g.location)
        .filter(Boolean)
    )
  ) as string[]

  const filtered = guides.filter((guide: any) => {
    const matchesSearch =
      !searchQuery ||
      guide.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      guide.specialty?.toLowerCase().includes(searchQuery.toLowerCase())
    const matchesLocation =
      !selectedLocation || (guide.location && guide.location.includes(selectedLocation))
    return matchesSearch && matchesLocation
  })

  return (
    <div className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="mb-12"
        >
          <h1 className="text-4xl font-bold mb-2">Travel Guides</h1>
          <p className="text-xl text-gray-600">Connect with local experts for authentic travel experiences</p>
        </motion.div>

        {/* Filters */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="card p-6 mb-8"
        >
          <div className="grid md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-semibold mb-2">Search</label>
              <div className="relative">
                <Search className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search guides..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="input-field pl-10"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-semibold mb-2">Location</label>
              <select
                value={selectedLocation}
                onChange={(e) => setSelectedLocation(e.target.value)}
                className="input-field"
              >
                <option value="">All Locations</option>
                {locations.map((location) => (
                  <option key={location} value={location}>{location}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold mb-2">Sort By</label>
              <select className="input-field">
                <option>Recommended</option>
                <option>Rating: High to Low</option>
                <option>Most Reviews</option>
                <option>Price: Low to High</option>
              </select>
            </div>
          </div>
        </motion.div>

        {/* Loading State */}
        {isLoading && (
          <div className="flex flex-col items-center justify-center py-20">
            <Loader2 className="w-12 h-12 text-teal-600 animate-spin mb-4" />
            <p className="text-gray-600 text-lg">Loading guides...</p>
          </div>
        )}

        {/* Error State */}
        {isError && (
          <div className="text-center py-12">
            <Award className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <h3 className="text-2xl font-semibold text-gray-800 mb-2">Failed to load guides</h3>
            <p className="text-gray-600">Please try again later</p>
          </div>
        )}

        {/* Guides Grid */}
        {!isLoading && !isError && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3 }}
            className="grid md:grid-cols-2 lg:grid-cols-3 gap-8"
          >
            {filtered.map((guide: any, index: number) => (
              <motion.div
                key={guide.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: index * 0.05 }}
                className="card card-hover overflow-hidden flex flex-col group"
              >
                {/* Header Image */}
                <div className="relative h-48 overflow-hidden bg-gray-300">
                  <img
                    src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${guide.name}`}
                    alt={guide.name}
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
                  <div className="absolute bottom-0 left-0 right-0 text-white p-4">
                    <h3 className="text-xl font-bold">{guide.name}</h3>
                    <p className="text-sm text-gray-200 flex items-center gap-1">
                      <MapPin className="w-4 h-4" />
                      {guide.location || 'Location not set'}
                    </p>
                  </div>
                </div>

                {/* Content */}
                <div className="p-6 flex flex-col flex-grow">
                  <p className="text-sm text-gray-600 mb-3">{guide.bio || 'Experienced local guide'}</p>

                  {/* Specialization */}
                  <div className="mb-4">
                    <p className="text-xs font-semibold text-gray-500 mb-2">SPECIALIZATION</p>
                    <p className="text-sm font-semibold text-teal-600">{guide.specialty || 'General'}</p>
                  </div>

                  {/* Languages */}
                  <div className="mb-4">
                    <p className="text-xs font-semibold text-gray-500 mb-2">LANGUAGES</p>
                    <div className="flex gap-1 flex-wrap">
                      {(guide.languages ?? []).map((lang: string) => (
                        <span key={lang} className="badge-primary text-xs">
                          {lang}
                        </span>
                      ))}
                      {(guide.languages ?? []).length === 0 && (
                        <span className="text-xs text-gray-400">Not specified</span>
                      )}
                    </div>
                  </div>

                  {/* Rating */}
                  <div className="flex items-center gap-2 mb-4">
                    <div className="flex items-center gap-1">
                      {Array(5).fill(0).map((_, i) => (
                        <Star
                          key={i}
                          className={`w-4 h-4 ${i < Math.floor(guide.rating || 0) ? 'text-amber-400 fill-current' : 'text-gray-300'}`}
                        />
                      ))}
                    </div>
                    <span className="font-semibold">{guide.rating ?? 'N/A'}</span>
                    <span className="text-xs text-gray-500">({guide.review_count ?? 0} reviews)</span>
                  </div>

                  {/* Price and Button */}
                  <div className="border-t pt-4 mt-auto">
                    <div className="flex justify-between items-center">
                      <div>
                        <p className="text-xs text-gray-600">From</p>
                        <p className="text-2xl font-bold text-teal-600">
                          KES {guide.hourly_rate?.toLocaleString() ?? '0'}
                        </p>
                        <p className="text-xs text-gray-600">/hour</p>
                      </div>
                      <button className="btn-primary text-sm py-2 px-4">
                        Book Guide
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </motion.div>
        )}

        {!isLoading && !isError && filtered.length === 0 && (
          <div className="text-center py-12">
            <Award className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <h3 className="text-2xl font-semibold text-gray-800 mb-2">No guides found</h3>
            <p className="text-gray-600">Try adjusting your search filters</p>
          </div>
        )}
      </div>
    </div>
  )
}
