import React, { useState } from 'react'
import { Plus, ChevronDown } from 'lucide-react'

const mockFAQs = [
  {
    id: 1,
    category: 'Bookings',
    question: 'How do I modify my booking?',
    answer:
      'You can modify your booking by logging into your account, going to My Bookings, and clicking the Edit button on your booking. Some modifications may have additional charges.',
    views: 1234,
  },
  {
    id: 2,
    category: 'Bookings',
    question: 'What is your cancellation policy?',
    answer:
      'Cancellations made 7 days or more before your booking receive a full refund. Cancellations made within 7 days receive a 50% refund. No refunds for cancellations made within 24 hours.',
    views: 2156,
  },
  {
    id: 3,
    category: 'Payments',
    question: 'What payment methods do you accept?',
    answer:
      'We accept all major credit cards (Visa, Mastercard, American Express), PayPal, Google Pay, Apple Pay, and bank transfers for corporate clients.',
    views: 1876,
  },
  {
    id: 4,
    category: 'Payments',
    question: 'Why was my payment declined?',
    answer:
      'Payment declines can be due to insufficient funds, incorrect details, or fraud detection. Please verify your card details and contact your bank if the problem persists.',
    views: 945,
  },
  {
    id: 5,
    category: 'Account',
    question: 'How do I reset my password?',
    answer:
      'Click on "Forgot Password" on the login page, enter your email, and follow the instructions sent to your inbox to reset your password.',
    views: 1654,
  },
]

export default function FAQPage() {
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [searchTerm, setSearchTerm] = useState('')

  const filteredFAQs = mockFAQs.filter((faq) =>
    faq.question.toLowerCase().includes(searchTerm.toLowerCase()) ||
    faq.answer.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const categories = Array.from(new Set(mockFAQs.map((faq) => faq.category)))

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">FAQ</h1>
          <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
            Manage frequently asked questions
          </p>
        </div>
        <button className="btn-primary flex items-center gap-2">
          <Plus size={18} />
          Add FAQ
        </button>
      </div>

      {/* Search */}
      <div className="card">
        <input
          type="text"
          placeholder="Search FAQs..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="input-field w-full"
        />
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Total FAQs</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">
            {mockFAQs.length}
          </p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Total Views</p>
          <p className="text-3xl font-bold text-primary-700">7,865</p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Categories</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">
            {categories.length}
          </p>
        </div>
      </div>

      {/* FAQs by Category */}
      <div className="space-y-6">
        {categories.map((category) => {
          const categoryFAQs = filteredFAQs.filter((faq) => faq.category === category)

          if (categoryFAQs.length === 0) return null

          return (
            <div key={category} className="card">
              <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
                {category}
              </h3>

              <div className="space-y-2">
                {categoryFAQs.map((faq) => (
                  <div
                    key={faq.id}
                    className="border border-gray-200 dark:border-secondary-700 rounded-lg overflow-hidden"
                  >
                    <button
                      onClick={() => setExpandedId(expandedId === faq.id ? null : faq.id)}
                      className="w-full px-6 py-4 flex items-center justify-between hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all"
                    >
                      <div className="text-left flex-1">
                        <p className="font-semibold text-secondary-900 dark:text-white">
                          {faq.question}
                        </p>
                        <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
                          {faq.views} views
                        </p>
                      </div>
                      <ChevronDown
                        size={20}
                        className={`text-secondary-500 transition-transform ${
                          expandedId === faq.id ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {expandedId === faq.id && (
                      <div className="px-6 py-4 bg-gray-50 dark:bg-secondary-700/50 border-t border-gray-200 dark:border-secondary-700">
                        <p className="text-secondary-700 dark:text-gray-300 mb-4">{faq.answer}</p>
                        <div className="flex items-center gap-2">
                          <button className="text-sm text-primary-700 hover:text-primary-800 font-medium">
                            Edit
                          </button>
                          <span className="text-gray-300">|</span>
                          <button className="text-sm text-red-600 hover:text-red-700 font-medium">
                            Delete
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
