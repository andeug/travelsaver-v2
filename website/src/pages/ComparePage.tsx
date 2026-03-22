import { useState, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Search, X, Star, Shield, MapPin, Calendar, Cloud, Activity, Eye, Award, TrendingUp, Plus } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { destinationsApi } from '../services/api'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts'
import { SEOHead } from '../components/shared/SEOHead'

interface CompareDestination {
  id: string
  name: string
  country: string
  price_from: number
  rating: number
  images?: (string | { url: string })[]
  description?: string
  category?: string
  review_count?: number
  currency?: string
  safety_score?: number | null
  visa_requirement?: string
  visa_required?: boolean
  visa_info?: string
  activities?: string[] | string
  best_time?: string | null
  best_season?: string
  weather_summary?: string | null
  climate?: string
}

const CHART_COLORS = ['#0d9488', '#f59e0b', '#8b5cf6', '#ef4444']

const seasonalPriceData = [
  { month: 'Jan', slot0: 100, slot1: 120, slot2: 90, slot3: 150 },
  { month: 'Feb', slot0: 95, slot1: 115, slot2: 85, slot3: 140 },
  { month: 'Mar', slot0: 110, slot1: 130, slot2: 95, slot3: 160 },
  { month: 'Apr', slot0: 105, slot1: 125, slot2: 100, slot3: 155 },
  { month: 'May', slot0: 90, slot1: 110, slot2: 80, slot3: 130 },
  { month: 'Jun', slot0: 120, slot1: 140, slot2: 110, slot3: 180 },
  { month: 'Jul', slot0: 140, slot1: 160, slot2: 130, slot3: 200 },
  { month: 'Aug', slot0: 145, slot1: 155, slot2: 135, slot3: 210 },
  { month: 'Sep', slot0: 115, slot1: 130, slot2: 105, slot3: 170 },
  { month: 'Oct', slot0: 105, slot1: 120, slot2: 95, slot3: 155 },
  { month: 'Nov', slot0: 100, slot1: 115, slot2: 90, slot3: 145 },
  { month: 'Dec', slot0: 130, slot1: 150, slot2: 120, slot3: 190 },
]

