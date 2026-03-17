import { useState } from 'react'
import { Link } from 'react-router-dom'
import { SEOHead } from '../components/shared/SEOHead'
import { TestimonialsCarousel } from '../components/shared/TestimonialsCarousel'
import { motion } from 'framer-motion'
import { useQuery } from '@tanstack/react-query'
import { Search, Filter, MapPin, Star } from 'lucide-react'
import { destinationsApi } from '../services/api'

const destinationTestimonials = [
  {
    name: 'Sarah Chen',
    role: 'Software Engineer',
    content: 'TravelSaver helped me discover amazing destinations I never knew existed. The reviews and guides made planning effortless!',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=sarah',
    rating: 5,
    destination: 'Tokyo, Japan',
  },
  {
    name: 'Marcus Johnson',
    role: 'Marketing Manager',
    content: 'Found incredible hidden gems through TravelSaver. The destination filters and budget tools are a game changer.',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=marcus',
    rating: 5,
    destination: 'Zanzibar, Tanzania',
  },
  {
    name: 'Emma Rodriguez',
    role: 'Designer',
    content: 'From browsing destinations to booking, the whole experience is seamless. Mombasa was even better than we imagined!',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=emma',
    rating: 5,
    destination: 'Mombasa, Kenya',
  },
  {
    name: 'David Okafor',
    role: 'Entrepreneur',
    content: 'The detailed destination pages with local tips and pricing helped me plan the perfect Cape Town getaway.',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=david',
    rating: 5,
    destination: 'Cape Town, South Africa',
  },
]

