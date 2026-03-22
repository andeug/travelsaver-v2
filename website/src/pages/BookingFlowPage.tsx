import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useSearchParams, useLocation, Link } from 'react-router-dom'
import { useQuery, useMutation } from '@tanstack/react-query'
import {
  Check, ChevronRight, ChevronLeft, MapPin, Users, Calendar, Star, Wifi, Coffee,
  Waves, Shield, Car, Compass, CreditCard, Smartphone, Wallet, Globe,
  Loader2, Download, Share2, Copy, CheckCircle, Tag, Percent,
} from 'lucide-react'
import { bookingsApi, walletApi, destinationsApi, guidesApi } from '../services/api'

interface BookingState {
  destinationId: string
  destinationName: string
  destinationCountry: string
  destinationImage: string
  checkIn: string
  checkOut: string
  travelers: number
  bookingType: 'vacation' | 'business' | 'adventure' | 'honeymoon'
  selectedHotel: number | null
  insurance: boolean
  airportTransfer: boolean
  guidedTour: boolean
  promoCode: string
  promoDiscount: number
  useWallet: boolean
  walletAmount: number
  paymentMethod: 'mpesa' | 'card' | 'wallet' | 'paypal'
  mpesaPhone: string
  cardNumber: string
  cardExpiry: string
  cardCvc: string
  cardName: string
  agreedTerms: boolean
}

const STEPS = [
  { number: 1, title: 'Trip Details', icon: MapPin },
  { number: 2, title: 'Accommodation', icon: Star },
  { number: 3, title: 'Extras', icon: Shield },
  { number: 4, title: 'Review', icon: Tag },
  { number: 5, title: 'Payment', icon: CreditCard },
  { number: 6, title: 'Confirmation', icon: CheckCircle },
]

const BOOKING_TYPES = [
  { value: 'vacation', label: 'Vacation', icon: '🏖️', desc: 'Relaxation & sightseeing' },
  { value: 'business', label: 'Business', icon: '💼', desc: 'Work travel' },
  { value: 'adventure', label: 'Adventure', icon: '🏔️', desc: 'Thrilling experiences' },
  { value: 'honeymoon', label: 'Honeymoon', icon: '💕', desc: 'Romantic getaway' },
]

