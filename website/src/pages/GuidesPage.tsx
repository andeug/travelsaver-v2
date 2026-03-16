import React, { useState } from 'react'
import { motion } from 'framer-motion'
import { Star, MapPin, Globe, Award, Search, Filter } from 'lucide-react'

export function GuidesPage() {
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedLocation, setSelectedLocation] = useState('')

  const guides = [
    {
      id: 1,
      name: 'Pierre Dubois',
      location: 'Paris, France',
      avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=pierre',
      specialization: 'History & Culture',
      languages: ['French', 'English', 'Spanish'],
      rating: 4.9,
      reviews: 234,
      rate: 75,
      bio: 'Expert in Parisian history with 10+ years of guiding experience',
      image: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=500&h=300&fit=crop',
    },
    {
      id: 2,
      name: 'Maria Santos',
      location: 'Barcelona, Spain',
      avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=maria',
      specialization: 'Architecture & Art',
      languages: ['Spanish', 'Catalan', 'English', 'Portuguese'],
      rating: 4.8,
      reviews: 189,
      rate: 65,
      bio: 'Gaudi specialist with passion for modern design',
      image: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=500&h=300&fit=crop',
    },
    {
      id: 3,
      name: 'Tokyo Tom',
      location: 'Tokyo, Japan',
      avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=tom',
      specialization: 'Street Food & Culture',
      languages: ['Japanese', 'English', 'Mandarin'],
      rating: 4.9,
      reviews: 312,
      rate: 80,
      bio: 'Local foodie guide exploring Tokyo\'s culinary scene',
      image: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=500&h=300&fit=crop',
    },
    {
      id: 4,
      name: 'Alessandro Romano',
      location: 'Rome, Italy',
      avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=alessandro',
      specialization: 'Ancient History',
      languages: ['Italian', 'English', 'French', 'German'],
      rating: 4.7,
      reviews: 156,
      rate: 70,
      bio: 'Archaeologist and historian specializing in Roman civilization',
      image: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=500&h=300&fit=crop',
    },
    {
      id: 5,
      name: 'Bali Wayan',
      location: 'Bali, Indonesia',
      avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=wayan',
      specialization: 'Adventure & Nature',
      languages: ['Indonesian', 'English'],
      rating: 4.8,
      reviews: 201,
      rate: 55,
      bio: 'Mountain guide and trekking expert',
      image: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=500&h=300&fit=crop',
    },
    {
      id: 6,
      name: 'Dubai Fatima',
      location: 'Dubai, UAE',
      avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=fatima',
      specialization: 'Luxury & Shopping',
      languages: ['Arabic', 'English', 'Hindi', 'Urdu'],
      rating: 4.6,
      reviews: 145,
      rate: 85,
      bio: 'Expert in luxury shopping and high-end experiences',
      image: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=500&h=300&fit=crop',
    },
  ]

  const locations = ['Paris', 'Barcelona', 'Tokyo', 'Rome', 'Bali', 'Dubai']
  const specializations = ['History & Culture', 'Architecture & Art', 'Street Food & Culture', 'Ancient History', 'Adventure & Nature', 'Luxury & Shopping']

  let filtered = guides.filter((guide) => {
    const matchesSearch = guide.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         guide.specialization.toLowerCase().includes(searchQuery.toLowerCase())
    const matchesLocation = !selectedLocation || guide.location.includes(selectedLocation)
    return matchesSearch && matchesLocation
  })

  return (
    <div className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="mb-12"
        >
          <h1 className="text-4xl font-bold mb-2">Travel Guides</h1>
          <p className="text-xl text-gray-600">Connect with local experts for authentic travel experiences</p>
        </motion.div>

        {/* Filters */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="card p-6 mb-8"
        >
          <div className="grid md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-semibold mb-2">Search</label>
              <div className="relative">
                <Search className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search guides..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="input-field pl-10"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-semibold mb-2">Location</label>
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
              <label className="block text-sm font-semibold mb-2">Sort By</label>
              <select className="input-field">
                <option>Recommended</option>
                <option>Rating: High to Low</option>
                <option>Most Reviews</option>
                <option>Price: Low to High</option>
              </select>
            </div>
          </div>
        </motion.div>

        {/* Guides Grid */}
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
              className="card card-hover overflow-hidden flex flex-col group"
            >
              {/* Header Image */}
              <div className="relative h-48 overflow-hidden bg-gray-300">
                <img
                  src={guide.image}
                  alt={guide.name}
                  className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
                <div className="absolute bottom-0 left-0 right-0 text-white p-4">
                  <h3 className="text-xl font-bold">{guide.name}</h3>
                  <p className="text-sm text-gray-200 flex items-center gap-1">
                    <MapPin className="w-4 h-4" />
                    {guide.location}
                  </p>
                </div>
              </div>

              {/* Content */}
              <div className="p-6 flex flex-col flex-grow">
                <p className="text-sm text-gray-600 mb-3">{guide.bio}</p>

                {/* Specialization */}
                <div className="mb-4">
                  <p className="text-xs font-semibold text-gray-500 mb-2">SPECIALIZATION</p>
                  <p className="text-sm font-semibold text-teal-600">{guide.specialization}</p>
                </div>

                {/* Languages */}
                <div className="mb-4">
                  <p className="text-xs font-semibold text-gray-500 mb-2">LANGUAGES</p>
                  <div className="flex gap-1 flex-wrap">
                    {guide.languages.map((lang) => (
                      <span key={lang} className="badge-primary text-xs">
                        {lang}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Rating */}
                <div className="flex items-center gap-2 mb-4">
                  <div className="flex items-center gap-1">
                    {Array(5).fill(0).map((_, i) => (
                      <Star
                        key={i}
                        className={`w-4 h-4 ${i < Math.floor(guide.rating) ? 'text-amber-400 fill-current' : 'text-gray-300'}`}
                      />
                    ))}
                  </div>
                  <span className="font-semibold">{guide.rating}</span>
                  <span className="text-xs text-gray-500">({guide.reviews} reviews)</span>
                </div>

                {/* Price and Button */}
                <div className="border-t pt-4 mt-auto">
                  <div className="flex justify-between items-center">
                    <div>
                      <p className="text-xs text-gray-600">From</p>
                      <p className="text-2xl font-bold text-teal-600">${guide.rate}</p>
                      <p className="text-xs text-gray-600">/hour</p>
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

        {filtered.length === 0 && (
          <div className="text-center py-12">
            <Award className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <h3 className="text-2xl font-semibold text-gray-800 mb-2">No guides found</h3>
            <p className="text-gray-600">Try adjusting your search filters</p>
          </div>
        )}
      </div>
    </div>
  )
}