export function DestinationsPage() {
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCountry, setSelectedCountry] = useState('')
  const [budgetRange, setBudgetRange] = useState([0, 500000])
  const [sortBy, setSortBy] = useState('popular')
  const [showFilters, setShowFilters] = useState(false)

  const { data, isLoading } = useQuery({
    queryKey: ['destinations', searchQuery, selectedCountry],
    queryFn: () => destinationsApi.list({ search: searchQuery || undefined, limit: 50 }),
  })

  const destRaw = data?.data
  const allDestinations: any[] = Array.isArray(destRaw)
    ? destRaw
    : Array.isArray(destRaw?.items)
    ? destRaw.items
    : []

  // Extract unique countries for the filter sidebar
  const countries = Array.from(new Set(allDestinations.map((d: any) => d.country).filter(Boolean))).sort()

  let filtered = allDestinations.filter((dest: any) => {
    const matchesCountry = !selectedCountry || dest.country === selectedCountry
    const price = dest.price_per_night ?? 0
    const matchesPrice = price >= budgetRange[0] && price <= budgetRange[1]
    return matchesCountry && matchesPrice
  })

  if (sortBy === 'price') {
    filtered = [...filtered].sort((a: any, b: any) => (a.price_per_night ?? 0) - (b.price_per_night ?? 0))
  } else if (sortBy === 'rating') {
    filtered = [...filtered].sort((a: any, b: any) => (b.rating ?? 0) - (a.rating ?? 0))
  } else if (sortBy === 'trending') {
    filtered = [...filtered].sort((a: any, b: any) => (b.review_count ?? 0) - (a.review_count ?? 0))
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <SEOHead
        title="Destinations"
        description="Explore amazing travel destinations across Kenya and beyond. Find the perfect getaway and start saving with TravelSaver."
      />
      {/* Header */}
      <div className="bg-gradient-brand-light dark:bg-gray-800 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h1 className="text-4xl font-bold mb-4 dark:text-white">Explore Destinations</h1>
          <p className="text-xl text-gray-600 dark:text-gray-300">Find your next adventure among our incredible destinations</p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="flex gap-8">
          {/* Sidebar Filters */}
          <div className={`${showFilters ? 'block' : 'hidden'} md:block w-full md:w-64 space-y-6`}>
            {/* Search */}
            <div>
              <label className="block text-sm font-semibold mb-3 dark:text-gray-200">Search</label>
              <div className="relative">
                <Search className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search destinations..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="input-field pl-10 dark:bg-gray-700 dark:text-white dark:border-gray-600"
                />
              </div>
            </div>

            {/* Country Filter */}
            <div>
              <label className="block text-sm font-semibold mb-3 dark:text-gray-200">Country</label>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                <button
                  onClick={() => setSelectedCountry('')}
                  className={`block w-full text-left px-4 py-2 rounded-lg transition-colors ${
                    selectedCountry === '' ? 'bg-teal-100 text-teal-700 dark:bg-teal-900 dark:text-teal-300' : 'hover:bg-gray-100 dark:hover:bg-gray-700 dark:text-gray-300'
                  }`}
                >
                  All Countries
                </button>
                {countries.map((country) => (
                  <button
                    key={country}
                    onClick={() => setSelectedCountry(country)}
                    className={`block w-full text-left px-4 py-2 rounded-lg transition-colors ${
                      selectedCountry === country ? 'bg-teal-100 text-teal-700 dark:bg-teal-900 dark:text-teal-300' : 'hover:bg-gray-100 dark:hover:bg-gray-700 dark:text-gray-300'
                    }`}
                  >
                    {country}
                  </button>
                ))}
              </div>
            </div>

            {/* Budget Filter */}
            <div>
              <label className="block text-sm font-semibold mb-3 dark:text-gray-200">Budget Range (per night)</label>
              <div className="space-y-4">
                <div>
                  <label className="text-xs text-gray-600 dark:text-gray-400">Min: KES {budgetRange[0].toLocaleString()}</label>
                  <input
                    type="range"
                    min="0"
                    max="500000"
                    step="5000"
                    value={budgetRange[0]}
                    onChange={(e) => setBudgetRange([Number(e.target.value), budgetRange[1]])}
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-600 dark:text-gray-400">Max: KES {budgetRange[1].toLocaleString()}</label>
                  <input
                    type="range"
                    min="0"
                    max="500000"
                    step="5000"
                    value={budgetRange[1]}
                    onChange={(e) => setBudgetRange([budgetRange[0], Number(e.target.value)])}
                    className="w-full"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Main Content */}
          <div className="flex-1">
            {/* Sort Bar */}
            <div className="flex justify-between items-center mb-8 flex-wrap gap-4">
              <div className="text-gray-600 dark:text-gray-400">
                {isLoading ? 'Loading destinations...' : `Showing ${filtered.length} destinations`}
              </div>
              <div className="flex gap-2 flex-wrap">
                <button
                  onClick={() => setShowFilters(!showFilters)}
                  className="md:hidden flex items-center gap-2 px-4 py-2 border-2 border-teal-600 text-teal-600 rounded-lg hover:bg-teal-50 dark:text-teal-400 dark:border-teal-500 dark:hover:bg-teal-900/20"
                >
                  <Filter className="w-4 h-4" />
                  Filters
                </button>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="px-4 py-2 border-2 border-gray-200 rounded-lg focus:border-teal-600 focus:outline-none dark:bg-gray-700 dark:text-white dark:border-gray-600"
                >
                  <option value="popular">Popular</option>
                  <option value="price">Price: Low to High</option>
                  <option value="rating">Rating: High to Low</option>
                  <option value="trending">Trending</option>
                </select>
              </div>
            </div>

            {/* Loading State */}
            {isLoading ? (
              <div className="grid md:grid-cols-2 gap-8">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div key={i} className="card overflow-hidden animate-pulse flex flex-col dark:bg-gray-800">
                    <div className="h-56 bg-gray-200 dark:bg-gray-700" />
                    <div className="p-6 space-y-3">
                      <div className="h-6 bg-gray-200 dark:bg-gray-700 rounded w-3/4" />
                      <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-1/2" />
                      <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-full" />
                      <div className="grid grid-cols-2 gap-3 py-3">
                        <div className="h-10 bg-gray-200 dark:bg-gray-700 rounded" />
                        <div className="h-10 bg-gray-200 dark:bg-gray-700 rounded" />
                        <div className="h-10 bg-gray-200 dark:bg-gray-700 rounded" />
                        <div className="h-10 bg-gray-200 dark:bg-gray-700 rounded" />
                      </div>
                      <div className="flex justify-between items-center">
                        <div className="h-8 bg-gray-200 dark:bg-gray-700 rounded w-1/3" />
                        <div className="h-10 bg-gray-200 dark:bg-gray-700 rounded w-1/4" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : filtered.length > 0 ? (
              /* Destination Grid */
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.3 }}
                className="grid md:grid-cols-2 gap-8"
              >
                {filtered.map((destination: any, index: number) => (
                  <motion.div
                    key={destination.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3, delay: index * 0.05 }}
                    className="card card-hover overflow-hidden group flex flex-col dark:border dark:border-gray-700"
                  >
                    <div className="relative h-56 overflow-hidden">
                      {destination.images?.[0] ? (
                        <img
                          src={destination.images[0]}
                          alt={destination.name}
                          className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-teal-400 to-emerald-500 flex items-center justify-center">
                          <MapPin className="w-16 h-16 text-white opacity-50" />
                        </div>
                      )}
                      <div className="absolute top-4 right-4 bg-white rounded-full px-3 py-1 flex items-center gap-1">
                        <Star className="w-4 h-4 text-amber-400 fill-current" />
                        <span className="font-semibold text-sm">{destination.rating ?? 'N/A'}</span>
                      </div>
                      {destination.category && (
                        <div className="absolute bottom-4 left-4 flex gap-2 flex-wrap">
                          <span className="badge-primary text-xs">
                            {destination.category}
                          </span>
                          {destination.is_featured && (
                            <span className="badge-primary text-xs bg-amber-100 text-amber-700">
                              Featured
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="p-6 flex flex-col flex-grow">
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <h3 className="text-xl font-semibold dark:text-white">{destination.name}</h3>
                          <p className="text-sm text-gray-500 dark:text-gray-400 flex items-center gap-1">
                            <MapPin className="w-4 h-4" />
                            {destination.country}
                          </p>
                        </div>
                      </div>
                      <p className="text-gray-600 dark:text-gray-400 text-sm mb-4 flex-grow line-clamp-2">{destination.description}</p>

                      <div className="grid grid-cols-2 gap-3 mb-4 py-3 border-t border-b border-gray-200 dark:border-gray-700">
                        <div>
                          <div className="text-xs text-gray-500 dark:text-gray-400">Category</div>
                          <div className="font-semibold text-sm dark:text-gray-200">{destination.category || 'General'}</div>
                        </div>
                        <div>
                          <div className="text-xs text-gray-500 dark:text-gray-400">Currency</div>
                          <div className="font-semibold text-sm dark:text-gray-200">{destination.currency || 'KES'}</div>
                        </div>
                        <div>
                          <div className="text-xs text-gray-500 dark:text-gray-400">Rating</div>
                          <div className="font-semibold text-sm dark:text-gray-200">{destination.rating ?? 'N/A'}</div>
                        </div>
                        <div>
                          <div className="text-xs text-gray-500 dark:text-gray-400">Reviews</div>
                          <div className="font-semibold text-sm dark:text-gray-200">{destination.review_count ?? 0}</div>
                        </div>
                      </div>

                      <div className="flex justify-between items-center">
                        <div>
                          <div className="text-3xl font-bold text-teal-600">
                            KES {destination.price_per_night?.toLocaleString()}
                          </div>
                          <div className="text-xs text-gray-500 dark:text-gray-400">per night</div>
                        </div>
                        <Link
                          to={`/destinations/${destination.id}`}
                          className="btn-primary text-sm"
                        >
                          Details
                        </Link>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </motion.div>
            ) : (
              <div className="text-center py-12">
                <MapPin className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <h3 className="text-2xl font-semibold text-gray-800 dark:text-gray-200 mb-2">No destinations found</h3>
                <p className="text-gray-600 dark:text-gray-400">Try adjusting your filters</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Testimonials */}
      <TestimonialsCarousel
        testimonials={destinationTestimonials}
        title="What Travelers Say About Our Destinations"
        subtitle="Hear from travelers who explored the world with TravelSaver."
      />
    </div>
  )
}
