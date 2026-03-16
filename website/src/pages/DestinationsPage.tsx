import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Search, Filter, MapPin, Star, DollarSign, TrendingUp, Sliders } from 'lucide-react'

export function DestinationsPage() {
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedContinent, setSelectedContinent] = useState('')
  const [budgetRange, setBudgetRange] = useState([1000, 5000])
  const [sortBy, setSortBy] = useState('popular')
  const [showFilters, setShowFilters] = useState(false)

  const destinations = [
    {
      id: 1,
      name: 'Paris, France',
      continent: 'Europe',
      image: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?w=500&h=300&fit=crop',
      price: 2200,
      rating: 4.9,
      reviews: 1240,
      climate: 'Temperate',
      activities: ['Culture', 'Food', 'Architecture'],
      safety: 9.2,
      season: 'Spring, Fall',
      description: 'The City of Light - romantic, iconic, and endlessly charming.'
    },
    {
      id: 2,
      name: 'Bali, Indonesia',
      continent: 'Asia',
      image: 'https://images.unsplash.com/photo-1560693676-04071c5f467b?w=500&h=300&fit=crop',
      price: 1200,
      rating: 4.8,
      reviews: 980,
      climate: 'Tropical',
      activities: ['Beach', 'Culture', 'Adventure'],
      safety: 8.1,
      season: 'April-June',
      description: 'Tropical paradise with stunning beaches and rich cultural heritage.'
    },
    {
      id: 3,
      name: 'Tokyo, Japan',
      continent: 'Asia',
      image: 'https://images.unsplash.com/photo-1536431311719-398e3eca07e7?w=500&h=300&fit=crop',
      price: 2800,
      rating: 4.9,
      reviews: 1500,
      climate: 'Temperate',
      activities: ['Culture', 'Food', 'Technology'],
      safety: 9.7,
      season: 'Spring, Fall',
      description: 'Blend of ancient tradition and cutting-edge modernity.'
    },
    {
      id: 4,
      name: 'Barcelona, Spain',
      continent: 'Europe',
      image: 'https://images.unsplash.com/photo-1562883676-8c6fbdf495c0?w=500&h=300&fit=crop',
      price: 1800,
      rating: 4.7,
      reviews: 890,
      climate: 'Mediterranean',
      activities: ['Beach', 'Architecture', 'Food'],
      safety: 8.5,
      season: 'May-June, Sept-Oct',
      description: 'Gaudi\'s masterpieces, beaches, and vibrant nightlife.'
    },
    {
      id: 5,
      name: 'Dubai, UAE',
      continent: 'Asia',
      image: 'https://images.unsplash.com/photo-1512453475888-a82a3814e7d6?w=500&h=300&fit=crop',
      price: 2500,
      rating: 4.6,
      reviews: 1100,
      climate: 'Desert',
      activities: ['Luxury', 'Shopping', 'Adventure'],
      safety: 9.4,
      season: 'October-April',
      description: 'Ultra-modern cityscape with luxury shopping and desert adventures.'
    },
    {
      id: 6,
      name: 'New York, USA',
      continent: 'North America',
      image: 'https://images.unsplash.com/photo-1530732222592-5b9e9b4f17f5?w=500&h=300&fit=crop',
      price: 2100,
      rating: 4.8,
      reviews: 1350,
      climate: 'Temperate',
      activities: ['Culture', 'Food', 'Entertainment'],
      safety: 8.3,
      season: 'May-Sept',
      description: 'The city that never sleeps - endless entertainment and culture.'
    },
    {
      id: 7,
      name: 'Bangkok, Thailand',
      continent: 'Asia',
      image: 'https://images.unsplash.com/photo-1508281756741-b307e1b92d12?w=500&h=300&fit=crop',
      price: 950,
      rating: 4.7,
      reviews: 760,
      climate: 'Tropical',
      activities: ['Food', 'Culture', 'Shopping'],
      safety: 7.8,
      season: 'November-February',
      description: 'Vibrant street food scene and ancient temples.'
    },
    {
      id: 8,
      name: 'Rome, Italy',
      continent: 'Europe',
      image: 'https://images.unsplash.com/photo-1552832860-e0197b7bb174?w=500&h=300&fit=crop',
      price: 1950,
      rating: 4.9,
      reviews: 1450,
      climate: 'Mediterranean',
      activities: ['History', 'Food', 'Architecture'],
      safety: 8.2,
      season: 'April-May, Sept-Oct',
      description: 'Ancient ruins, Renaissance art, and incredible pasta.'
    },
    {
      id: 9,
      name: 'Maldives',
      continent: 'Asia',
      image: 'https://images.unsplash.com/photo-1559827260-dc66d52bef19?w=500&h=300&fit=crop',
      price: 3200,
      rating: 4.9,
      reviews: 650,
      climate: 'Tropical',
      activities: ['Beach', 'Diving', 'Luxury'],
      safety: 9.1,
      season: 'November-April',
      description: 'Crystal-clear waters and overwater bungalows.'
    },
  ]

  const continents = ['Europe', 'Asia', 'North America', 'South America', 'Africa', 'Oceania']
  const climates = ['Tropical', 'Temperate', 'Desert', 'Mediterranean', 'Cold']

  let filtered = destinations.filter((dest) => {
    const matchesSearch = dest.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         dest.description.toLowerCase().includes(searchQuery.toLowerCase())
    const matchesContinent = !selectedContinent || dest.continent === selectedContinent
    const matchesPrice = dest.price >= budgetRange[0] && dest.price <= budgetRange[1]
    return matchesSearch && matchesContinent && matchesPrice
  })

  if (sortBy === 'price') {
    filtered.sort((a, b) => a.price - b.price)
  } else if (sortBy === 'rating') {
    filtered.sort((a, b) => b.rating - a.rating)
  } else if (sortBy === 'trending') {
    filtered.sort((a, b) => b.reviews - a.reviews)
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-gradient-brand-light py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h1 className="text-4xl font-bold mb-4">Explore Destinations</h1>
          <p className="text-xl text-gray-600">Find your next adventure among 150+ incredible places</p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="flex gap-8">
          {/* Sidebar Filters */}
          <div className={`${showFilters ? 'block' : 'hidden'} md:block w-full md:w-64 space-y-6`}>
            {/* Search */}
            <div>
              <label className="block text-sm font-semibold mb-3">Search</label>
              <div className="relative">
                <Search className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search destinations..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="input-field pl-10"
                />
              </div>
            </div>

            {/* Continent Filter */}
            <div>
              <label className="block text-sm font-semibold mb-3">Continent</label>
              <div className="space-y-2">
                <button
                  onClick={() => setSelectedContinent('')}
                  className={`block w-full text-left px-4 py-2 rounded-lg transition-colors ${
                    selectedContinent === '' ? 'bg-teal-100 text-teal-700' : 'hover:bg-gray-100'
                  }`}
                >
                  All Continents
                </button>
                {continents.map((continent) => (
                  <button
                    key={continent}
                    onClick={() => setSelectedContinent(continent)}
                    className={`block w-full text-left px-4 py-2 rounded-lg transition-colors ${
                      selectedContinent === continent ? 'bg-teal-100 text-teal-700' : 'hover:bg-gray-100'
                    }`}
                  >
                    {continent}
                  </button>
                ))}
              </div>
            </div>

            {/* Budget Filter */}
            <div>
              <label className="block text-sm font-semibold mb-3">Budget Range</label>
              <div className="space-y-4">
                <div>
                  <label className="text-xs text-gray-600">Min: ${budgetRange[0]}</label>
                  <input
                    type="range"
                    min="500"
                    max="5000"
                    step="100"
                    value={budgetRange[0]}
                    onChange={(e) => setBudgetRange([Number(e.target.value), budgetRange[1]])}
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-600">Max: ${budgetRange[1]}</label>
                  <input
                    type="range"
                    min="500"
                    max="5000"
                    step="100"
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
              <div className="text-gray-600">
                Showing {filtered.length} destinations
              </div>
              <div className="flex gap-2 flex-wrap">
                <button
                  onClick={() => setShowFilters(!showFilters)}
                  className="md:hidden flex items-center gap-2 px-4 py-2 border-2 border-teal-600 text-teal-600 rounded-lg hover:bg-teal-50"
                >
                  <Filter className="w-4 h-4" />
                  Filters
                </button>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="px-4 py-2 border-2 border-gray-200 rounded-lg focus:border-teal-600 focus:outline-none"
                >
                  <option value="popular">Popular</option>
                  <option value="price">Price: Low to High</option>
                  <option value="rating">Rating: High to Low</option>
                  <option value="trending">Trending</option>
                </select>
              </div>
            </div>

            {/* Destination Grid */}
            {filtered.length > 0 ? (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.3 }}
                className="grid md:grid-cols-2 gap-8"
              >
                {filtered.map((destination, index) => (
                  <motion.div
                    key={destination.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3, delay: index * 0.05 }}
                    className="card card-hover overflow-hidden group flex flex-col"
                  >
                    <div className="relative h-56 overflow-hidden">
                      <img
                        src={destination.image}
                        alt={destination.name}
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                      />
                      <div className="absolute top-4 right-4 bg-white rounded-full px-3 py-1 flex items-center gap-1">
                        <Star className="w-4 h-4 text-amber-400 fill-current" />
                        <span className="font-semibold text-sm">{destination.rating}</span>
                      </div>
                      <div className="absolute bottom-4 left-4 flex gap-2 flex-wrap">
                        {destination.activities.slice(0, 2).map((activity) => (
                          <span key={activity} className="badge-primary text-xs">
                            {activity}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="p-6 flex flex-col flex-grow">
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <h3 className="text-xl font-semibold">{destination.name}</h3>
                          <p className="text-sm text-gray-500 flex items-center gap-1">
                            <MapPin className="w-4 h-4" />
                            {destination.continent}
                          </p>
                        </div>
                      </div>
                      <p className="text-gray-600 text-sm mb-4 flex-grow">{destination.description}</p>

                      <div className="grid grid-cols-2 gap-3 mb-4 py-3 border-t border-b border-gray-200">
                        <div>
                          <div className="text-xs text-gray-500">Climate</div>
                          <div className="font-semibold text-sm">{destination.climate}</div>
                        </div>
                        <div>
                          <div className="text-xs text-gray-500">Best Season</div>
                          <div className="font-semibold text-sm">{destination.season}</div>
                        </div>
                        <div>
                          <div className="text-xs text-gray-500">Safety</div>
                          <div className="font-semibold text-sm">{destination.safety}/10</div>
                        </div>
                        <div>
                          <div className="text-xs text-gray-500">Reviews</div>
                          <div className="font-semibold text-sm">{destination.reviews}</div>
                        </div>
                      </div>

                      <div className="flex justify-between items-center">
                        <div className="text-3xl font-bold text-teal-600">${destination.price}</div>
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
                <h3 className="text-2xl font-semibold text-gray-800 mb-2">No destinations found</h3>
                <p className="text-gray-600">Try adjusting your filters</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
