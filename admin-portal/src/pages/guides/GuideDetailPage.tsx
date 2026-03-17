import { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  Star,
  MapPin,
  DollarSign,
  Loader2,
  Clock,
  CheckCircle,
  XCircle,
  Award,
  Shield,
  Calendar,
  TrendingUp,
} from 'lucide-react'
import { guidesApi, bookingsApi } from '../../services/api'

function formatKES(amount: number): string {
  return `KES ${amount.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export default function GuideDetailPage() {
  const { id } = useParams()
  const queryClient = useQueryClient()
  const [activeTab, setActiveTab] = useState<'about' | 'bookings' | 'reviews' | 'earnings'>('about')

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

  const {
    data: bookingsData,
    isLoading: bookingsLoading,
  } = useQuery({
    queryKey: ['guide-bookings', id],
    queryFn: () => bookingsApi.list({ guide_id: id, limit: 50 }),
    enabled: !!id,
  })

  const approveMutation = useMutation({
    mutationFn: () => guidesApi.update(id!, { status: 'active', is_available: true }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['guide', id] })
    },
  })

  const suspendMutation = useMutation({
    mutationFn: () => guidesApi.update(id!, { status: 'suspended', is_available: false }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['guide', id] })
    },
  })

  const featureMutation = useMutation({
    mutationFn: () => guidesApi.update(id!, { is_featured: true }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['guide', id] })
    },
  })

  const guide = guideData?.data
  const _rawReviews = reviewsData?.data
  const reviews: any[] = Array.isArray(_rawReviews) ? _rawReviews : (_rawReviews?.items ?? _rawReviews?.data ?? [])
  const _rawBookings = bookingsData?.data
  const bookings: any[] = Array.isArray(_rawBookings) ? _rawBookings : (_rawBookings?.items ?? _rawBookings?.data ?? [])

  // Earnings summary
  const totalEarnings = bookings.reduce((sum: number, b: any) => sum + (b.guide_fee ?? b.amount ?? 0), 0)
  const completedBookings = bookings.filter((b: any) => b.status === 'completed')
  const pendingBookings = bookings.filter((b: any) => b.status === 'pending' || b.status === 'confirmed')
  const cancelledBookings = bookings.filter((b: any) => b.status === 'cancelled')

  // Rating distribution
  const ratingDistribution = [5, 4, 3, 2, 1].map((stars) => ({
    stars,
    count: reviews.filter((r: any) => Math.round(r.rating) === stars).length,
  }))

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
  const verificationStatus = guide.is_verified ?? guide.verified ?? false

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
          <div className="relative">
            <img
              src={avatarUrl}
              alt={guide.name}
              className="w-24 h-24 rounded-full border-4 border-primary-700"
            />
            {verificationStatus && (
              <div className="absolute -bottom-1 -right-1 bg-blue-500 rounded-full p-1">
                <Shield size={14} className="text-white" />
              </div>
            )}
          </div>

          <div className="flex-1">
            <div className="flex items-center gap-3 mb-2">
              <h2 className="text-2xl font-bold text-secondary-900 dark:text-white">
                {guide.name}
              </h2>
              <span
                className={`badge text-xs ${
                  guide.status === 'suspended'
                    ? 'badge-danger'
                    : guide.status === 'pending'
                      ? 'badge-warning'
                      : guide.is_available
                        ? 'badge-success'
                        : 'badge-info'
                }`}
              >
                {guide.status === 'suspended'
                  ? 'Suspended'
                  : guide.status === 'pending'
                    ? 'Pending Approval'
                    : guide.is_available
                      ? 'Available'
                      : 'Unavailable'}
              </span>
              {verificationStatus && (
                <span className="badge badge-info text-xs">Verified</span>
              )}
              {guide.is_featured && (
                <span className="badge badge-warning text-xs">Featured</span>
              )}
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
                <span className="text-secondary-500 dark:text-secondary-400 text-sm">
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

          {/* Admin Actions */}
          <div className="flex flex-col gap-2">
            {(guide.status === 'pending' || guide.status === 'suspended') && (
              <button
                onClick={() => approveMutation.mutate()}
                disabled={approveMutation.isPending}
                className="btn-primary flex items-center gap-2 text-sm"
              >
                <CheckCircle size={16} />
                {approveMutation.isPending ? 'Approving...' : 'Approve'}
              </button>
            )}
            {guide.status !== 'suspended' && (
              <button
                onClick={() => suspendMutation.mutate()}
                disabled={suspendMutation.isPending}
                className="btn-ghost border border-red-300 dark:border-red-600 text-red-600 flex items-center gap-2 text-sm"
              >
                <XCircle size={16} />
                {suspendMutation.isPending ? 'Suspending...' : 'Suspend'}
              </button>
            )}
            {!guide.is_featured && (
              <button
                onClick={() => featureMutation.mutate()}
                disabled={featureMutation.isPending}
                className="btn-secondary flex items-center gap-2 text-sm"
              >
                <Award size={16} />
                {featureMutation.isPending ? 'Featuring...' : 'Feature'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="card">
        <div className="flex gap-2">
          {(['about', 'bookings', 'reviews', 'earnings'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 rounded-lg font-medium text-sm transition-all ${
                activeTab === tab
                  ? 'bg-primary-700 text-white'
                  : 'bg-gray-100 dark:bg-secondary-700 text-secondary-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-secondary-600'
              }`}
            >
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
              {tab === 'bookings' && bookings.length > 0 && (
                <span className="ml-1.5 text-xs opacity-75">({bookings.length})</span>
              )}
              {tab === 'reviews' && reviews.length > 0 && (
                <span className="ml-1.5 text-xs opacity-75">({reviews.length})</span>
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-6">
          {/* About Tab */}
          {activeTab === 'about' && (
            <>
              <div className="card">
                <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
                  About
                </h3>
                <p className="text-secondary-700 dark:text-gray-300">
                  {guide.bio || 'No bio provided.'}
                </p>
              </div>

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

              {/* Verification Status */}
              <div className="card">
                <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
                  Verification Status
                </h3>
                <div className="space-y-3">
                  <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-secondary-700 rounded-lg">
                    <div className="flex items-center gap-2">
                      <Shield size={18} className={verificationStatus ? 'text-green-600' : 'text-gray-400'} />
                      <span className="text-sm text-secondary-700 dark:text-gray-300">Identity Verification</span>
                    </div>
                    <span className={`badge text-xs ${verificationStatus ? 'badge-success' : 'badge-warning'}`}>
                      {verificationStatus ? 'Verified' : 'Pending'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-secondary-700 rounded-lg">
                    <div className="flex items-center gap-2">
                      <Award size={18} className={guide.is_featured ? 'text-yellow-500' : 'text-gray-400'} />
                      <span className="text-sm text-secondary-700 dark:text-gray-300">Featured Guide</span>
                    </div>
                    <span className={`badge text-xs ${guide.is_featured ? 'badge-success' : 'badge-info'}`}>
                      {guide.is_featured ? 'Yes' : 'No'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-secondary-700 rounded-lg">
                    <div className="flex items-center gap-2">
                      <Calendar size={18} className="text-primary-700" />
                      <span className="text-sm text-secondary-700 dark:text-gray-300">Member Since</span>
                    </div>
                    <span className="text-sm text-secondary-700 dark:text-gray-300">
                      {guide.created_at ? new Date(guide.created_at).toLocaleDateString() : 'N/A'}
                    </span>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Bookings Tab */}
          {activeTab === 'bookings' && (
            <div className="card">
              <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
                Booking History
              </h3>
              {bookingsLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 size={24} className="animate-spin text-primary-700" />
                  <span className="ml-2 text-secondary-600 dark:text-gray-400">Loading bookings...</span>
                </div>
              ) : bookings.length === 0 ? (
                <p className="text-secondary-600 dark:text-gray-400 text-center py-8">
                  No bookings found for this guide.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gray-50 dark:bg-secondary-700 border-b border-gray-200 dark:border-secondary-600">
                      <tr>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                          Booking ID
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                          Date
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                          Status
                        </th>
                        <th className="px-4 py-3 text-right text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                          Amount
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200 dark:divide-secondary-700">
                      {bookings.map((booking: any) => (
                        <tr key={booking.id} className="hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all">
                          <td className="px-4 py-3 text-sm font-medium text-secondary-900 dark:text-white">
                            {booking.id}
                          </td>
                          <td className="px-4 py-3 text-sm text-secondary-600 dark:text-gray-400">
                            {booking.created_at ? new Date(booking.created_at).toLocaleDateString() : '-'}
                          </td>
                          <td className="px-4 py-3">
                            <span className={`badge text-xs ${
                              booking.status === 'completed' ? 'badge-success' :
                              booking.status === 'confirmed' || booking.status === 'pending' ? 'badge-warning' :
                              'badge-danger'
                            }`}>
                              {booking.status ? booking.status.charAt(0).toUpperCase() + booking.status.slice(1) : '-'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right text-sm font-semibold text-secondary-900 dark:text-white">
                            {formatKES(booking.guide_fee ?? booking.amount ?? 0)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Reviews Tab */}
          {activeTab === 'reviews' && (
            <>
              {/* Rating Distribution */}
              <div className="card">
                <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
                  Rating Distribution
                </h3>
                <div className="space-y-2">
                  {ratingDistribution.map(({ stars, count }) => (
                    <div key={stars} className="flex items-center gap-3">
                      <span className="text-sm font-medium text-secondary-700 dark:text-gray-300 w-12">
                        {stars} star{stars !== 1 ? 's' : ''}
                      </span>
                      <div className="flex-1 bg-gray-200 dark:bg-secondary-700 rounded-full h-2">
                        <div
                          className="bg-yellow-500 h-2 rounded-full transition-all"
                          style={{ width: `${reviews.length > 0 ? (count / reviews.length) * 100 : 0}%` }}
                        />
                      </div>
                      <span className="text-sm text-secondary-500 dark:text-gray-400 w-8 text-right">
                        {count}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Reviews List */}
              <div className="card">
                <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
                  Reviews
                </h3>
                {reviewsLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 size={24} className="animate-spin text-primary-700" />
                    <span className="ml-2 text-secondary-600 dark:text-gray-400">Loading reviews...</span>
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
            </>
          )}

          {/* Earnings Tab */}
          {activeTab === 'earnings' && (
            <>
              {/* Earnings Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="card">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-secondary-500 dark:text-secondary-400 text-sm mb-2">Total Earnings</p>
                      <p className="text-2xl font-bold text-green-600">{formatKES(totalEarnings)}</p>
                    </div>
                    <div className="p-3 bg-green-100 dark:bg-green-900 rounded-lg">
                      <TrendingUp size={20} className="text-green-600" />
                    </div>
                  </div>
                </div>
                <div className="card">
                  <p className="text-secondary-500 dark:text-secondary-400 text-sm mb-2">Completed Bookings</p>
                  <p className="text-2xl font-bold text-secondary-900 dark:text-white">
                    {completedBookings.length}
                  </p>
                  <p className="text-xs text-secondary-500 dark:text-secondary-400 mt-1">
                    Avg: {formatKES(completedBookings.length > 0 ? totalEarnings / completedBookings.length : 0)}
                  </p>
                </div>
                <div className="card">
                  <p className="text-secondary-500 dark:text-secondary-400 text-sm mb-2">Cancellation Rate</p>
                  <p className="text-2xl font-bold text-secondary-900 dark:text-white">
                    {bookings.length > 0
                      ? `${Math.round((cancelledBookings.length / bookings.length) * 100)}%`
                      : '0%'}
                  </p>
                  <p className="text-xs text-secondary-500 dark:text-secondary-400 mt-1">
                    {cancelledBookings.length} of {bookings.length} bookings
                  </p>
                </div>
              </div>

              {/* Earnings by Month (simulated) */}
              <div className="card">
                <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
                  Earnings Breakdown
                </h3>
                <div className="space-y-3">
                  <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-secondary-700 rounded-lg">
                    <span className="text-sm text-secondary-700 dark:text-gray-300">Completed Bookings Revenue</span>
                    <span className="font-semibold text-green-600">
                      {formatKES(completedBookings.reduce((s: number, b: any) => s + (b.guide_fee ?? b.amount ?? 0), 0))}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-secondary-700 rounded-lg">
                    <span className="text-sm text-secondary-700 dark:text-gray-300">Pending Bookings</span>
                    <span className="font-semibold text-yellow-600">
                      {formatKES(pendingBookings.reduce((s: number, b: any) => s + (b.guide_fee ?? b.amount ?? 0), 0))}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-secondary-700 rounded-lg">
                    <span className="text-sm text-secondary-700 dark:text-gray-300">Cancelled (Lost Revenue)</span>
                    <span className="font-semibold text-red-600">
                      {formatKES(cancelledBookings.reduce((s: number, b: any) => s + (b.guide_fee ?? b.amount ?? 0), 0))}
                    </span>
                  </div>
                </div>
              </div>
            </>
          )}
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
                  {guide.rating?.toFixed(1) ?? 'N/A'}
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
                  Total Bookings
                </p>
                <p className="text-secondary-900 dark:text-white mt-1">
                  {bookings.length}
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
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Total Earnings
                </p>
                <p className="text-green-600 font-semibold mt-1">
                  {formatKES(totalEarnings)}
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

          {/* Admin Actions */}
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
              <button className="btn-ghost w-full border border-gray-300 dark:border-secondary-600 text-sm">
                Export Data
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
