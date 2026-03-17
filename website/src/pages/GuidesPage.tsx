import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Star, MapPin, Award, Search, Loader2, Users, Globe, ArrowRight, CheckCircle } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { guidesApi } from '../services/api'
import { Breadcrumbs } from '../components/shared/Breadcrumbs'

interface Guide {
  id: string
  name: string
  location?: string
  bio?: string
  specialty?: string
  languages?: string[]
  rating?: number
  review_count?: number
  hourly_rate?: number
  avatar?: string
  is_featured?: boolean
}

export function GuidesPage() {
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedLocation, setSelectedLocation] = useState('')
  const [selectedSpecialty, setSelectedSpecialty] = useState('')
  const [sortBy, setSortBy] = useState('recommended')

  const { data, isLoading, isError } = useQuery({
    queryKey: ['guides', searchQuery, selectedLocation],
    queryFn: () =>
      guidesApi.list({
        search: searchQuery || undefined,
        location: selectedLocation || undefined,
        limit: 50,
      }),
  })

  const guides: Guide[] = data?.data ?? []

  const locations = Array.from(
    new Set(
      guides
        .map((g) => g.location)
        .filter(Boolean)
    )
  ) as string[]

  const specialties = Array.from(
    new Set(
      guides
        .map((g) => g.specialty)
        .filter(Boolean)
    )
  ) as string[]

  let filtered = guides.filter((guide) => {
    const matchesSearch =
      !searchQuery ||
      guide.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      guide.specialty?.toLowerCase().includes(searchQuery.toLowerCase())
    const matchesLocation =
      !selectedLocation || (guide.location && guide.location.includes(selectedLocation))
    const matchesSpecialty =
      !selectedSpecialty || guide.specialty === selectedSpecialty
    return matchesSearch && matchesLocation && matchesSpecialty
  })

  if (sortBy === 'rating') {
    filtered = [...filtered].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
  } else if (sortBy === 'reviews') {
    filtered = [...filtered].sort((a, b) => (b.review_count ?? 0) - (a.review_count ?? 0))
  } else if (sortBy === 'price') {
    filtered = [...filtered].sort((a, b) => (a.hourly_rate ?? 0) - (b.hourly_rate ?? 0))
  }

  const featuredGuides = guides.filter((g) => g.is_featured || (g.rating && g.rating >= 4.5)).slice(0, 3)

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <Breadcrumbs />
      </div>
      {/* Hero Banner */}
      <div className="bg-gradient-brand-light dark:bg-gray-800 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="text-center"
          >
            <span className="badge-primary text-sm mb-4 inline-block">Expert Local Guides</span>
            <h1 className="text-4xl md:text-5xl font-bold mb-4 dark:text-white">Travel Guides</h1>
            <p className="text-xl text-gray-600 dark:text-gray-300 max-w-2xl mx-auto">
              Connect with verified local experts for authentic, immersive travel experiences across Africa and beyond
            </p>
            <div className="flex items-center justify-center gap-8 mt-8 text-sm text-gray-500 dark:text-gray-400">
              <span className="flex items-center gap-1.5">
                <CheckCircle className="w-4 h-4 text-emerald-500" />
                Verified Guides
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle className="w-4 h-4 text-emerald-500" />
                Secure Booking
              </span>
              <span className="hidden sm:flex items-center gap-1.5">
                <CheckCircle className="w-4 h-4 text-emerald-500" />
                Free Cancellation
              </span>
            </div>
          </motion.div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {/* Featured Guides Section */}
        {!isLoading && featuredGuides.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="mb-16"
          >
            <div className="flex items-center gap-3 mb-8">
              <Award className="w-6 h-6 text-amber-500" />
              <h2 className="text-2xl font-bold dark:text-white">Featured Guides</h2>
            </div>
            <div className="grid md:grid-cols-3 gap-8">
              {featuredGuides.map((guide, index) => (
                <motion.div
                  key={guide.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: index * 0.1 }}
                  className="card overflow-hidden border-2 border-amber-200 dark:border-amber-700 relative group"
                >
                  <div className="absolute top-4 right-4 z-10 bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300 px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1">
                    <Award className="w-3 h-3" />
                    Featured
                  </div>
                  <div className="relative h-40 overflow-hidden bg-gradient-to-br from-teal-400 to-emerald-500">
                    <img
                      src={guide.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${guide.name}`}
                      alt={guide.name}
                      className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                  </div>
                  <div className="p-6 -mt-10 relative">
                    <div className="w-16 h-16 rounded-full border-4 border-white dark:border-gray-800 overflow-hidden bg-gray-200 dark:bg-gray-700 mb-3">
                      <img
                        src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${guide.name}`}
                        alt={guide.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <h3 className="text-lg font-bold dark:text-white">{guide.name}</h3>
                    <p className="text-sm text-gray-500 dark:text-gray-400 flex items-center gap-1 mb-2">
                      <MapPin className="w-3 h-3" />
                      {guide.location || 'Location not set'}
                    </p>
                    <div className="flex items-center gap-2 mb-3">
                      <div className="flex items-center gap-1">
                        <Star className="w-4 h-4 text-amber-400 fill-current" />
                        <span className="font-semibold text-sm dark:text-gray-200">{guide.rating ?? 'N/A'}</span>
                      </div>
                      <span className="text-xs text-gray-500 dark:text-gray-400">({guide.review_count ?? 0} reviews)</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-teal-600 dark:text-teal-400 font-bold">KES {guide.hourly_rate?.toLocaleString() ?? '0'}/hr</span>
                      <button className="btn-primary text-xs py-2 px-4">Book Now</button>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.div>
        )}

        {/* Filters */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1 }}
          className="card p-6 mb-8 dark:border dark:border-gray-700"
        >
          <div className="grid md:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Search</label>
              <div className="relative">
                <Search className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search guides or specialties..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="input-field pl-10"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Location</label>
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
              <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Specialty</label>
              <select
                value={selectedSpecialty}
                onChange={(e) => setSelectedSpecialty(e.target.value)}
                className="input-field"
              >
                <option value="">All Specialties</option>
                {specialties.map((specialty) => (
                  <option key={specialty} value={specialty}>{specialty}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Sort By</label>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="input-field"
              >
                <option value="recommended">Recommended</option>
                <option value="rating">Rating: High to Low</option>
                <option value="reviews">Most Reviews</option>
                <option value="price">Price: Low to High</option>
              </select>
            </div>
          </div>
        </motion.div>

        {/* Results count */}
        {!isLoading && !isError && (
          <div className="flex items-center justify-between mb-6">
            <p className="text-gray-600 dark:text-gray-400">
              Showing {filtered.length} guide{filtered.length !== 1 ? 's' : ''}
            </p>
          </div>
        )}

        {/* Loading State */}
        {isLoading && (
          <div className="flex flex-col items-center justify-center py-20">
            <Loader2 className="w-12 h-12 text-teal-600 animate-spin mb-4" />
            <p className="text-gray-600 dark:text-gray-400 text-lg">Loading guides...</p>
          </div>
        )}

        {/* Error State */}
        {isError && (
          <div className="text-center py-12">
            <Award className="w-16 h-16 text-gray-300 dark:text-gray-600 mx-auto mb-4" />
            <h3 className="text-2xl font-semibold text-gray-800 dark:text-gray-200 mb-2">Failed to load guides</h3>
            <p className="text-gray-600 dark:text-gray-400">Please try again later</p>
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
            {filtered.map((guide, index) => (
              <motion.div
                key={guide.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: index * 0.05 }}
                className="card card-hover overflow-hidden flex flex-col group dark:border dark:border-gray-700"
              >
                {/* Header Image */}
                <div className="relative h-48 overflow-hidden bg-gray-300 dark:bg-gray-700">
                  <img
                    src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${guide.name}`}
                    alt={guide.name}
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
                  {/* Author avatar overlay */}
                  <div className="absolute bottom-3 left-4 flex items-end gap-3">
                    <div className="w-12 h-12 rounded-full border-3 border-white overflow-hidden bg-gray-200 dark:bg-gray-700 shadow-lg">
                      <img
                        src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${guide.name}-avatar`}
                        alt={guide.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="text-white pb-0.5">
                      <h3 className="text-lg font-bold leading-tight">{guide.name}</h3>
                      <p className="text-sm text-gray-200 flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        {guide.location || 'Location not set'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Content */}
                <div className="p-6 flex flex-col flex-grow">
                  <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">{guide.bio || 'Experienced local guide ready to show you the hidden gems.'}</p>

                  {/* Specialization */}
                  <div className="mb-4">
                    <p className="text-xs font-semibold text-gray-500 dark:text-gray-500 mb-2">SPECIALIZATION</p>
                    <span className="inline-block bg-teal-100 dark:bg-teal-900/50 text-teal-700 dark:text-teal-300 px-3 py-1 rounded-full text-sm font-semibold">
                      {guide.specialty || 'General'}
                    </span>
                  </div>

                  {/* Languages */}
                  <div className="mb-4">
                    <p className="text-xs font-semibold text-gray-500 dark:text-gray-500 mb-2">LANGUAGES</p>
                    <div className="flex gap-1 flex-wrap">
                      {(guide.languages ?? []).map((lang) => (
                        <span key={lang} className="badge-primary text-xs">
                          {lang}
                        </span>
                      ))}
                      {(guide.languages ?? []).length === 0 && (
                        <span className="text-xs text-gray-400 dark:text-gray-500">Not specified</span>
                      )}
                    </div>
                  </div>

                  {/* Rating */}
                  <div className="flex items-center gap-2 mb-4">
                    <div className="flex items-center gap-1">
                      {Array(5).fill(0).map((_, i) => (
                        <Star
                          key={i}
                          className={`w-4 h-4 ${i < Math.floor(guide.rating || 0) ? 'text-amber-400 fill-current' : 'text-gray-300 dark:text-gray-600'}`}
                        />
                      ))}
                    </div>
                    <span className="font-semibold dark:text-gray-200">{guide.rating ?? 'N/A'}</span>
                    <span className="text-xs text-gray-500 dark:text-gray-400">({guide.review_count ?? 0} reviews)</span>
                  </div>

                  {/* Price and Button */}
                  <div className="border-t dark:border-gray-700 pt-4 mt-auto">
                    <div className="flex justify-between items-center">
                      <div>
                        <p className="text-xs text-gray-600 dark:text-gray-400">From</p>
                        <p className="text-2xl font-bold text-teal-600 dark:text-teal-400">
                          KES {guide.hourly_rate?.toLocaleString() ?? '0'}
                        </p>
                        <p className="text-xs text-gray-600 dark:text-gray-400">/hour</p>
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
            <Award className="w-16 h-16 text-gray-300 dark:text-gray-600 mx-auto mb-4" />
            <h3 className="text-2xl font-semibold text-gray-800 dark:text-gray-200 mb-2">No guides found</h3>
            <p className="text-gray-600 dark:text-gray-400">Try adjusting your search filters</p>
          </div>
        )}

        {/* Book a Guide CTA */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="mt-20"
        >
          <div className="card p-8 md:p-12 bg-gradient-to-br from-teal-50 via-white to-emerald-50 dark:from-gray-800 dark:via-gray-800 dark:to-gray-800 border border-teal-100 dark:border-gray-700 text-center">
            <div className="max-w-2xl mx-auto">
              <div className="flex justify-center gap-4 mb-6">
                <div className="w-12 h-12 rounded-xl bg-teal-100 dark:bg-teal-900/50 flex items-center justify-center">
                  <Globe className="w-6 h-6 text-teal-600 dark:text-teal-400" />
                </div>
                <div className="w-12 h-12 rounded-xl bg-amber-100 dark:bg-amber-900/50 flex items-center justify-center">
                  <Users className="w-6 h-6 text-amber-600 dark:text-amber-400" />
                </div>
                <div className="w-12 h-12 rounded-xl bg-emerald-100 dark:bg-emerald-900/50 flex items-center justify-center">
                  <Award className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
                </div>
              </div>
              <h2 className="text-2xl md:text-3xl font-bold mb-4 dark:text-white">
                Can't Find the Right Guide?
              </h2>
              <p className="text-gray-600 dark:text-gray-400 mb-8 text-lg">
                Tell us about your dream trip and we will match you with the perfect local expert. Our guides are vetted, experienced, and passionate about sharing their culture.
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <Link to="/ai-planner" className="btn-primary inline-flex items-center justify-center gap-2 group">
                  Try AI Trip Planner
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </Link>
                <Link to="/contact" className="btn-secondary inline-flex items-center justify-center gap-2">
                  Contact Us
                </Link>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  )
}
