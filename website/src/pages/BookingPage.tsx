import React, { useState } from 'react'
import { motion } from 'framer-motion'
import { Check, ChevronRight, MapPin, Users, Calendar, Hotel, Plane, Car, Shield, Loader2 } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery, useMutation } from '@tanstack/react-query'
import { bookingsApi, walletApi, destinationsApi } from '../services/api'

export function BookingPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const destinationId = searchParams.get('destination') || ''

  const { data: destData } = useQuery({
    queryKey: ['destination', destinationId],
    queryFn: () => destinationsApi.get(destinationId),
    enabled: !!destinationId,
  })

  const destination = destData?.data

  const [currentStep, setCurrentStep] = useState(1)
  const [bookingError, setBookingError] = useState('')
  const [formData, setFormData] = useState({
    destination: searchParams.get('name') || '',
    startDate: '',
    endDate: '',
    travelers: 2,
    hotel: null as number | null,
    flight: null as number | null,
    carRental: false,
    insurance: false,
    paymentMethod: 'wallet',
  })

  const { data: walletData } = useQuery({
    queryKey: ['wallet-balance'],
    queryFn: () => walletApi.balance(),
  })

  const walletBalance = walletData?.data?.balance ?? 0
  const walletCurrency = walletData?.data?.currency ?? 'KES'

  const createBooking = useMutation({
    mutationFn: (data: any) => bookingsApi.create(data),
    onSuccess: () => {
      navigate('/dashboard/bookings')
    },
    onError: (error: any) => {
      setBookingError(error.response?.data?.detail || error.message || 'Booking failed. Please try again.')
    },
  })

  const steps = [
    { number: 1, title: 'Dates & Travelers' },
    { number: 2, title: 'Select Hotel' },
    { number: 3, title: 'Select Flight' },
    { number: 4, title: 'Car Rental' },
    { number: 5, title: 'Insurance' },
    { number: 6, title: 'Review & Pay' },
  ]

  const destName = destination?.name ? `${destination.name}, ${destination.country}` : formData.destination
  const basePrice = destination?.price_from ?? 10000

  const hotels = [
    {
      id: 1,
      name: `${destName || 'Destination'} Premier Lodge`,
      rating: 4.8,
      price: Math.round(basePrice * 0.12),
      image: 'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=400&h=250&fit=crop',
      amenities: ['WiFi', 'Breakfast', 'Pool'],
    },
    {
      id: 2,
      name: `${destName || 'Destination'} Luxury Suite`,
      rating: 4.9,
      price: Math.round(basePrice * 0.18),
      image: 'https://images.unsplash.com/photo-1550355291-bbee04a92027?w=400&h=250&fit=crop',
      amenities: ['Kitchen', 'Balcony', 'WiFi'],
    },
    {
      id: 3,
      name: `${destName || 'Destination'} Budget Stay`,
      rating: 4.5,
      price: Math.round(basePrice * 0.06),
      image: 'https://images.unsplash.com/photo-1586195538326-c5793b4547f9?w=400&h=250&fit=crop',
      amenities: ['Social Area', 'WiFi', 'Lockers'],
    },
  ]

  const flights = [
    {
      id: 1,
      airline: 'Kenya Airways',
      departure: '08:00',
      arrival: '14:30',
      duration: '6h 30m',
      stops: 'Direct',
      price: Math.round(basePrice * 0.35),
      seats: 8,
    },
    {
      id: 2,
      airline: 'Ethiopian Airlines',
      departure: '14:00',
      arrival: '22:30',
      duration: '8h 30m',
      stops: '1 Stop',
      price: Math.round(basePrice * 0.25),
      seats: 12,
    },
    {
      id: 3,
      airline: 'RwandAir',
      departure: '18:00',
      arrival: '00:30+1',
      duration: '6h 30m',
      stops: 'Direct',
      price: Math.round(basePrice * 0.40),
      seats: 5,
    },
  ]

  const nights = formData.startDate && formData.endDate
    ? Math.max(1, Math.ceil((new Date(formData.endDate).getTime() - new Date(formData.startDate).getTime()) / 86400000))
    : 1
  const hotelPrice = formData.hotel ? hotels[formData.hotel - 1].price * nights : 0
  const flightPrice = formData.flight ? flights[formData.flight - 1].price : 0
  const carDailyRate = Math.round(basePrice * 0.03)
  const insuranceFee = Math.round(basePrice * 0.08)
  const carRentalPrice = formData.carRental ? carDailyRate * nights : 0
  const insurancePrice = formData.insurance ? insuranceFee : 0
  const totalPrice = hotelPrice + flightPrice + carRentalPrice + insurancePrice

  const handleCompleteBooking = () => {
    setBookingError('')
    createBooking.mutate({
      destination_id: destinationId || undefined,
      booking_type: 'hotel',
      check_in_date: formData.startDate,
      check_out_date: formData.endDate,
      num_guests: formData.travelers,
      total_amount: totalPrice,
      currency: 'KES',
      payment_method: formData.paymentMethod,
    })
  }

  const renderStep = () => {
    switch (currentStep) {
      case 1:
        return (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="space-y-6"
          >
            <div>
              <label className="block text-sm font-semibold mb-2">Destination</label>
              <input
                type="text"
                value={destName || formData.destination}
                className="input-field"
                disabled
              />
            </div>
            <div className="grid md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-semibold mb-2">Start Date</label>
                <input
                  type="date"
                  value={formData.startDate}
                  onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold mb-2">End Date</label>
                <input
                  type="date"
                  value={formData.endDate}
                  onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                  className="input-field"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-semibold mb-2">Number of Travelers</label>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((num) => (
                  <button
                    key={num}
                    onClick={() => setFormData({ ...formData, travelers: num })}
                    className={`w-12 h-12 rounded-lg font-semibold transition-colors ${
                      formData.travelers === num
                        ? 'bg-teal-600 text-white'
                        : 'bg-gray-200 hover:bg-gray-300'
                    }`}
                  >
                    {num}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )

      case 2:
        return (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="space-y-6"
          >
            {hotels.map((hotel) => (
              <div
                key={hotel.id}
                onClick={() => setFormData({ ...formData, hotel: hotel.id })}
                className={`card p-6 cursor-pointer transition-all ${
                  formData.hotel === hotel.id ? 'ring-2 ring-teal-600' : ''
                }`}
              >
                <div className="flex gap-6">
                  <img src={hotel.image} alt={hotel.name} className="w-32 h-24 rounded-lg object-cover" />
                  <div className="flex-1">
                    <h3 className="text-lg font-semibold mb-2">{hotel.name}</h3>
                    <div className="flex items-center gap-2 mb-3">
                      <span className="text-sm text-gray-600">&#9733; {hotel.rating}</span>
                    </div>
                    <div className="flex gap-2 mb-3">
                      {hotel.amenities.map((amenity) => (
                        <span key={amenity} className="badge-primary text-xs">{amenity}</span>
                      ))}
                    </div>
                    <div className="text-xl font-bold text-teal-600">KES {hotel.price.toLocaleString()}/night</div>
                  </div>
                  {formData.hotel === hotel.id && (
                    <Check className="w-6 h-6 text-teal-600" />
                  )}
                </div>
              </div>
            ))}
          </motion.div>
        )

      case 3:
        return (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="space-y-6"
          >
            {flights.map((flight) => (
              <div
                key={flight.id}
                onClick={() => setFormData({ ...formData, flight: flight.id })}
                className={`card p-6 cursor-pointer transition-all ${
                  formData.flight === flight.id ? 'ring-2 ring-teal-600' : ''
                }`}
              >
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h3 className="text-lg font-semibold">{flight.airline}</h3>
                    <p className="text-sm text-gray-600">{flight.stops}</p>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-bold text-teal-600">KES {flight.price.toLocaleString()}</div>
                    <div className="text-sm text-gray-600">{flight.seats} seats left</div>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div>
                    <div className="text-xl font-semibold">{flight.departure}</div>
                    <div className="text-sm text-gray-600">Departure</div>
                  </div>
                  <div className="flex-1 text-center">
                    <div className="text-sm text-gray-600 mb-1">{flight.duration}</div>
                    <div className="border-t-2 border-teal-600" />
                  </div>
                  <div className="text-right">
                    <div className="text-xl font-semibold">{flight.arrival}</div>
                    <div className="text-sm text-gray-600">Arrival</div>
                  </div>
                </div>
                {formData.flight === flight.id && (
                  <Check className="absolute top-6 right-6 w-6 h-6 text-teal-600" />
                )}
              </div>
            ))}
          </motion.div>
        )

      case 4:
        return (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="space-y-6"
          >
            <div className="card p-8 bg-gradient-brand-light">
              <div className="flex items-center gap-4">
                <input
                  type="checkbox"
                  checked={formData.carRental}
                  onChange={(e) => setFormData({ ...formData, carRental: e.target.checked })}
                  className="w-6 h-6 cursor-pointer"
                />
                <div className="flex-1">
                  <h3 className="text-lg font-semibold mb-1">Add Car Rental</h3>
                  <p className="text-gray-600">KES {carDailyRate.toLocaleString()} per day ({nights} days = KES {carRentalPrice.toLocaleString()})</p>
                </div>
              </div>
            </div>
            {formData.carRental && (
              <div className="card p-6 space-y-4">
                <div>
                  <label className="block text-sm font-semibold mb-2">Car Type</label>
                  <select className="input-field">
                    <option>Economy</option>
                    <option>Compact</option>
                    <option>Mid-size</option>
                    <option>SUV</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-semibold mb-2">Insurance Level</label>
                  <select className="input-field">
                    <option>Basic Coverage</option>
                    <option>Premium Coverage</option>
                    <option>Full Coverage</option>
                  </select>
                </div>
              </div>
            )}
          </motion.div>
        )

      case 5:
        return (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="space-y-6"
          >
            <div className="card p-8 bg-gradient-brand-light">
              <div className="flex items-center gap-4">
                <input
                  type="checkbox"
                  checked={formData.insurance}
                  onChange={(e) => setFormData({ ...formData, insurance: e.target.checked })}
                  className="w-6 h-6 cursor-pointer"
                />
                <div className="flex-1">
                  <h3 className="text-lg font-semibold mb-1">Travel Insurance</h3>
                  <p className="text-gray-600">Covers cancellation, medical, and lost luggage</p>
                </div>
                <div className="text-xl font-bold text-teal-600">+KES {insuranceFee.toLocaleString()}</div>
              </div>
            </div>
            {formData.insurance && (
              <div className="card p-6 space-y-4">
                <h3 className="font-semibold">Coverage Details</h3>
                <ul className="space-y-2 text-sm text-gray-700">
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600" />
                    Trip cancellation up to KES 500,000
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600" />
                    Medical coverage up to KES 10,000,000
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600" />
                    Lost luggage coverage up to KES 250,000
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600" />
                    24/7 emergency assistance
                  </li>
                </ul>
              </div>
            )}
          </motion.div>
        )

      case 6:
        return (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="space-y-6"
          >
            <div className="card p-8">
              <h3 className="text-2xl font-bold mb-6">Trip Summary</h3>
              <div className="space-y-4 pb-6 border-b">
                <div className="flex justify-between">
                  <span className="text-gray-600">Hotel ({nights} nights)</span>
                  <span className="font-semibold">KES {hotelPrice.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Flight</span>
                  <span className="font-semibold">KES {flightPrice.toLocaleString()}</span>
                </div>
                {formData.carRental && (
                  <div className="flex justify-between">
                    <span className="text-gray-600">Car Rental ({nights} days)</span>
                    <span className="font-semibold">KES {carRentalPrice.toLocaleString()}</span>
                  </div>
                )}
                {formData.insurance && (
                  <div className="flex justify-between">
                    <span className="text-gray-600">Travel Insurance</span>
                    <span className="font-semibold">KES {insurancePrice.toLocaleString()}</span>
                  </div>
                )}
              </div>
              <div className="flex justify-between items-center pt-6">
                <span className="text-xl font-semibold">Total</span>
                <span className="text-4xl font-bold text-teal-600">KES {totalPrice.toLocaleString()}</span>
              </div>
            </div>

            <div className="card p-6">
              <h3 className="font-semibold mb-4">Payment Method</h3>
              <div className="space-y-3">
                <label className={`flex items-center gap-3 p-4 border-2 rounded-lg cursor-pointer ${
                  formData.paymentMethod === 'wallet' ? 'border-teal-600' : 'border-gray-200 hover:border-gray-300'
                }`}>
                  <input
                    type="radio"
                    name="payment"
                    value="wallet"
                    checked={formData.paymentMethod === 'wallet'}
                    onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value })}
                  />
                  <span className="font-semibold">TravelSaver Wallet</span>
                  <span className="ml-auto text-teal-600">
                    Balance: {walletCurrency} {walletBalance.toLocaleString()}
                  </span>
                </label>
                <label className={`flex items-center gap-3 p-4 border-2 rounded-lg cursor-pointer ${
                  formData.paymentMethod === 'card' ? 'border-teal-600' : 'border-gray-200 hover:border-gray-300'
                }`}>
                  <input
                    type="radio"
                    name="payment"
                    value="card"
                    checked={formData.paymentMethod === 'card'}
                    onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value })}
                  />
                  <span className="font-semibold">Credit Card</span>
                </label>
                <label className={`flex items-center gap-3 p-4 border-2 rounded-lg cursor-pointer ${
                  formData.paymentMethod === 'mpesa' ? 'border-teal-600' : 'border-gray-200 hover:border-gray-300'
                }`}>
                  <input
                    type="radio"
                    name="payment"
                    value="mpesa"
                    checked={formData.paymentMethod === 'mpesa'}
                    onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value })}
                  />
                  <span className="font-semibold">M-Pesa</span>
                </label>
              </div>
            </div>

            {bookingError && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
                {bookingError}
              </div>
            )}
          </motion.div>
        )

      default:
        return null
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {/* Progress Bar */}
        <div className="mb-12">
          <div className="flex justify-between mb-4">
            {steps.map((step) => (
              <div key={step.number} className="flex flex-col items-center flex-1">
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ duration: 0.3, delay: (step.number - 1) * 0.1 }}
                  className={`w-12 h-12 rounded-full flex items-center justify-center font-bold mb-2 transition-colors ${
                    currentStep >= step.number
                      ? 'bg-teal-600 text-white'
                      : 'bg-gray-200 text-gray-600'
                  }`}
                >
                  {currentStep > step.number ? <Check className="w-6 h-6" /> : step.number}
                </motion.div>
                <div className="text-xs font-semibold text-center hidden md:block">{step.title}</div>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            {steps.map((step) => (
              <div
                key={step.number}
                className={`h-2 flex-1 rounded-full transition-colors ${
                  currentStep >= step.number ? 'bg-teal-600' : 'bg-gray-200'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Form */}
        <div className="grid lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2">
            <div className="card p-8">
              {renderStep()}
            </div>
          </div>

          {/* Price Summary */}
          <div className="lg:col-span-1">
            <div className="card p-6 sticky top-20 space-y-4">
              <h3 className="font-bold text-lg">Booking Summary</h3>
              <div className="space-y-2 text-sm">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-gray-500" />
                  <span>{destName || formData.destination || 'Select destination'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-gray-500" />
                  <span>{nights} nights</span>
                </div>
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-gray-500" />
                  <span>{formData.travelers} traveler{formData.travelers > 1 ? 's' : ''}</span>
                </div>
              </div>
              <hr />
              <div className="text-right">
                <div className="text-gray-600 text-sm mb-1">Total Price</div>
                <div className="text-3xl font-bold text-teal-600">KES {totalPrice.toLocaleString()}</div>
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Buttons */}
        <div className="flex justify-between mt-8">
          <button
            onClick={() => setCurrentStep(Math.max(1, currentStep - 1))}
            disabled={currentStep === 1}
            className="px-6 py-3 rounded-lg font-semibold border-2 border-gray-300 text-gray-700 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-100"
          >
            Previous
          </button>
          {currentStep < 6 ? (
            <button
              onClick={() => setCurrentStep(currentStep + 1)}
              className="btn-primary flex items-center gap-2"
            >
              Next <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={handleCompleteBooking}
              disabled={createBooking.isPending}
              className="btn-primary flex items-center gap-2 disabled:opacity-50"
            >
              {createBooking.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Processing...
                </>
              ) : (
                'Complete Booking'
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
