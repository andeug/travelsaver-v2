import React, { useState } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Star, MapPin, Umbrella, Shield, Calendar, ChevronLeft, Heart, Share2 } from 'lucide-react'

export function DestinationDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [liked, setLiked] = useState(false)
  const [selectedImage, setSelectedImage] = useState(0)

  const destination = {
    id: 1,
    name: 'Paris, France',
    rating: 4.9,
    reviews: 1240,
    price: 2200,
    continent: 'Europe',
    image: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?w=800&h=400&fit=crop',
    images: [
      'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?w=800&h=400&fit=crop',
      'https://images.unsplash.com/photo-1431274172911-5dff6927c6d7?w=800&h=400&fit=crop',
      'https://images.unsplash.com/photo-1437652713033-4bdc4b305cc1?w=800&h=400&fit=crop',
    ],
    climate: 'Temperate',
    season: 'Spring, Fall',
    safety: 9.2,
    visaRequired: true,
    description: 'Paris, the City of Light, is one of the most romantic and iconic cities in the world. With its elegant architecture, world-class museums, and charming cafes, Paris offers an unforgettable experience.',
    highlights: [
      'Eiffel Tower - The iconic symbol of Paris',
      'Louvre Museum - Home to the Mona Lisa',
      'Notre-Dame Cathedral - Gothic architectural marvel',
      'Montmartre - Bohemian neighborhood with stunning views',
      'Arc de Triomphe - Monumental arch honoring military victories',
    ],
    activities: [
      { name: 'City Walking Tours', description: 'Explore neighborhoods with local guides', price: 45 },
      { name: 'Seine River Cruise', description: 'Romantic cruise along the river', price: 65 },
      { name: 'Cooking Class', description: 'Learn French cuisine', price: 95 },
      { name: 'Museum Visits', description: 'Access to major art museums', price: 80 },
    ],
    visaInfo: {
      required: true,
      type: 'Schengen Visa',
      processingTime: '2-4 weeks',
      document: 'Passport valid for 6+ months',
      requirements: 'Proof of accommodation, travel insurance, financial means',
    },
    reviews: [
      {
        id: 1,
        author: 'Sarah Chen',
        avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=sarah',
        rating: 5,
        date: '2 weeks ago',
        title: 'Absolutely magical!',
        content: 'Paris exceeded all my expectations. The people, the food, the architecture - everything is perfect. Highly recommend!',
      },
      {
        id: 2,
        author: 'John Smith',
        avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=john',
        rating: 5,
        date: '1 month ago',
        title: 'A must-visit destination',
        content: 'Incredible city with so much to see and do. The museums are world-class and the food is amazing.',
      },
      {
        id: 3,
        author: 'Emma Wilson',
        avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=emma',
        rating: 4,
        date: '1 month ago',
        title: 'Beautiful but crowded',
        content: 'Paris is beautiful but very touristy. Go in shoulder season to avoid crowds.',
      },
    ],
    relatedDestinations: [
      { id: 4, name: 'Barcelona, Spain', price: 1800, image: 'https://images.unsplash.com/photo-1562883676-8c6fbdf495c0?w=500&h=300&fit=crop' },
      { id: 8, name: 'Rome, Italy', price: 1950, image: 'https://images.unsplash.com/photo-1552832860-e0197b7bb174?w=500&h=300&fit=crop' },
      { id: 4, name: 'Amsterdam, Netherlands', price: 1600, image: 'https://images.unsplash.com/photo-1560707303-4e980ce876ad?w=500&h=300&fit=crop' },
    ],
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Navigation */}
      <div className="bg-white border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <button
            onClick={() => navigate(-1)}
            className="flex items-center gap-2 text-teal-600 hover:text-teal-700 font-semibold"
          >
            <ChevronLeft className="w-5 h-5" />
            Back
          </button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {/* Header with Title */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="flex justify-between items-start mb-8"
        >
          <div>
            <h1 className="text-4xl font-bold mb-2">{destination.name}</h1>
            <div className="flex items-center gap-4 flex-wrap">
              <div className="flex items-center gap-1">
                <Star className="w-5 h-5 text-amber-400 fill-current" />
                <span className="font-semibold">{destination.rating}</span>
                <span className="text-gray-600">({destination.reviews} reviews)</span>
              </div>
              <div className="flex items-center gap-1 text-gray-600">
                <MapPin className="w-5 h-5" />
                {destination.continent}
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setLiked(!liked)}
              className={`p-3 rounded-full transition-colors ${
                liked ? 'bg-red-100 text-red-600' : 'bg-gray-100 hover:bg-gray-200'
              }`}
            >
              <Heart className={`w-6 h-6 ${liked ? 'fill-current' : ''}`} />
            </button>
            <button className="p-3 rounded-full bg-gray-100 hover:bg-gray-200">
              <Share2 className="w-6 h-6" />
            </button>
          </div>
        </motion.div>

        {/* Image Gallery */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6 }}
          className="mb-12"
        >
          <div className="mb-4 rounded-xl overflow-hidden">
            <img
              src={destination.images[selectedImage]}
              alt={`${destination.name} ${selectedImage + 1}`}
              className="w-full h-96 object-cover"
            />
          </div>
          <div className="flex gap-2">
            {destination.images.map((image, index) => (
              <button
                key={index}
                onClick={() => setSelectedImage(index)}
                className={`w-24 h-24 rounded-lg overflow-hidden border-2 transition-all ${
                  selectedImage === index ? 'border-teal-600' : 'border-gray-200'
                }`}
              >
                <img src={image} alt="Gallery" className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        </motion.div>

        {/* Main Content */}
        <div className="grid lg:grid-cols-3 gap-12">
          <div className="lg:col-span-2 space-y-12">
            {/* Description */}
            <motion.section
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
            >
              <h2 className="text-2xl font-bold mb-4">About</h2>
              <p className="text-gray-700 text-lg leading-relaxed mb-6">{destination.description}</p>
            </motion.section>

            {/* Key Info */}
            <motion.section
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
            >
              <h2 className="text-2xl font-bold mb-6">Key Information</h2>
              <div className="grid md:grid-cols-2 gap-6">
                <div className="card p-6">
                  <div className="flex items-center gap-3 mb-2">
                    <Umbrella className="w-6 h-6 text-teal-600" />
                    <h3 className="font-semibold">Climate</h3>
                  </div>
                  <p className="text-gray-600">{destination.climate}</p>
                </div>
                <div className="card p-6">
                  <div className="flex items-center gap-3 mb-2">
                    <Calendar className="w-6 h-6 text-teal-600" />
                    <h3 className="font-semibold">Best Season</h3>
                  </div>
                  <p className="text-gray-600">{destination.season}</p>
                </div>
                <div className="card p-6">
                  <div className="flex items-center gap-3 mb-2">
                    <Shield className="w-6 h-6 text-teal-600" />
                    <h3 className="font-semibold">Safety Rating</h3>
                  </div>
                  <p className="text-gray-600">{destination.safety}/10 - Very Safe</p>
                </div>
                <div className="card p-6">
                  <div className="flex items-center gap-3 mb-2">
                    <MapPin className="w-6 h-6 text-teal-600" />
                    <h3 className="font-semibold">Visa Required</h3>
                  </div>
                  <p className="text-gray-600">{destination.visaRequired ? 'Yes' : 'No'}</p>
                </div>
              </div>
            </motion.section>

            {/* Highlights */}
            <motion.section
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
            >
              <h2 className="text-2xl font-bold mb-6">Top Attractions</h2>
              <ul className="space-y-3">
                {destination.highlights.map((highlight, index) => (
                  <li key={index} className="flex items-start gap-3 p-4 card">
                    <div className="w-8 h-8 rounded-full bg-teal-100 flex items-center justify-center flex-shrink-0 mt-1">
                      <MapPin className="w-4 h-4 text-teal-600" />
                    </div>
                    <span className="text-gray-700">{highlight}</span>
                  </li>
                ))}
              </ul>
            </motion.section>

            {/* Activities */}
            <motion.section
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
            >
              <h2 className="text-2xl font-bold mb-6">Available Activities</h2>
              <div className="space-y-4">
                {destination.activities.map((activity, index) => (
                  <div key={index} className="card p-6 flex justify-between items-center">
                    <div>
                      <h3 className="font-semibold">{activity.name}</h3>
                      <p className="text-gray-600">{activity.description}</p>
                    </div>
                    <div className="text-right">
                      <div className="text-2xl font-bold text-teal-600">${activity.price}</div>
                      <button className="text-teal-600 hover:text-teal-700 font-semibold text-sm mt-2">
                        Add to Trip
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </motion.section>

            {/* Visa Info */}
            {destination.visaRequired && (
              <motion.section
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6 }}
              >
                <h2 className="text-2xl font-bold mb-6">Visa Information</h2>
                <div className="card p-8 bg-gradient-brand-light">
                  <div className="grid md:grid-cols-2 gap-6">
                    <div>
                      <h3 className="font-semibold mb-2">Visa Type</h3>
                      <p className="text-gray-700">{destination.visaInfo.type}</p>
                    </div>
                    <div>
                      <h3 className="font-semibold mb-2">Processing Time</h3>
                      <p className="text-gray-700">{destination.visaInfo.processingTime}</p>
                    </div>
                    <div>
                      <h3 className="font-semibold mb-2">Required Document</h3>
                      <p className="text-gray-700">{destination.visaInfo.document}</p>
                    </div>
                    <div>
                      <h3 className="font-semibold mb-2">Key Requirements</h3>
                      <p className="text-gray-700 text-sm">{destination.visaInfo.requirements}</p>
                    </div>
                  </div>
                </div>
              </motion.section>
            )}

            {/* Reviews */}
            <motion.section
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
            >
              <h2 className="text-2xl font-bold mb-6">Traveler Reviews</h2>
              <div className="space-y-6">
                {destination.reviews.map((review) => (
                  <div key={review.id} className="card p-6">
                    <div className="flex items-start gap-4 mb-4">
                      <img src={review.avatar} alt={review.author} className="w-12 h-12 rounded-full" />
                      <div className="flex-1">
                        <div className="flex justify-between items-start">
                          <div>
                            <h3 className="font-semibold">{review.author}</h3>
                            <p className="text-sm text-gray-500">{review.date}</p>
                          </div>
                          <div className="flex gap-1">
                            {Array(review.rating).fill(0).map((_, i) => (
                              <Star key={i} className="w-4 h-4 text-amber-400 fill-current" />
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                    <h4 className="font-semibold mb-2">{review.title}</h4>
                    <p className="text-gray-700">{review.content}</p>
                  </div>
                ))}
              </div>
            </motion.section>
          </div>

          {/* Sidebar */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6 }}
            className="lg:col-span-1"
          >
            <div className="card p-8 sticky top-20">
              <div className="text-center mb-6">
                <div className="text-4xl font-bold text-teal-600 mb-2">${destination.price}</div>
                <div className="text-gray-600">Starting price per person</div>
              </div>

              <Link
                to="/booking"
                state={{ destination }}
                className="btn-primary w-full text-center block mb-4"
              >
                Book Now
              </Link>

              <button className="btn-secondary w-full">
                Save for Later
              </button>

              <hr className="my-6" />

              <div className="space-y-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-600">Peak Season</span>
                  <span className="font-semibold">{destination.season}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Best Time</span>
                  <span className="font-semibold">Spring & Fall</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Flight Time</span>
                  <span className="font-semibold">7-10 hours</span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Related Destinations */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="mt-20 pt-20 border-t"
        >
          <h2 className="text-3xl font-bold mb-8">You Might Also Like</h2>
          <div className="grid md:grid-cols-3 gap-8">
            {destination.relatedDestinations.map((dest) => (
              <Link
                key={dest.id}
                to={`/destinations/${dest.id}`}
                className="card card-hover overflow-hidden group"
              >
                <div className="relative h-48 overflow-hidden">
                  <img
                    src={dest.image}
                    alt={dest.name}
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform"
                  />
                </div>
                <div className="p-4">
                  <h3 className="font-semibold mb-2">{dest.name}</h3>
                  <div className="text-2xl font-bold text-teal-600">${dest.price}</div>
                </div>
              </Link>
            ))}
          </div>
        </motion.section>
      </div>
    </div>
  )
}
