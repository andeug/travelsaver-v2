import React, { useState, useEffect } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Upload, Loader2, Save } from 'lucide-react'
import { destinationsApi } from '../../services/api'

export default function DestinationEditPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [isEditing, setIsEditing] = useState(false)
  const [formData, setFormData] = useState<Record<string, any>>({})

  const { data, isLoading, isError } = useQuery({
    queryKey: ['destination', id],
    queryFn: () => destinationsApi.get(id!),
    enabled: !!id,
  })

  const destination = data?.data

  useEffect(() => {
    if (destination) {
      setFormData({
        name: destination.name ?? '',
        country: destination.country ?? '',
        description: destination.description ?? '',
        price_per_night: destination.price_per_night ?? '',
        currency: destination.currency ?? 'USD',
        rating: destination.rating ?? '',
        category: destination.category ?? '',
        is_featured: destination.is_featured ?? false,
        is_active: destination.is_active ?? true,
      })
    }
  }, [destination])

  const updateMutation = useMutation({
    mutationFn: (updatedData: Record<string, any>) =>
      destinationsApi.update(id!, updatedData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['destination', id] })
      queryClient.invalidateQueries({ queryKey: ['destinations'] })
      setIsEditing(false)
    },
  })

  const handleChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >
  ) => {
    const { name, value, type } = e.target
    if (type === 'checkbox') {
      setFormData({
        ...formData,
        [name]: (e.target as HTMLInputElement).checked,
      })
    } else if (type === 'number') {
      setFormData({ ...formData, [name]: value === '' ? '' : Number(value) })
    } else {
      setFormData({ ...formData, [name]: value })
    }
  }

  const handleSave = () => {
    updateMutation.mutate(formData)
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 size={32} className="animate-spin text-primary-700" />
        <span className="ml-3 text-secondary-600 dark:text-gray-400">
          Loading destination...
        </span>
      </div>
    )
  }

  if (isError || !destination) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Link
            to="/destinations"
            className="p-2 hover:bg-gray-100 dark:hover:bg-secondary-700 rounded-lg transition-all"
          >
            <ArrowLeft size={20} />
          </Link>
          <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">
            Destination Not Found
          </h1>
        </div>
        <div className="card text-center py-8">
          <p className="text-red-600 dark:text-red-400 font-medium">
            Failed to load destination. It may not exist or the server is
            unavailable.
          </p>
        </div>
      </div>
    )
  }

  const imageUrl =
    destination.images?.[0] ||
    'https://images.unsplash.com/photo-1488646953014-85cb44e25828?w=600&h=400&fit=crop'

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
        {isEditing ? (
          <div className="flex gap-2">
            <button
              onClick={() => {
                setIsEditing(false)
                if (destination) {
                  setFormData({
                    name: destination.name ?? '',
                    country: destination.country ?? '',
                    description: destination.description ?? '',
                    price_per_night: destination.price_per_night ?? '',
                    currency: destination.currency ?? 'USD',
                    rating: destination.rating ?? '',
                    category: destination.category ?? '',
                    is_featured: destination.is_featured ?? false,
                    is_active: destination.is_active ?? true,
                  })
                }
              }}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={updateMutation.isPending}
              className="btn-primary flex items-center gap-2"
            >
              {updateMutation.isPending ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Save size={16} />
              )}
              Save Changes
            </button>
          </div>
        ) : (
          <button onClick={() => setIsEditing(true)} className="btn-secondary">
            Edit
          </button>
        )}
      </div>

      {/* Mutation Error */}
      {updateMutation.isError && (
        <div className="card bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800">
          <p className="text-red-600 dark:text-red-400 text-sm">
            Failed to save changes. Please try again.
          </p>
        </div>
      )}

      {/* Mutation Success */}
      {updateMutation.isSuccess && (
        <div className="card bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800">
          <p className="text-green-600 dark:text-green-400 text-sm">
            Changes saved successfully.
          </p>
        </div>
      )}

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
                  value={formData.name ?? ''}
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
                    value={formData.country ?? ''}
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
                    value={formData.currency ?? ''}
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
                  value={formData.description ?? ''}
                  onChange={handleChange}
                  disabled={!isEditing}
                  rows={4}
                  className="input-field"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                    Price per Night
                  </label>
                  <input
                    type="number"
                    name="price_per_night"
                    value={formData.price_per_night ?? ''}
                    onChange={handleChange}
                    disabled={!isEditing}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                    Category
                  </label>
                  <input
                    type="text"
                    name="category"
                    value={formData.category ?? ''}
                    onChange={handleChange}
                    disabled={!isEditing}
                    className="input-field"
                  />
                </div>
              </div>

              <div className="flex items-center gap-6">
                <label className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    name="is_featured"
                    checked={formData.is_featured ?? false}
                    onChange={handleChange}
                    disabled={!isEditing}
                    className="w-4 h-4 rounded border-gray-300 text-primary-700"
                  />
                  <span className="text-secondary-700 dark:text-gray-300">
                    Featured Destination
                  </span>
                </label>
                <label className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    name="is_active"
                    checked={formData.is_active ?? true}
                    onChange={handleChange}
                    disabled={!isEditing}
                    className="w-4 h-4 rounded border-gray-300 text-primary-700"
                  />
                  <span className="text-secondary-700 dark:text-gray-300">
                    Active
                  </span>
                </label>
              </div>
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
              src={imageUrl}
              alt={destination.name}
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
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Stats
            </h3>
            <div className="space-y-3">
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Rating
                </p>
                <p className="text-2xl font-bold text-primary-700 mt-1">
                  {destination.rating?.toFixed(1) ?? 'N/A'} ⭐
                </p>
              </div>
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Reviews
                </p>
                <p className="text-secondary-900 dark:text-white mt-1">
                  {destination.review_count ?? 0}
                </p>
              </div>
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Price per Night
                </p>
                <p className="text-secondary-900 dark:text-white mt-1">
                  {destination.currency ?? '$'}
                  {destination.price_per_night ?? 'N/A'}
                </p>
              </div>
            </div>
          </div>

          {/* Status */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Status
            </h3>
            <div className="flex items-center gap-2">
              {destination.is_active ? (
                <>
                  <div className="w-3 h-3 bg-green-500 rounded-full"></div>
                  <span className="text-secondary-700 dark:text-gray-300 text-sm">
                    Active
                  </span>
                </>
              ) : (
                <>
                  <div className="w-3 h-3 bg-red-500 rounded-full"></div>
                  <span className="text-secondary-700 dark:text-gray-300 text-sm">
                    Inactive
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Actions */}
          <div className="space-y-2">
            <button className="btn-secondary w-full text-sm">
              View Analytics
            </button>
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
