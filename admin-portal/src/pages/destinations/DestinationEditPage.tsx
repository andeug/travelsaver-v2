import React, { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { ArrowLeft, Upload } from 'lucide-react'

const mockDestinationData = {
  id: 1,
  name: 'Paris',
  country: 'France',
  description:
    'The City of Light is one of the most beautiful cities in the world, known for its iconic landmarks, art, culture, and gastronomy.',
  image: 'https://images.unsplash.com/photo-1502632928485-3c6ce0f3e149?w=600&h=400&fit=crop',
  bestTimeToVisit: 'April to June, September to October',
  currency: 'EUR',
  language: 'French',
  timezone: 'CET (UTC+1)',
  visaRequired: false,
  averageCost: '$150-200/day',
  rating: 4.8,
  reviews: 2345,
  attractions: [
    'Eiffel Tower',
    'Louvre Museum',
    'Notre-Dame Cathedral',
    'Arc de Triomphe',
    'Sacré-Cœur',
  ],
  guides: 145,
  popularity: 98,
  active: true,
}

export default function DestinationEditPage() {
  const { id } = useParams()
  const [formData, setFormData] = useState(mockDestinationData)
  const [isEditing, setIsEditing] = useState(false)

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target
    setFormData({ ...formData, [name]: value })
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link
            to="/destinations"
            className="p-2 hover:bg-gray-100 dark:hover:bg-secondary-700 rounded-lg transition-all"
          >
            <ArrowLeft size={20} />
          </Link>
          <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">
            Edit Destination
          </h1>
        </div>
        <button
          onClick={() => setIsEditing(!isEditing)}
          className={isEditing ? 'btn-primary' : 'btn-secondary'}
        >
          {isEditing ? 'Save Changes' : 'Edit'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-6">
          {/* Basic Information */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
              Basic Information
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                  Destination Name
                </label>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  disabled={!isEditing}
                  className="input-field"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                    Country
                  </label>
                  <input
                    type="text"
                    name="country"
                    value={formData.country}
                    onChange={handleChange}
                    disabled={!isEditing}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                    Currency
                  </label>
                  <input
                    type="text"
                    name="currency"
                    value={formData.currency}
                    onChange={handleChange}
                    disabled={!isEditing}
                    className="input-field"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                  Description
                </label>
                <textarea
                  name="description"
                  value={formData.description}
                  onChange={handleChange}
                  disabled={!isEditing}
                  rows={4}
                  className="input-field"
                />
              </div>
            </div>
          </div>

          {/* Travel Information */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
              Travel Information
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                  Best Time to Visit
                </label>
                <input
                  type="text"
                  name="bestTimeToVisit"
                  value={formData.bestTimeToVisit}
                  onChange={handleChange}
                  disabled={!isEditing}
                  className="input-field"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                    Language
                  </label>
                  <input
                    type="text"
                    name="language"
                    value={formData.language}
                    onChange={handleChange}
                    disabled={!isEditing}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                    Timezone
                  </label>
                  <input
                    type="text"
                    name="timezone"
                    value={formData.timezone}
                    onChange={handleChange}
                    disabled={!isEditing}
                    className="input-field"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                  Average Daily Cost
                </label>
                <input
                  type="text"
                  name="averageCost"
                  value={formData.averageCost}
                  onChange={handleChange}
                  disabled={!isEditing}
                  className="input-field"
                />
              </div>

              <div>
                <label className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={formData.visaRequired}
                    disabled={!isEditing}
                    className="w-4 h-4 rounded border-gray-300 text-primary-700"
                  />
                  <span className="text-secondary-700 dark:text-gray-300">
                    Visa Required for Most Visitors
                  </span>
                </label>
              </div>
            </div>
          </div>

          {/* Attractions */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
              Main Attractions
            </h3>
            <div className="space-y-2">
              {formData.attractions.map((attraction, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="text-primary-700 font-bold">•</span>
                  <span className="text-secondary-700 dark:text-gray-300">{attraction}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Image */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Featured Image
            </h3>
            <img
              src={formData.image}
              alt={formData.name}
              className="w-full rounded-lg mb-4 h-40 object-cover"
            />
            {isEditing && (
              <button className="btn-secondary w-full flex items-center justify-center gap-2">
                <Upload size={18} />
                Change Image
              </button>
            )}
          </div>

          {/* Stats */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">Stats</h3>
            <div className="space-y-3">
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Rating
                </p>
                <p className="text-2xl font-bold text-primary-700 mt-1">
                  {formData.rating} ⭐
                </p>
              </div>
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Reviews
                </p>
                <p className="text-secondary-900 dark:text-white mt-1">{formData.reviews}</p>
              </div>
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Guides
                </p>
                <p className="text-secondary-900 dark:text-white mt-1">{formData.guides}</p>
              </div>
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Popularity
                </p>
                <div className="w-full bg-gray-200 dark:bg-secondary-700 rounded-full h-2 mt-2">
                  <div
                    className="bg-primary-700 h-2 rounded-full"
                    style={{ width: `${formData.popularity}%` }}
                  ></div>
                </div>
                <p className="text-sm text-secondary-700 dark:text-gray-300 mt-1">
                  {formData.popularity}%
                </p>
              </div>
            </div>
          </div>

          {/* Status */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">Status</h3>
            <div className="flex items-center gap-2">
              {formData.active ? (
                <>
                  <div className="w-3 h-3 bg-green-500 rounded-full"></div>
                  <span className="text-secondary-700 dark:text-gray-300 text-sm">Active</span>
                </>
              ) : (
                <>
                  <div className="w-3 h-3 bg-red-500 rounded-full"></div>
                  <span className="text-secondary-700 dark:text-gray-300 text-sm">Inactive</span>
                </>
              )}
            </div>
          </div>

          {/* Actions */}
          <div className="space-y-2">
            <button className="btn-secondary w-full text-sm">View Analytics</button>
            <button className="btn-ghost w-full border border-gray-300 dark:border-secondary-600 text-sm">
              Manage Guides
            </button>
            <button className="btn-ghost w-full border border-red-300 dark:border-red-600 text-red-600 text-sm">
              Deactivate
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
