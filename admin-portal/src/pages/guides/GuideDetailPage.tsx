import React from 'react'
import { useParams, Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeft,
  Star,
  MapPin,
  Users,
  Calendar,
  DollarSign,
  Loader2,
  Clock,
  Globe,
} from 'lucide-react'
import { guidesApi } from '../../services/api'

export default function GuideDetailPage() {
  const { id } = useParams()

  const {
    data: guideData,
    isLoading: guideLoading,
    isError: guideError,
  } = useQuery({
    queryKey: ['guide', id],
    queryFn: () => guidesApi.get(id!),
    enabled: !!id,
  })

  const {
    data: reviewsData,
    isLoading: reviewsLoading,
  } = useQuery({
    queryKey: ['guide-reviews', id],
    queryFn: () => guidesApi.reviews(id!),
    enabled: !!id,
  })

  const guide = guideData?.data
  const reviews: any[] = reviewsData?.data?.items ?? reviewsData?.data ?? []

  if (guideLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 size={32} className="animate-spin text-primary-700" />
        <span className="ml-3 text-secondary-600 dark:text-gray-400">
          Loading guide profile...
        </span>
      </div>
    )
  }

  if (guideError || !guide) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Link
            to="/guides"
            className="p-2 hover:bg-gray-100 dark:hover:bg-secondary-700 rounded-lg transition-all"
          >
            <ArrowLeft size={20} />
          </Link>
          <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">
            Guide Not Found
          </h1>
        </div>
        <div className="card text-center py-8">
          <p className="text-red-600 dark:text-red-400 font-medium">
            Failed to load guide profile. It may not exist or the server is
            unavailable.
          </p>
        </div>
      </div>
    )
  }

  const avatarUrl = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(guide.name)}`
  const languages: string[] = guide.languages ?? []

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link
          to="/guides"
          className="p-2 hover:bg-gray-100 dark:hover:bg-secondary-700 rounded-lg transition-all"
        >
          <ArrowLeft size={20} />
        </Link>
        <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">
          Guide Profile
        </h1>
      </div>

      {/* Profile Header */}
      <div className="card">
        <div className="flex flex-col md:flex-row items-start md:items-center gap-6">
          <img
            src={avatarUrl}
            alt={guide.name}
            className="w-24 h-24 rounded-full border-4 border-primary-700"
          />

          <div className="flex-1">
            <div className="flex items-center gap-3 mb-2">
              <h2 className="text-2xl font-bold text-secondary-900 dark:text-white">
                {guide.name}
              </h2>
              <span
                className={`badge text-xs ${
                  guide.is_available ? 'badge-success' : 'badge-info'
                }`}
              >
                {guide.is_available ? 'Available' : 'Unavailable'}
              </span>
            </div>
            <p className="text-secondary-600 dark:text-gray-400 mb-4">
              {guide.specialty}
            </p>

            <div className="flex items-center gap-6 flex-wrap">
              <div className="flex items-center gap-2">
                <Star size={18} className="text-yellow-500" />
                <span className="font-semibold text-secondary-900 dark:text-white">
                  {guide.rating?.toFixed(1) ?? 'N/A'}
                </span>
                <span className="text-secondary-500 text-sm">
                  ({guide.review_count ?? 0} reviews)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <MapPin size={18} className="text-primary-700" />
                <span className="text-secondary-700 dark:text-gray-300">
                  {guide.location || 'Location not set'}
                </span>
              </div>
              {guide.hourly_rate != null && (
                <div className="flex items-center gap-2">
                  <DollarSign size={18} className="text-primary-700" />
                  <span className="text-secondary-700 dark:text-gray-300">
                    {guide.currency ?? '$'}
                    {guide.hourly_rate}/hr
                  </span>
                </div>
              )}
              {guide.experience_years != null && (
                <div className="flex items-center gap-2">
                  <Clock size={18} className="text-primary-700" />
                  <span className="text-secondary-700 dark:text-gray-300">
                    {guide.experience_years} years experience
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="flex gap-3">
            <button className="btn-primary">Approve</button>
            <button className="btn-secondary">Suspend</button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-6">
          {/* About */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              About
            </h3>
            <p className="text-secondary-700 dark:text-gray-300">
              {guide.bio || 'No bio provided.'}
            </p>
          </div>

          {/* Languages */}
          {languages.length > 0 && (
            <div className="card">
              <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
                Languages
              </h3>
              <div className="flex flex-wrap gap-2">
                {languages.map((lang: string) => (
                  <span
                    key={lang}
                    className="px-4 py-2 bg-primary-100 dark:bg-primary-900 text-primary-700 dark:text-primary-300 rounded-full text-sm font-medium"
                  >
                    {lang}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Reviews */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Reviews
            </h3>
            {reviewsLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2
                  size={24}
                  className="animate-spin text-primary-700"
                />
                <span className="ml-2 text-secondary-600 dark:text-gray-400">
                  Loading reviews...
                </span>
              </div>
            ) : reviews.length === 0 ? (
              <p className="text-secondary-600 dark:text-gray-400 text-sm">
                No reviews yet.
              </p>
            ) : (
              <div className="space-y-4">
                {reviews.map((review: any, i: number) => (
                  <div
                    key={review.id ?? i}
                    className="p-4 border border-gray-200 dark:border-secondary-700 rounded-lg"
                  >
                    <div className="flex items-start justify-between mb-2">
                      <h4 className="font-semibold text-secondary-900 dark:text-white">
                        {review.reviewer_name ?? review.reviewer ?? 'Anonymous'}
                      </h4>
                      <div className="flex">
                        {Array(review.rating || 0)
                          .fill(0)
                          .map((_, j) => (
                            <Star
                              key={j}
                              size={16}
                              className="text-yellow-500"
                              fill="currentColor"
                            />
                          ))}
                      </div>
                    </div>
                    <p className="text-secondary-700 dark:text-gray-300 text-sm mb-2">
                      {review.comment ?? review.content ?? ''}
                    </p>
                    {(review.date ?? review.created_at) && (
                      <p className="text-xs text-secondary-500 dark:text-gray-400">
                        {review.date ?? review.created_at}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Quick Stats */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Stats
            </h3>
            <div className="space-y-4">
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Rating
                </p>
                <p className="text-2xl font-bold text-primary-700 mt-1">
                  {guide.rating?.toFixed(1) ?? 'N/A'} ⭐
                </p>
              </div>
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Reviews
                </p>
                <p className="text-secondary-900 dark:text-white mt-1">
                  {guide.review_count ?? 0}
                </p>
              </div>
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Hourly Rate
                </p>
                <p className="text-secondary-900 dark:text-white mt-1">
                  {guide.hourly_rate != null
                    ? `${guide.currency ?? '$'}${guide.hourly_rate}`
                    : 'N/A'}
                </p>
              </div>
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Experience
                </p>
                <p className="text-secondary-900 dark:text-white mt-1">
                  {guide.experience_years != null
                    ? `${guide.experience_years} years`
                    : 'N/A'}
                </p>
              </div>
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Specialty
                </p>
                <p className="text-secondary-900 dark:text-white mt-1">
                  {guide.specialty || 'N/A'}
                </p>
              </div>
            </div>
          </div>

          {/* Contact */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Contact
            </h3>
            <button className="btn-primary w-full">Send Message</button>
            <button className="btn-secondary w-full mt-2">
              View Contact Info
            </button>
          </div>

          {/* Actions */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Admin Actions
            </h3>
            <div className="space-y-2">
              <button className="btn-secondary w-full text-sm">
                Edit Profile
              </button>
              <button className="btn-ghost w-full border border-gray-300 dark:border-secondary-600 text-sm">
                View Analytics
              </button>
              <button className="btn-ghost w-full border border-red-300 dark:border-red-600 text-red-600 text-sm">
                Deactivate Account
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
