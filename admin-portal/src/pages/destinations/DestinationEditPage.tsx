import { useState, useEffect, useCallback } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  Upload,
  Loader2,
  Save,
  Eye,
  X,
  Plus,
  MapPin,
  Search as SearchIcon,
  Globe,
} from 'lucide-react'
import { destinationsApi } from '../../services/api'

export default function DestinationEditPage() {
  const { id } = useParams()
  const queryClient = useQueryClient()
  const [isEditing, setIsEditing] = useState(false)
  const [formData, setFormData] = useState<Record<string, any>>({})
  const [showPreview, setShowPreview] = useState(false)

  // Activity tags
  const [newTag, setNewTag] = useState('')

  // Image URLs
  const [newImageUrl, setNewImageUrl] = useState('')
  const [imageUrlError, setImageUrlError] = useState('')

  // Visa requirements
  const [newVisaReq, setNewVisaReq] = useState('')

  // Warn user about unsaved changes when navigating away
  const hasUnsavedChanges = useCallback(() => {
    if (!destination || !isEditing) return false
    const keys = Object.keys(formData)
    return keys.some((key) => {
      const current = formData[key]
      const original = destination[key]
      if (Array.isArray(current)) {
        return JSON.stringify(current) !== JSON.stringify(original ?? [])
      }
      return current !== (original ?? '')
    })
  }, [formData, destination, isEditing])

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges()) {
        e.preventDefault()
      }
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [hasUnsavedChanges])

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
        price_from: destination.price_from ?? '',
        currency: destination.currency ?? 'USD',
        rating: destination.rating ?? '',
        category: destination.category ?? '',
        is_featured: destination.is_featured ?? false,
        is_active: destination.is_active ?? true,
        images: destination.images ?? [],
        latitude: destination.latitude ?? '',
        longitude: destination.longitude ?? '',
        activities: Array.isArray(destination.activities)
          ? destination.activities
          : typeof destination.activities === 'string'
            ? destination.activities.split(',').map((s: string) => s.trim()).filter(Boolean)
            : [],
        visa_requirements: Array.isArray(destination.visa_requirements)
          ? destination.visa_requirements
          : typeof destination.visa_requirements === 'string'
            ? destination.visa_requirements.split(',').map((s: string) => s.trim()).filter(Boolean)
            : [],
        meta_title: destination.meta_title ?? '',
        meta_description: destination.meta_description ?? '',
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

  const addImage = () => {
    const url = newImageUrl.trim()
    if (!url) return
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      setImageUrlError('Image URL must start with http:// or https://')
      return
    }
    setImageUrlError('')
    setFormData({
      ...formData,
      images: [...(formData.images || []), url],
    })
    setNewImageUrl('')
  }

  const removeImage = (index: number) => {
    const images = [...(formData.images || [])]
    images.splice(index, 1)
    setFormData({ ...formData, images })
  }

  const addTag = () => {
    if (!newTag.trim()) return
    const activities = formData.activities || []
    if (!activities.includes(newTag.trim())) {
      setFormData({ ...formData, activities: [...activities, newTag.trim()] })
    }
    setNewTag('')
  }

  const removeTag = (tag: string) => {
    setFormData({
      ...formData,
      activities: (formData.activities || []).filter((t: string) => t !== tag),
    })
  }

  const addVisaReq = () => {
    if (!newVisaReq.trim()) return
    setFormData({
      ...formData,
      visa_requirements: [...(formData.visa_requirements || []), newVisaReq.trim()],
    })
    setNewVisaReq('')
  }

  const removeVisaReq = (index: number) => {
    const reqs = [...(formData.visa_requirements || [])]
    reqs.splice(index, 1)
    setFormData({ ...formData, visa_requirements: reqs })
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
    (destination.images?.[0]?.url || destination.images?.[0]) ||
    'https://picsum.photos/id/73/600/400'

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
          {/* Published/Draft toggle */}
          <span
            className={`text-xs font-medium px-3 py-1 rounded-full ${
              formData.is_active
                ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300'
                : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400'
            }`}
          >
            {formData.is_active ? 'Published' : 'Draft'}
          </span>
        </div>
        <div className="flex gap-2">
          {isEditing ? (
            <>
              <button
                onClick={() => setShowPreview(true)}
                className="btn-secondary flex items-center gap-2"
              >
                <Eye size={16} />
                Preview
              </button>
              <button
                onClick={() => {
                  setIsEditing(false)
                  if (destination) {
                    setFormData({
                      name: destination.name ?? '',
                      country: destination.country ?? '',
                      description: destination.description ?? '',
                      price_from: destination.price_from ?? '',
                      currency: destination.currency ?? 'USD',
                      rating: destination.rating ?? '',
                      category: destination.category ?? '',
                      is_featured: destination.is_featured ?? false,
                      is_active: destination.is_active ?? true,
                      images: destination.images ?? [],
                      latitude: destination.latitude ?? '',
                      longitude: destination.longitude ?? '',
                      activities: destination.activities ?? [],
                      visa_requirements: destination.visa_requirements ?? [],
                      meta_title: destination.meta_title ?? '',
                      meta_description: destination.meta_description ?? '',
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
            </>
          ) : (
            <button onClick={() => setIsEditing(true)} className="btn-secondary">
              Edit
            </button>
          )}
        </div>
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
                    name="price_from"
                    value={formData.price_from ?? ''}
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
                    className="w-4 h-4 rounded border-gray-300 dark:border-gray-600 text-primary-700"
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
                    className="w-4 h-4 rounded border-gray-300 dark:border-gray-600 text-primary-700"
                  />
                  <span className="text-secondary-700 dark:text-gray-300">
                    Published
                  </span>
                </label>
              </div>
            </div>
          </div>

          {/* Multi-Image Upload */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
              <Upload size={18} className="inline mr-2" />
              Images
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-4">
              {(formData.images || []).map((img: string, i: number) => (
                <div key={i} className="relative group">
                  <img
                    src={img}
                    alt={`Destination ${i + 1}`}
                    className="w-full h-32 object-cover rounded-lg"
                  />
                  {isEditing && (
                    <button
                      onClick={() => removeImage(i)}
                      className="absolute top-2 right-2 p-1 bg-red-500 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              ))}
              {(formData.images || []).length === 0 && (
                <div className="col-span-full text-center py-8 text-secondary-500 dark:text-gray-400 text-sm">
                  No images added yet
                </div>
              )}
            </div>
            {isEditing && (
              <div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newImageUrl}
                    onChange={(e) => {
                      setNewImageUrl(e.target.value)
                      if (imageUrlError) setImageUrlError('')
                    }}
                    placeholder="Enter image URL (https://...)..."
                    className={`input-field flex-1 ${imageUrlError ? 'border-red-500 dark:border-red-500' : ''}`}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        addImage()
                      }
                    }}
                  />
                  <button onClick={addImage} className="btn-secondary flex items-center gap-2">
                    <Plus size={16} />
                    Add
                  </button>
                </div>
                {imageUrlError && (
                  <p className="text-red-500 text-xs mt-1">{imageUrlError}</p>
                )}
              </div>
            )}
          </div>

          {/* Map Preview / Location */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
              <MapPin size={18} className="inline mr-2" />
              Location
            </h3>
            <div className="grid grid-cols-2 gap-4 mb-4">
              <div>
                <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                  Latitude
                </label>
                <input
                  type="number"
                  name="latitude"
                  value={formData.latitude ?? ''}
                  onChange={handleChange}
                  disabled={!isEditing}
                  step="any"
                  placeholder="e.g., -1.2921"
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                  Longitude
                </label>
                <input
                  type="number"
                  name="longitude"
                  value={formData.longitude ?? ''}
                  onChange={handleChange}
                  disabled={!isEditing}
                  step="any"
                  placeholder="e.g., 36.8219"
                  className="input-field"
                />
              </div>
            </div>
            {/* Map placeholder */}
            <div className="bg-gray-100 dark:bg-secondary-700 rounded-lg h-48 flex flex-col items-center justify-center">
              <MapPin size={32} className="text-secondary-400 dark:text-gray-500 mb-2" />
              {formData.latitude && formData.longitude ? (
                <>
                  <p className="text-sm text-secondary-600 dark:text-gray-400">
                    Map Preview
                  </p>
                  <p className="text-xs text-secondary-500 dark:text-gray-500 mt-1">
                    Lat: {formData.latitude}, Lng: {formData.longitude}
                  </p>
                </>
              ) : (
                <p className="text-sm text-secondary-500 dark:text-gray-400">
                  Enter coordinates to see map preview
                </p>
              )}
            </div>
          </div>

          {/* Activity Tags */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
              Activity Tags
            </h3>
            <div className="flex flex-wrap gap-2 mb-4">
              {(formData.activities || []).map((tag: string) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-primary-50 dark:bg-primary-900/20 text-primary-700 dark:text-primary-400 text-sm rounded-full"
                >
                  {tag}
                  {isEditing && (
                    <button
                      onClick={() => removeTag(tag)}
                      className="hover:text-red-500 transition-colors"
                    >
                      <X size={14} />
                    </button>
                  )}
                </span>
              ))}
              {(formData.activities || []).length === 0 && (
                <p className="text-sm text-secondary-500 dark:text-gray-400">
                  No activity tags added
                </p>
              )}
            </div>
            {isEditing && (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  placeholder="e.g., Hiking, Snorkeling, Safari..."
                  className="input-field flex-1"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addTag()
                    }
                  }}
                />
                <button onClick={addTag} className="btn-secondary flex items-center gap-2">
                  <Plus size={16} />
                  Add
                </button>
              </div>
            )}
          </div>

          {/* Visa Requirements */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
              <Globe size={18} className="inline mr-2" />
              Visa Requirements
            </h3>
            <div className="space-y-2 mb-4">
              {(formData.visa_requirements || []).map((req: string, i: number) => (
                <div
                  key={i}
                  className="flex items-center justify-between p-3 bg-gray-50 dark:bg-secondary-700 rounded-lg"
                >
                  <span className="text-sm text-secondary-900 dark:text-white">{req}</span>
                  {isEditing && (
                    <button
                      onClick={() => removeVisaReq(i)}
                      className="text-red-500 hover:text-red-600"
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>
              ))}
              {(formData.visa_requirements || []).length === 0 && (
                <p className="text-sm text-secondary-500 dark:text-gray-400">
                  No visa requirements added
                </p>
              )}
            </div>
            {isEditing && (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newVisaReq}
                  onChange={(e) => setNewVisaReq(e.target.value)}
                  placeholder="e.g., Visa on arrival for US citizens..."
                  className="input-field flex-1"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addVisaReq()
                    }
                  }}
                />
                <button onClick={addVisaReq} className="btn-secondary flex items-center gap-2">
                  <Plus size={16} />
                  Add
                </button>
              </div>
            )}
          </div>

          {/* SEO Fields */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
              <SearchIcon size={18} className="inline mr-2" />
              SEO Settings
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                  Meta Title
                </label>
                <input
                  type="text"
                  name="meta_title"
                  value={formData.meta_title ?? ''}
                  onChange={handleChange}
                  disabled={!isEditing}
                  placeholder="SEO title for search engines..."
                  className="input-field"
                />
                <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
                  {(formData.meta_title ?? '').length}/60 characters
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                  Meta Description
                </label>
                <textarea
                  name="meta_description"
                  value={formData.meta_description ?? ''}
                  onChange={handleChange}
                  disabled={!isEditing}
                  rows={3}
                  placeholder="SEO description for search engine results..."
                  className="input-field"
                />
                <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
                  {(formData.meta_description ?? '').length}/160 characters
                </p>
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
                  {destination.rating?.toFixed(1) ?? 'N/A'}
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
                  {destination.price_from ?? 'N/A'}
                </p>
              </div>
            </div>
          </div>

          {/* Status */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Status
            </h3>
            <div className="flex items-center gap-2 mb-4">
              {formData.is_active ? (
                <>
                  <div className="w-3 h-3 bg-green-500 rounded-full"></div>
                  <span className="text-secondary-700 dark:text-gray-300 text-sm">
                    Published
                  </span>
                </>
              ) : (
                <>
                  <div className="w-3 h-3 bg-gray-400 rounded-full"></div>
                  <span className="text-secondary-700 dark:text-gray-300 text-sm">
                    Draft
                  </span>
                </>
              )}
            </div>
            {isEditing && (
              <button
                onClick={() =>
                  setFormData({ ...formData, is_active: !formData.is_active })
                }
                className={`w-full text-sm font-medium py-2 px-4 rounded-lg transition-all ${
                  formData.is_active
                    ? 'bg-gray-100 dark:bg-secondary-700 text-secondary-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-secondary-600'
                    : 'bg-green-100 dark:bg-green-900/20 text-green-700 dark:text-green-400 hover:bg-green-200 dark:hover:bg-green-900/30'
                }`}
              >
                {formData.is_active ? 'Unpublish (Set to Draft)' : 'Publish'}
              </button>
            )}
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

      {/* Preview Modal */}
      {showPreview && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-secondary-800 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-secondary-700">
              <h3 className="text-lg font-bold text-secondary-900 dark:text-white">
                Destination Preview
              </h3>
              <button
                onClick={() => setShowPreview(false)}
                className="p-2 hover:bg-gray-100 dark:hover:bg-secondary-700 rounded-lg"
              >
                <X size={20} />
              </button>
            </div>
            <div className="p-6 space-y-4">
              {(formData.images || []).length > 0 && (
                <img
                  src={formData.images[0]?.url || formData.images[0]}
                  alt={formData.name}
                  className="w-full h-56 object-cover rounded-lg"
                />
              )}
              <h2 className="text-2xl font-bold text-secondary-900 dark:text-white">
                {formData.name || 'Untitled Destination'}
              </h2>
              <div className="flex items-center gap-2 text-secondary-600 dark:text-gray-400">
                <MapPin size={16} />
                <span>{formData.country || 'Unknown'}</span>
                {formData.category && (
                  <>
                    <span className="text-secondary-400 dark:text-gray-500">|</span>
                    <span>{formData.category}</span>
                  </>
                )}
              </div>
              <p className="text-secondary-700 dark:text-gray-300">
                {formData.description || 'No description provided.'}
              </p>
              {formData.price_from && (
                <p className="text-lg font-bold text-primary-700">
                  {formData.currency ?? '$'}{formData.price_from} / night
                </p>
              )}
              {(formData.activities || []).length > 0 && (
                <div>
                  <p className="text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                    Activities
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(formData.activities || []).map((tag: string) => (
                      <span
                        key={tag}
                        className="px-3 py-1 bg-primary-50 dark:bg-primary-900/20 text-primary-700 dark:text-primary-400 text-sm rounded-full"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex items-center gap-2 text-sm text-secondary-500 dark:text-gray-400">
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                    formData.is_active
                      ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300'
                      : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400'
                  }`}
                >
                  {formData.is_active ? 'Published' : 'Draft'}
                </span>
                {formData.is_featured && (
                  <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-700 dark:bg-yellow-900 dark:text-yellow-300">
                    Featured
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
