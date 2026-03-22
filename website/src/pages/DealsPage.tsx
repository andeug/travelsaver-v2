import { useState, useEffect, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Tag, Bell, Mail, Filter, MapPin, Star, Flame, ChevronDown, X, Check } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { destinationsApi } from '../services/api'
import { SEOHead } from '../components/shared/SEOHead'

type FilterType = 'all' | 'beach' | 'mountain' | 'city'
type ContinentFilter = 'all' | 'africa' | 'europe' | 'asia' | 'americas' | 'oceania'

interface Deal {
  id: string
  name: string
  country: string
  price_from: number
  original_price: number
  discount: number
  rating: number
  images?: (string | { url: string })[]
  description?: string
  category?: string
  continent?: string
  is_flash_sale?: boolean
  is_featured?: boolean
  review_count?: number
}

function useCountdown(targetDate: Date) {
  const [timeLeft, setTimeLeft] = useState({ hours: 0, minutes: 0, seconds: 0 })

  useEffect(() => {
    const interval = setInterval(() => {
      const now = new Date().getTime()
      const distance = targetDate.getTime() - now

      if (distance <= 0) {
        setTimeLeft({ hours: 0, minutes: 0, seconds: 0 })
        return
      }

      setTimeLeft({
        hours: Math.floor(distance / (1000 * 60 * 60)),
        minutes: Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60)),
        seconds: Math.floor((distance % (1000 * 60)) / 1000),
      })
    }, 1000)

    return () => clearInterval(interval)
  }, [targetDate])

  return timeLeft
}

function FlashSaleTimer() {
  const tomorrow = useMemo(() => {
    const d = new Date()
    d.setDate(d.getDate() + 1)
    d.setHours(0, 0, 0, 0)
    return d
  }, [])

  const { hours, minutes, seconds } = useCountdown(tomorrow)

  return (
    <div className="flex items-center gap-3">
      {[
        { value: hours, label: 'HRS' },
        { value: minutes, label: 'MIN' },
        { value: seconds, label: 'SEC' },
      ].map((item, i) => (
        <div key={i} className="flex items-center gap-1">
          <div className="bg-white/20 backdrop-blur-sm rounded-lg px-3 py-2 min-w-[52px] text-center">
            <div className="text-2xl font-bold text-white font-mono">{String(item.value).padStart(2, '0')}</div>
            <div className="text-[10px] text-white/70 uppercase tracking-wider">{item.label}</div>
          </div>
          {i < 2 && <span className="text-white/50 text-2xl font-bold">:</span>}
        </div>
      ))}
    </div>
  )
}

function getContinentFromCountry(country: string): ContinentFilter {
  const africaCountries = ['Kenya', 'Tanzania', 'South Africa', 'Morocco', 'Egypt', 'Ethiopia', 'Rwanda', 'Uganda', 'Ghana', 'Nigeria', 'Namibia', 'Botswana', 'Mozambique', 'Madagascar', 'Senegal', 'Zimbabwe']
  const europeCountries = ['France', 'Italy', 'Spain', 'Germany', 'UK', 'Greece', 'Portugal', 'Switzerland', 'Netherlands', 'Austria', 'Croatia', 'Turkey', 'Czech Republic', 'Sweden', 'Norway', 'Denmark', 'Ireland', 'Belgium']
  const asiaCountries = ['Japan', 'Thailand', 'Indonesia', 'India', 'Vietnam', 'Sri Lanka', 'Nepal', 'Philippines', 'Malaysia', 'Singapore', 'South Korea', 'China', 'Cambodia', 'Myanmar', 'Maldives', 'UAE', 'Oman', 'Jordan']
  const americasCountries = ['USA', 'Mexico', 'Brazil', 'Colombia', 'Peru', 'Argentina', 'Chile', 'Costa Rica', 'Canada', 'Cuba', 'Jamaica', 'Ecuador', 'Bolivia', 'Panama']
  const oceaniaCountries = ['Australia', 'New Zealand', 'Fiji', 'Samoa', 'Tonga']

  if (africaCountries.includes(country)) return 'africa'
  if (europeCountries.includes(country)) return 'europe'
  if (asiaCountries.includes(country)) return 'asia'
  if (americasCountries.includes(country)) return 'americas'
  if (oceaniaCountries.includes(country)) return 'oceania'
  return 'africa'
}

