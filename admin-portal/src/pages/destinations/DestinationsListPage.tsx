import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, MapPin, Star, Users } from 'lucide-react'

const mockDestinations = [
  {
    id: 1,
    name: 'Paris',
    country: 'France',
    rating: 4.8,
    reviews: 2345,
    image: 'https://images.unsplash.com/photo-1502632928485-3c6ce0f3e149?w=400&h=300&fit=crop',
    popularity: 98,
    guides: 145,
    active: true,
  },
  {
    id: 2,
    name: 'Tokyo',
    country: 'Japan',
    rating: 4.9,
    reviews: 1876,
    image: 'https://images.unsplash.com/photo-1540959375944-7049f642e9f1?w=400&h=300&fit=crop',
    popularity: 95,
    guides: 128,
    active: true,
  },
  {
    id: 3,
    name: 'Barcelona',
    country: 'Spain',
    rating: 4.6,
    reviews: 1654,
    image: 'https://images.unsplash.com/photo-1583422409516-2895a77efded?w=400&h=300&fit=crop',
    popularity: 92,
    guides: 112,
    active: true,
  },
  {
    id: 4,
    name: 'New York',
    country: 'USA',
    rating: 4.7,
    reviews: 2156,
    image: 'https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?w=400&h=300&fit=crop',
    popularity: 96,
    guides: 167,
    active: true,
  },
  {
    id: 5,
    name: 'Dubai',
    country: 'UAE',
    rating: 4.5,
    reviews: 987,
    image: 'https://images.unsplash.com/photo-1512453475041-b60849917ac8?w=400&h=300&fit=crop',
    popularity: 88,
    guides: 94,
    active: true,
  },
  {
    id: 6,
    name: 'Rome',
    country: 'Italy',
    rating: 4.8,
    reviews: 2001,
    image: 'https://images.unsplash.com/photo-1552832230-f59e3e0e5d91?w=400&h=300&fit=crop',
    popularity: 94,
    guides: 134,
    active: true,
  },
]

export default function DestinationsListPage() {
  const [searchTerm, setSearchTerm] = useState('')
  const navigate = useNavigate()

  const filteredDestinations = mockDestinations.filter((dest) =>
    dest.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    dest.country.toLowerCase().includes(searchTerm.toLowerCase())
  )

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
            {mockDestinations.length}
          </p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Avg Rating</p>
          <p className="text-3xl font-bold text-primary-700">4.72 ⭐</p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Total Guides</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">780</p>
        </div>
      </div>

      {/* Grid View */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredDestinations.map((dest) => (
          <div
            key={dest.id}
            onClick={() => navigate(`/destinations/${dest.id}`)}
            className="card cursor-pointer hover:shadow-lg transition-all group overflow-hidden"
          >
            {/* Image */}
            <div className="relative mb-4 overflow-hidden rounded-lg h-40 bg-gray-200 dark:bg-secondary-700">
              <img
                src={dest.image}
                alt={dest.name}
                className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
              />
              <div className="absolute inset-0 bg-black/20 group-hover:bg-black/30 transition-colors"></div>
            </div>

            {/* Info */}
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white">{dest.name}</h3>
            <div className="flex items-center gap-1 text-secondary-600 dark:text-gray-400 text-sm mb-4">
              <MapPin size={16} />
              {dest.country}
            </div>

            {/* Stats */}
            <div className="space-y-2 pt-4 border-t border-gray-200 dark:border-secondary-700">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1">
                  <Star size={16} className="text-yellow-500" fill="currentColor" />
                  <span className="font-semibold text-secondary-900 dark:text-white">
                    {dest.rating}
                  </span>
                  <span className="text-xs text-secondary-500 dark:text-gray-400">
                    ({dest.reviews})
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1">
                  <Users size={16} className="text-primary-700" />
                  <span className="text-sm text-secondary-700 dark:text-gray-300">
                    {dest.guides} guides
                  </span>
                </div>
                <div className="text-right">
                  <p className="text-xs text-secondary-500 dark:text-gray-400">Popularity</p>
                  <div className="w-16 bg-gray-200 dark:bg-secondary-700 rounded-full h-1.5 mt-1">
                    <div
                      className="bg-primary-700 h-1.5 rounded-full"
                      style={{ width: `${dest.popularity}%` }}
                    ></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
