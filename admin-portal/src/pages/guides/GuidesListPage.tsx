import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, Star, MapPin, Users } from 'lucide-react'

const mockGuides = [
  {
    id: 1,
    name: 'Marie Dubois',
    specialty: 'Paris & French Culture',
    rating: 4.8,
    reviews: 234,
    location: 'Paris, France',
    clients: 156,
    status: 'active',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=guide1',
  },
  {
    id: 2,
    name: 'Takeshi Yamamoto',
    specialty: 'Tokyo Nightlife & Food',
    rating: 4.9,
    reviews: 189,
    location: 'Tokyo, Japan',
    clients: 142,
    status: 'active',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=guide2',
  },
  {
    id: 3,
    name: 'Carlos Rodriguez',
    specialty: 'Barcelona & Spain',
    rating: 4.6,
    reviews: 112,
    location: 'Barcelona, Spain',
    clients: 98,
    status: 'active',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=guide3',
  },
  {
    id: 4,
    name: 'Amara Johnson',
    specialty: 'New York City Explorer',
    rating: 4.7,
    reviews: 201,
    location: 'New York, USA',
    clients: 167,
    status: 'active',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=guide4',
  },
  {
    id: 5,
    name: 'Hassan Al-Mansouri',
    specialty: 'Dubai Luxury Tours',
    rating: 4.9,
    reviews: 156,
    location: 'Dubai, UAE',
    clients: 134,
    status: 'inactive',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=guide5',
  },
]

export default function GuidesListPage() {
  const [searchTerm, setSearchTerm] = useState('')
  const navigate = useNavigate()

  const filteredGuides = mockGuides.filter((guide) =>
    guide.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    guide.specialty.toLowerCase().includes(searchTerm.toLowerCase()) ||
    guide.location.toLowerCase().includes(searchTerm.toLowerCase())
  )

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">Guides</h1>
        <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
          Manage travel guides and local experts on the platform
        </p>
      </div>

      {/* Search */}
      <div className="card">
        <div className="relative">
          <Search size={18} className="absolute left-4 top-3 text-gray-400" />
          <input
            type="text"
            placeholder="Search by name, specialty, or location..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="input-field pl-12 w-full"
          />
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Total Guides</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">
            {mockGuides.length}
          </p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Avg Rating</p>
          <p className="text-3xl font-bold text-primary-700">4.78 ⭐</p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Total Clients</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">697</p>
        </div>
      </div>

      {/* Grid View */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredGuides.map((guide) => (
          <div
            key={guide.id}
            onClick={() => navigate(`/guides/${guide.id}`)}
            className="card cursor-pointer hover:shadow-lg transition-all group"
          >
            {/* Header */}
            <div className="flex items-start justify-between mb-4">
              <img
                src={guide.avatar}
                alt={guide.name}
                className="w-16 h-16 rounded-full border-3 border-primary-700"
              />
              <span
                className={`badge text-xs ${
                  guide.status === 'active'
                    ? 'badge-success'
                    : 'badge-info'
                }`}
              >
                {guide.status.charAt(0).toUpperCase() + guide.status.slice(1)}
              </span>
            </div>

            {/* Info */}
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-1">
              {guide.name}
            </h3>
            <p className="text-sm text-secondary-600 dark:text-gray-400 mb-3">
              {guide.specialty}
            </p>

            {/* Location */}
            <div className="flex items-center gap-2 text-sm text-secondary-600 dark:text-gray-400 mb-4">
              <MapPin size={16} />
              {guide.location}
            </div>

            {/* Stats */}
            <div className="space-y-2 pt-4 border-t border-gray-200 dark:border-secondary-700">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1">
                  <Star size={16} className="text-yellow-500" />
                  <span className="font-semibold text-secondary-900 dark:text-white">
                    {guide.rating}
                  </span>
                  <span className="text-xs text-secondary-500 dark:text-gray-400">
                    ({guide.reviews} reviews)
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <Users size={16} className="text-primary-700" />
                <span className="text-secondary-700 dark:text-gray-300">
                  {guide.clients} active clients
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