export function ComparePage() {
  const [compareSlots, setCompareSlots] = useState<(CompareDestination | null)[]>([null, null, null, null])
  const [searchQuery, setSearchQuery] = useState('')
  const [activeSlot, setActiveSlot] = useState<number | null>(null)
  const [showPriceChart, setShowPriceChart] = useState(false)

  const { data } = useQuery({
    queryKey: ['destinations-compare', searchQuery],
    queryFn: () => destinationsApi.list({ search: searchQuery || undefined, limit: 20 }),
    enabled: searchQuery.length >= 2,
  })

  const compareRaw = data?.data
  const searchResults: CompareDestination[] = (Array.isArray(compareRaw)
    ? compareRaw
    : Array.isArray(compareRaw?.items)
    ? compareRaw.items
    : []) as CompareDestination[]

  const filledSlots = compareSlots.filter(Boolean) as CompareDestination[]

  const bestValue = useMemo(() => {
    if (filledSlots.length < 2) return null
    return filledSlots.reduce((best, dest) =>
      dest.price_from < best.price_from ? dest : best
    )
  }, [filledSlots])

  const highestRated = useMemo(() => {
    if (filledSlots.length < 2) return null
    return filledSlots.reduce((best, dest) =>
      (dest.rating ?? 0) > (best.rating ?? 0) ? dest : best
    )
  }, [filledSlots])

  const addToSlot = (destination: CompareDestination) => {
    if (activeSlot === null) return
    const alreadyAdded = compareSlots.some(s => s?.id === destination.id)
    if (alreadyAdded) return

    setCompareSlots(prev => {
      const updated = [...prev]
      updated[activeSlot] = {
        ...destination,
        safety_score: destination.safety_score ?? (destination.rating ? Math.round(destination.rating * 20) : null),
        visa_requirement: destination.visa_required === false ? 'Not Required' : (destination.visa_info || 'Check with embassy'),
        activities: Array.isArray(destination.activities)
          ? destination.activities
          : typeof destination.activities === 'string'
            ? destination.activities.split(',').map((s: string) => s.trim()).filter(Boolean)
            : [],
        best_time: destination.best_season || destination.best_time || null,
        weather_summary: destination.climate ? `Climate: ${destination.climate}` : null,
      }
      return updated
    })
    setActiveSlot(null)
    setSearchQuery('')
  }

  const removeFromSlot = (index: number) => {
    setCompareSlots(prev => {
      const updated = [...prev]
      updated[index] = null
      return updated
    })
  }

  // Build chart data dynamically based on filled slots
  const chartData = useMemo(() => {
    return seasonalPriceData.map(row => {
      const entry: Record<string, string | number> = { month: row.month }
      filledSlots.forEach((dest) => {
        const slotKey = `slot${compareSlots.indexOf(dest)}` as keyof typeof row
        const basePrice = row[slotKey] as number
        const multiplier = dest.price_from / 100
        entry[dest.name] = Math.round(basePrice * multiplier)
      })
      return entry
    })
  }, [filledSlots, compareSlots])

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
    <SEOHead title="Compare Destinations | TravelSaver" description="Compare travel destinations side by side — prices, weather, activities, and visa requirements." />
      {/* Header */}
      <div className="bg-gradient-to-r from-teal-600 to-emerald-600 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <h1 className="text-4xl font-bold text-white mb-2">Compare Destinations</h1>
            <p className="text-teal-100 text-lg">Add up to 4 destinations side by side to find your perfect match</p>
          </motion.div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Compare Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 mb-8">
          {compareSlots.map((slot, index) => (
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: index * 0.1 }}
            >
              {slot ? (
                <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden relative">
                  {/* Badges */}
                  <div className="absolute top-3 left-3 z-10 flex gap-2">
                    {bestValue?.id === slot.id && filledSlots.length >= 2 && (
                      <motion.span
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        className="bg-emerald-500 text-white text-xs font-bold px-2 py-1 rounded-full flex items-center gap-1"
                      >
                        <TrendingUp className="w-3 h-3" /> Best Value
                      </motion.span>
                    )}
                    {highestRated?.id === slot.id && filledSlots.length >= 2 && (
                      <motion.span
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        className="bg-amber-500 text-white text-xs font-bold px-2 py-1 rounded-full flex items-center gap-1"
                      >
                        <Award className="w-3 h-3" /> Top Rated
                      </motion.span>
                    )}
                  </div>

                  {/* Remove button */}
                  <button
                    onClick={() => removeFromSlot(index)}
                    className="absolute top-3 right-3 z-10 bg-white/90 dark:bg-gray-800/90 w-7 h-7 rounded-full flex items-center justify-center hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors"
                  >
                    <X className="w-4 h-4 text-gray-500 hover:text-red-500" />
                  </button>

                  {/* Hero Image */}
                  <div className="h-48 overflow-hidden">
                    {slot.images?.[0] ? (
                      <img src={typeof slot.images[0] === 'string' ? slot.images[0] : (slot.images[0] as any)?.url} alt={slot.name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-teal-400 to-emerald-500 flex items-center justify-center">
                        <MapPin className="w-12 h-12 text-white opacity-50" />
                      </div>
                    )}
                  </div>

                  {/* Info */}
                  <div className="p-5 space-y-4">
                    <div>
                      <h3 className="font-bold text-lg dark:text-white">{slot.name}</h3>
                      <p className="text-sm text-gray-500 dark:text-gray-400 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" /> {slot.country}
                      </p>
                    </div>

                    {/* Price */}
                    <div className="bg-teal-50 dark:bg-teal-900/20 rounded-xl p-3 text-center">
                      <div className="text-2xl font-bold text-teal-700 dark:text-teal-400">
                        KES {slot.price_from?.toLocaleString()}
                      </div>
                      <div className="text-xs text-gray-500 dark:text-gray-400">per night</div>
                    </div>

                    {/* Stats */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-1">
                          <Star className="w-3.5 h-3.5 text-amber-500" /> Rating
                        </span>
                        <span className="font-semibold text-sm dark:text-white">{slot.rating ?? 'N/A'} / 5</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-1">
                          <Shield className="w-3.5 h-3.5 text-green-500" /> Safety
                        </span>
                        <span className="font-semibold text-sm dark:text-white">{slot.safety_score}/100</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-1">
                          <Eye className="w-3.5 h-3.5 text-blue-500" /> Visa
                        </span>
                        <span className="font-semibold text-sm dark:text-white">{slot.visa_requirement}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-purple-500" /> Best Time
                        </span>
                        <span className="font-semibold text-sm dark:text-white">{slot.best_time}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-1">
                          <Cloud className="w-3.5 h-3.5 text-sky-500" /> Weather
                        </span>
                        <span className="font-semibold text-xs dark:text-white">{slot.weather_summary}</span>
                      </div>
                    </div>

                    {/* Activities */}
                    <div>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mb-2 flex items-center gap-1">
                        <Activity className="w-3.5 h-3.5" /> Activities
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {(Array.isArray(slot.activities) ? slot.activities : []).map((act: string, i: number) => (
                          <span key={i} className="bg-gray-100 dark:bg-gray-700 text-xs px-2 py-1 rounded-full text-gray-600 dark:text-gray-300">
                            {act}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Book Button */}
                    <Link
                      to={`/destinations/${slot.id}`}
                      className="block w-full text-center bg-gradient-to-r from-teal-600 to-emerald-600 text-white py-2.5 rounded-xl font-medium text-sm hover:shadow-lg transition-shadow"
                    >
                      Book Now
                    </Link>
                  </div>
                </div>
              ) : (
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setActiveSlot(index)}
                  className={`w-full h-full min-h-[500px] border-2 border-dashed rounded-2xl flex flex-col items-center justify-center gap-3 transition-colors ${
                    activeSlot === index
                      ? 'border-teal-500 bg-teal-50 dark:bg-teal-900/20 dark:border-teal-400'
                      : 'border-gray-300 dark:border-gray-600 hover:border-teal-400 hover:bg-gray-50 dark:hover:bg-gray-800'
                  }`}
                >
                  <div className={`w-12 h-12 rounded-full flex items-center justify-center ${
                    activeSlot === index ? 'bg-teal-100 dark:bg-teal-800' : 'bg-gray-100 dark:bg-gray-700'
                  }`}>
                    <Plus className={`w-6 h-6 ${activeSlot === index ? 'text-teal-600 dark:text-teal-400' : 'text-gray-400'}`} />
                  </div>
                  <span className={`text-sm font-medium ${
                    activeSlot === index ? 'text-teal-600 dark:text-teal-400' : 'text-gray-400'
                  }`}>
                    {activeSlot === index ? 'Search below to add' : 'Add Destination'}
                  </span>
                </motion.button>
              )}
            </motion.div>
          ))}
        </div>

        {/* Search Panel */}
        <AnimatePresence>
          {activeSlot !== null && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="mb-8 bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-700 p-6"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold dark:text-white">Search for a destination to add to slot {activeSlot + 1}</h3>
                <button onClick={() => { setActiveSlot(null); setSearchQuery('') }} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="relative mb-4">
                <Search className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search destinations..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  autoFocus
                  className="w-full pl-10 pr-4 py-2.5 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent dark:text-white dark:placeholder-gray-400"
                />
              </div>

              {searchResults.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-64 overflow-y-auto">
                  {searchResults.map((dest) => {
                    const alreadyAdded = compareSlots.some(s => s?.id === dest.id)
                    return (
                      <button
                        key={dest.id}
                        disabled={alreadyAdded}
                        onClick={() => addToSlot(dest)}
                        className={`flex items-center gap-3 p-3 rounded-xl text-left transition-colors ${
                          alreadyAdded
                            ? 'opacity-50 cursor-not-allowed bg-gray-50 dark:bg-gray-700'
                            : 'hover:bg-teal-50 dark:hover:bg-teal-900/20 bg-gray-50 dark:bg-gray-700'
                        }`}
                      >
                        <div className="w-12 h-12 rounded-lg overflow-hidden flex-shrink-0">
                          {dest.images?.[0] ? (
                            <img src={typeof dest.images[0] === 'string' ? dest.images[0] : (dest.images[0] as any)?.url} alt={dest.name} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full bg-gradient-to-br from-teal-400 to-emerald-500 flex items-center justify-center">
                              <MapPin className="w-5 h-5 text-white opacity-50" />
                            </div>
                          )}
                        </div>
                        <div>
                          <p className="text-sm font-semibold dark:text-white">{dest.name}</p>
                          <p className="text-xs text-gray-500 dark:text-gray-400">{dest.country} -- KES {dest.price_from?.toLocaleString()}/night</p>
                        </div>
                        {alreadyAdded && <span className="ml-auto text-xs text-gray-400">Added</span>}
                      </button>
                    )
                  })}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Price Chart Toggle */}
        {filledSlots.length >= 2 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-8"
          >
            <button
              onClick={() => setShowPriceChart(!showPriceChart)}
              className="flex items-center gap-2 text-teal-600 dark:text-teal-400 font-medium hover:text-teal-700 dark:hover:text-teal-300 mb-4"
            >
              <TrendingUp className="w-5 h-5" />
              {showPriceChart ? 'Hide' : 'Show'} Seasonal Price Comparison
            </button>

            <AnimatePresence>
              {showPriceChart && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-700 p-6 overflow-hidden"
                >
                  <h3 className="font-bold mb-4 dark:text-white">Estimated Seasonal Prices (KES / night)</h3>
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData}>
                        <XAxis dataKey="month" stroke="#9ca3af" fontSize={12} />
                        <YAxis stroke="#9ca3af" fontSize={12} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: 'var(--tooltip-bg, #fff)',
                            border: '1px solid #e5e7eb',
                            borderRadius: '12px',
                            fontSize: 12,
                          }}
                        />
                        <Legend />
                        {filledSlots.map((dest) => (
                          <Line
                            key={dest.id}
                            type="monotone"
                            dataKey={dest.name}
                            stroke={CHART_COLORS[compareSlots.indexOf(dest)] ?? CHART_COLORS[0]}
                            strokeWidth={2}
                            dot={{ r: 3 }}
                          />
                        ))}
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}

        {/* Empty state */}
        {filledSlots.length === 0 && activeSlot === null && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-center py-12"
          >
            <MapPin className="w-16 h-16 text-gray-300 dark:text-gray-600 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-gray-700 dark:text-gray-300 mb-2">No destinations added yet</h3>
            <p className="text-gray-500 dark:text-gray-400 mb-4">Click any slot above to search and add destinations for comparison</p>
            <Link to="/destinations" className="text-teal-600 dark:text-teal-400 font-medium hover:underline">
              Browse all destinations
            </Link>
          </motion.div>
        )}
      </div>
    </div>
  )
}
