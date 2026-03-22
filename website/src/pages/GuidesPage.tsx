import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { Star, MapPin, Award, Search, Loader2, Users, Globe, ArrowRight, CheckCircle, ChevronDown, ChevronUp, MessageSquare, X } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { guidesApi } from '../services/api'
import { Breadcrumbs } from '../components/shared/Breadcrumbs'
import { SEOHead } from '../components/shared/SEOHead'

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

interface GuideReview {
  id: string
  user_id: string
  rating: number
  title?: string
  content?: string
  created_at: string
  user_name?: string
}

interface ReviewStats {
  guide_id: string
  average_rating: number
  total_reviews: number
  distribution: Record<string, { count: number; percentage: number }>
}

function RatingDistributionBar({ label, percentage, count }: { label: string; percentage: number; count: number }) {
  return (
    <div className="flex items-center gap-2 text-sm">
    <SEOHead title="Travel Guides | TravelSaver" description="Browse expert travel guides and local experts across Africa. Book guided tours and experiences." />
      <span className="w-8 text-right font-medium text-gray-600 dark:text-gray-400">{label}</span>
      <Star className="w-3 h-3 text-amber-400 fill-current flex-shrink-0" />
      <div className="flex-1 bg-gray-200 dark:bg-gray-700 rounded-full h-2.5 overflow-hidden">
        <div
          className="bg-amber-400 h-full rounded-full transition-all duration-500"
          style={{ width: `${percentage}%` }}
        />
      </div>
      <span className="w-8 text-xs text-gray-500 dark:text-gray-400">{count}</span>
    </div>
  )
}