function getCategoryType(category?: string): FilterType {
  if (!category) return 'all'
  const lower = category.toLowerCase()
  if (lower.includes('beach') || lower.includes('coast') || lower.includes('island')) return 'beach'
  if (lower.includes('mountain') || lower.includes('highland') || lower.includes('trek')) return 'mountain'
  if (lower.includes('city') || lower.includes('urban') || lower.includes('metro')) return 'city'
  return 'all'
}

export function DealsPage() {
  const [typeFilter, setTypeFilter] = useState<FilterType>('all')
  const [continentFilter, setContinentFilter] = useState<ContinentFilter>('all')
  const [budgetRange, setBudgetRange] = useState<[number, number]>([0, 100000])
  const [showFilters, setShowFilters] = useState(false)
  const [alertEmail, setAlertEmail] = useState('')
  const [alertSubmitted, setAlertSubmitted] = useState(false)
  const [priceAlerts, setPriceAlerts] = useState<Set<string>>(new Set())

  const { data, isLoading } = useQuery({
    queryKey: ['destinations-deals'],
    queryFn: () => destinationsApi.list({ limit: 50 }),
  })

  const dealsRaw = data?.data
  const allDestinations = (Array.isArray(dealsRaw)
    ? dealsRaw
    : Array.isArray(dealsRaw?.items)
    ? dealsRaw.items
    : []) as Deal[]

  // Augment with deal data — deterministic discounts based on destination ID hash
  const deals: Deal[] = useMemo(() => {
    return allDestinations.map((dest, index) => {
      // Use destination ID hash for consistent discount per destination
      const hash = (dest.id || '').split('').reduce((a: number, c: string) => a + c.charCodeAt(0), 0)
      const discountPct = 10 + (hash % 30) // 10-39% discount
      const originalPrice = Math.round(dest.price_from / (1 - discountPct / 100))
      return {
        ...dest,
        original_price: originalPrice,
        discount: discountPct,
        is_flash_sale: dest.is_featured || index < 3,
        continent: getContinentFromCountry(dest.country),
      }
    })
  }, [allDestinations])

  const filtered = useMemo(() => {
    let result = deals.filter(deal => {
      const matchesType = typeFilter === 'all' || getCategoryType(deal.category) === typeFilter
      const matchesContinent = continentFilter === 'all' || getContinentFromCountry(deal.country) === continentFilter
      const matchesBudget = deal.price_from >= budgetRange[0] && deal.price_from <= budgetRange[1]
      return matchesType && matchesContinent && matchesBudget
    })
    // Sort by price lowest first
    result.sort((a, b) => a.price_from - b.price_from)
    return result
  }, [deals, typeFilter, continentFilter, budgetRange])

  const flashSaleDeals = deals.filter(d => d.is_flash_sale)

  const handleSetPriceAlert = (destId: string) => {
    setPriceAlerts(prev => {
      const next = new Set(prev)
      if (next.has(destId)) {
        next.delete(destId)
      } else {
        next.add(destId)
      }
      return next
    })
  }

  const handleNewsletterSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (alertEmail.trim()) {
      try { const { publicApi } = await import('../services/api'); await publicApi.newsletterSubscribe(alertEmail, 'deals') } catch { /* non-fatal */ }
      setAlertSubmitted(true)
      setTimeout(() => setAlertSubmitted(false), 3000)
      setAlertEmail('')
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <SEOHead title="Travel Deals | TravelSaver" description="Find the best travel deals across Africa. Exclusive discounts on flights, hotels, and packages." />
      {/* Flash Sale Banner */}
      <div className="bg-gradient-to-r from-red-600 via-orange-500 to-amber-500 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col md:flex-row items-center justify-between gap-6"
          >
            <div>
              <div className="flex items-center gap-2 mb-2">
                <Flame className="w-6 h-6 text-yellow-300 animate-pulse" />
                <h2 className="text-2xl md:text-3xl font-bold text-white">Flash Sale</h2>
                <Flame className="w-6 h-6 text-yellow-300 animate-pulse" />
              </div>
              <p className="text-white/80">Grab these incredible deals before time runs out!</p>
            </div>
            <FlashSaleTimer />
          </motion.div>
        </div>
      </div>

      {/* Flash Sale Cards */}
      {flashSaleDeals.length > 0 && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-4 mb-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {flashSaleDeals.map((deal, index) => (
              <motion.div
                key={deal.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1 }}
                className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg border-2 border-orange-200 dark:border-orange-800 overflow-hidden relative"
              >
                <div className="absolute top-3 left-3 z-10 bg-red-500 text-white text-xs font-bold px-3 py-1 rounded-full flex items-center gap-1 animate-pulse">
                  <Flame className="w-3 h-3" /> -{deal.discount}%
                </div>
                <div className="h-36 overflow-hidden">
                  {deal.images?.[0] ? (
                    <img src={(typeof deal.images[0] === 'string' ? deal.images[0] : (deal.images[0] as any)?.url)} alt={deal.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-orange-400 to-red-500 flex items-center justify-center">
                      <MapPin className="w-10 h-10 text-white opacity-50" />
                    </div>
                  )}
                </div>
                <div className="p-4">
                  <h3 className="font-bold dark:text-white">{deal.name}</h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">{deal.country}</p>
                  <div className="flex items-baseline gap-2">
                    <span className="text-xl font-bold text-red-600 dark:text-red-400">KES {deal.price_from.toLocaleString()}</span>
                    <span className="text-sm text-gray-400 line-through">KES {deal.original_price.toLocaleString()}</span>
                  </div>
                  <Link
                    to={`/destinations/${deal.id}`}
                    className="block w-full text-center mt-3 bg-gradient-to-r from-red-500 to-orange-500 text-white py-2 rounded-xl font-medium text-sm hover:shadow-lg transition-shadow"
                  >
                    Grab Deal
                  </Link>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-8"
        >
          <div>
            <h1 className="text-3xl font-bold dark:text-white flex items-center gap-2">
              <Tag className="w-8 h-8 text-teal-600 dark:text-teal-400" />
              Special Deals & Offers
            </h1>
            <p className="text-gray-600 dark:text-gray-400 mt-1">
              {isLoading ? 'Loading deals...' : `${filtered.length} deals sorted by lowest price`}
            </p>
          </div>
          <button
            onClick={() => setShowFilters(!showFilters)}
            className="flex items-center gap-2 px-4 py-2 border-2 border-teal-600 dark:border-teal-500 text-teal-600 dark:text-teal-400 rounded-xl hover:bg-teal-50 dark:hover:bg-teal-900/20 font-medium text-sm transition-colors"
          >
            <Filter className="w-4 h-4" />
            Filters
            <ChevronDown className={`w-4 h-4 transition-transform ${showFilters ? 'rotate-180' : ''}`} />
          </button>
        </motion.div>

        {/* Filters Bar */}
        <AnimatePresence>
          {showFilters && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mb-8 overflow-hidden"
            >
              <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-6 space-y-5">
                {/* Continent Filter */}
                <div>
                  <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400 mb-2">Continent</label>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { value: 'all' as ContinentFilter, label: 'All' },
                      { value: 'africa' as ContinentFilter, label: 'Africa' },
                      { value: 'europe' as ContinentFilter, label: 'Europe' },
                      { value: 'asia' as ContinentFilter, label: 'Asia' },
                      { value: 'americas' as ContinentFilter, label: 'Americas' },
                      { value: 'oceania' as ContinentFilter, label: 'Oceania' },
                    ].map(opt => (
                      <button
                        key={opt.value}
                        onClick={() => setContinentFilter(opt.value)}
                        className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                          continentFilter === opt.value
                            ? 'bg-teal-600 text-white'
                            : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Type Filter */}
                <div>
                  <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400 mb-2">Type</label>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { value: 'all' as FilterType, label: 'All Types' },
                      { value: 'beach' as FilterType, label: 'Beach' },
                      { value: 'mountain' as FilterType, label: 'Mountain' },
                      { value: 'city' as FilterType, label: 'City' },
                    ].map(opt => (
                      <button
                        key={opt.value}
                        onClick={() => setTypeFilter(opt.value)}
                        className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                          typeFilter === opt.value
                            ? 'bg-teal-600 text-white'
                            : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Budget Range */}
                <div>
                  <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400 mb-2">
                    Budget: KES {budgetRange[0].toLocaleString()} - KES {budgetRange[1].toLocaleString()}
                  </label>
                  <div className="flex gap-4">
                    <input
                      type="range"
                      min="0"
                      max="100000"
                      step="1000"
                      value={budgetRange[0]}
                      onChange={(e) => setBudgetRange([Number(e.target.value), budgetRange[1]])}
                      className="flex-1 accent-teal-600"
                    />
                    <input
                      type="range"
                      min="0"
                      max="100000"
                      step="1000"
                      value={budgetRange[1]}
                      onChange={(e) => setBudgetRange([budgetRange[0], Number(e.target.value)])}
                      className="flex-1 accent-teal-600"
                    />
                  </div>
                </div>

                <button
                  onClick={() => { setTypeFilter('all'); setContinentFilter('all'); setBudgetRange([0, 100000]) }}
                  className="text-sm text-red-500 hover:text-red-600 font-medium flex items-center gap-1"
                >
                  <X className="w-4 h-4" /> Clear all filters
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Deals Grid */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="bg-white dark:bg-gray-800 rounded-2xl overflow-hidden animate-pulse">
                <div className="h-48 bg-gray-200 dark:bg-gray-700" />
                <div className="p-5 space-y-3">
                  <div className="h-5 bg-gray-200 dark:bg-gray-700 rounded w-3/4" />
                  <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-1/2" />
                  <div className="h-8 bg-gray-200 dark:bg-gray-700 rounded w-2/3" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length > 0 ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
          >
            {filtered.map((deal, index) => (
              <motion.div
                key={deal.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: index * 0.05 }}
                className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden group hover:shadow-lg transition-shadow"
              >
                {/* Image */}
                <div className="relative h-48 overflow-hidden">
                  {deal.images?.[0] ? (
                    <img src={(typeof deal.images[0] === 'string' ? deal.images[0] : (deal.images[0] as any)?.url)} alt={deal.name} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300" />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-teal-400 to-emerald-500 flex items-center justify-center">
                      <MapPin className="w-12 h-12 text-white opacity-50" />
                    </div>
                  )}

                  {/* Discount Badge */}
                  <div className="absolute top-3 left-3 bg-red-500 text-white text-xs font-bold px-2.5 py-1 rounded-full">
                    -{deal.discount}% OFF
                  </div>

                  {/* Rating Badge */}
                  <div className="absolute top-3 right-3 bg-white/90 dark:bg-gray-800/90 backdrop-blur-sm rounded-full px-2.5 py-1 flex items-center gap-1">
                    <Star className="w-3.5 h-3.5 text-amber-400 fill-current" />
                    <span className="font-semibold text-xs">{deal.rating ?? 'N/A'}</span>
                  </div>

                  {/* Category */}
                  {deal.category && (
                    <div className="absolute bottom-3 left-3">
                      <span className="bg-white/90 dark:bg-gray-800/90 backdrop-blur-sm text-xs font-medium px-2.5 py-1 rounded-full dark:text-gray-200">
                        {deal.category}
                      </span>
                    </div>
                  )}
                </div>

                {/* Content */}
                <div className="p-5">
                  <h3 className="font-bold text-lg dark:text-white">{deal.name}</h3>
                  <p className="text-sm text-gray-500 dark:text-gray-400 flex items-center gap-1 mb-3">
                    <MapPin className="w-3.5 h-3.5" /> {deal.country}
                  </p>

                  {deal.description && (
                    <p className="text-sm text-gray-600 dark:text-gray-400 mb-4 line-clamp-2">{deal.description}</p>
                  )}

                  {/* Price */}
                  <div className="flex items-baseline gap-2 mb-4">
                    <span className="text-2xl font-bold text-teal-600 dark:text-teal-400">KES {deal.price_from.toLocaleString()}</span>
                    <span className="text-sm text-gray-400 line-through">KES {deal.original_price.toLocaleString()}</span>
                    <span className="text-xs text-gray-400">/ night</span>
                  </div>

                  {/* Actions */}
                  <div className="flex gap-2">
                    <Link
                      to={`/destinations/${deal.id}`}
                      className="flex-1 text-center bg-gradient-to-r from-teal-600 to-emerald-600 text-white py-2.5 rounded-xl font-medium text-sm hover:shadow-lg transition-shadow"
                    >
                      View Deal
                    </Link>
                    <button
                      onClick={() => handleSetPriceAlert(deal.id)}
                      className={`px-3 py-2.5 rounded-xl border-2 transition-colors ${
                        priceAlerts.has(deal.id)
                          ? 'border-amber-500 bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400'
                          : 'border-gray-200 dark:border-gray-600 hover:border-amber-500 text-gray-400 hover:text-amber-500'
                      }`}
                      title={priceAlerts.has(deal.id) ? 'Price alert set' : 'Set price alert'}
                    >
                      <Bell className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </motion.div>
            ))}
          </motion.div>
        ) : (
          <div className="text-center py-12">
            <Tag className="w-16 h-16 text-gray-300 dark:text-gray-600 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-gray-700 dark:text-gray-300 mb-2">No deals match your filters</h3>
            <p className="text-gray-500 dark:text-gray-400">Try adjusting your filters to see more results</p>
          </div>
        )}

        {/* Newsletter Signup */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="mt-16 bg-gradient-to-r from-teal-600 to-emerald-600 rounded-2xl p-8 md:p-12"
        >
          <div className="max-w-2xl mx-auto text-center">
            <Mail className="w-10 h-10 text-teal-200 mx-auto mb-4" />
            <h2 className="text-2xl md:text-3xl font-bold text-white mb-3">Never Miss a Deal</h2>
            <p className="text-teal-100 mb-6">Subscribe to our newsletter and get the best travel deals delivered to your inbox</p>

            <form onSubmit={handleNewsletterSubmit} className="flex flex-col sm:flex-row gap-3 max-w-md mx-auto">
              <input
                type="email"
                placeholder="Enter your email"
                value={alertEmail}
                onChange={(e) => setAlertEmail(e.target.value)}
                required
                className="flex-1 px-4 py-3 rounded-xl bg-white/20 backdrop-blur-sm text-white placeholder-white/60 border border-white/30 focus:outline-none focus:ring-2 focus:ring-white/50"
              />
              <button
                type="submit"
                className="px-6 py-3 bg-white text-teal-700 rounded-xl font-semibold hover:bg-teal-50 transition-colors flex items-center justify-center gap-2"
              >
                {alertSubmitted ? (
                  <>
                    <Check className="w-4 h-4" />
                    Subscribed!
                  </>
                ) : (
                  <>
                    <Bell className="w-4 h-4" />
                    Subscribe
                  </>
                )}
              </button>
            </form>
          </div>
        </motion.div>
      </div>
    </div>
  )
}