export function BookingFlowPage() {
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const routeState = location.state as Record<string, string | undefined> | null

  const destinationId = searchParams.get('destination') || routeState?.destinationId || ''

  const { data: destData } = useQuery({
    queryKey: ['destination', destinationId],
    queryFn: () => destinationsApi.get(destinationId),
    enabled: !!destinationId,
  })

  const { data: walletData } = useQuery({
    queryKey: ['wallet-balance'],
    queryFn: () => walletApi.balance(),
  })

  const destination = destData?.data
  const walletBalance = walletData?.data?.balance ?? 0

  const [currentStep, setCurrentStep] = useState(1)
  const [bookingRef, setBookingRef] = useState('')
  const [isProcessing, setIsProcessing] = useState(false)
  const [paymentError, setPaymentError] = useState('')

  const [booking, setBooking] = useState<BookingState>({
    destinationId,
    destinationName: routeState?.name || searchParams.get('name') || '',
    destinationCountry: routeState?.country || '',
    destinationImage: routeState?.image || '',
    checkIn: '',
    checkOut: '',
    travelers: 2,
    bookingType: 'vacation',
    selectedHotel: null,
    insurance: false,
    airportTransfer: false,
    guidedTour: false,
    promoCode: '',
    promoDiscount: 0,
    useWallet: false,
    walletAmount: 0,
    paymentMethod: 'mpesa',
    mpesaPhone: '',
    cardNumber: '',
    cardExpiry: '',
    cardCvc: '',
    cardName: '',
    agreedTerms: false,
  })

  useEffect(() => {
    if (destination) {
      setBooking(prev => ({
        ...prev,
        destinationName: destination.name || prev.destinationName,
        destinationCountry: destination.country || prev.destinationCountry,
        destinationImage: destination.image_url || destination.images?.[0]?.url || prev.destinationImage,
        destinationId: destination.id || prev.destinationId,
      }))
    }
  }, [destination])

  const basePrice = destination?.price_from ?? 15000

  // Fetch real hotel partners from API
  const { data: hotelsData } = useQuery({
    queryKey: ['hotels', booking.destinationName],
    queryFn: () => guidesApi.hotels(booking.destinationName || undefined),
  })

  const apiHotels = hotelsData?.data?.items || []

  // Use API hotels if available, otherwise generate from destination price
  const hotels: { id: number; name: string; stars: number; rating: number; reviews: number; price: number; image: string; amenities: string[]; description: string }[] = apiHotels.length > 0
    ? apiHotels.map((h: Record<string, unknown>, i: number) => ({
        id: i + 1,
        name: h.name as string,
        stars: (h.stars as number) || 4,
        rating: (h.rating as number) || 4.5,
        reviews: (h.reviews as number) || 0,
        price: (h.price as number) || Math.round(basePrice * 0.12),
        image: (h.image as string) || `https://picsum.photos/id/${164 + i * 13}/500/300`,
        amenities: Array.isArray(h.amenities) ? (h.amenities as string[]) : ['Free WiFi', 'Breakfast'],
        description: (h.description as string) || '',
      }))
    : [
        { id: 1, name: `${booking.destinationName || 'Destination'} Grand Resort`, stars: 5, rating: 4.9, reviews: 324, price: Math.round(basePrice * 0.2), image: 'https://picsum.photos/id/164/500/300', amenities: ['Free WiFi', 'Breakfast Included', 'Pool & Spa', 'Gym', 'Room Service'], description: 'Luxury beachfront resort.' },
        { id: 2, name: `${booking.destinationName || 'Destination'} Boutique Hotel`, stars: 4, rating: 4.7, reviews: 198, price: Math.round(basePrice * 0.12), image: 'https://picsum.photos/id/177/500/300', amenities: ['Free WiFi', 'Kitchenette', 'Balcony', 'Concierge'], description: 'Charming boutique hotel.' },
        { id: 3, name: `${booking.destinationName || 'Destination'} Budget Inn`, stars: 3, rating: 4.4, reviews: 456, price: Math.round(basePrice * 0.06), image: 'https://picsum.photos/id/188/500/300', amenities: ['Free WiFi', 'Shared Kitchen', 'Lounge'], description: 'Comfortable budget accommodation.' },
      ]

  const nights = booking.checkIn && booking.checkOut
    ? Math.max(1, Math.ceil((new Date(booking.checkOut).getTime() - new Date(booking.checkIn).getTime()) / 86400000))
    : 1

  const selectedHotel = booking.selectedHotel ? hotels.find((h: any) => h.id === booking.selectedHotel) : null
  const hotelTotal = selectedHotel ? selectedHotel.price * nights : 0
  const serviceFee = Math.round(hotelTotal * 0.05)
  const taxes = Math.round(hotelTotal * 0.16)
  const insurancePrice = booking.insurance ? Math.round(basePrice * 0.08) : 0
  const transferPrice = booking.airportTransfer ? Math.round(basePrice * 0.04) * booking.travelers : 0
  const tourPrice = booking.guidedTour ? Math.round(basePrice * 0.15) * booking.travelers : 0
  const subtotal = hotelTotal + serviceFee + taxes + insurancePrice + transferPrice + tourPrice
  const discount = booking.promoDiscount > 0 ? Math.round(subtotal * (booking.promoDiscount / 100)) : 0
  const walletDeduction = booking.useWallet ? Math.min(booking.walletAmount, subtotal - discount) : 0
  const totalPrice = subtotal - discount - walletDeduction

  const createBooking = useMutation({
    mutationFn: (data: Record<string, unknown>) => bookingsApi.create(data),
    onSuccess: (res) => {
      const ref = res.data?.booking_reference || res.data?.id || `TS-${Date.now().toString(36).toUpperCase()}`
      setBookingRef(ref)
      setPaymentError('')
      setCurrentStep(6)
      setIsProcessing(false)
    },
    onError: (error: Error & { response?: { data?: { detail?: string } } }) => {
      setIsProcessing(false)
      setPaymentError(
        error.response?.data?.detail || error.message || 'Payment failed. Please try again.'
      )
    },
  })

  const handlePayNow = () => {
    if (!booking.agreedTerms) return
    setPaymentError('')

    // Validate dates
    if (!booking.checkIn || !booking.checkOut) {
      setPaymentError('Please select check-in and check-out dates.')
      return
    }
    if (new Date(booking.checkOut) <= new Date(booking.checkIn)) {
      setPaymentError('Check-out date must be after check-in date.')
      return
    }
    if (booking.travelers < 1) {
      setPaymentError('At least one traveler is required.')
      return
    }

    // Validate payment method fields
    if (booking.paymentMethod === 'mpesa' && booking.mpesaPhone.length < 9) {
      setPaymentError('Please enter a valid M-Pesa phone number.')
      return
    }
    if (booking.paymentMethod === 'card') {
      if (!booking.cardName.trim()) { setPaymentError('Please enter the cardholder name.'); return }
      if (booking.cardNumber.replace(/\s/g, '').length < 16) { setPaymentError('Please enter a valid card number.'); return }
      if (booking.cardExpiry.length < 5) { setPaymentError('Please enter a valid expiry date.'); return }
      if (booking.cardCvc.length < 3) { setPaymentError('Please enter a valid CVC.'); return }
    }
    if (booking.paymentMethod === 'wallet' && walletBalance < totalPrice) {
      setPaymentError('Insufficient wallet balance. Please top up or select a different payment method.')
      return
    }

    setIsProcessing(true)

    setTimeout(() => {
      createBooking.mutate({
        destination_id: booking.destinationId || undefined,
        booking_type: 'hotel',
        start_date: booking.checkIn,
        end_date: booking.checkOut,
        travelers_count: booking.travelers,
        total_amount: totalPrice,
        payment_method: booking.paymentMethod,
      })
    }, 2000)
  }

  const applyPromo = () => {
    const code = booking.promoCode.toUpperCase().trim()
    if (code === 'TRAVEL10') {
      setBooking(prev => ({ ...prev, promoDiscount: 10 }))
    } else if (code === 'SAVE20') {
      setBooking(prev => ({ ...prev, promoDiscount: 20 }))
    } else if (code === 'WELCOME') {
      setBooking(prev => ({ ...prev, promoDiscount: 5 }))
    } else {
      setBooking(prev => ({ ...prev, promoDiscount: 0 }))
    }
  }

  const canProceed = () => {
    switch (currentStep) {
      case 1:
        return booking.checkIn && booking.checkOut && booking.travelers > 0 && new Date(booking.checkOut) > new Date(booking.checkIn)
      case 2:
        return booking.selectedHotel !== null
      case 3:
        return true
      case 4:
        return true
      case 5:
        return booking.agreedTerms
      default:
        return true
    }
  }

  const goNext = () => {
    if (currentStep < 5 && canProceed()) {
      setCurrentStep(currentStep + 1)
    }
  }

  const goBack = () => {
    if (currentStep > 1 && currentStep < 6) {
      setCurrentStep(currentStep - 1)
    }
  }

  const stepVariants = {
    enter: { opacity: 0, x: 40 },
    center: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: -40 },
  }

  const destDisplay = booking.destinationName
    ? `${booking.destinationName}${booking.destinationCountry ? `, ${booking.destinationCountry}` : ''}`
    : 'Your Destination'

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      {/* Sticky Progress Bar */}
      {currentStep < 6 && (
        <div className="sticky top-0 z-40 bg-white dark:bg-gray-800 border-b shadow-sm">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">Book Your Trip</h2>
              <span className="text-sm text-gray-500 dark:text-gray-400">Step {currentStep} of 5</span>
            </div>
            <div className="flex gap-1">
              {STEPS.slice(0, 5).map((step) => (
                <div
                  key={step.number}
                  className={`h-1.5 flex-1 rounded-full transition-all duration-500 ${
                    currentStep >= step.number ? 'bg-teal-600' : 'bg-gray-200 dark:bg-gray-700'
                  }`}
                />
              ))}
            </div>
            <div className="flex justify-between mt-3">
              {STEPS.slice(0, 5).map((step) => {
                const Icon = step.icon
                return (
                  <button
                    key={step.number}
                    onClick={() => step.number < currentStep && setCurrentStep(step.number)}
                    disabled={step.number > currentStep}
                    className={`flex items-center gap-1.5 text-xs font-medium transition-colors ${
                      currentStep === step.number
                        ? 'text-teal-600'
                        : currentStep > step.number
                        ? 'text-teal-500 cursor-pointer hover:text-teal-700'
                        : 'text-gray-400'
                    }`}
                  >
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs ${
                      currentStep > step.number
                        ? 'bg-teal-600 text-white'
                        : currentStep === step.number
                        ? 'bg-teal-100 text-teal-600'
                        : 'bg-gray-100 dark:bg-gray-800 text-gray-400'
                    }`}>
                      {currentStep > step.number ? <Check className="w-3.5 h-3.5" /> : <Icon className="w-3.5 h-3.5" />}
                    </div>
                    <span className="hidden md:inline">{step.title}</span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      )}

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className={currentStep < 4 && currentStep < 6 ? 'lg:grid lg:grid-cols-3 lg:gap-8' : ''}>
        <div className={currentStep < 4 && currentStep < 6 ? 'lg:col-span-2' : ''}>
        <AnimatePresence mode="wait">
          {/* Step 1: Trip Details */}
          {currentStep === 1 && (
            <motion.div
              key="step1"
              variants={stepVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.3 }}
            >
              <div className="mb-8">
                <h1 className="text-3xl font-bold mb-2 dark:text-white">Trip Details</h1>
                <p className="text-gray-600 dark:text-gray-300">Tell us about your travel plans</p>
              </div>

              {/* Destination Card */}
              {(booking.destinationImage || destination) && (
                <div className="card overflow-hidden mb-8">
                  <div className="relative h-48 md:h-56">
                    <img
                      src={booking.destinationImage || 'https://picsum.photos/id/178/800/400'}
                      alt={destDisplay}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                    <div className="absolute bottom-4 left-6">
                      <div className="flex items-center gap-2 text-white/80 text-sm mb-1">
                        <MapPin className="w-4 h-4" />
                        <span>{booking.destinationCountry || 'Destination'}</span>
                      </div>
                      <h3 className="text-2xl font-bold text-white">{destDisplay}</h3>
                    </div>
                  </div>
                </div>
              )}

              <div className="grid lg:grid-cols-2 gap-8">
                <div className="space-y-6">
                  {/* Dates */}
                  <div className="card p-6">
                    <h3 className="font-bold text-lg mb-4 flex items-center gap-2">
                      <Calendar className="w-5 h-5 text-teal-600" />
                      Travel Dates
                    </h3>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Check-in</label>
                        <input
                          type="date"
                          value={booking.checkIn}
                          onChange={(e) => setBooking({ ...booking, checkIn: e.target.value })}
                          min={new Date().toISOString().split('T')[0]}
                          className="input-field"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Check-out</label>
                        <input
                          type="date"
                          value={booking.checkOut}
                          onChange={(e) => setBooking({ ...booking, checkOut: e.target.value })}
                          min={booking.checkIn || new Date().toISOString().split('T')[0]}
                          className="input-field"
                        />
                      </div>
                    </div>
                    {booking.checkIn && booking.checkOut && (
                      <p className="text-sm text-teal-600 mt-3 font-medium">{nights} night{nights > 1 ? 's' : ''}</p>
                    )}
                  </div>

                  {/* Travelers */}
                  <div className="card p-6">
                    <h3 className="font-bold text-lg mb-4 flex items-center gap-2">
                      <Users className="w-5 h-5 text-teal-600" />
                      Number of Travelers
                    </h3>
                    <div className="flex items-center gap-4">
                      <button
                        onClick={() => setBooking({ ...booking, travelers: Math.max(1, booking.travelers - 1) })}
                        className="w-10 h-10 rounded-full border-2 border-gray-300 dark:border-gray-600 flex items-center justify-center font-bold hover:border-teal-600 hover:text-teal-600 transition-colors"
                      >
                        -
                      </button>
                      <span className="text-3xl font-bold w-12 text-center dark:text-white">{booking.travelers}</span>
                      <button
                        onClick={() => setBooking({ ...booking, travelers: Math.min(10, booking.travelers + 1) })}
                        className="w-10 h-10 rounded-full border-2 border-gray-300 dark:border-gray-600 flex items-center justify-center font-bold hover:border-teal-600 hover:text-teal-600 transition-colors"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>

                {/* Booking Type */}
                <div className="card p-6">
                  <h3 className="font-bold text-lg mb-4 flex items-center gap-2">
                    <Compass className="w-5 h-5 text-teal-600" />
                    Trip Type
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    {BOOKING_TYPES.map((type) => (
                      <button
                        key={type.value}
                        onClick={() => setBooking({ ...booking, bookingType: type.value as any })}
                        className={`p-4 rounded-xl border-2 text-left transition-all ${
                          booking.bookingType === type.value
                            ? 'border-teal-600 bg-teal-50 dark:bg-teal-900/20'
                            : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
                        }`}
                      >
                        <div className="text-2xl mb-2">{type.icon}</div>
                        <div className="font-semibold dark:text-white">{type.label}</div>
                        <div className="text-xs text-gray-500 dark:text-gray-400">{type.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* Step 2: Accommodation */}
          {currentStep === 2 && (
            <motion.div
              key="step2"
              variants={stepVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.3 }}
            >
              <div className="mb-8">
                <h1 className="text-3xl font-bold mb-2 dark:text-white">Choose Your Stay</h1>
                <p className="text-gray-600 dark:text-gray-300">Select accommodation for {nights} night{nights > 1 ? 's' : ''} in {destDisplay}</p>
              </div>

              <div className="space-y-6">
                {hotels.map((hotel: any) => (
                  <motion.div
                    key={hotel.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3, delay: hotel.id * 0.1 }}
                    onClick={() => setBooking({ ...booking, selectedHotel: hotel.id })}
                    className={`card overflow-hidden cursor-pointer transition-all hover:shadow-lg ${
                      booking.selectedHotel === hotel.id ? 'ring-2 ring-teal-600 shadow-lg' : ''
                    }`}
                  >
                    <div className="md:flex">
                      <div className="md:w-72 h-48 md:h-auto relative">
                        <img src={hotel.image} alt={hotel.name} className="w-full h-full object-cover" />
                        {booking.selectedHotel === hotel.id && (
                          <div className="absolute top-3 right-3 w-8 h-8 bg-teal-600 rounded-full flex items-center justify-center">
                            <Check className="w-5 h-5 text-white" />
                          </div>
                        )}
                      </div>
                      <div className="flex-1 p-6">
                        <div className="flex items-start justify-between mb-2">
                          <div>
                            <h3 className="text-xl font-bold dark:text-white">{hotel.name}</h3>
                            <div className="flex items-center gap-2 mt-1">
                              <div className="flex">
                                {Array.from({ length: hotel.stars }).map((_, i) => (
                                  <Star key={i} className="w-4 h-4 text-amber-400 fill-amber-400" />
                                ))}
                              </div>
                              <span className="text-sm text-gray-600 dark:text-gray-300">
                                {hotel.rating} ({hotel.reviews} reviews)
                              </span>
                            </div>
                          </div>
                        </div>
                        <p className="text-gray-600 dark:text-gray-300 text-sm mb-4">{hotel.description}</p>
                        <div className="flex flex-wrap gap-2 mb-4">
                          {hotel.amenities.map((amenity: string) => (
                            <span key={amenity} className="inline-flex items-center gap-1 px-2.5 py-1 bg-gray-100 dark:bg-gray-800 rounded-full text-xs font-medium text-gray-700 dark:text-gray-200">
                              {amenity.includes('WiFi') && <Wifi className="w-3 h-3" />}
                              {amenity.includes('Breakfast') && <Coffee className="w-3 h-3" />}
                              {amenity.includes('Pool') && <Waves className="w-3 h-3" />}
                              {amenity}
                            </span>
                          ))}
                        </div>
                        <div className="flex items-baseline gap-1">
                          <span className="text-2xl font-bold text-teal-600">KES {hotel.price.toLocaleString()}</span>
                          <span className="text-gray-500 dark:text-gray-400">/night</span>
                          <span className="ml-auto text-sm text-gray-500 dark:text-gray-400">
                            Total: KES {(hotel.price * nights).toLocaleString()}
                          </span>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          )}

          {/* Step 3: Extras */}
          {currentStep === 3 && (
            <motion.div
              key="step3"
              variants={stepVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.3 }}
            >
              <div className="mb-8">
                <h1 className="text-3xl font-bold mb-2 dark:text-white">Add Extras</h1>
                <p className="text-gray-600 dark:text-gray-300">Enhance your trip with optional add-ons</p>
              </div>

              <div className="space-y-4">
                {/* Travel Insurance */}
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 }}
                  className={`card p-6 cursor-pointer transition-all ${
                    booking.insurance ? 'ring-2 ring-teal-600 bg-teal-50/30 dark:bg-teal-900/20' : 'hover:shadow-md'
                  }`}
                  onClick={() => setBooking({ ...booking, insurance: !booking.insurance })}
                >
                  <div className="flex items-start gap-4">
                    <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${
                      booking.insurance ? 'bg-teal-600 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300'
                    }`}>
                      <Shield className="w-6 h-6" />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <h3 className="text-lg font-bold dark:text-white">Travel Insurance</h3>
                        <span className="text-xl font-bold text-teal-600">+KES {Math.round(basePrice * 0.08).toLocaleString()}</span>
                      </div>
                      <p className="text-gray-600 dark:text-gray-300 text-sm mt-1">Comprehensive coverage for cancellation, medical emergencies, and lost luggage</p>
                      {booking.insurance && (
                        <motion.ul
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          className="mt-3 space-y-1.5"
                        >
                          <li className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
                            <Check className="w-4 h-4 text-teal-600" /> Trip cancellation up to KES 500,000
                          </li>
                          <li className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
                            <Check className="w-4 h-4 text-teal-600" /> Medical coverage up to KES 10,000,000
                          </li>
                          <li className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
                            <Check className="w-4 h-4 text-teal-600" /> Lost luggage up to KES 250,000
                          </li>
                          <li className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
                            <Check className="w-4 h-4 text-teal-600" /> 24/7 emergency assistance
                          </li>
                        </motion.ul>
                      )}
                    </div>
                    <div className={`w-6 h-6 rounded border-2 flex items-center justify-center ${
                      booking.insurance ? 'bg-teal-600 border-teal-600' : 'border-gray-300 dark:border-gray-600'
                    }`}>
                      {booking.insurance && <Check className="w-4 h-4 text-white" />}
                    </div>
                  </div>
                </motion.div>

                {/* Airport Transfer */}
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2 }}
                  className={`card p-6 cursor-pointer transition-all ${
                    booking.airportTransfer ? 'ring-2 ring-teal-600 bg-teal-50/30 dark:bg-teal-900/20' : 'hover:shadow-md'
                  }`}
                  onClick={() => setBooking({ ...booking, airportTransfer: !booking.airportTransfer })}
                >
                  <div className="flex items-start gap-4">
                    <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${
                      booking.airportTransfer ? 'bg-teal-600 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300'
                    }`}>
                      <Car className="w-6 h-6" />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <h3 className="text-lg font-bold dark:text-white">Airport Transfer</h3>
                        <span className="text-xl font-bold text-teal-600">
                          +KES {(Math.round(basePrice * 0.04) * booking.travelers).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-gray-600 dark:text-gray-300 text-sm mt-1">
                        Private transfer between airport and hotel for {booking.travelers} traveler{booking.travelers > 1 ? 's' : ''}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                        KES {Math.round(basePrice * 0.04).toLocaleString()} per person (round trip)
                      </p>
                    </div>
                    <div className={`w-6 h-6 rounded border-2 flex items-center justify-center ${
                      booking.airportTransfer ? 'bg-teal-600 border-teal-600' : 'border-gray-300 dark:border-gray-600'
                    }`}>
                      {booking.airportTransfer && <Check className="w-4 h-4 text-white" />}
                    </div>
                  </div>
                </motion.div>

                {/* Guided Tour */}
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 }}
                  className={`card p-6 cursor-pointer transition-all ${
                    booking.guidedTour ? 'ring-2 ring-teal-600 bg-teal-50/30 dark:bg-teal-900/20' : 'hover:shadow-md'
                  }`}
                  onClick={() => setBooking({ ...booking, guidedTour: !booking.guidedTour })}
                >
                  <div className="flex items-start gap-4">
                    <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${
                      booking.guidedTour ? 'bg-teal-600 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300'
                    }`}>
                      <Compass className="w-6 h-6" />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <h3 className="text-lg font-bold dark:text-white">Guided Tour Package</h3>
                        <span className="text-xl font-bold text-teal-600">
                          +KES {(Math.round(basePrice * 0.15) * booking.travelers).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-gray-600 dark:text-gray-300 text-sm mt-1">
                        Full-day guided tour with local expert covering top attractions and hidden gems
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                        KES {Math.round(basePrice * 0.15).toLocaleString()} per person, includes lunch and entrance fees
                      </p>
                    </div>
                    <div className={`w-6 h-6 rounded border-2 flex items-center justify-center ${
                      booking.guidedTour ? 'bg-teal-600 border-teal-600' : 'border-gray-300 dark:border-gray-600'
                    }`}>
                      {booking.guidedTour && <Check className="w-4 h-4 text-white" />}
                    </div>
                  </div>
                </motion.div>
              </div>

              {/* Extras Summary */}
              <div className="card p-6 mt-8 bg-gray-50 dark:bg-gray-900">
                <h3 className="font-bold mb-3 dark:text-white">Extras Summary</h3>
                {!booking.insurance && !booking.airportTransfer && !booking.guidedTour ? (
                  <p className="text-gray-500 dark:text-gray-400 text-sm">No extras selected. You can proceed without extras.</p>
                ) : (
                  <div className="space-y-2 text-sm">
                    {booking.insurance && (
                      <div className="flex justify-between">
                        <span>Travel Insurance</span>
                        <span className="font-semibold">KES {insurancePrice.toLocaleString()}</span>
                      </div>
                    )}
                    {booking.airportTransfer && (
                      <div className="flex justify-between">
                        <span>Airport Transfer ({booking.travelers} pax)</span>
                        <span className="font-semibold">KES {transferPrice.toLocaleString()}</span>
                      </div>
                    )}
                    {booking.guidedTour && (
                      <div className="flex justify-between">
                        <span>Guided Tour ({booking.travelers} pax)</span>
                        <span className="font-semibold">KES {tourPrice.toLocaleString()}</span>
                      </div>
                    )}
                    <div className="flex justify-between pt-2 border-t dark:border-gray-700 font-bold">
                      <span>Extras Total</span>
                      <span className="text-teal-600">KES {(insurancePrice + transferPrice + tourPrice).toLocaleString()}</span>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* Step 4: Review */}
          {currentStep === 4 && (
            <motion.div
              key="step4"
              variants={stepVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.3 }}
            >
              <div className="mb-8">
                <h1 className="text-3xl font-bold mb-2 dark:text-white">Review Your Booking</h1>
                <p className="text-gray-600 dark:text-gray-300">Verify all details before proceeding to payment</p>
              </div>

              <div className="grid lg:grid-cols-3 gap-8">
                <div className="lg:col-span-2 space-y-6">
                  {/* Trip Summary */}
                  <div className="card p-6">
                    <h3 className="font-bold text-lg mb-4 dark:text-white">Trip Summary</h3>
                    <div className="space-y-3">
                      <div className="flex items-center gap-3">
                        <MapPin className="w-5 h-5 text-gray-400" />
                        <div>
                          <p className="font-semibold">{destDisplay}</p>
                          <p className="text-sm text-gray-500 dark:text-gray-400 capitalize">{booking.bookingType} trip</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <Calendar className="w-5 h-5 text-gray-400" />
                        <div>
                          <p className="font-semibold">{booking.checkIn} to {booking.checkOut}</p>
                          <p className="text-sm text-gray-500 dark:text-gray-400">{nights} night{nights > 1 ? 's' : ''}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <Users className="w-5 h-5 text-gray-400" />
                        <p className="font-semibold">{booking.travelers} traveler{booking.travelers > 1 ? 's' : ''}</p>
                      </div>
                    </div>
                  </div>

                  {/* Hotel */}
                  {selectedHotel && (
                    <div className="card p-6">
                      <h3 className="font-bold text-lg mb-4 dark:text-white">Accommodation</h3>
                      <div className="flex gap-4">
                        <img src={selectedHotel.image} alt={selectedHotel.name} className="w-24 h-24 rounded-lg object-cover" />
                        <div>
                          <p className="font-bold">{selectedHotel.name}</p>
                          <div className="flex items-center gap-1 mt-1">
                            {Array.from({ length: selectedHotel.stars }).map((_, i) => (
                              <Star key={i} className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                            ))}
                          </div>
                          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                            KES {selectedHotel.price.toLocaleString()} x {nights} nights
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Extras */}
                  {(booking.insurance || booking.airportTransfer || booking.guidedTour) && (
                    <div className="card p-6">
                      <h3 className="font-bold text-lg mb-4 dark:text-white">Add-ons</h3>
                      <div className="space-y-2">
                        {booking.insurance && (
                          <div className="flex items-center gap-2 text-sm">
                            <Shield className="w-4 h-4 text-teal-600" />
                            <span>Travel Insurance</span>
                          </div>
                        )}
                        {booking.airportTransfer && (
                          <div className="flex items-center gap-2 text-sm">
                            <Car className="w-4 h-4 text-teal-600" />
                            <span>Airport Transfer</span>
                          </div>
                        )}
                        {booking.guidedTour && (
                          <div className="flex items-center gap-2 text-sm">
                            <Compass className="w-4 h-4 text-teal-600" />
                            <span>Guided Tour Package</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Promo Code */}
                  <div className="card p-6">
                    <h3 className="font-bold text-lg mb-4 flex items-center gap-2">
                      <Percent className="w-5 h-5 text-teal-600" />
                      Promo Code
                    </h3>
                    <div className="flex gap-3">
                      <input
                        type="text"
                        placeholder="Enter promo code"
                        value={booking.promoCode}
                        onChange={(e) => setBooking({ ...booking, promoCode: e.target.value, promoDiscount: 0 })}
                        className="input-field flex-1"
                      />
                      <button
                        onClick={applyPromo}
                        disabled={!booking.promoCode}
                        className="px-6 py-2 bg-teal-600 text-white rounded-lg font-semibold hover:bg-teal-700 disabled:opacity-50 transition-colors"
                      >
                        Apply
                      </button>
                    </div>
                    {booking.promoDiscount > 0 && (
                      <p className="text-sm text-emerald-600 mt-2 font-medium">
                        Code applied! {booking.promoDiscount}% discount
                      </p>
                    )}
                    {booking.promoCode && booking.promoDiscount === 0 && (
                      <p className="text-xs text-gray-400 mt-2">Try: TRAVEL10, SAVE20, or WELCOME</p>
                    )}
                  </div>

                  {/* Use Wallet */}
                  <div className="card p-6">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="font-bold text-lg flex items-center gap-2">
                        <Wallet className="w-5 h-5 text-teal-600" />
                        Pay with Wallet
                      </h3>
                      <span className="text-sm text-gray-500 dark:text-gray-400">Balance: KES {walletBalance.toLocaleString()}</span>
                    </div>
                    <label className="flex items-center gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={booking.useWallet}
                        onChange={(e) => setBooking({
                          ...booking,
                          useWallet: e.target.checked,
                          walletAmount: e.target.checked ? Math.min(walletBalance, subtotal - discount) : 0,
                        })}
                        className="w-5 h-5"
                      />
                      <span className="font-medium">Use wallet balance to partially pay</span>
                    </label>
                    {booking.useWallet && (
                      <div className="mt-3">
                        <label className="block text-sm font-medium mb-1">Amount from wallet</label>
                        <div className="relative">
                          <span className="absolute left-4 top-3 text-gray-500 dark:text-gray-400">KES</span>
                          <input
                            type="number"
                            value={booking.walletAmount}
                            onChange={(e) => setBooking({
                              ...booking,
                              walletAmount: Math.min(walletBalance, Math.max(0, Number(e.target.value))),
                            })}
                            max={Math.min(walletBalance, subtotal - discount)}
                            className="input-field pl-14"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Price Breakdown */}
                <div className="lg:col-span-1">
                  <div className="card p-6 sticky top-40">
                    <h3 className="font-bold text-lg mb-4 dark:text-white">Price Breakdown</h3>
                    <div className="space-y-3 text-sm">
                      {selectedHotel && (
                        <div className="flex justify-between">
                          <span className="text-gray-600 dark:text-gray-300">Accommodation ({nights} nights)</span>
                          <span className="font-medium">KES {hotelTotal.toLocaleString()}</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span className="text-gray-600 dark:text-gray-300">Service fee</span>
                        <span className="font-medium">KES {serviceFee.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600 dark:text-gray-300">Taxes (16%)</span>
                        <span className="font-medium">KES {taxes.toLocaleString()}</span>
                      </div>
                      {booking.insurance && (
                        <div className="flex justify-between">
                          <span className="text-gray-600 dark:text-gray-300">Travel Insurance</span>
                          <span className="font-medium">KES {insurancePrice.toLocaleString()}</span>
                        </div>
                      )}
                      {booking.airportTransfer && (
                        <div className="flex justify-between">
                          <span className="text-gray-600 dark:text-gray-300">Airport Transfer</span>
                          <span className="font-medium">KES {transferPrice.toLocaleString()}</span>
                        </div>
                      )}
                      {booking.guidedTour && (
                        <div className="flex justify-between">
                          <span className="text-gray-600 dark:text-gray-300">Guided Tour</span>
                          <span className="font-medium">KES {tourPrice.toLocaleString()}</span>
                        </div>
                      )}
                      {discount > 0 && (
                        <div className="flex justify-between text-emerald-600">
                          <span>Promo discount (-{booking.promoDiscount}%)</span>
                          <span className="font-medium">-KES {discount.toLocaleString()}</span>
                        </div>
                      )}
                      {walletDeduction > 0 && (
                        <div className="flex justify-between text-blue-600">
                          <span>Wallet payment</span>
                          <span className="font-medium">-KES {walletDeduction.toLocaleString()}</span>
                        </div>
                      )}
                      <div className="border-t dark:border-gray-700 pt-3 mt-3">
                        <div className="flex justify-between items-baseline">
                          <span className="font-bold text-lg">Total</span>
                          <span className="font-bold text-2xl text-teal-600">KES {totalPrice.toLocaleString()}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* Step 5: Payment */}
          {currentStep === 5 && (
            <motion.div
              key="step5"
              variants={stepVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.3 }}
            >
              <div className="mb-8">
                <h1 className="text-3xl font-bold mb-2 dark:text-white">Payment</h1>
                <p className="text-gray-600 dark:text-gray-300">Complete your booking of KES {totalPrice.toLocaleString()}</p>
              </div>

              <div className="grid lg:grid-cols-3 gap-8">
                <div className="lg:col-span-2 space-y-6">
                  {/* Payment Method Tabs */}
                  <div className="card overflow-hidden">
                    <div className="flex border-b dark:border-gray-700">
                      {[
                        { key: 'mpesa', label: 'M-Pesa', icon: Smartphone },
                        { key: 'card', label: 'Card', icon: CreditCard },
                        { key: 'wallet', label: 'Wallet', icon: Wallet },
                        { key: 'paypal', label: 'PayPal', icon: Globe },
                      ].map((method) => {
                        const Icon = method.icon
                        return (
                          <button
                            key={method.key}
                            onClick={() => setBooking({ ...booking, paymentMethod: method.key as any })}
                            className={`flex-1 flex items-center justify-center gap-2 px-4 py-4 font-semibold text-sm transition-colors ${
                              booking.paymentMethod === method.key
                                ? 'bg-teal-50 dark:bg-teal-900/20 text-teal-600 border-b-2 border-teal-600'
                                : 'text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                            {method.label}
                          </button>
                        )
                      })}
                    </div>

                    <div className="p-6">
                      {/* M-Pesa */}
                      {booking.paymentMethod === 'mpesa' && (
                        <div className="space-y-4">
                          <div className="p-4 bg-green-50 rounded-lg border border-green-200">
                            <p className="text-sm text-green-800">
                              An STK push will be sent to your phone. Enter your M-Pesa PIN to confirm payment.
                            </p>
                          </div>
                          <div>
                            <label className="block text-sm font-semibold mb-2 dark:text-gray-200">M-Pesa Phone Number</label>
                            <div className="relative">
                              <span className="absolute left-4 top-3 text-gray-500 dark:text-gray-400">+254</span>
                              <input
                                type="tel"
                                placeholder="7XX XXX XXX"
                                value={booking.mpesaPhone}
                                onChange={(e) => setBooking({ ...booking, mpesaPhone: e.target.value.replace(/\D/g, '').slice(0, 9) })}
                                className="input-field pl-16"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Card */}
                      {booking.paymentMethod === 'card' && (
                        <div className="space-y-4">
                          <div>
                            <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Cardholder Name</label>
                            <input
                              type="text"
                              placeholder="John Doe"
                              value={booking.cardName}
                              onChange={(e) => setBooking({ ...booking, cardName: e.target.value })}
                              className="input-field"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Card Number</label>
                            <input
                              type="text"
                              placeholder="4242 4242 4242 4242"
                              value={booking.cardNumber}
                              onChange={(e) => setBooking({
                                ...booking,
                                cardNumber: e.target.value
                                  .replace(/\D/g, '')
                                  .slice(0, 16)
                                  .replace(/(.{4})/g, '$1 ')
                                  .trim(),
                              })}
                              className="input-field"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Expiry</label>
                              <input
                                type="text"
                                placeholder="MM/YY"
                                value={booking.cardExpiry}
                                onChange={(e) => {
                                  let val = e.target.value.replace(/\D/g, '').slice(0, 4)
                                  if (val.length > 2) val = val.slice(0, 2) + '/' + val.slice(2)
                                  setBooking({ ...booking, cardExpiry: val })
                                }}
                                className="input-field"
                              />
                            </div>
                            <div>
                              <label className="block text-sm font-semibold mb-2 dark:text-gray-200">CVC</label>
                              <input
                                type="text"
                                placeholder="123"
                                value={booking.cardCvc}
                                onChange={(e) => setBooking({ ...booking, cardCvc: e.target.value.replace(/\D/g, '').slice(0, 4) })}
                                className="input-field"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Wallet */}
                      {booking.paymentMethod === 'wallet' && (
                        <div className="space-y-4">
                          <div className="p-6 bg-gradient-to-r from-teal-600 to-emerald-600 rounded-xl text-white">
                            <p className="text-teal-100 text-sm mb-1">Wallet Balance</p>
                            <p className="text-3xl font-bold">KES {walletBalance.toLocaleString()}</p>
                          </div>
                          {walletBalance < totalPrice && (
                            <div className="p-4 bg-amber-50 rounded-lg border border-amber-200">
                              <p className="text-sm text-amber-800">
                                Insufficient balance. You need KES {(totalPrice - walletBalance).toLocaleString()} more.
                                <Link to="/wallet" className="text-amber-900 font-semibold ml-1 underline">Top up now</Link>
                              </p>
                            </div>
                          )}
                        </div>
                      )}

                      {/* PayPal */}
                      {booking.paymentMethod === 'paypal' && (
                        <div className="text-center py-6">
                          <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
                            <Globe className="w-8 h-8 text-blue-600" />
                          </div>
                          <p className="text-gray-600 dark:text-gray-300 mb-2">You will be redirected to PayPal to complete your payment</p>
                          <p className="text-2xl font-bold text-teal-600">KES {totalPrice.toLocaleString()}</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Terms */}
                  <div className="card p-6">
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={booking.agreedTerms}
                        onChange={(e) => setBooking({ ...booking, agreedTerms: e.target.checked })}
                        className="w-5 h-5 mt-0.5"
                      />
                      <span className="text-sm text-gray-600 dark:text-gray-300">
                        I agree to the <a href="#" className="text-teal-600 underline">Terms of Service</a>,{' '}
                        <a href="#" className="text-teal-600 underline">Privacy Policy</a>, and{' '}
                        <a href="#" className="text-teal-600 underline">Cancellation Policy</a>.
                        I understand that this booking is subject to availability.
                      </span>
                    </label>
                  </div>

                  {/* Error */}
                  {(paymentError || createBooking.isError) && (
                    <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
                      {paymentError || 'Payment failed. Please try again.'}
                    </div>
                  )}

                  {/* Pay Button */}
                  <button
                    onClick={handlePayNow}
                    disabled={!booking.agreedTerms || isProcessing}
                    className="w-full btn-primary py-4 text-lg flex items-center justify-center gap-3 disabled:opacity-50"
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="w-6 h-6 animate-spin" />
                        Processing Payment...
                      </>
                    ) : (
                      <>
                        Pay KES {totalPrice.toLocaleString()}
                        <ChevronRight className="w-5 h-5" />
                      </>
                    )}
                  </button>
                </div>

                {/* Sidebar Summary */}
                <div className="lg:col-span-1">
                  <div className="card p-6 sticky top-40">
                    <h3 className="font-bold text-lg mb-4 dark:text-white">Order Summary</h3>
                    <div className="space-y-3 text-sm">
                      <div className="flex justify-between">
                        <span className="text-gray-600 dark:text-gray-300">Accommodation</span>
                        <span>KES {hotelTotal.toLocaleString()}</span>
                      </div>
                      {insurancePrice > 0 && (
                        <div className="flex justify-between">
                          <span className="text-gray-600 dark:text-gray-300">Insurance</span>
                          <span>KES {insurancePrice.toLocaleString()}</span>
                        </div>
                      )}
                      {transferPrice > 0 && (
                        <div className="flex justify-between">
                          <span className="text-gray-600 dark:text-gray-300">Airport Transfer</span>
                          <span>KES {transferPrice.toLocaleString()}</span>
                        </div>
                      )}
                      {tourPrice > 0 && (
                        <div className="flex justify-between">
                          <span className="text-gray-600 dark:text-gray-300">Guided Tour</span>
                          <span>KES {tourPrice.toLocaleString()}</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span className="text-gray-600 dark:text-gray-300">Fees & Taxes</span>
                        <span>KES {(serviceFee + taxes).toLocaleString()}</span>
                      </div>
                      {discount > 0 && (
                        <div className="flex justify-between text-emerald-600">
                          <span>Discount</span>
                          <span>-KES {discount.toLocaleString()}</span>
                        </div>
                      )}
                      {walletDeduction > 0 && (
                        <div className="flex justify-between text-blue-600">
                          <span>Wallet</span>
                          <span>-KES {walletDeduction.toLocaleString()}</span>
                        </div>
                      )}
                      <div className="border-t pt-3">
                        <div className="flex justify-between font-bold text-lg">
                          <span>Total</span>
                          <span className="text-teal-600">KES {totalPrice.toLocaleString()}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* Step 6: Confirmation */}
          {currentStep === 6 && (
            <motion.div
              key="step6"
              variants={stepVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.3 }}
              className="max-w-2xl mx-auto"
            >
              {/* Success Animation */}
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 200, damping: 15, delay: 0.2 }}
                className="text-center mb-8"
              >
                <div className="w-24 h-24 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-6">
                  <motion.div
                    initial={{ scale: 0, rotate: -180 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ delay: 0.5, type: 'spring' }}
                  >
                    <CheckCircle className="w-14 h-14 text-emerald-600" />
                  </motion.div>
                </div>
                <h1 className="text-3xl font-bold mb-2 dark:text-white">Booking Confirmed!</h1>
                <p className="text-gray-600 dark:text-gray-300">Your trip has been booked successfully</p>
              </motion.div>

              {/* Booking Reference */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 }}
                className="card p-6 mb-6"
              >
                <div className="text-center mb-4">
                  <p className="text-sm text-gray-500 dark:text-gray-400 mb-1">Booking Reference</p>
                  <div className="flex items-center justify-center gap-3">
                    <span className="text-2xl font-mono font-bold text-teal-600 tracking-wider">{bookingRef}</span>
                    <button
                      onClick={() => navigator.clipboard?.writeText(bookingRef)}
                      className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
                      title="Copy reference"
                    >
                      <Copy className="w-4 h-4 text-gray-500 dark:text-gray-400" />
                    </button>
                  </div>
                </div>
              </motion.div>

              {/* Itinerary Summary */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5 }}
                className="card p-6 mb-6"
              >
                <h3 className="font-bold text-lg mb-4 dark:text-white">Itinerary Summary</h3>
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-teal-100 rounded-lg flex items-center justify-center">
                      <MapPin className="w-5 h-5 text-teal-600" />
                    </div>
                    <div>
                      <p className="font-semibold">{destDisplay}</p>
                      <p className="text-sm text-gray-500 dark:text-gray-400 capitalize">{booking.bookingType} trip</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                      <Calendar className="w-5 h-5 text-blue-600" />
                    </div>
                    <div>
                      <p className="font-semibold">{booking.checkIn} - {booking.checkOut}</p>
                      <p className="text-sm text-gray-500 dark:text-gray-400">{nights} night{nights > 1 ? 's' : ''}, {booking.travelers} traveler{booking.travelers > 1 ? 's' : ''}</p>
                    </div>
                  </div>
                  {selectedHotel && (
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-amber-100 rounded-lg flex items-center justify-center">
                        <Star className="w-5 h-5 text-amber-600" />
                      </div>
                      <div>
                        <p className="font-semibold">{selectedHotel.name}</p>
                        <p className="text-sm text-gray-500 dark:text-gray-400">{selectedHotel.stars}-star hotel</p>
                      </div>
                    </div>
                  )}
                  {(booking.insurance || booking.airportTransfer || booking.guidedTour) && (
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center">
                        <Shield className="w-5 h-5 text-purple-600" />
                      </div>
                      <div>
                        <p className="font-semibold">Extras Included</p>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                          {[
                            booking.insurance && 'Insurance',
                            booking.airportTransfer && 'Transfer',
                            booking.guidedTour && 'Guided Tour',
                          ].filter(Boolean).join(', ')}
                        </p>
                      </div>
                    </div>
                  )}
                  <div className="border-t dark:border-gray-700 pt-4 mt-4">
                    <div className="flex justify-between items-baseline">
                      <span className="font-semibold text-gray-600 dark:text-gray-300">Total Paid</span>
                      <span className="text-2xl font-bold text-teal-600">KES {totalPrice.toLocaleString()}</span>
                    </div>
                  </div>
                </div>
              </motion.div>

              {/* Action Buttons */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.6 }}
                className="flex flex-wrap gap-3 mb-6"
              >
                <button className="flex-1 flex items-center justify-center gap-2 px-6 py-3 bg-teal-600 text-white rounded-lg font-semibold hover:bg-teal-700 transition-colors">
                  <Download className="w-5 h-5" />
                  Download Itinerary
                </button>
                <button className="flex-1 flex items-center justify-center gap-2 px-6 py-3 border-2 border-teal-600 text-teal-600 rounded-lg font-semibold hover:bg-teal-50 transition-colors">
                  <Share2 className="w-5 h-5" />
                  Share
                </button>
              </motion.div>

              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.7 }}
                className="text-center"
              >
                <Link
                  to="/booking"
                  className="text-teal-600 font-semibold hover:text-teal-700 underline underline-offset-4"
                >
                  View My Bookings
                </Link>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
        </div>

        {/* Persistent Booking Summary Sidebar - Steps 1-3 */}
        {currentStep < 4 && currentStep < 6 && (
          <div className="hidden lg:block lg:col-span-1">
            <div className="card p-6 sticky top-40">
              <h3 className="font-bold text-lg mb-4 dark:text-white flex items-center gap-2">
                <Tag className="w-5 h-5 text-teal-600" />
                Booking Summary
              </h3>

              {/* Destination */}
              {booking.destinationName && (
                <div className="flex items-center gap-3 mb-4 pb-4 border-b dark:border-gray-700">
                  {booking.destinationImage ? (
                    <img src={booking.destinationImage} alt={destDisplay} className="w-14 h-14 rounded-lg object-cover" />
                  ) : (
                    <div className="w-14 h-14 rounded-lg bg-teal-100 dark:bg-teal-900/30 flex items-center justify-center">
                      <MapPin className="w-6 h-6 text-teal-600" />
                    </div>
                  )}
                  <div>
                    <p className="font-semibold text-sm dark:text-white">{destDisplay}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 capitalize">{booking.bookingType} trip</p>
                  </div>
                </div>
              )}

              {/* Trip Details */}
              <div className="space-y-3 text-sm mb-4">
                {booking.checkIn && booking.checkOut && (
                  <div className="flex items-center gap-2 text-gray-600 dark:text-gray-300">
                    <Calendar className="w-4 h-4 text-gray-400 flex-shrink-0" />
                    <span>{booking.checkIn} - {booking.checkOut} ({nights}n)</span>
                  </div>
                )}
                {booking.travelers > 0 && (
                  <div className="flex items-center gap-2 text-gray-600 dark:text-gray-300">
                    <Users className="w-4 h-4 text-gray-400 flex-shrink-0" />
                    <span>{booking.travelers} traveler{booking.travelers > 1 ? 's' : ''}</span>
                  </div>
                )}
                {selectedHotel && (
                  <div className="flex items-center gap-2 text-gray-600 dark:text-gray-300">
                    <Star className="w-4 h-4 text-gray-400 flex-shrink-0" />
                    <span>{selectedHotel.name}</span>
                  </div>
                )}
              </div>

              {/* Running Price Estimate */}
              <div className="border-t dark:border-gray-700 pt-4 space-y-2 text-sm">
                {selectedHotel && (
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-300">Accommodation</span>
                    <span className="font-medium dark:text-gray-200">KES {hotelTotal.toLocaleString()}</span>
                  </div>
                )}
                {serviceFee > 0 && (
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-300">Service fee</span>
                    <span className="font-medium dark:text-gray-200">KES {serviceFee.toLocaleString()}</span>
                  </div>
                )}
                {taxes > 0 && (
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-300">Taxes</span>
                    <span className="font-medium dark:text-gray-200">KES {taxes.toLocaleString()}</span>
                  </div>
                )}
                {insurancePrice > 0 && (
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-300">Insurance</span>
                    <span className="font-medium dark:text-gray-200">KES {insurancePrice.toLocaleString()}</span>
                  </div>
                )}
                {transferPrice > 0 && (
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-300">Transfer</span>
                    <span className="font-medium dark:text-gray-200">KES {transferPrice.toLocaleString()}</span>
                  </div>
                )}
                {tourPrice > 0 && (
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-300">Guided Tour</span>
                    <span className="font-medium dark:text-gray-200">KES {tourPrice.toLocaleString()}</span>
                  </div>
                )}
                <div className="border-t dark:border-gray-700 pt-3 mt-3">
                  <div className="flex justify-between items-baseline">
                    <span className="font-bold dark:text-white">Estimated Total</span>
                    <span className="font-bold text-xl text-teal-600">
                      KES {(subtotal > 0 ? subtotal : 0).toLocaleString()}
                    </span>
                  </div>
                  {subtotal === 0 && (
                    <p className="text-xs text-gray-400 dark:text-gray-500 mt-2">
                      Select dates and accommodation to see pricing
                    </p>
                  )}
                </div>
              </div>

              {/* Security badge */}
              <div className="mt-4 pt-4 border-t dark:border-gray-700 flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                <Shield className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                <span>Secure booking with free cancellation up to 24h before check-in</span>
              </div>
            </div>
          </div>
        )}
        </div>

        {/* Navigation Buttons */}
        {currentStep > 1 && currentStep < 5 && (
          <div className="flex justify-between mt-8">
            <button
              onClick={goBack}
              className="flex items-center gap-2 px-6 py-3 rounded-lg font-semibold border-2 border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              Back
            </button>
            <button
              onClick={goNext}
              disabled={!canProceed()}
              className="btn-primary flex items-center gap-2 disabled:opacity-50"
            >
              Continue
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {currentStep === 1 && (
          <div className="flex justify-end mt-8">
            <button
              onClick={goNext}
              disabled={!canProceed()}
              className="btn-primary flex items-center gap-2 disabled:opacity-50"
            >
              Continue to Accommodation
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {currentStep === 4 && (
          <div className="flex justify-between mt-8">
            <button
              onClick={goBack}
              className="flex items-center gap-2 px-6 py-3 rounded-lg font-semibold border-2 border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              Back
            </button>
            <button
              onClick={() => setCurrentStep(5)}
              className="btn-primary flex items-center gap-2"
            >
              Proceed to Payment
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {currentStep === 5 && !isProcessing && (
          <div className="flex justify-start mt-8">
            <button
              onClick={goBack}
              className="flex items-center gap-2 px-6 py-3 rounded-lg font-semibold border-2 border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              Back to Review
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
