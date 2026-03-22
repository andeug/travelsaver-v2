import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Heart, MapPin, Star, Compass, ArrowRight } from 'lucide-react'
import { SEOHead } from '../components/shared/SEOHead'
import { wishlistApi } from '../services/api'

type SortOption = 'date_added' | 'price' | 'rating'

const containerVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.08 } },
}

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 },
}

export function WishlistPage() {
  const queryClient = useQueryClient()
  const [sortBy, setSortBy] = useState<SortOption>('date_added')

  const { data, isLoading } = useQuery({
    queryKey: ['wishlist'],
    queryFn: () => wishlistApi.list(),
  })

  const removeMutation = useMutation({
    mutationFn: (destinationId: string) => wishlistApi.remove(destinationId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wishlist'] })
      queryClient.invalidateQueries({ queryKey: ['wishlist-ids'] })
    },
  })

  const wishlistRaw = data?.data
  const rawItems: any[] = Array.isArray(wishlistRaw)
    ? wishlistRaw
    : Array.isArray(wishlistRaw?.items)
    ? wishlistRaw.items
    : []

  const sorted = [...rawItems].sort((a: any, b: any) => {
    if (sortBy === 'price') return (a.price_from ?? 0) - (b.price_from ?? 0)
    if (sortBy === 'rating') return (b.rating ?? 0) - (a.rating ?? 0)
    // date_added: keep original order (most recent first from API)
    return 0
  })

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <SEOHead
        title="My Wishlist"
        description="Your saved destinations on TravelSaver. Plan your next adventure!"
      />

      {/* Header */}
      <div className="bg-gradient-brand-light dark:bg-gray-800 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
            <h1 className="text-4xl font-bold mb-2 text-gray-900 dark:text-white flex items-center gap-3">
              <Heart className="w-9 h-9 text-rose-500 fill-current" />
              My Wishlist
            </h1>
            <p className="text-xl text-gray-600 dark:text-gray-300">
              {sorted.length > 0
                ? `${sorted.length} saved destination${sorted.length !== 1 ? 's' : ''}`
                : 'Your saved destinations will appear here'}
            </p>
          </motion.div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {isLoading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="bg-white dark:bg-gray-800 rounded-xl overflow-hidden animate-pulse">
                <div className="h-48 bg-gray-200 dark:bg-gray-700" />
                <div className="p-5 space-y-3">
                  <div className="h-5 bg-gray-200 dark:bg-gray-700 rounded w-3/4" />
                  <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-1/2" />
                  <div className="h-8 bg-gray-200 dark:bg-gray-700 rounded w-1/3" />
                </div>
              </div>
            ))}
          </div>
        ) : sorted.length > 0 ? (
          <>
            {/* Sort Controls */}
            <div className="flex justify-between items-center mb-8">
              <p className="text-gray-600 dark:text-gray-400">
                {sorted.length} destination{sorted.length !== 1 ? 's' : ''}
              </p>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="px-4 py-2 border-2 border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white rounded-lg focus:border-teal-600 focus:outline-none"
              >
                <option value="date_added">Date Added</option>
                <option value="price">Price: Low to High</option>
                <option value="rating">Rating: High to Low</option>
              </select>
            </div>

            {/* Grid */}
            <motion.div
              variants={containerVariants}
              initial="hidden"
              animate="visible"
              className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6"
            >
              <AnimatePresence>
                {sorted.map((dest: any) => (
                  <motion.div
                    key={dest.id}
                    variants={itemVariants}
                    exit={{ opacity: 0, scale: 0.9 }}
                    layout
                    className="bg-white dark:bg-gray-800 rounded-xl overflow-hidden shadow-sm dark:shadow-gray-900/30 group hover:shadow-lg transition-shadow dark:border dark:border-gray-700"
                  >
                    <div className="relative h-48 overflow-hidden">
                      {dest.images?.[0] ? (
                        <img
                          src={(dest.images[0]?.url || dest.images[0])}
                          alt={dest.name}
                          className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-teal-400 to-emerald-500 flex items-center justify-center">
                          <MapPin className="w-12 h-12 text-white opacity-50" />
                        </div>
                      )}
                      {/* Remove from wishlist */}
                      <button
                        onClick={() => removeMutation.mutate(dest.id)}
                        className="absolute top-3 right-3 p-2 bg-white/90 dark:bg-gray-900/80 backdrop-blur-sm rounded-full hover:bg-white dark:hover:bg-gray-900 transition-colors shadow-sm"
                        title="Remove from wishlist"
                      >
                        <Heart className="w-5 h-5 text-rose-500 fill-current" />
                      </button>
                      {/* Rating badge */}
                      <div className="absolute top-3 left-3 bg-white/90 dark:bg-gray-900/80 backdrop-blur-sm rounded-full px-2.5 py-1 flex items-center gap-1">
                        <Star className="w-3.5 h-3.5 text-amber-400 fill-current" />
                        <span className="text-sm font-semibold text-gray-900 dark:text-white">{dest.rating ?? 'N/A'}</span>
                      </div>
                    </div>
                    <div className="p-5">
                      <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-1">{dest.name}</h3>
                      <p className="text-sm text-gray-500 dark:text-gray-400 flex items-center gap-1 mb-3">
                        <MapPin className="w-3.5 h-3.5" />
                        {dest.country}
                      </p>
                      <div className="flex items-end justify-between">
                        <div>
                          <div className="text-2xl font-bold text-teal-600 dark:text-teal-400">
                            KES {dest.price_from?.toLocaleString()}
                          </div>
                          <div className="text-xs text-gray-500 dark:text-gray-400">per night</div>
                        </div>
                        <Link
                          to={`/destinations/${dest.id}`}
                          className="btn-primary text-sm py-2 px-4"
                        >
                          Book Now
                        </Link>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </motion.div>
          </>
        ) : (
          /* Empty State */
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center py-20"
          >
            <div className="inline-flex p-6 bg-gray-100 dark:bg-gray-800 rounded-full mb-6">
              <Compass className="w-16 h-16 text-gray-400 dark:text-gray-500" />
            </div>
            <h2 className="text-2xl font-bold text-gray-800 dark:text-white mb-3">
              No saved destinations yet
            </h2>
            <p className="text-gray-600 dark:text-gray-400 mb-8 max-w-md mx-auto">
              Explore our destinations and tap the heart icon to save your favorites here!
            </p>
            <Link
              to="/destinations"
              className="btn-primary inline-flex items-center gap-2"
            >
              Explore Destinations
              <ArrowRight className="w-4 h-4" />
            </Link>
          </motion.div>
        )}
      </div>
    </div>
  )
}
