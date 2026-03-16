import React from 'react'
import { useParams, Link } from 'react-router-dom'
import { ArrowLeft, Star, MapPin, Users, Calendar, DollarSign } from 'lucide-react'

const mockGuideDetail = {
  id: 1,
  name: 'Marie Dubois',
  avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=guide1',
  specialty: 'Paris & French Culture',
  bio: 'Professional tour guide with 12 years of experience in Paris. Fluent in 5 languages.',
  rating: 4.8,
  reviews: 234,
  location: 'Paris, France',
  activeClients: 156,
  totalEarnings: '$24,500',
  responseTime: '< 1 hour',
  joinDate: '2019-05-15',
  languages: ['English', 'French', 'Spanish', 'German', 'Italian'],
  certifications: [
    'Official Paris Tour Guide License',
    'First Aid Certified',
    'Cultural Heritage Specialist',
  ],
  recentReviews: [
    {
      reviewer: 'John Smith',
      rating: 5,
      comment: 'Amazing experience! Marie is very knowledgeable and friendly.',
      date: '2024-03-08',
    },
    {
      reviewer: 'Sarah Johnson',
      rating: 4,
      comment: 'Great guide, took us to hidden gems in Paris.',
      date: '2024-03-05',
    },
  ],
  upcomingTours: [
    { date: '2024-03-15', destination: 'Paris Museum Tour', participants: 4 },
    { date: '2024-03-20', destination: 'Seine River Cruise', participants: 6 },
  ],
}

export default function GuideDetailPage() {
  const { id } = useParams()
  const guide = mockGuideDetail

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
        <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">Guide Profile</h1>
      </div>

      {/* Profile Header */}
      <div className="card">
        <div className="flex flex-col md:flex-row items-start md:items-center gap-6">
          <img
            src={guide.avatar}
            alt={guide.name}
            className="w-24 h-24 rounded-full border-4 border-primary-700"
          />

          <div className="flex-1">
            <h2 className="text-2xl font-bold text-secondary-900 dark:text-white mb-2">
              {guide.name}
            </h2>
            <p className="text-secondary-600 dark:text-gray-400 mb-4">{guide.specialty}</p>

            <div className="flex items-center gap-6 flex-wrap">
              <div className="flex items-center gap-2">
                <Star size={18} className="text-yellow-500" />
                <span className="font-semibold text-secondary-900 dark:text-white">
                  {guide.rating}
                </span>
                <span className="text-secondary-500 text-sm">({guide.reviews} reviews)</span>
              </div>
              <div className="flex items-center gap-2">
                <MapPin size={18} className="text-primary-700" />
                <span className="text-secondary-700 dark:text-gray-300">{guide.location}</span>
              </div>
              <div className="flex items-center gap-2">
                <Users size={18} className="text-primary-700" />
                <span className="text-secondary-700 dark:text-gray-300">
                  {guide.activeClients} clients
                </span>
              </div>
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
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">About</h3>
            <p className="text-secondary-700 dark:text-gray-300">{guide.bio}</p>
          </div>

          {/* Languages */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Languages
            </h3>
            <div className="flex flex-wrap gap-2">
              {guide.languages.map((lang) => (
                <span
                  key={lang}
                  className="px-4 py-2 bg-primary-100 dark:bg-primary-900 text-primary-700 dark:text-primary-300 rounded-full text-sm font-medium"
                >
                  {lang}
                </span>
              ))}
            </div>
          </div>

          {/* Certifications */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Certifications
            </h3>
            <ul className="space-y-2">
              {guide.certifications.map((cert) => (
                <li key={cert} className="flex items-start gap-3">
                  <div className="w-2 h-2 bg-primary-700 rounded-full mt-2"></div>
                  <span className="text-secondary-700 dark:text-gray-300">{cert}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Recent Reviews */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Recent Reviews
            </h3>
            <div className="space-y-4">
              {guide.recentReviews.map((review, i) => (
                <div
                  key={i}
                  className="p-4 border border-gray-200 dark:border-secondary-700 rounded-lg"
                >
                  <div className="flex items-start justify-between mb-2">
                    <h4 className="font-semibold text-secondary-900 dark:text-white">
                      {review.reviewer}
                    </h4>
                    <div className="flex">
                      {Array(review.rating)
                        .fill(0)
                        .map((_, i) => (
                          <Star
                            key={i}
                            size={16}
                            className="text-yellow-500"
                            fill="currentColor"
                          />
                        ))}
                    </div>
                  </div>
                  <p className="text-secondary-700 dark:text-gray-300 text-sm mb-2">
                    {review.comment}
                  </p>
                  <p className="text-xs text-secondary-500 dark:text-gray-400">{review.date}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Upcoming Tours */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Upcoming Tours
            </h3>
            <div className="space-y-3">
              {guide.upcomingTours.map((tour, i) => (
                <div
                  key={i}
                  className="p-4 border border-gray-200 dark:border-secondary-700 rounded-lg flex items-start justify-between"
                >
                  <div>
                    <h4 className="font-semibold text-secondary-900 dark:text-white">
                      {tour.destination}
                    </h4>
                    <div className="flex items-center gap-2 text-sm text-secondary-600 dark:text-gray-400 mt-1">
                      <Calendar size={14} />
                      {tour.date}
                    </div>
                  </div>
                  <span className="text-sm font-semibold text-secondary-900 dark:text-white">
                    {tour.participants} people
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Quick Stats */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">Stats</h3>
            <div className="space-y-4">
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Total Earnings
                </p>
                <p className="text-2xl font-bold text-primary-700 mt-1">{guide.totalEarnings}</p>
              </div>
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Response Time
                </p>
                <p className="text-secondary-900 dark:text-white mt-1">{guide.responseTime}</p>
              </div>
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Member Since
                </p>
                <p className="text-secondary-900 dark:text-white mt-1">{guide.joinDate}</p>
              </div>
            </div>
          </div>

          {/* Contact */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">Contact</h3>
            <button className="btn-primary w-full">Send Message</button>
            <button className="btn-secondary w-full mt-2">View Contact Info</button>
          </div>

          {/* Actions */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Admin Actions
            </h3>
            <div className="space-y-2">
              <button className="btn-secondary w-full text-sm">Edit Profile</button>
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
