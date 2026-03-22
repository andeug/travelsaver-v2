import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Star, MapPin, Umbrella, Shield, ChevronLeft, Heart, Share2,
  Loader2, Copy, Check, ChevronRight, Calendar, Sun, Cloud,
  Plane, Clock, Users, X, MessageSquare, ThumbsUp,
  Globe, CreditCard, AlertTriangle, Info, Camera,
  ArrowRight, CheckCircle, Wifi, Phone, Thermometer, PiggyBank,
} from 'lucide-react'
import { destinationsApi, wishlistApi, weatherApi } from '../services/api'
import { Breadcrumbs } from '../components/shared/Breadcrumbs'

export function DestinationDetailPage() {
  const { id } = useParams()
  const queryClient = useQueryClient()
  const [liked, setLiked] = useState(false)
  const [selectedImage, setSelectedImage] = useState(0)
  const [showShareMenu, setShowShareMenu] = useState(false)
  const [copied, setCopied] = useState(false)
  const [showReviewForm, setShowReviewForm] = useState(false)
  const [showGalleryModal, setShowGalleryModal] = useState(false)
  const [activeInfoTab, setActiveInfoTab] = useState('overview')
  const [reviewSort, setReviewSort] = useState<'newest' | 'highest' | 'lowest'>('newest')
  const [reviewForm, setReviewForm] = useState({
    rating: 5,
    title: '',
    content: '',
  })

  const { data: destData, isLoading: destLoading } = useQuery({
    queryKey: ['destination', id],
    queryFn: () => destinationsApi.get(id!),
    enabled: !!id,
  })

  const { data: reviewsData, isLoading: reviewsLoading } = useQuery({
    queryKey: ['destination-reviews', id],
    queryFn: () => destinationsApi.reviews(id!),
    enabled: !!id,
  })

  const { data: relatedData } = useQuery({
    queryKey: ['featured-destinations'],
    queryFn: () => destinationsApi.featured(),
  })

  const { data: weatherData } = useQuery({
    queryKey: ['weather', id],
    queryFn: () => weatherApi.forecast(id!),
    enabled: !!id,
  })

  const addToWishlist = useMutation({
    mutationFn: () => wishlistApi.add(id!),
    onSuccess: () => {
      setLiked(true)
      queryClient.invalidateQueries({ queryKey: ['wishlist'] })
    },
  })

  const removeFromWishlist = useMutation({
    mutationFn: () => wishlistApi.remove(id!),
    onSuccess: () => {
      setLiked(false)
      queryClient.invalidateQueries({ queryKey: ['wishlist'] })
    },
  })

  const submitReview = useMutation({
    mutationFn: (data: typeof reviewForm) => destinationsApi.addReview(id!, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['destination-reviews', id] })
      queryClient.invalidateQueries({ queryKey: ['destination', id] })
      setShowReviewForm(false)
      setReviewForm({ rating: 5, title: '', content: '' })
    },
  })

  const handleToggleWishlist = () => {
    if (liked) {
      removeFromWishlist.mutate()
    } else {
      addToWishlist.mutate()
    }
  }

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const handleShareSocial = (platform: string) => {
    const url = encodeURIComponent(window.location.href)
    const text = encodeURIComponent(`Check out ${destination?.name} on TravelSaver!`)
    const urls: Record<string, string> = {
      twitter: `https://twitter.com/intent/tweet?url=${url}&text=${text}`,
      facebook: `https://www.facebook.com/sharer/sharer.php?u=${url}`,
      whatsapp: `https://wa.me/?text=${text}%20${url}`,
    }
    window.open(urls[platform], '_blank')
    setShowShareMenu(false)
  }

  const [reviewErrors, setReviewErrors] = useState<{ title?: string; content?: string }>({})

  const handleSubmitReview = (e: React.FormEvent) => {
    e.preventDefault()
    const errors: { title?: string; content?: string } = {}
    if (reviewForm.title.length < 3) {
      errors.title = 'Title must be at least 3 characters.'
    }
    if (reviewForm.title.length > 100) {
      errors.title = 'Title must be 100 characters or fewer.'
    }
    if (reviewForm.content.length < 1) {
      errors.content = 'Review content is required.'
    }
    if (Object.keys(errors).length > 0) {
      setReviewErrors(errors)
      return
    }
    setReviewErrors({})
    submitReview.mutate(reviewForm)
  }

  const destination = destData?.data

  // SEO: Update document title and meta description
  useEffect(() => {
    if (destination) {
      document.title = `${destination.name} - TravelSaver | Travel Destinations`
      const metaDesc = document.querySelector('meta[name="description"]')
      const description = destination.description
        ? `${destination.description.slice(0, 155)}...`
        : `Explore ${destination.name} with TravelSaver. Find deals, reviews, and travel guides.`
      if (metaDesc) {
        metaDesc.setAttribute('content', description)
      } else {
        const meta = document.createElement('meta')
        meta.name = 'description'
        meta.content = description
        document.head.appendChild(meta)
      }
    }
    return () => {
      document.title = 'TravelSaver - Save Smart. Travel Far.'
    }
  }, [destination])

  const reviews: any[] = reviewsData?.data ?? []
  const relatedDestinations: any[] = (relatedData?.data ?? [])
    .filter((d: any) => d.id !== id)
    .slice(0, 3)
  const weather = weatherData?.data

  // Sorted reviews
  const sortedReviews = [...reviews].sort((a, b) => {
    if (reviewSort === 'newest') return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
    if (reviewSort === 'highest') return (b.rating || 0) - (a.rating || 0)
    return (a.rating || 0) - (b.rating || 0)
  })

  // Skeleton loading state
  if (destLoading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
        <div className="bg-white dark:bg-gray-800 border-b dark:border-gray-700">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
            <div className="h-6 w-48 bg-gray-200 dark:bg-gray-700 rounded animate-pulse" />
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="animate-pulse space-y-8">
            <div className="flex justify-between">
              <div className="space-y-3">
                <div className="h-10 w-64 bg-gray-200 dark:bg-gray-700 rounded" />
                <div className="h-5 w-48 bg-gray-200 dark:bg-gray-700 rounded" />
              </div>
              <div className="flex gap-2">
                <div className="w-12 h-12 bg-gray-200 dark:bg-gray-700 rounded-full" />
                <div className="w-12 h-12 bg-gray-200 dark:bg-gray-700 rounded-full" />
              </div>
            </div>
            {/* Gallery skeleton */}
            <div className="grid grid-cols-4 gap-2">
              <div className="col-span-4 md:col-span-2 md:row-span-2 h-72 md:h-96 bg-gray-200 dark:bg-gray-700 rounded-xl" />
              <div className="hidden md:block h-[188px] bg-gray-200 dark:bg-gray-700 rounded-xl" />
              <div className="hidden md:block h-[188px] bg-gray-200 dark:bg-gray-700 rounded-xl" />
              <div className="hidden md:block h-[188px] bg-gray-200 dark:bg-gray-700 rounded-xl" />
              <div className="hidden md:block h-[188px] bg-gray-200 dark:bg-gray-700 rounded-xl" />
            </div>
            <div className="grid lg:grid-cols-3 gap-12">
              <div className="lg:col-span-2 space-y-4">
                <div className="h-8 w-32 bg-gray-200 dark:bg-gray-700 rounded" />
                <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded" />
                <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-3/4" />
                <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-1/2" />
              </div>
              <div className="h-64 bg-gray-200 dark:bg-gray-700 rounded-xl" />
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (!destination) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <MapPin className="w-16 h-16 text-gray-300 dark:text-gray-600 mx-auto mb-4" />
          <h2 className="text-2xl font-bold mb-2 dark:text-white">Destination not found</h2>
          <p className="text-gray-600 dark:text-gray-400 mb-4">The destination you are looking for does not exist.</p>
          <Link to="/destinations" className="btn-primary">
            Browse Destinations
          </Link>
        </div>
      </div>
    )
  }

  // Track recently viewed destinations
  useEffect(() => {
    if (!destination?.id) return
    try {
      const key = 'recentlyViewed'
      const stored = JSON.parse(localStorage.getItem(key) || '[]')
      const filtered = stored.filter((d: any) => d.id !== destination.id).slice(0, 9)
      const entry = { id: destination.id, name: destination.name, country: destination.country, image: destination.images?.[0]?.url || destination.images?.[0], price_from: destination.price_from }
      localStorage.setItem(key, JSON.stringify([entry, ...filtered]))
    } catch { /* ignore */ }
  }, [destination])

  const images: string[] = destination.images?.length > 0
    ? destination.images.map((img: any) => typeof img === 'string' ? img : img?.url).filter(Boolean)
    : []
  const averageRating = destination.rating || 0
  const reviewCount = destination.review_count ?? reviews.length

  // Rating distribution
  const ratingDistribution = [5, 4, 3, 2, 1].map((star) => {
    const count = reviews.filter((r: any) => r.rating === star).length
    const percentage = reviews.length > 0 ? (count / reviews.length) * 100 : 0
    return { star, count, percentage }
  })

  const infoTabs = [
    { key: 'overview', label: 'Overview' },
    { key: 'activities', label: 'Activities' },
    { key: 'travel-info', label: 'Travel Info' },
    { key: 'reviews', label: `Reviews (${reviewCount})` },
  ]

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      {/* Breadcrumb */}
      <div className="bg-white dark:bg-gray-800 border-b dark:border-gray-700">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <Breadcrumbs />
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-10">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="flex flex-col md:flex-row md:justify-between md:items-start mb-6 gap-4"
        >
          <div>
            <div className="flex items-center gap-3 mb-2">
              {destination.category && (
                <span className="badge-primary text-xs">{destination.category}</span>
              )}
              {destination.is_featured && (
                <span className="badge-amber text-xs flex items-center gap-1">
                  <Star className="w-3 h-3" /> Featured
                </span>
              )}
            </div>
            <h1 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-3 dark:text-white">{destination.name}</h1>
            <div className="flex items-center gap-4 flex-wrap">
              <div className="flex items-center gap-1">
                <div className="flex gap-0.5">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      className={`w-4 h-4 ${s <= Math.round(averageRating) ? 'text-amber-400 fill-current' : 'text-gray-200 dark:text-gray-600'}`}
                    />
                  ))}
                </div>
                <span className="font-bold ml-1 dark:text-white">{averageRating}</span>
                <span className="text-gray-500 dark:text-gray-400">({reviewCount} reviews)</span>
              </div>
              <div className="flex items-center gap-1 text-gray-600 dark:text-gray-400">
                <MapPin className="w-4 h-4" />
                {destination.country}
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={handleToggleWishlist}
              disabled={addToWishlist.isPending || removeFromWishlist.isPending}
              className={`p-3 rounded-full transition-all shadow-sm ${
                liked ? 'bg-red-100 text-red-600 scale-110' : 'bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 border border-gray-200 dark:border-gray-600'
              }`}
            >
              <Heart className={`w-5 h-5 ${liked ? 'fill-current' : ''}`} />
            </button>
            <div className="relative">
              <button
                onClick={() => setShowShareMenu(!showShareMenu)}
                className="p-3 rounded-full bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors border border-gray-200 dark:border-gray-600 shadow-sm"
              >
                <Share2 className="w-5 h-5" />
              </button>
              <AnimatePresence>
                {showShareMenu && (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                    className="absolute right-0 top-14 bg-white dark:bg-gray-800 rounded-xl shadow-card-lg p-4 z-20 w-56 border border-gray-100 dark:border-gray-700"
                  >
                    <p className="text-sm font-semibold mb-3 dark:text-white">Share this destination</p>
                    <div className="space-y-1">
                      <button
                        onClick={handleCopyLink}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 text-sm transition-colors dark:text-gray-300"
                      >
                        {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                        {copied ? 'Copied!' : 'Copy Link'}
                      </button>
                      <button
                        onClick={() => handleShareSocial('twitter')}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 text-sm transition-colors dark:text-gray-300"
                      >
                        <Globe className="w-4 h-4" />
                        Share on Twitter
                      </button>
                      <button
                        onClick={() => handleShareSocial('facebook')}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 text-sm transition-colors dark:text-gray-300"
                      >
                        <Globe className="w-4 h-4" />
                        Share on Facebook
                      </button>
                      <button
                        onClick={() => handleShareSocial('whatsapp')}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 text-sm transition-colors dark:text-gray-300"
                      >
                        <MessageSquare className="w-4 h-4" />
                        Share on WhatsApp
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </motion.div>

        {/* Image Gallery - Mosaic Style */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5 }}
          className="mb-8"
        >
          {images.length > 0 ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-2 rounded-2xl overflow-hidden">
                {/* Main large image */}
                <div
                  className="md:col-span-2 md:row-span-2 relative cursor-pointer group h-64 md:h-[420px]"
                  onClick={() => { setSelectedImage(0); setShowGalleryModal(true) }}
                >
                  <img
                    src={images[0]}
                    alt={`${destination.name} main`}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors duration-300" />
                </div>
                {/* Smaller images */}
                {images.slice(1, 5).map((image: string, index: number) => (
                  <div
                    key={index}
                    className={`hidden md:block relative cursor-pointer group h-[206px] ${
                      index === 3 ? 'relative' : ''
                    }`}
                    onClick={() => { setSelectedImage(index + 1); setShowGalleryModal(true) }}
                  >
                    <img
                      src={image}
                      alt={`${destination.name} ${index + 2}`}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors duration-300" />
                    {index === 3 && images.length > 5 && (
                      <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                        <div className="text-white text-center">
                          <Camera className="w-6 h-6 mx-auto mb-1" />
                          <span className="font-semibold">+{images.length - 5} more</span>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
              {/* Mobile: show photo count button */}
              <button
                onClick={() => setShowGalleryModal(true)}
                className="md:hidden mt-2 flex items-center gap-2 text-sm text-teal-600 font-semibold"
              >
                <Camera className="w-4 h-4" />
                View all {images.length} photos
              </button>
            </>
          ) : (
            <div className="rounded-2xl overflow-hidden">
              <div className="w-full h-[300px] md:h-[420px] bg-gradient-to-br from-teal-400 to-emerald-500 flex items-center justify-center">
                <div className="text-center text-white">
                  <MapPin className="w-16 h-16 mx-auto opacity-50 mb-2" />
                  <p className="text-lg opacity-70">No photos available yet</p>
                </div>
              </div>
            </div>
          )}
        </motion.div>

        {/* Main Content Grid */}
        <div className="grid lg:grid-cols-3 gap-8 lg:gap-12">
          <div className="lg:col-span-2">
            {/* Content Tabs */}
            <div className="flex gap-1 mb-6 bg-gray-100 dark:bg-gray-800 rounded-xl p-1 overflow-x-auto">
              {infoTabs.map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setActiveInfoTab(tab.key)}
                  className={`flex-1 px-4 py-2.5 rounded-lg font-semibold text-sm whitespace-nowrap transition-all ${
                    activeInfoTab === tab.key
                      ? 'bg-white dark:bg-gray-700 text-teal-600 dark:text-teal-400 shadow-sm'
                      : 'text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <AnimatePresence mode="wait">
              {/* Overview Tab */}
              {activeInfoTab === 'overview' && (
                <motion.div
                  key="overview"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="space-y-8"
                >
                  {/* About */}
                  <section>
                    <h2 className="text-2xl font-bold mb-4 dark:text-white">About {destination.name}</h2>
                    <p className="text-gray-700 dark:text-gray-300 text-lg leading-relaxed">{destination.description}</p>
                  </section>

                  {/* Key Info Cards */}
                  <section>
                    <h2 className="text-2xl font-bold mb-6 dark:text-white">Key Information</h2>
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div className="card p-5 flex items-start gap-4 hover:shadow-card-lg transition-shadow">
                        <div className="w-12 h-12 rounded-xl bg-teal-100 flex items-center justify-center flex-shrink-0">
                          <MapPin className="w-6 h-6 text-teal-600" />
                        </div>
                        <div>
                          <h3 className="font-semibold mb-1 dark:text-white">Location</h3>
                          <p className="text-gray-600 dark:text-gray-400 text-sm">{destination.country}</p>
                        </div>
                      </div>
                      <div className="card p-5 flex items-start gap-4 hover:shadow-card-lg transition-shadow">
                        <div className="w-12 h-12 rounded-xl bg-amber-100 flex items-center justify-center flex-shrink-0">
                          <Star className="w-6 h-6 text-amber-600" />
                        </div>
                        <div>
                          <h3 className="font-semibold mb-1 dark:text-white">Rating</h3>
                          <p className="text-gray-600 dark:text-gray-400 text-sm">{averageRating} / 5 ({reviewCount} reviews)</p>
                        </div>
                      </div>
                      {destination.category && (
                        <div className="card p-5 flex items-start gap-4 hover:shadow-card-lg transition-shadow">
                          <div className="w-12 h-12 rounded-xl bg-blue-100 flex items-center justify-center flex-shrink-0">
                            <Umbrella className="w-6 h-6 text-blue-600" />
                          </div>
                          <div>
                            <h3 className="font-semibold mb-1 dark:text-white">Category</h3>
                            <p className="text-gray-600 dark:text-gray-400 text-sm">{destination.category}</p>
                          </div>
                        </div>
                      )}
                      <div className="card p-5 flex items-start gap-4 hover:shadow-card-lg transition-shadow">
                        <div className="w-12 h-12 rounded-xl bg-emerald-100 flex items-center justify-center flex-shrink-0">
                          <CreditCard className="w-6 h-6 text-emerald-600" />
                        </div>
                        <div>
                          <h3 className="font-semibold mb-1 dark:text-white">Currency</h3>
                          <p className="text-gray-600 dark:text-gray-400 text-sm">{destination.currency || 'KES'}</p>
                        </div>
                      </div>
                    </div>
                  </section>

                  {/* Weather Info */}
                  {weather && (
                    <section>
                      <h2 className="text-2xl font-bold mb-6 dark:text-white">Weather</h2>
                      <div className="card p-6">
                        <div className="flex flex-col sm:flex-row gap-6">
                          <div className="flex items-center gap-4">
                            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-100 to-orange-100 flex items-center justify-center">
                              {weather.temperature > 25 ? (
                                <Sun className="w-8 h-8 text-amber-500" />
                              ) : (
                                <Cloud className="w-8 h-8 text-blue-500" />
                              )}
                            </div>
                            <div>
                              <p className="text-3xl font-bold dark:text-white">{weather.temperature || '--'}°C</p>
                              <p className="text-gray-600 dark:text-gray-400 capitalize">{weather.condition || 'Data unavailable'}</p>
                            </div>
                          </div>
                          {weather.humidity && (
                            <div className="flex items-center gap-3 text-sm text-gray-600 dark:text-gray-400">
                              <Thermometer className="w-5 h-5 text-gray-400" />
                              Humidity: {weather.humidity}%
                            </div>
                          )}
                        </div>
                        {weather.best_time_to_visit && (
                          <div className="mt-4 bg-blue-50 dark:bg-blue-900/20 rounded-xl p-4 flex items-start gap-3">
                            <Calendar className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
                            <div>
                              <p className="text-sm font-semibold text-blue-700">Best Time to Visit</p>
                              <p className="text-blue-600 text-sm">{weather.best_time_to_visit}</p>
                            </div>
                          </div>
                        )}
                      </div>
                    </section>
                  )}
                </motion.div>
              )}

              {/* Activities Tab */}
              {activeInfoTab === 'activities' && (
                <motion.div
                  key="activities"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="space-y-8"
                >
                  <section>
                    <h2 className="text-2xl font-bold mb-6 dark:text-white">Things to Do in {destination.name}</h2>
                    {destination.activities && destination.activities.length > 0 ? (
                      <div className="grid sm:grid-cols-2 gap-3">
                        {destination.activities.map((activity: string, index: number) => (
                          <motion.div
                            key={index}
                            initial={{ opacity: 0, x: -10 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: index * 0.05 }}
                            className="flex items-center gap-3 p-4 bg-teal-50 dark:bg-teal-900/20 rounded-xl hover:bg-teal-100 dark:hover:bg-teal-900/30 transition-colors group"
                          >
                            <div className="w-8 h-8 rounded-full bg-teal-100 group-hover:bg-teal-200 flex items-center justify-center flex-shrink-0 transition-colors">
                              <CheckCircle className="w-4 h-4 text-teal-600" />
                            </div>
                            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{activity}</span>
                          </motion.div>
                        ))}
                      </div>
                    ) : (
                      <div className="card p-10 text-center">
                        <Umbrella className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                        <p className="text-gray-500">Activity information coming soon</p>
                      </div>
                    )}
                  </section>

                  {/* Highlights */}
                  {destination.highlights && destination.highlights.length > 0 && (
                    <section>
                      <h2 className="text-2xl font-bold mb-6 dark:text-white">Highlights</h2>
                      <div className="grid sm:grid-cols-3 gap-4">
                        {destination.highlights.map((highlight: string, index: number) => (
                          <div key={index} className="card p-5 text-center hover:shadow-card-lg transition-shadow">
                            <Star className="w-6 h-6 text-amber-400 mx-auto mb-2" />
                            <p className="text-sm font-medium dark:text-gray-200">{highlight}</p>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}
                </motion.div>
              )}

              {/* Travel Info Tab */}
              {activeInfoTab === 'travel-info' && (
                <motion.div
                  key="travel-info"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="space-y-6"
                >
                  <h2 className="text-2xl font-bold dark:text-white">Travel Information</h2>

                  {/* Visa Info */}
                  <div className="card p-6">
                    <div className="flex items-start gap-4">
                      <div className="w-12 h-12 rounded-xl bg-blue-100 flex items-center justify-center flex-shrink-0">
                        <Globe className="w-6 h-6 text-blue-600" />
                      </div>
                      <div>
                        <h3 className="font-bold text-lg mb-2 dark:text-white">Visa Requirements</h3>
                        <p className="text-gray-600 dark:text-gray-400 text-sm leading-relaxed">
                          {destination.visa_info || 'Many countries offer visa on arrival or e-visa services for tourists visiting this destination. Please check with your local embassy for the most up-to-date requirements specific to your nationality.'}
                        </p>
                        <div className="mt-3 flex items-center gap-2 text-xs text-blue-600">
                          <Info className="w-3.5 h-3.5" />
                          Always verify requirements before travel
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Safety Info */}
                  <div className="card p-6">
                    <div className="flex items-start gap-4">
                      <div className="w-12 h-12 rounded-xl bg-emerald-100 flex items-center justify-center flex-shrink-0">
                        <Shield className="w-6 h-6 text-emerald-600" />
                      </div>
                      <div>
                        <h3 className="font-bold text-lg mb-2 dark:text-white">Safety Information</h3>
                        <p className="text-gray-600 dark:text-gray-400 text-sm leading-relaxed">
                          {destination.safety_info || 'This destination is generally considered safe for tourists. As with any travel, exercise common sense, keep valuables secure, and stay aware of your surroundings. It is recommended to have travel insurance.'}
                        </p>
                        <div className="mt-3 flex gap-4">
                          <span className="badge-success text-xs flex items-center gap-1">
                            <Shield className="w-3 h-3" /> Safe for travelers
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Language & Communication */}
                  <div className="card p-6">
                    <div className="flex items-start gap-4">
                      <div className="w-12 h-12 rounded-xl bg-purple-100 flex items-center justify-center flex-shrink-0">
                        <MessageSquare className="w-6 h-6 text-purple-600" />
                      </div>
                      <div>
                        <h3 className="font-bold text-lg mb-2 dark:text-white">Language & Communication</h3>
                        <p className="text-gray-600 dark:text-gray-400 text-sm leading-relaxed">
                          {destination.language_info || 'English is widely spoken in tourist areas. Local languages vary by region. Translation apps can be helpful for off-the-beaten-path exploration.'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Practical Info Grid */}
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="card p-5 flex items-center gap-3">
                      <Wifi className="w-5 h-5 text-gray-400" />
                      <div>
                        <p className="font-semibold text-sm dark:text-white">Internet</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">WiFi available in most hotels and cafes</p>
                      </div>
                    </div>
                    <div className="card p-5 flex items-center gap-3">
                      <Phone className="w-5 h-5 text-gray-400" />
                      <div>
                        <p className="font-semibold text-sm dark:text-white">Emergency</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">Local emergency services available</p>
                      </div>
                    </div>
                    <div className="card p-5 flex items-center gap-3">
                      <CreditCard className="w-5 h-5 text-gray-400" />
                      <div>
                        <p className="font-semibold text-sm dark:text-white">Payments</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">{destination.currency || 'KES'} - Cards accepted in major areas</p>
                      </div>
                    </div>
                    <div className="card p-5 flex items-center gap-3">
                      <Clock className="w-5 h-5 text-gray-400" />
                      <div>
                        <p className="font-semibold text-sm dark:text-white">Best Visit Time</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">{weather?.best_time_to_visit || 'Year round'}</p>
                      </div>
                    </div>
                  </div>

                  {/* Safety Tips */}
                  <div className="card p-6 bg-amber-50 dark:bg-amber-900/20 border border-amber-100 dark:border-amber-800">
                    <div className="flex items-start gap-3">
                      <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                      <div>
                        <h3 className="font-bold text-sm text-amber-800 dark:text-amber-300 mb-2">Travel Tips</h3>
                        <ul className="text-sm text-amber-700 dark:text-amber-400 space-y-1.5">
                          <li className="flex items-start gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-1.5 flex-shrink-0" />
                            Keep copies of important documents (passport, visa) in digital and physical form
                          </li>
                          <li className="flex items-start gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-1.5 flex-shrink-0" />
                            Register with your embassy before traveling
                          </li>
                          <li className="flex items-start gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-1.5 flex-shrink-0" />
                            Purchase comprehensive travel insurance covering medical emergencies
                          </li>
                          <li className="flex items-start gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-1.5 flex-shrink-0" />
                            Research local customs and dress codes to show respect
                          </li>
                        </ul>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* Reviews Tab */}
              {activeInfoTab === 'reviews' && (
                <motion.div
                  key="reviews"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="space-y-6"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <h2 className="text-2xl font-bold dark:text-white">Traveler Reviews</h2>
                    <div className="flex gap-2">
                      <select
                        value={reviewSort}
                        onChange={(e) => setReviewSort(e.target.value as any)}
                        className="input-field py-2 text-sm w-auto"
                      >
                        <option value="newest">Newest First</option>
                        <option value="highest">Highest Rated</option>
                        <option value="lowest">Lowest Rated</option>
                      </select>
                      <button
                        onClick={() => setShowReviewForm(!showReviewForm)}
                        className="btn-primary text-sm py-2 px-4 flex items-center gap-2"
                      >
                        <MessageSquare className="w-4 h-4" />
                        Write Review
                      </button>
                    </div>
                  </div>

                  {/* Rating Summary */}
                  {reviews.length > 0 && (
                    <div className="card p-6">
                      <div className="flex flex-col md:flex-row gap-8 items-center">
                        <div className="text-center flex-shrink-0">
                          <div className="text-5xl font-bold text-teal-600 dark:text-teal-400 mb-1">{averageRating}</div>
                          <div className="flex gap-1 justify-center mb-1">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                className={`w-5 h-5 ${s <= Math.round(averageRating) ? 'text-amber-400 fill-current' : 'text-gray-200 dark:text-gray-600'}`}
                              />
                            ))}
                          </div>
                          <p className="text-sm text-gray-500 dark:text-gray-400">{reviewCount} reviews</p>
                        </div>
                        <div className="flex-1 space-y-2 w-full">
                          {ratingDistribution.map(({ star, count, percentage }) => (
                            <div key={star} className="flex items-center gap-3">
                              <span className="text-sm font-medium w-4 dark:text-gray-300">{star}</span>
                              <Star className="w-4 h-4 text-amber-400 fill-current" />
                              <div className="flex-1 h-2.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                                <motion.div
                                  initial={{ width: 0 }}
                                  animate={{ width: `${percentage}%` }}
                                  transition={{ duration: 0.8, delay: (5 - star) * 0.1 }}
                                  className="h-full bg-amber-400 rounded-full"
                                />
                              </div>
                              <span className="text-sm text-gray-500 dark:text-gray-400 w-8 text-right">{count}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Write Review Form */}
                  <AnimatePresence>
                    {showReviewForm && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden"
                      >
                        <form onSubmit={handleSubmitReview} className="card p-6 border border-teal-100 dark:border-teal-800">
                          <h3 className="font-bold text-lg mb-4 dark:text-white">Write Your Review</h3>
                          <div className="space-y-4">
                            <div>
                              <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Rating</label>
                              <div className="flex gap-2">
                                {[1, 2, 3, 4, 5].map((s) => (
                                  <button
                                    key={s}
                                    type="button"
                                    onClick={() => setReviewForm({ ...reviewForm, rating: s })}
                                    className="transition-transform hover:scale-125"
                                  >
                                    <Star
                                      className={`w-8 h-8 ${
                                        s <= reviewForm.rating
                                          ? 'text-amber-400 fill-current'
                                          : 'text-gray-200 dark:text-gray-600 hover:text-amber-200'
                                      }`}
                                    />
                                  </button>
                                ))}
                                <span className="ml-2 text-sm text-gray-500 self-center">
                                  {reviewForm.rating === 5 ? 'Excellent' : reviewForm.rating === 4 ? 'Great' : reviewForm.rating === 3 ? 'Good' : reviewForm.rating === 2 ? 'Fair' : 'Poor'}
                                </span>
                              </div>
                            </div>
                            <div>
                              <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Title</label>
                              <input
                                type="text"
                                placeholder="Summarize your experience"
                                className={`input-field ${reviewErrors.title ? 'border-red-400 dark:border-red-500' : ''}`}
                                required
                                minLength={3}
                                maxLength={100}
                                value={reviewForm.title}
                                onChange={(e) => { setReviewForm({ ...reviewForm, title: e.target.value }); setReviewErrors((prev) => ({ ...prev, title: undefined })) }}
                              />
                              <div className="flex justify-between mt-1">
                                {reviewErrors.title ? (
                                  <p className="text-xs text-red-500">{reviewErrors.title}</p>
                                ) : <span />}
                                <p className="text-xs text-gray-400">{reviewForm.title.length}/100</p>
                              </div>
                            </div>
                            <div>
                              <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Your Review</label>
                              <textarea
                                placeholder="Share details about your experience, tips for other travelers..."
                                className="input-field min-h-[120px] resize-y"
                                required
                                value={reviewForm.content}
                                onChange={(e) => { setReviewForm({ ...reviewForm, content: e.target.value }); setReviewErrors((prev) => ({ ...prev, content: undefined })) }}
                              />
                              <div className="flex justify-between mt-1">
                                {reviewErrors.content ? (
                                  <p className="text-xs text-red-500">{reviewErrors.content}</p>
                                ) : <span />}
                                <p className="text-xs text-gray-400">{reviewForm.content.length}/500 characters</p>
                              </div>
                            </div>
                            {submitReview.isError && (
                              <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-300 text-sm">
                                {(submitReview.error as any)?.response?.data?.detail || 'Failed to submit review. Please log in and try again.'}
                              </div>
                            )}
                            <div className="flex gap-3">
                              <button
                                type="button"
                                onClick={() => setShowReviewForm(false)}
                                className="px-4 py-2 rounded-lg border-2 border-gray-300 dark:border-gray-600 font-semibold hover:bg-gray-50 dark:hover:bg-gray-700 text-sm dark:text-gray-300"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                disabled={submitReview.isPending}
                                className="btn-primary text-sm flex items-center gap-2"
                              >
                                {submitReview.isPending ? (
                                  <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    Submitting...
                                  </>
                                ) : (
                                  'Submit Review'
                                )}
                              </button>
                            </div>
                          </div>
                        </form>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Review List */}
                  {reviewsLoading ? (
                    <div className="space-y-4">
                      {[1, 2, 3].map((i) => (
                        <div key={i} className="card p-6 animate-pulse dark:bg-gray-800">
                          <div className="flex items-center gap-4 mb-4">
                            <div className="w-12 h-12 bg-gray-200 dark:bg-gray-700 rounded-full" />
                            <div className="space-y-2 flex-1">
                              <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-32" />
                              <div className="h-3 bg-gray-200 dark:bg-gray-700 rounded w-24" />
                            </div>
                          </div>
                          <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-full" />
                          <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-3/4 mt-2" />
                        </div>
                      ))}
                    </div>
                  ) : sortedReviews.length > 0 ? (
                    <div className="space-y-4">
                      {sortedReviews.map((review: any, index: number) => (
                        <motion.div
                          key={review.id}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: index * 0.05 }}
                          className="card p-6 hover:shadow-card-lg transition-shadow"
                        >
                          <div className="flex items-start gap-4 mb-3">
                            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-teal-400 to-emerald-500 flex items-center justify-center flex-shrink-0">
                              <span className="text-white font-semibold text-lg">
                                {(review.user_name || review.user_id || 'U').toString().charAt(0).toUpperCase()}
                              </span>
                            </div>
                            <div className="flex-1">
                              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-1">
                                <div>
                                  <h3 className="font-bold dark:text-white">{review.title || 'Review'}</h3>
                                  <p className="text-sm text-gray-500 dark:text-gray-400">
                                    {review.user_name || 'Traveler'} --{' '}
                                    {review.created_at
                                      ? new Date(review.created_at).toLocaleDateString('en-US', {
                                          year: 'numeric',
                                          month: 'long',
                                          day: 'numeric',
                                        })
                                      : ''}
                                  </p>
                                </div>
                                <div className="flex gap-0.5">
                                  {Array(5).fill(0).map((_: any, i: number) => (
                                    <Star
                                      key={i}
                                      className={`w-4 h-4 ${
                                        i < (review.rating || 0) ? 'text-amber-400 fill-current' : 'text-gray-200 dark:text-gray-600'
                                      }`}
                                    />
                                  ))}
                                </div>
                              </div>
                            </div>
                          </div>
                          <p className="text-gray-700 dark:text-gray-300 leading-relaxed">{review.content}</p>
                          <div className="flex items-center gap-4 mt-4 pt-3 border-t dark:border-gray-700">
                            <button className="flex items-center gap-1.5 text-sm text-gray-500 dark:text-gray-400 hover:text-teal-600 transition-colors">
                              <ThumbsUp className="w-4 h-4" />
                              Helpful
                            </button>
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  ) : (
                    <div className="card p-10 text-center dark:bg-gray-800">
                      <MessageSquare className="w-12 h-12 text-gray-300 dark:text-gray-600 mx-auto mb-3" />
                      <p className="text-gray-500 dark:text-gray-400 font-semibold mb-1">No reviews yet</p>
                      <p className="text-gray-400 dark:text-gray-500 text-sm mb-4">Be the first to review this destination!</p>
                      <button
                        onClick={() => setShowReviewForm(true)}
                        className="btn-primary text-sm"
                      >
                        Write the First Review
                      </button>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Sidebar */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5 }}
            className="lg:col-span-1"
          >
            <div className="sticky top-16 space-y-6">
              {/* Booking Card */}
              <div className="card overflow-hidden">
                <div className="bg-gradient-brand p-6 text-center text-white">
                  <p className="text-sm text-teal-100 mb-1">Starting from</p>
                  <div className="text-4xl font-bold mb-1">
                    KES {destination.price_from?.toLocaleString()}
                  </div>
                  <div className="text-teal-100 text-sm">per night</div>
                </div>

                <div className="p-6">
                  <Link
                    to={`/booking?destination=${destination.id}&name=${encodeURIComponent(destination.name)}`}
                    className="btn-primary w-full text-center block mb-3 flex items-center justify-center gap-2 group"
                  >
                    <Plane className="w-5 h-5 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 transition-transform" />
                    Book Now
                  </Link>

                  <button
                    onClick={handleToggleWishlist}
                    disabled={addToWishlist.isPending || removeFromWishlist.isPending}
                    className="btn-secondary w-full flex items-center justify-center gap-2"
                  >
                    <Heart className={`w-5 h-5 ${liked ? 'fill-current text-red-500' : ''}`} />
                    {liked ? 'Saved to Wishlist' : 'Save for Later'}
                  </button>

                  <hr className="my-5 dark:border-gray-700" />

                  <div className="space-y-3 text-sm">
                    <div className="flex justify-between items-center">
                      <span className="text-gray-600 dark:text-gray-400 flex items-center gap-2">
                        <MapPin className="w-4 h-4" /> Country
                      </span>
                      <span className="font-semibold dark:text-white">{destination.country}</span>
                    </div>
                    {destination.category && (
                      <div className="flex justify-between items-center">
                        <span className="text-gray-600 dark:text-gray-400 flex items-center gap-2">
                          <Umbrella className="w-4 h-4" /> Category
                        </span>
                        <span className="font-semibold dark:text-white">{destination.category}</span>
                      </div>
                    )}
                    <div className="flex justify-between items-center">
                      <span className="text-gray-600 dark:text-gray-400 flex items-center gap-2">
                        <CreditCard className="w-4 h-4" /> Currency
                      </span>
                      <span className="font-semibold dark:text-white">{destination.currency || 'KES'}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-gray-600 dark:text-gray-400 flex items-center gap-2">
                        <Users className="w-4 h-4" /> Reviews
                      </span>
                      <span className="font-semibold dark:text-white">{reviewCount}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Quick Facts */}
              <div className="card p-6">
                <h3 className="font-bold mb-4 flex items-center gap-2 dark:text-white">
                  <Info className="w-4 h-4 text-teal-600" />
                  Quick Facts
                </h3>
                <div className="space-y-3">
                  <div className="flex items-center gap-3 text-sm">
                    <Clock className="w-5 h-5 text-gray-400" />
                    <span className="text-gray-600 dark:text-gray-400">Best visited: {weather?.best_time_to_visit || 'Year round'}</span>
                  </div>
                  <div className="flex items-center gap-3 text-sm">
                    <Shield className="w-5 h-5 text-gray-400" />
                    <span className="text-gray-600 dark:text-gray-400">Safe for travelers</span>
                  </div>
                  <div className="flex items-center gap-3 text-sm">
                    <Plane className="w-5 h-5 text-gray-400" />
                    <span className="text-gray-600 dark:text-gray-400">Visa on arrival for many countries</span>
                  </div>
                  <div className="flex items-center gap-3 text-sm">
                    <Wifi className="w-5 h-5 text-gray-400" />
                    <span className="text-gray-600 dark:text-gray-400">Good internet connectivity</span>
                  </div>
                </div>
              </div>

              {/* Save with TravelSaver */}
              <div className="card p-6 bg-gradient-to-br from-teal-50 to-emerald-50 dark:from-teal-900/20 dark:to-emerald-900/20 border border-teal-100 dark:border-teal-800">
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-10 h-10 rounded-xl bg-teal-100 flex items-center justify-center">
                    <PiggyBank className="w-5 h-5 text-teal-600" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm dark:text-white">Save for this trip</h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400">Start a savings goal</p>
                  </div>
                </div>
                <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                  Create a savings goal for {destination.name} and earn 5% annual interest while you save.
                </p>
                <Link
                  to="/savings"
                  className="text-teal-600 font-semibold text-sm flex items-center gap-1 hover:text-teal-700 transition-colors"
                >
                  Start Saving <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Related Destinations */}
        {relatedDestinations.length > 0 && (
          <motion.section
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="mt-16 pt-16 border-t dark:border-gray-700"
          >
            <div className="flex items-center justify-between mb-8">
              <h2 className="text-2xl md:text-3xl font-bold dark:text-white">You Might Also Like</h2>
              <Link to="/destinations" className="text-teal-600 font-semibold text-sm hover:underline flex items-center gap-1">
                View All <ChevronRight className="w-4 h-4" />
              </Link>
            </div>
            <div className="grid md:grid-cols-3 gap-6">
              {relatedDestinations.map((dest: any, index: number) => (
                <motion.div
                  key={dest.id}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: index * 0.1 }}
                  whileHover={{ y: -6 }}
                >
                  <Link
                    to={`/destinations/${dest.id}`}
                    className="card overflow-hidden group block"
                  >
                    <div className="relative h-48 overflow-hidden">
                      {dest.images?.[0] ? (
                        <img
                          src={(dest.images[0]?.url || dest.images[0])}
                          alt={dest.name}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-teal-400 to-emerald-500 flex items-center justify-center">
                          <MapPin className="w-12 h-12 text-white opacity-50" />
                        </div>
                      )}
                      <div className="absolute top-3 right-3 bg-white/90 backdrop-blur-sm rounded-full px-2 py-1 flex items-center gap-1">
                        <Star className="w-3 h-3 text-amber-400 fill-current" />
                        <span className="text-xs font-bold">{dest.rating}</span>
                      </div>
                    </div>
                    <div className="p-4">
                      <h3 className="font-bold mb-1 group-hover:text-teal-700 transition-colors dark:text-white">{dest.name}</h3>
                      <p className="text-sm text-gray-500 dark:text-gray-400 mb-2 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" /> {dest.country}
                      </p>
                      <div className="text-xl font-bold text-teal-600">
                        KES {dest.price_from?.toLocaleString()}
                        <span className="text-sm font-normal text-gray-500 dark:text-gray-400"> /night</span>
                      </div>
                    </div>
                  </Link>
                </motion.div>
              ))}
            </div>
          </motion.section>
        )}
      </div>

      {/* Gallery Modal */}
      <AnimatePresence>
        {showGalleryModal && images.length > 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/95 z-50 flex flex-col"
          >
            {/* Top bar */}
            <div className="flex items-center justify-between p-4 text-white">
              <span className="text-sm font-medium">
                {selectedImage + 1} / {images.length} -- {destination.name}
              </span>
              <button
                onClick={() => setShowGalleryModal(false)}
                className="p-2 rounded-full hover:bg-white/10 transition-colors"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Image */}
            <div className="flex-1 flex items-center justify-center relative px-4" onClick={() => setShowGalleryModal(false)}>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  setSelectedImage((prev) => (prev - 1 + images.length) % images.length)
                }}
                className="absolute left-4 text-white p-3 rounded-full hover:bg-white/10 transition-colors z-10"
              >
                <ChevronLeft className="w-8 h-8" />
              </button>
              <AnimatePresence mode="wait">
                <motion.img
                  key={selectedImage}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.2 }}
                  src={images[selectedImage]}
                  alt={`${destination.name} gallery`}
                  className="max-w-full max-h-[75vh] object-contain rounded-lg"
                  onClick={(e) => e.stopPropagation()}
                />
              </AnimatePresence>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  setSelectedImage((prev) => (prev + 1) % images.length)
                }}
                className="absolute right-4 text-white p-3 rounded-full hover:bg-white/10 transition-colors z-10"
              >
                <ChevronRight className="w-8 h-8" />
              </button>
            </div>

            {/* Thumbnail strip */}
            <div className="p-4">
              <div className="flex gap-2 justify-center overflow-x-auto max-w-3xl mx-auto">
                {images.map((image: string, index: number) => (
                  <button
                    key={index}
                    onClick={() => setSelectedImage(index)}
                    className={`flex-shrink-0 w-16 h-16 rounded-lg overflow-hidden transition-all ${
                      selectedImage === index
                        ? 'ring-2 ring-white scale-110'
                        : 'opacity-50 hover:opacity-80'
                    }`}
                  >
                    <img src={image} alt={`Thumbnail ${index + 1}`} loading="lazy" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