function GuideDetailPanel({ guide, onClose }: { guide: Guide; onClose: () => void }) {
  const [reviews, setReviews] = useState<GuideReview[]>([])
  const [stats, setStats] = useState<ReviewStats | null>(null)
  const [loadingReviews, setLoadingReviews] = useState(true)

  useEffect(() => {
    const fetchReviews = async () => {
      setLoadingReviews(true)
      try {
        const [reviewsRes] = await Promise.all([
          guidesApi.reviews(guide.id),
          guidesApi.get(guide.id).then(r => r.data).catch(() => null),
        ])
        const reviewItems = reviewsRes?.data?.items ?? reviewsRes?.data ?? []
        setReviews(Array.isArray(reviewItems) ? reviewItems : [])

        // Build stats from available data or synthesize from reviews
        if (reviewItems.length > 0) {
          const total = reviewItems.length
          const avg = reviewItems.reduce((s: number, r: GuideReview) => s + r.rating, 0) / total
          const dist: Record<string, { count: number; percentage: number }> = {}
          for (const star of ['5', '4', '3', '2', '1']) {
            const starNum = parseInt(star)
            const cnt = reviewItems.filter((r: GuideReview) => Math.round(r.rating) === starNum).length
            dist[star] = { count: cnt, percentage: total ? Math.round((cnt / total) * 100) : 0 }
          }
          setStats({ guide_id: guide.id, average_rating: Math.round(avg * 100) / 100, total_reviews: total, distribution: dist })
        } else {
          setStats({
            guide_id: guide.id,
            average_rating: guide.rating ?? 0,
            total_reviews: guide.review_count ?? 0,
            distribution: { '5': { count: 0, percentage: 0 }, '4': { count: 0, percentage: 0 }, '3': { count: 0, percentage: 0 }, '2': { count: 0, percentage: 0 }, '1': { count: 0, percentage: 0 } },
          })
        }
      } catch {
        setReviews([])
        setStats(null)
      } finally {
        setLoadingReviews(false)
      }
    }
    fetchReviews()
  }, [guide.id])

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.3 }}
      className="overflow-hidden"
    >
      <div className="border-t dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 p-6 space-y-6">
        {/* Close / collapse */}
        <div className="flex justify-between items-start">
          <div>
            <h3 className="text-xl font-bold dark:text-white">{guide.name}</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400 flex items-center gap-1 mt-1">
              <MapPin className="w-3 h-3" />
              {guide.location || 'Location not set'}
            </p>
          </div>
          <button onClick={onClose} className="p-1 rounded-full hover:bg-gray-200 dark:hover:bg-gray-700">
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        {/* Bio */}
        <div>
          <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">About</h4>
          <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
            {guide.bio || 'Experienced local guide passionate about sharing hidden gems and authentic cultural experiences with travelers from around the world.'}
          </p>
        </div>

        {/* Specialties & Languages */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">Specialties</h4>
            <span className="inline-block bg-teal-100 dark:bg-teal-900/50 text-teal-700 dark:text-teal-300 px-3 py-1 rounded-full text-sm font-semibold">
              {guide.specialty || 'General'}
            </span>
          </div>
          <div>
            <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">Languages</h4>
            <div className="flex gap-1 flex-wrap">
              {(guide.languages ?? []).length > 0 ? (
                guide.languages!.map((lang) => (
                  <span key={lang} className="badge-primary text-xs">{lang}</span>
                ))
              ) : (
                <span className="text-xs text-gray-400 dark:text-gray-500">Not specified</span>
              )}
            </div>
          </div>
        </div>

        {/* Rating Distribution */}
        {stats && (
          <div>
            <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">Rating Distribution</h4>
            <div className="flex gap-6">
              <div className="flex flex-col items-center justify-center min-w-[80px]">
                <span className="text-3xl font-bold text-gray-900 dark:text-white">{stats.average_rating.toFixed(1)}</span>
                <div className="flex items-center gap-0.5 mt-1">
                  {Array(5).fill(0).map((_, i) => (
                    <Star key={i} className={`w-3 h-3 ${i < Math.floor(stats.average_rating) ? 'text-amber-400 fill-current' : 'text-gray-300 dark:text-gray-600'}`} />
                  ))}
                </div>
                <span className="text-xs text-gray-500 mt-1">{stats.total_reviews} reviews</span>
              </div>
              <div className="flex-1 space-y-1.5">
                {['5', '4', '3', '2', '1'].map((star) => (
                  <RatingDistributionBar
                    key={star}
                    label={star}
                    percentage={stats.distribution[star]?.percentage ?? 0}
                    count={stats.distribution[star]?.count ?? 0}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Reviews list */}
        <div>
          <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3 flex items-center gap-2">
            <MessageSquare className="w-4 h-4" />
            Reviews
          </h4>
          {loadingReviews ? (
            <div className="flex items-center justify-center py-6">
              <Loader2 className="w-5 h-5 animate-spin text-teal-500" />
              <span className="ml-2 text-sm text-gray-500">Loading reviews...</span>
            </div>
          ) : reviews.length === 0 ? (
            <p className="text-sm text-gray-400 dark:text-gray-500 py-4 text-center">No reviews yet for this guide.</p>
          ) : (
            <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
              {reviews.map((review) => (
                <div key={review.id} className="bg-white dark:bg-gray-800 rounded-lg p-4 border border-gray-100 dark:border-gray-700">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-medium text-sm dark:text-gray-200">{review.user_name || 'Traveler'}</span>
                    <div className="flex items-center gap-0.5">
                      {Array(5).fill(0).map((_, i) => (
                        <Star key={i} className={`w-3 h-3 ${i < Math.round(review.rating) ? 'text-amber-400 fill-current' : 'text-gray-300 dark:text-gray-600'}`} />
                      ))}
                    </div>
                  </div>
                  {review.title && <p className="font-semibold text-sm dark:text-gray-200 mb-1">{review.title}</p>}
                  {review.content && <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">{review.content}</p>}
                  <p className="text-xs text-gray-400 mt-2">
                    {new Date(review.created_at).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Book this Guide button */}
        <div className="pt-2">
          <Link
            to={`/booking?guideId=${guide.id}`}
            className="btn-primary w-full text-center py-3 inline-flex items-center justify-center gap-2"
          >
            Book this Guide
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </motion.div>
  )
}

export function GuidesPage() {
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedLocation, setSelectedLocation] = useState('')
  const [selectedSpecialty, setSelectedSpecialty] = useState('')
  const [sortBy, setSortBy] = useState('recommended')
  const [expandedGuideId, setExpandedGuideId] = useState<string | null>(null)

  const { data, isLoading, isError } = useQuery({
    queryKey: ['guides', searchQuery, selectedLocation],
    queryFn: () =>
      guidesApi.list({
        search: searchQuery || undefined,
        location: selectedLocation || undefined,
        limit: 50,
      }),
  })

  const guidesRaw = data?.data
  const guides: Guide[] = Array.isArray(guidesRaw)
    ? guidesRaw
    : Array.isArray(guidesRaw?.items)
    ? guidesRaw.items
    : []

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
                      <Link to={`/booking?guideId=${guide.id}`} className="btn-primary text-xs py-2 px-4" onClick={(e) => e.stopPropagation()}>Book Now</Link>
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
                className="card card-hover overflow-hidden flex flex-col group dark:border dark:border-gray-700 cursor-pointer"
                onClick={() => setExpandedGuideId(expandedGuideId === guide.id ? null : guide.id)}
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

                  {/* Price and expand indicator */}
                  <div className="border-t dark:border-gray-700 pt-4 mt-auto">
                    <div className="flex justify-between items-center">
                      <div>
                        <p className="text-xs text-gray-600 dark:text-gray-400">From</p>
                        <p className="text-2xl font-bold text-teal-600 dark:text-teal-400">
                          KES {guide.hourly_rate?.toLocaleString() ?? '0'}
                        </p>
                        <p className="text-xs text-gray-600 dark:text-gray-400">/hour</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Link
                          to={`/booking?guideId=${guide.id}`}
                          className="btn-primary text-sm py-2 px-4"
                          onClick={(e) => { e.stopPropagation(); }}
                        >
                          Book Guide
                        </Link>
                        <span className="text-gray-400 dark:text-gray-500">
                          {expandedGuideId === guide.id ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Expandable detail panel */}
                <AnimatePresence>
                  {expandedGuideId === guide.id && (
                    <GuideDetailPanel
                      guide={guide}
                      onClose={() => setExpandedGuideId(null)}
                    />
                  )}
                </AnimatePresence>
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
