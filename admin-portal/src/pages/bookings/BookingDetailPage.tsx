import React, { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { ArrowLeft, MapPin, Calendar, Users, CreditCard, Phone } from 'lucide-react'

const mockBookingDetails = {
  id: 'BK001',
  status: 'confirmed',
  user: {
    name: 'John Smith',
    email: 'john.smith@example.com',
    phone: '+1 (555) 123-4567',
  },
  destination: 'Paris, France',
  startDate: '2024-04-15',
  endDate: '2024-04-22',
  nights: 7,
  checkInTime: '15:00',
  checkOutTime: '11:00',
  hotelInfo: {
    name: 'Le Marais Boutique Hotel',
    address: '15 Rue de Turenne, Paris 75004',
    roomType: 'Deluxe Double Room',
    roomNumber: 'D-512',
    amenities: ['WiFi', 'Air Conditioning', 'Mini Bar', 'Spa Access', 'Breakfast Included'],
  },
  pricing: {
    roomRate: '$350/night',
    subtotal: '$2,450',
    taxes: '$147',
    fees: '$0',
    discount: '-$0',
    total: '$2,597',
  },
  paymentInfo: {
    method: 'Credit Card',
    card: '•••• •••• •••• 4242',
    transactionId: 'TXN-2024-001234',
    paidDate: '2024-03-10',
    status: 'Paid',
  },
  specialRequests: 'High floor room preferred. Honeymoon trip - late checkout appreciated.',
  timeline: [
    { date: '2024-03-01', event: 'Booking created' },
    { date: '2024-03-02', event: 'Confirmation email sent' },
    { date: '2024-03-10', event: 'Payment received' },
    { date: '2024-04-15', event: 'Check-in date' },
  ],
}

export default function BookingDetailPage() {
  const { id } = useParams()
  const [statusUpdate, setStatusUpdate] = useState(mockBookingDetails.status)
  const booking = mockBookingDetails

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'confirmed':
        return 'badge-success'
      case 'pending':
        return 'badge-warning'
      case 'cancelled':
        return 'badge-danger'
      default:
        return 'badge-info'
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link
            to="/bookings"
            className="p-2 hover:bg-gray-100 dark:hover:bg-secondary-700 rounded-lg transition-all"
          >
            <ArrowLeft size={20} />
          </Link>
          <div>
            <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">
              Booking {booking.id}
            </h1>
            <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
              Trip to {booking.destination}
            </p>
          </div>
        </div>
        <span className={`badge text-lg px-4 py-2 ${getStatusColor(booking.status)}`}>
          {booking.status.charAt(0).toUpperCase() + booking.status.slice(1)}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-6">
          {/* Trip Details */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Trip Details
            </h3>
            <div className="grid grid-cols-2 gap-6">
              <div>
                <p className="text-sm text-secondary-600 dark:text-gray-400 mb-1">Destination</p>
                <div className="flex items-center gap-2">
                  <MapPin size={16} className="text-primary-700" />
                  <p className="font-semibold text-secondary-900 dark:text-white">
                    {booking.destination}
                  </p>
                </div>
              </div>
              <div>
                <p className="text-sm text-secondary-600 dark:text-gray-400 mb-1">Duration</p>
                <div className="flex items-center gap-2">
                  <Calendar size={16} className="text-primary-700" />
                  <p className="font-semibold text-secondary-900 dark:text-white">
                    {booking.nights} nights
                  </p>
                </div>
              </div>
              <div>
                <p className="text-sm text-secondary-600 dark:text-gray-400 mb-1">Check-in</p>
                <p className="font-semibold text-secondary-900 dark:text-white">
                  {booking.startDate} at {booking.checkInTime}
                </p>
              </div>
              <div>
                <p className="text-sm text-secondary-600 dark:text-gray-400 mb-1">Check-out</p>
                <p className="font-semibold text-secondary-900 dark:text-white">
                  {booking.endDate} at {booking.checkOutTime}
                </p>
              </div>
            </div>
          </div>

          {/* Hotel Information */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Accommodation
            </h3>
            <div className="space-y-4">
              <div>
                <p className="text-sm text-secondary-600 dark:text-gray-400 mb-1">Hotel Name</p>
                <p className="font-semibold text-secondary-900 dark:text-white">
                  {booking.hotelInfo.name}
                </p>
              </div>
              <div>
                <p className="text-sm text-secondary-600 dark:text-gray-400 mb-1">Address</p>
                <p className="text-secondary-700 dark:text-gray-300">{booking.hotelInfo.address}</p>
              </div>
              <div className="grid grid-cols-2 gap-4 pt-4 border-t border-gray-200 dark:border-secondary-700">
                <div>
                  <p className="text-sm text-secondary-600 dark:text-gray-400 mb-1">Room Type</p>
                  <p className="font-semibold text-secondary-900 dark:text-white">
                    {booking.hotelInfo.roomType}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-secondary-600 dark:text-gray-400 mb-1">Room Number</p>
                  <p className="font-semibold text-secondary-900 dark:text-white">
                    {booking.hotelInfo.roomNumber}
                  </p>
                </div>
              </div>
              <div>
                <p className="text-sm text-secondary-600 dark:text-gray-400 mb-2">Amenities</p>
                <div className="flex flex-wrap gap-2">
                  {booking.hotelInfo.amenities.map((amenity) => (
                    <span
                      key={amenity}
                      className="px-3 py-1 bg-primary-100 dark:bg-primary-900 text-primary-700 dark:text-primary-300 rounded-full text-xs font-medium"
                    >
                      {amenity}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Special Requests */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Special Requests
            </h3>
            <p className="text-secondary-700 dark:text-gray-300 p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
              {booking.specialRequests}
            </p>
          </div>

          {/* Timeline */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Booking Timeline
            </h3>
            <div className="space-y-4">
              {booking.timeline.map((event, i) => (
                <div key={i} className="flex gap-4">
                  <div className="flex flex-col items-center">
                    <div className="w-3 h-3 bg-primary-700 rounded-full border-2 border-white dark:border-secondary-800"></div>
                    {i !== booking.timeline.length - 1 && (
                      <div className="w-0.5 h-12 bg-gray-200 dark:bg-secondary-700 mt-1"></div>
                    )}
                  </div>
                  <div className="pb-4">
                    <p className="font-semibold text-secondary-900 dark:text-white">
                      {event.event}
                    </p>
                    <p className="text-sm text-secondary-600 dark:text-gray-400">{event.date}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Guest Information */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Guest Information
            </h3>
            <div className="space-y-3">
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Name
                </p>
                <p className="font-semibold text-secondary-900 dark:text-white mt-1">
                  {booking.user.name}
                </p>
              </div>
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Email
                </p>
                <p className="text-secondary-700 dark:text-gray-300 mt-1">{booking.user.email}</p>
              </div>
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Phone
                </p>
                <p className="text-secondary-700 dark:text-gray-300 mt-1">{booking.user.phone}</p>
              </div>
            </div>
          </div>

          {/* Payment Information */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Payment Details
            </h3>
            <div className="space-y-3">
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Payment Method
                </p>
                <p className="font-semibold text-secondary-900 dark:text-white mt-1">
                  {booking.paymentInfo.method}
                </p>
                <p className="text-sm text-secondary-600 dark:text-gray-400">
                  {booking.paymentInfo.card}
                </p>
              </div>
              <div className="pt-3 border-t border-gray-200 dark:border-secondary-700">
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Transaction ID
                </p>
                <p className="font-mono text-sm text-secondary-900 dark:text-white mt-1">
                  {booking.paymentInfo.transactionId}
                </p>
              </div>
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Paid Date
                </p>
                <p className="font-semibold text-secondary-900 dark:text-white mt-1">
                  {booking.paymentInfo.paidDate}
                </p>
              </div>
              <div>
                <span className="badge badge-success text-xs">
                  {booking.paymentInfo.status}
                </span>
              </div>
            </div>
          </div>

          {/* Price Summary */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Price Summary
            </h3>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-secondary-600 dark:text-gray-400">
                  {booking.pricing.roomRate} × {booking.nights} nights
                </span>
                <span className="font-semibold text-secondary-900 dark:text-white">
                  {booking.pricing.subtotal}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-secondary-600 dark:text-gray-400">Taxes</span>
                <span className="font-semibold text-secondary-900 dark:text-white">
                  {booking.pricing.taxes}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-gray-200 dark:border-secondary-700">
                <span className="font-semibold text-secondary-900 dark:text-white">Total</span>
                <span className="text-xl font-bold text-primary-700">
                  {booking.pricing.total}
                </span>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="space-y-2">
            <button className="btn-primary w-full">Send Confirmation Email</button>
            <button className="btn-secondary w-full">Request Review</button>
            <button className="btn-ghost w-full border border-gray-300 dark:border-secondary-600">
              Cancel Booking
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
