import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Check, ChevronRight, ChevronLeft, MapPin, Users, Calendar,
  Loader2, CreditCard, Smartphone, Wallet, Plane, Hotel,
  Car, Shield, PartyPopper, Copy, Download, Star,
} from 'lucide-react'
import { useSearchParams, Link } from 'react-router-dom'
import { useQuery, useMutation } from '@tanstack/react-query'
import { bookingsApi, walletApi, destinationsApi } from '../services/api'
import { Breadcrumbs } from '../components/shared/Breadcrumbs'

const stepVariants = {
  enter: { opacity: 0, x: 60 },
  center: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: -60 },
}

export function BookingPage() {
  const [searchParams] = useSearchParams()
  const destinationId = searchParams.get('destination') || ''

  const { data: destData, isLoading: destLoading } = useQuery({
    queryKey: ['destination', destinationId],
    queryFn: () => destinationsApi.get(destinationId),
    enabled: !!destinationId,
  })

  const destination = destData?.data

  const [currentStep, setCurrentStep] = useState(1)
  const [direction, setDirection] = useState(1)
  const [bookingError, setBookingError] = useState('')
  const [bookingRef, setBookingRef] = useState('')
  const [refCopied, setRefCopied] = useState(false)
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
    onSuccess: (response) => {
      const ref = response?.data?.id || response?.data?.booking_reference || `TS-${Date.now().toString(36).toUpperCase()}`
      setBookingRef(String(ref))
      goToStep(6)
    },
    onError: (error: any) => {
      setBookingError(error.response?.data?.detail || error.message || 'Booking failed. Please try again.')
    },
  })

  const steps = [
    { number: 1, title: 'Dates & Travelers', icon: Calendar },
    { number: 2, title: 'Accommodation', icon: Hotel },
    { number: 3, title: 'Flight', icon: Plane },
    { number: 4, title: 'Review & Pay', icon: CreditCard },
    { number: 5, title: 'Processing', icon: Loader2 },
    { number: 6, title: 'Confirmed', icon: Check },
  ]

  const visibleSteps = steps.slice(0, 4)

  const destName = destination?.name ? `${destination.name}, ${destination.country}` : formData.destination
  const basePrice = destination?.price_per_night ?? 5000

  const hotels = [
    {
      id: 1,
      name: `${destName ? destName.split(',')[0] : 'Destination'} Premier Lodge`,
      rating: 4.8,
      price: Math.round(basePrice * 1.2),
      image: 'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=400&h=250&fit=crop',
      amenities: ['WiFi', 'Breakfast', 'Pool', 'Spa'],
      type: 'Hotel',
    },
    {
      id: 2,
      name: `${destName ? destName.split(',')[0] : 'Destination'} Luxury Suite`,
      rating: 4.9,
      price: Math.round(basePrice * 1.8),
      image: 'https://images.unsplash.com/photo-1550355291-bbee04a92027?w=400&h=250&fit=crop',
      amenities: ['Kitchen', 'Balcony', 'WiFi', 'Gym'],
      type: 'Suite',
    },
    {
      id: 3,
      name: `${destName ? destName.split(',')[0] : 'Destination'} Budget Stay`,
      rating: 4.5,
      price: Math.round(basePrice * 0.6),
      image: 'https://images.unsplash.com/photo-1586195538326-c5793b4547f9?w=400&h=250&fit=crop',
      amenities: ['Social Area', 'WiFi', 'Lockers'],
      type: 'Hostel',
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
      price: Math.round(basePrice * 3.5),
      seats: 8,
      class: 'Economy',
    },
    {
      id: 2,
      airline: 'Ethiopian Airlines',
      departure: '14:00',
      arrival: '22:30',
      duration: '8h 30m',
      stops: '1 Stop',
      price: Math.round(basePrice * 2.5),
      seats: 12,
      class: 'Economy',
    },
    {
      id: 3,
      airline: 'RwandAir',
      departure: '18:00',
      arrival: '00:30+1',
      duration: '6h 30m',
      stops: 'Direct',
      price: Math.round(basePrice * 4),
      seats: 5,
      class: 'Business',
    },
  ]

  const nights = formData.startDate && formData.endDate
    ? Math.max(1, Math.ceil((new Date(formData.endDate).getTime() - new Date(formData.startDate).getTime()) / 86400000))
    : 1
  const hotelPrice = formData.hotel ? hotels[formData.hotel - 1].price * nights : 0
  const flightPrice = formData.flight ? flights[formData.flight - 1].price * formData.travelers : 0
  const carDailyRate = Math.round(basePrice * 0.3)
  const insuranceFee = Math.round(basePrice * 0.8)
  const carRentalPrice = formData.carRental ? carDailyRate * nights : 0
  const insurancePrice = formData.insurance ? insuranceFee * formData.travelers : 0
  const subtotal = hotelPrice + flightPrice + carRentalPrice + insurancePrice
  const serviceFee = Math.round(subtotal * 0.05)
  const totalPrice = subtotal + serviceFee

  const goToStep = (step: number) => {
    setDirection(step > currentStep ? 1 : -1)
    setCurrentStep(step)
  }

  const handleNext = () => {
    if (currentStep < 4) {
      goToStep(currentStep + 1)
    }
  }

  const handlePrev = () => {
    if (currentStep > 1) {
      goToStep(currentStep - 1)
    }
  }

  const canProceed = () => {
    switch (currentStep) {
      case 1:
        return formData.startDate && formData.endDate && formData.travelers > 0
      case 2:
        return true // Hotel is optional
      case 3:
        return true // Flight is optional
      case 4:
        return totalPrice > 0
      default:
        return true
    }
  }

  const handleCompleteBooking = () => {
    setBookingError('')
    goToStep(5)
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

  const handleCopyRef = () => {
    navigator.clipboard.writeText(bookingRef)
    setRefCopied(true)
    setTimeout(() => setRefCopied(false), 2000)
  }

  const renderStep = () => {
    switch (currentStep) {
      case 1:
        return (
          <div className="space-y-6">
            <div className="flex items-center gap-3 mb-2">
              <Calendar className="w-6 h-6 text-teal-600" />
              <h3 className="text-xl font-bold">Select Dates & Travelers</h3>
            </div>
            <div>
              <label className="block text-sm font-semibold mb-2">Destination</label>
              <div className="input-field bg-gray-50 flex items-center gap-2">
                <MapPin className="w-5 h-5 text-gray-400" />
                <span className="text-gray-700">{destName || formData.destination || 'Select a destination first'}</span>
              </div>
            </div>
            <div className="grid md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-semibold mb-2">Check-in Date</label>
                <input
                  type="date"
                  value={formData.startDate}
                  min={new Date().toISOString().split('T')[0]}
                  onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold mb-2">Check-out Date</label>
                <input
                  type="date"
                  value={formData.endDate}
                  min={formData.startDate || new Date().toISOString().split('T')[0]}
                  onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                  className="input-field"
                />
              </div>
            </div>
            {formData.startDate && formData.endDate && (
              <div className="bg-teal-50 rounded-xl p-4 flex items-center gap-3">
                <Calendar className="w-5 h-5 text-teal-600" />
                <span className="text-teal-700 font-semibold">{nights} night{nights !== 1 ? 's' : ''}</span>
                <span className="text-teal-600 text-sm">
                  ({new Date(formData.startDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                  {' - '}
                  {new Date(formData.endDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})
                </span>
              </div>
            )}
            <div>
              <label className="block text-sm font-semibold mb-3">Number of Travelers</label>
              <div className="flex gap-3 flex-wrap">
                {[1, 2, 3, 4, 5, 6].map((num) => (
                  <button
                    key={num}
                    onClick={() => setFormData({ ...formData, travelers: num })}
                    className={`w-14 h-14 rounded-xl font-bold text-lg transition-all duration-200 ${
                      formData.travelers === num
                        ? 'bg-teal-600 text-white shadow-lg scale-105'
                        : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                    }`}
                  >
                    {num}
                  </button>
                ))}
              </div>
              <p className="text-sm text-gray-500 mt-2 flex items-center gap-1">
                <Users className="w-4 h-4" />
                {formData.travelers} traveler{formData.travelers > 1 ? 's' : ''}
              </p>
            </div>
          </div>
        )

      case 2:
        return (
          <div className="space-y-6">
            <div className="flex items-center gap-3 mb-2">
              <Hotel className="w-6 h-6 text-teal-600" />
              <h3 className="text-xl font-bold">Choose Accommodation</h3>
            </div>
            <p className="text-gray-500 text-sm">Select a hotel or skip this step if you have your own accommodation.</p>

            {hotels.map((hotel) => (
              <motion.div
                key={hotel.id}
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
                onClick={() => setFormData({ ...formData, hotel: formData.hotel === hotel.id ? null : hotel.id })}
                className={`card p-4 md:p-6 cursor-pointer transition-all duration-200 ${
                  formData.hotel === hotel.id ? 'ring-2 ring-teal-600 bg-teal-50/30' : 'hover:shadow-card-lg'
                }`}
              >
                <div className="flex flex-col sm:flex-row gap-4 md:gap-6">
                  <img src={hotel.image} alt={hotel.name} className="w-full sm:w-36 h-28 rounded-xl object-cover" />
                  <div className="flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="badge-primary text-xs mb-2">{hotel.type}</span>
                        <h3 className="text-lg font-bold">{hotel.name}</h3>
                      </div>
                      {formData.hotel === hotel.id && (
                        <div className="w-8 h-8 rounded-full bg-teal-600 flex items-center justify-center flex-shrink-0">
                          <Check className="w-5 h-5 text-white" />
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1 mb-3">
                      <Star className="w-4 h-4 text-amber-400 fill-current" />
                      <span className="text-sm font-semibold">{hotel.rating}</span>
                    </div>
                    <div className="flex gap-2 mb-3 flex-wrap">
                      {hotel.amenities.map((amenity) => (
                        <span key={amenity} className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded-md">{amenity}</span>
                      ))}
                    </div>
                    <div className="text-xl font-bold text-teal-600">
                      KES {hotel.price.toLocaleString()}
                      <span className="text-sm font-normal text-gray-500"> /night</span>
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}

            {/* Add-ons */}
            <div className="space-y-3 pt-4">
              <h4 className="font-semibold text-gray-700">Optional Add-ons</h4>
              <label className={`flex items-center gap-4 p-4 rounded-xl cursor-pointer transition-all ${
                formData.carRental ? 'bg-teal-50 ring-1 ring-teal-200' : 'bg-gray-50 hover:bg-gray-100'
              }`}>
                <input
                  type="checkbox"
                  checked={formData.carRental}
                  onChange={(e) => setFormData({ ...formData, carRental: e.target.checked })}
                  className="w-5 h-5 cursor-pointer accent-teal-600"
                />
                <Car className="w-5 h-5 text-gray-500" />
                <div className="flex-1">
                  <p className="font-semibold text-sm">Car Rental</p>
                  <p className="text-xs text-gray-500">KES {carDailyRate.toLocaleString()}/day</p>
                </div>
                <span className="font-semibold text-teal-600 text-sm">+KES {(carDailyRate * nights).toLocaleString()}</span>
              </label>

              <label className={`flex items-center gap-4 p-4 rounded-xl cursor-pointer transition-all ${
                formData.insurance ? 'bg-teal-50 ring-1 ring-teal-200' : 'bg-gray-50 hover:bg-gray-100'
              }`}>
                <input
                  type="checkbox"
                  checked={formData.insurance}
                  onChange={(e) => setFormData({ ...formData, insurance: e.target.checked })}
                  className="w-5 h-5 cursor-pointer accent-teal-600"
                />
                <Shield className="w-5 h-5 text-gray-500" />
                <div className="flex-1">
                  <p className="font-semibold text-sm">Travel Insurance</p>
                  <p className="text-xs text-gray-500">Covers cancellation, medical & luggage</p>
                </div>
                <span className="font-semibold text-teal-600 text-sm">+KES {(insuranceFee * formData.travelers).toLocaleString()}</span>
              </label>
            </div>
          </div>
        )

      case 3:
        return (
          <div className="space-y-6">
            <div className="flex items-center gap-3 mb-2">
              <Plane className="w-6 h-6 text-teal-600" />
              <h3 className="text-xl font-bold">Choose Flight</h3>
            </div>
            <p className="text-gray-500 text-sm">Select a flight or skip this step if you are arranging your own transport.</p>

            {flights.map((flight) => (
              <motion.div
                key={flight.id}
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
                onClick={() => setFormData({ ...formData, flight: formData.flight === flight.id ? null : flight.id })}
                className={`card p-5 md:p-6 cursor-pointer transition-all duration-200 ${
                  formData.flight === flight.id ? 'ring-2 ring-teal-600 bg-teal-50/30' : 'hover:shadow-card-lg'
                }`}
              >
                <div className="flex justify-between items-start mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center">
                      <Plane className="w-5 h-5 text-gray-600" />
                    </div>
                    <div>
                      <h3 className="font-bold">{flight.airline}</h3>
                      <p className="text-xs text-gray-500">{flight.stops} -- {flight.class}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xl font-bold text-teal-600">KES {flight.price.toLocaleString()}</div>
                    <div className="text-xs text-gray-500">per person</div>
                    {flight.seats < 10 && (
                      <span className="text-xs text-red-500 font-semibold">{flight.seats} seats left</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-center">
                    <div className="text-xl font-bold">{flight.departure}</div>
                    <div className="text-xs text-gray-500">Departure</div>
                  </div>
                  <div className="flex-1">
                    <div className="text-xs text-gray-500 text-center mb-1">{flight.duration}</div>
                    <div className="relative">
                      <div className="border-t-2 border-gray-300" />
                      <Plane className="w-4 h-4 text-teal-600 absolute -top-2 left-1/2 -translate-x-1/2" />
                    </div>
                    <div className="text-xs text-gray-400 text-center mt-1">{flight.stops}</div>
                  </div>
                  <div className="text-center">
                    <div className="text-xl font-bold">{flight.arrival}</div>
                    <div className="text-xs text-gray-500">Arrival</div>
                  </div>
                  {formData.flight === flight.id && (
                    <div className="w-8 h-8 rounded-full bg-teal-600 flex items-center justify-center ml-2">
                      <Check className="w-5 h-5 text-white" />
                    </div>
                  )}
                </div>
              </motion.div>
            ))}
          </div>
        )

      case 4:
        return (
          <div className="space-y-6">
            <div className="flex items-center gap-3 mb-2">
              <CreditCard className="w-6 h-6 text-teal-600" />
              <h3 className="text-xl font-bold">Review & Pay</h3>
            </div>

            {/* Trip Summary */}
            <div className="card p-6">
              <h4 className="font-bold text-lg mb-4">Trip Summary</h4>
              <div className="space-y-3 pb-4 border-b">
                <div className="flex items-center gap-3 text-sm">
                  <MapPin className="w-4 h-4 text-gray-400" />
                  <span className="text-gray-600">Destination:</span>
                  <span className="font-semibold ml-auto">{destName || 'N/A'}</span>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <Calendar className="w-4 h-4 text-gray-400" />
                  <span className="text-gray-600">Dates:</span>
                  <span className="font-semibold ml-auto">{nights} night{nights > 1 ? 's' : ''}</span>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <Users className="w-4 h-4 text-gray-400" />
                  <span className="text-gray-600">Travelers:</span>
                  <span className="font-semibold ml-auto">{formData.travelers}</span>
                </div>
              </div>

              {/* Price breakdown */}
              <div className="space-y-3 py-4 border-b">
                {formData.hotel && (
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">
                      <Hotel className="w-4 h-4 inline mr-1" />
                      {hotels[formData.hotel - 1].name} ({nights} nights)
                    </span>
                    <span className="font-semibold">KES {hotelPrice.toLocaleString()}</span>
                  </div>
                )}
                {formData.flight && (
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">
                      <Plane className="w-4 h-4 inline mr-1" />
                      {flights[formData.flight - 1].airline} (x{formData.travelers})
                    </span>
                    <span className="font-semibold">KES {flightPrice.toLocaleString()}</span>
                  </div>
                )}
                {formData.carRental && (
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">
                      <Car className="w-4 h-4 inline mr-1" />
                      Car Rental ({nights} days)
                    </span>
                    <span className="font-semibold">KES {carRentalPrice.toLocaleString()}</span>
                  </div>
                )}
                {formData.insurance && (
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">
                      <Shield className="w-4 h-4 inline mr-1" />
                      Travel Insurance (x{formData.travelers})
                    </span>
                    <span className="font-semibold">KES {insurancePrice.toLocaleString()}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Service Fee (5%)</span>
                  <span className="font-semibold">KES {serviceFee.toLocaleString()}</span>
                </div>
              </div>

              <div className="flex justify-between items-center pt-4">
                <span className="text-xl font-bold">Total</span>
                <span className="text-3xl font-bold text-teal-600">KES {totalPrice.toLocaleString()}</span>
              </div>
            </div>

            {/* Payment Method */}
            <div className="card p-6">
              <h4 className="font-bold text-lg mb-4">Payment Method</h4>
              <div className="space-y-3">
                {[
                  { value: 'wallet', label: 'TravelSaver Wallet', icon: Wallet, extra: `Balance: ${walletCurrency} ${walletBalance.toLocaleString()}` },
                  { value: 'mpesa', label: 'M-Pesa', icon: Smartphone, extra: 'Pay via STK Push' },
                  { value: 'card', label: 'Credit / Debit Card', icon: CreditCard, extra: 'Visa, Mastercard' },
                ].map((method) => {
                  const MethodIcon = method.icon
                  return (
                    <label
                      key={method.value}
                      className={`flex items-center gap-4 p-4 border-2 rounded-xl cursor-pointer transition-all ${
                        formData.paymentMethod === method.value
                          ? 'border-teal-600 bg-teal-50/50'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <input
                        type="radio"
                        name="payment"
                        value={method.value}
                        checked={formData.paymentMethod === method.value}
                        onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value })}
                        className="hidden"
                      />
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                        formData.paymentMethod === method.value ? 'bg-teal-100' : 'bg-gray-100'
                      }`}>
                        <MethodIcon className={`w-5 h-5 ${
                          formData.paymentMethod === method.value ? 'text-teal-600' : 'text-gray-500'
                        }`} />
                      </div>
                      <div className="flex-1">
                        <span className="font-semibold">{method.label}</span>
                        <p className="text-xs text-gray-500">{method.extra}</p>
                      </div>
                      <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                        formData.paymentMethod === method.value ? 'border-teal-600' : 'border-gray-300'
                      }`}>
                        {formData.paymentMethod === method.value && (
                          <div className="w-3 h-3 rounded-full bg-teal-600" />
                        )}
                      </div>
                    </label>
                  )
                })}
              </div>

              {formData.paymentMethod === 'wallet' && totalPrice > walletBalance && (
                <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-700 text-sm">
                  Insufficient wallet balance. Please top up or select a different payment method.
                </div>
              )}
            </div>

            {bookingError && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
                {bookingError}
              </div>
            )}
          </div>
        )

      case 5:
        return (
          <div className="text-center py-16">
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
              className="inline-block mb-6"
            >
              <Loader2 className="w-16 h-16 text-teal-600" />
            </motion.div>
            <h3 className="text-2xl font-bold mb-2">Processing Your Booking</h3>
            <p className="text-gray-600">Please wait while we confirm your reservation...</p>
            <div className="mt-8 max-w-xs mx-auto">
              <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                <motion.div
                  className="h-full bg-gradient-brand"
                  initial={{ width: '0%' }}
                  animate={{ width: '90%' }}
                  transition={{ duration: 3, ease: 'easeOut' }}
                />
              </div>
            </div>
          </div>
        )

      case 6:
        return (
          <div className="text-center py-12">
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 200, delay: 0.2 }}
              className="inline-flex items-center justify-center w-24 h-24 rounded-full bg-emerald-100 mb-6"
            >
              <PartyPopper className="w-12 h-12 text-emerald-600" />
            </motion.div>

            <motion.h3
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 }}
              className="text-3xl font-bold mb-2"
            >
              Booking Confirmed!
            </motion.h3>

            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.6 }}
              className="text-gray-600 mb-8"
            >
              Your trip to {destName || 'your destination'} has been booked successfully.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.8 }}
              className="card p-6 max-w-md mx-auto mb-8"
            >
              <p className="text-sm text-gray-500 mb-2">Booking Reference</p>
              <div className="flex items-center justify-center gap-3">
                <span className="text-2xl font-mono font-bold text-teal-600">{bookingRef}</span>
                <button onClick={handleCopyRef} className="p-2 rounded-lg hover:bg-gray-100 transition-colors">
                  {refCopied ? <Check className="w-5 h-5 text-emerald-600" /> : <Copy className="w-5 h-5 text-gray-400" />}
                </button>
              </div>

              <div className="mt-6 space-y-3 text-sm text-left">
                <div className="flex justify-between">
                  <span className="text-gray-600">Destination</span>
                  <span className="font-semibold">{destName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Dates</span>
                  <span className="font-semibold">{formData.startDate} to {formData.endDate}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Travelers</span>
                  <span className="font-semibold">{formData.travelers}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Total Paid</span>
                  <span className="font-bold text-teal-600">KES {totalPrice.toLocaleString()}</span>
                </div>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 1 }}
              className="flex flex-col sm:flex-row gap-3 justify-center"
            >
              <Link to="/wallet" className="btn-secondary flex items-center justify-center gap-2">
                <Download className="w-4 h-4" />
                View in Wallet
              </Link>
              <Link to="/destinations" className="btn-primary flex items-center justify-center gap-2">
                Explore More <ChevronRight className="w-4 h-4" />
              </Link>
            </motion.div>
          </div>
        )

      default:
        return null
    }
  }

  if (destLoading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-12 h-12 text-teal-600 animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Loading destination details...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12">
        <Breadcrumbs />
        {/* Progress Bar */}
        {currentStep <= 4 && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-10"
          >
            <div className="flex justify-between mb-4">
              {visibleSteps.map((step) => {
                const StepIcon = step.icon
                const isActive = currentStep === step.number
                const isComplete = currentStep > step.number
                return (
                  <div key={step.number} className="flex flex-col items-center flex-1">
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ duration: 0.3, delay: (step.number - 1) * 0.1 }}
                      className={`w-12 h-12 rounded-2xl flex items-center justify-center font-bold mb-2 transition-all duration-300 ${
                        isComplete
                          ? 'bg-emerald-500 text-white'
                          : isActive
                            ? 'bg-teal-600 text-white shadow-lg scale-110'
                            : 'bg-gray-200 text-gray-500'
                      }`}
                    >
                      {isComplete ? <Check className="w-6 h-6" /> : <StepIcon className="w-5 h-5" />}
                    </motion.div>
                    <div className={`text-xs font-semibold text-center hidden md:block ${
                      isActive ? 'text-teal-600' : isComplete ? 'text-emerald-600' : 'text-gray-500'
                    }`}>
                      {step.title}
                    </div>
                  </div>
                )
              })}
            </div>
            <div className="flex gap-1">
              {visibleSteps.map((step) => (
                <div key={step.number} className="h-1.5 flex-1 rounded-full overflow-hidden bg-gray-200">
                  <motion.div
                    className={`h-full rounded-full ${
                      currentStep > step.number ? 'bg-emerald-500' : currentStep === step.number ? 'bg-teal-600' : ''
                    }`}
                    initial={{ width: '0%' }}
                    animate={{ width: currentStep >= step.number ? '100%' : '0%' }}
                    transition={{ duration: 0.3 }}
                  />
                </div>
              ))}
            </div>
          </motion.div>
        )}

        {/* Content Grid */}
        <div className={`grid ${currentStep <= 4 ? 'lg:grid-cols-3' : ''} gap-8`}>
          <div className={currentStep <= 4 ? 'lg:col-span-2' : ''}>
            <div className={currentStep <= 4 ? 'card p-6 md:p-8' : ''}>
              <AnimatePresence mode="wait" custom={direction}>
                <motion.div
                  key={currentStep}
                  custom={direction}
                  variants={stepVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.3 }}
                >
                  {renderStep()}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          {/* Sidebar */}
          {currentStep <= 4 && (
            <div className="lg:col-span-1">
              <div className="card p-6 sticky top-20">
                <h3 className="font-bold text-lg mb-4">Booking Summary</h3>
                <div className="space-y-3 text-sm">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-gray-400 flex-shrink-0" />
                    <span className="truncate">{destName || formData.destination || 'Select destination'}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-gray-400 flex-shrink-0" />
                    <span>{formData.startDate && formData.endDate ? `${nights} night${nights > 1 ? 's' : ''}` : 'Select dates'}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-gray-400 flex-shrink-0" />
                    <span>{formData.travelers} traveler{formData.travelers > 1 ? 's' : ''}</span>
                  </div>
                  {formData.hotel && (
                    <div className="flex items-center gap-2 text-teal-600">
                      <Hotel className="w-4 h-4 flex-shrink-0" />
                      <span className="truncate">{hotels[formData.hotel - 1].name}</span>
                    </div>
                  )}
                  {formData.flight && (
                    <div className="flex items-center gap-2 text-teal-600">
                      <Plane className="w-4 h-4 flex-shrink-0" />
                      <span>{flights[formData.flight - 1].airline}</span>
                    </div>
                  )}
                  {formData.carRental && (
                    <div className="flex items-center gap-2 text-teal-600">
                      <Car className="w-4 h-4 flex-shrink-0" />
                      <span>Car Rental</span>
                    </div>
                  )}
                  {formData.insurance && (
                    <div className="flex items-center gap-2 text-teal-600">
                      <Shield className="w-4 h-4 flex-shrink-0" />
                      <span>Travel Insurance</span>
                    </div>
                  )}
                </div>
                <hr className="my-4" />
                <div className="text-right">
                  <div className="text-gray-500 text-xs mb-1">Total Price</div>
                  <motion.div
                    key={totalPrice}
                    initial={{ scale: 0.95 }}
                    animate={{ scale: 1 }}
                    className="text-3xl font-bold text-teal-600"
                  >
                    KES {totalPrice.toLocaleString()}
                  </motion.div>
                  {serviceFee > 0 && (
                    <div className="text-xs text-gray-400 mt-1">Includes KES {serviceFee.toLocaleString()} service fee</div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Navigation Buttons */}
        {currentStep <= 4 && (
          <div className="flex justify-between mt-8">
            <button
              onClick={handlePrev}
              disabled={currentStep === 1}
              className="flex items-center gap-2 px-6 py-3 rounded-xl font-semibold border-2 border-gray-300 text-gray-700 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-gray-50 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              Previous
            </button>
            {currentStep < 4 ? (
              <button
                onClick={handleNext}
                disabled={!canProceed()}
                className="btn-primary flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Next <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={handleCompleteBooking}
                disabled={createBooking.isPending || totalPrice === 0 || (formData.paymentMethod === 'wallet' && totalPrice > walletBalance)}
                className="btn-primary flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed px-8"
              >
                {createBooking.isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Processing...
                  </>
                ) : (
                  <>
                    Complete Booking
                    <Check className="w-4 h-4" />
                  </>
                )}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
