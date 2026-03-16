import React, { useState } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Star, MapPin, Umbrella, Shield, Calendar, ChevronLeft, Heart, Share2, Loader2 } from 'lucide-react'
import { destinationsApi, wishlistApi } from '../services/api'

export function DestinationDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [liked, setLiked] = useState(false)
  const [selectedImage, setSelectedImage] = useState(0)

  const { data: destData, isLoading: destLoading } = useQuery({
    queryKey: ['destination', id],
    queryFn: () => destinationsApi.get(id!),
    enabled: !!id,
  })

  const { data: reviewsData, isLoading: reviewsLoading } = useQuery({
    queryKey: ['destination-reviews', id],
    queryFn: () => destinationsApi.reviews(id!),
    enabled: !!id,
  })

  const { data: relatedData } = useQuery({
    queryKey: ['featured-destinations'],
    queryFn: () => destinationsApi.featured(),
  })

  const addToWishlist = useMutation({
    mutationFn: () => wishlistApi.add(id!),
    onSuccess: () => {
      setLiked(true)
      queryClient.invalidateQueries({ queryKey: ['wishlist'] })
    },
  })

  const removeFromWishlist = useMutation({
    mutationFn: () => wishlistApi.remove(id!),
    onSuccess: () => {
      setLiked(false)
      queryClient.invalidateQueries({ queryKey: ['wishlist'] })
    },
  })

  const handleToggleWishlist = () => {
    if (liked) {
      removeFromWishlist.mutate()
    } else {
      addToWishlist.mutate()
    }
  }

  const destination = destData?.data
  const reviews: any[] = reviewsData?.data ?? []
  const relatedDestinations: any[] = (relatedData?.data ?? [])
    .filter((d: any) => d.id !== id)
    .slice(0, 3)

  if (destLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-12 h-12 text-teal-600 animate-spin mx-auto mb-4" />
          <p className="text-gray-600 text-lg">Loading destination...</p>
        </div>
      </div>
    )
  }

  if (!destination) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <MapPin className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h2 className="text-2xl font-bold mb-2">Destination not found</h2>
          <p className="text-gray-600 mb-4">The destination you are looking for does not exist.</p>
          <Link to="/destinations" className="btn-primary">
            Browse Destinations
          </Link>
        </div>
      </div>
    )
  }

  const images: string[] = destination.images?.length > 0
    ? destination.images
    : []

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
                <span className="text-gray-600">({destination.review_count ?? 0} reviews)</span>
              </div>
              <div className="flex items-center gap-1 text-gray-600">
                <MapPin className="w-5 h-5" />
                {destination.country}
              </div>
              {destination.category && (
                <span className="badge-primary text-xs">{destination.category}</span>
              )}
            </div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={handleToggleWishlist}
              disabled={addToWishlist.isPending || removeFromWishlist.isPending}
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
          {images.length > 0 ? (
            <>
              <div className="mb-4 rounded-xl overflow-hidden">
                <img
                  src={images[selectedImage]}
                  alt={`${destination.name} ${selectedImage + 1}`}
                  className="w-full h-96 object-cover"
                />
              </div>
              {images.length > 1 && (
                <div className="flex gap-2">
                  {images.map((image: string, index: number) => (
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
              )}
            </>
          ) : (
            <div className="mb-4 rounded-xl overflow-hidden">
              <div className="w-full h-96 bg-gradient-to-br from-teal-400 to-emerald-500 flex items-center justify-center">
                <MapPin className="w-24 h-24 text-white opacity-50" />
              </div>
            </div>
          )}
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
                    <MapPin className="w-6 h-6 text-teal-600" />
                    <h3 className="font-semibold">Country</h3>
                  </div>
                  <p className="text-gray-600">{destination.country}</p>
                </div>
                <div className="card p-6">
                  <div className="flex items-center gap-3 mb-2">
                    <Star className="w-6 h-6 text-teal-600" />
                    <h3 className="font-semibold">Rating</h3>
                  </div>
                  <p className="text-gray-600">{destination.rating} / 5 ({destination.review_count ?? 0} reviews)</p>
                </div>
                {destination.category && (
                  <div className="card p-6">
                    <div className="flex items-center gap-3 mb-2">
                      <Umbrella className="w-6 h-6 text-teal-600" />
                      <h3 className="font-semibold">Category</h3>
                    </div>
                    <p className="text-gray-600">{destination.category}</p>
                  </div>
                )}
                {(destination.latitude && destination.longitude) && (
                  <div className="card p-6">
                    <div className="flex items-center gap-3 mb-2">
                      <Shield className="w-6 h-6 text-teal-600" />
                      <h3 className="font-semibold">Coordinates</h3>
                    </div>
                    <p className="text-gray-600">{destination.latitude}, {destination.longitude}</p>
                  </div>
                )}
              </div>
            </motion.section>

            {/* Reviews */}
            <motion.section
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
            >
              <h2 className="text-2xl font-bold mb-6">Traveler Reviews</h2>
              {reviewsLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-8 h-8 text-teal-600 animate-spin" />
                </div>
              ) : reviews.length > 0 ? (
                <div className="space-y-6">
                  {reviews.map((review: any) => (
                    <div key={review.id} className="card p-6">
                      <div className="flex items-start gap-4 mb-4">
                        <div className="w-12 h-12 rounded-full bg-teal-100 flex items-center justify-center flex-shrink-0">
                          <span className="text-teal-600 font-semibold text-lg">
                            {(review.user_id || 'U').toString().charAt(0).toUpperCase()}
                          </span>
                        </div>
                        <div className="flex-1">
                          <div className="flex justify-between items-start">
                            <div>
                              <h3 className="font-semibold">{review.title || 'Review'}</h3>
                              <p className="text-sm text-gray-500">
                                {review.created_at
                                  ? new Date(review.created_at).toLocaleDateString('en-US', {
                                      year: 'numeric',
                                      month: 'long',
                                      day: 'numeric',
                                    })
                                  : ''}
                              </p>
                            </div>
                            <div className="flex gap-1">
                              {Array(review.rating || 0).fill(0).map((_: any, i: number) => (
                                <Star key={i} className="w-4 h-4 text-amber-400 fill-current" />
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                      <p className="text-gray-700">{review.content}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="card p-8 text-center">
                  <p className="text-gray-500">No reviews yet. Be the first to review this destination!</p>
                </div>
              )}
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
                <div className="text-4xl font-bold text-teal-600 mb-2">
                  KES {destination.price_per_night?.toLocaleString()}
                </div>
                <div className="text-gray-600">Starting price per night</div>
              </div>

              <Link
                to="/booking"
                state={{ destination }}
                className="btn-primary w-full text-center block mb-4"
              >
                Book Now
              </Link>

              <button
                onClick={handleToggleWishlist}
                disabled={addToWishlist.isPending || removeFromWishlist.isPending}
                className="btn-secondary w-full"
              >
                {liked ? 'Saved' : 'Save for Later'}
              </button>

              <hr className="my-6" />

              <div className="space-y-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-600">Country</span>
                  <span className="font-semibold">{destination.country}</span>
                </div>
                {destination.category && (
                  <div className="flex justify-between">
                    <span className="text-gray-600">Category</span>
                    <span className="font-semibold">{destination.category}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-gray-600">Currency</span>
                  <span className="font-semibold">{destination.currency || 'KES'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Reviews</span>
                  <span className="font-semibold">{destination.review_count ?? 0}</span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Related Destinations */}
        {relatedDestinations.length > 0 && (
          <motion.section
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="mt-20 pt-20 border-t"
          >
            <h2 className="text-3xl font-bold mb-8">You Might Also Like</h2>
            <div className="grid md:grid-cols-3 gap-8">
              {relatedDestinations.map((dest: any) => (
                <Link
                  key={dest.id}
                  to={`/destinations/${dest.id}`}
                  className="card card-hover overflow-hidden group"
                >
                  <div className="relative h-48 overflow-hidden">
                    {dest.images?.[0] ? (
                      <img
                        src={dest.images[0]}
                        alt={dest.name}
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-teal-400 to-emerald-500 flex items-center justify-center">
                        <MapPin className="w-12 h-12 text-white opacity-50" />
                      </div>
                    )}
                  </div>
                  <div className="p-4">
                    <h3 className="font-semibold mb-1">{dest.name}</h3>
                    <p className="text-sm text-gray-500 mb-2">{dest.country}</p>
                    <div className="text-2xl font-bold text-teal-600">
                      KES {dest.price_per_night?.toLocaleString()}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </motion.section>
        )}
      </div>
    </div>
  )
}
