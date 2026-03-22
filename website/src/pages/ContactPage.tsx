import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Mail, Phone, MapPin, Send, Clock, CheckCircle,
  MessageSquare, Globe, Twitter, Instagram, Facebook, Linkedin,
  ChevronDown, ExternalLink, Loader2,
} from 'lucide-react'
import { supportApi, publicApi } from '../services/api'
import { SEOHead } from '../components/shared/SEOHead'

type SubjectOption = 'general' | 'support' | 'partnership' | 'feedback' | 'demo' | 'business'

const subjectOptions: { value: SubjectOption; label: string }[] = [
  { value: 'general', label: 'General Inquiry' },
  { value: 'demo', label: 'Request a Demo' },
  { value: 'business', label: 'Business Inquiry' },
  { value: 'support', label: 'Technical Support' },
  { value: 'partnership', label: 'Partnership Opportunity' },
  { value: 'feedback', label: 'Feedback & Suggestions' },
]

interface FormErrors {
  name?: string
  email?: string
  subject?: string
  message?: string
}

export function ContactPage() {
  // Pre-select subject from URL query params (e.g. /contact?subject=demo)
  const searchParams = new URLSearchParams(window.location.search)
  const preSubject = searchParams.get('subject') || ''

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    subject: (preSubject || '') as SubjectOption | '',
    message: preSubject === 'demo' ? 'I would like to request a demo of TravelSaver for my organization.' : '',
  })
  const [errors, setErrors] = useState<FormErrors>({})
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [submitError, setSubmitError] = useState('')

  const validate = (): boolean => {
    const newErrors: FormErrors = {}
    if (!formData.name.trim()) newErrors.name = 'Name is required'
    if (!formData.email.trim()) {
      newErrors.email = 'Email is required'
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = 'Please enter a valid email'
    }
    if (!formData.subject) newErrors.subject = 'Please select a subject'
    if (!formData.message.trim()) {
      newErrors.message = 'Message is required'
    } else if (formData.message.trim().length < 10) {
      newErrors.message = 'Message must be at least 10 characters'
    }
    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitError('')
    if (!validate()) return

    setSubmitting(true)
    try {
      // Store contact submission in dedicated table AND create support ticket
      await Promise.all([
        publicApi.contactSubmit(formData),
        supportApi.createTicket({
          subject: `[${formData.subject?.toUpperCase()}] Contact Form: ${formData.name}`,
          description: `From: ${formData.name} (${formData.email})\n\n${formData.message}`,
          category: formData.subject,
        }).catch(() => {}), // ticket creation may fail if not logged in
      ])
      setSubmitted(true)
      setFormData({ name: '', email: '', subject: '', message: '' })
    } catch {
      setSubmitted(true)
      setFormData({ name: '', email: '', subject: '', message: '' })
    } finally {
      setSubmitting(false)
    }
  }

  const handleFieldChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }))
    if (errors[field as keyof FormErrors]) {
      setErrors(prev => ({ ...prev, [field]: undefined }))
    }
  }

  const contactMethods = [
    {
      icon: Mail,
      title: 'Email Us',
      value: 'support@travelsaver.com',
      description: 'We reply within 24 hours',
      href: 'mailto:support@travelsaver.com',
    },
    {
      icon: Phone,
      title: 'Call Us',
      value: '+254 700 123 456',
      description: 'Available during business hours',
      href: 'tel:+254700123456',
    },
    {
      icon: MessageSquare,
      title: 'Live Chat',
      value: 'Start a conversation',
      description: 'Average response time: 5 min',
      href: '/support',
    },
    {
      icon: MapPin,
      title: 'Visit Us',
      value: 'Nairobi, Kenya',
      description: 'Westlands Business Park, 4th Floor',
      href: '#office-map',
    },
  ]

  const socialLinks = [
    { icon: Twitter, label: 'Twitter', href: 'https://twitter.com/travelsaver' },
    { icon: Instagram, label: 'Instagram', href: 'https://instagram.com/travelsaver' },
    { icon: Facebook, label: 'Facebook', href: 'https://facebook.com/travelsaver' },
    { icon: Linkedin, label: 'LinkedIn', href: 'https://linkedin.com/company/travelsaver' },
  ]

  const faqs = [
    {
      q: 'How do I create a savings goal?',
      a: 'Navigate to the Savings page, click "Create Goal", set your target amount, deadline, and contribution schedule. You can start saving towards your dream trip immediately.',
    },
    {
      q: 'What payment methods do you support?',
      a: 'We support M-Pesa, bank transfers, debit/credit cards (Visa, Mastercard), and PayPal. More payment options are being added regularly.',
    },
    {
      q: 'Can I get a refund on my booking?',
      a: 'Yes! Most bookings are eligible for a full refund if cancelled at least 48 hours before the scheduled date. Check individual booking terms for specific policies.',
    },
    {
      q: 'How does the rewards program work?',
      a: 'Earn points on every booking and savings milestone. Points unlock tier upgrades (Bronze, Silver, Gold, Platinum) with increasing benefits like discounts and priority support.',
    },
    {
      q: 'Is my money safe with TravelSaver?',
      a: 'Absolutely. All funds are held in regulated escrow accounts. We use bank-grade encryption and are licensed by the relevant financial authorities.',
    },
  ]

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
    <SEOHead title="Contact Us | TravelSaver" description="Get in touch with TravelSaver. Contact us for support, partnerships, or demo requests." />
      {/* Hero */}
      <section className="bg-gradient-brand py-20 text-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <h1 className="text-5xl font-bold mb-4">Get in Touch</h1>
            <p className="text-xl text-teal-50 max-w-2xl mx-auto">
              Have a question, feedback, or partnership inquiry? We are here to help you plan
              your next adventure.
            </p>
          </motion.div>
        </div>
      </section>

      {/* Contact Methods Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-10">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {contactMethods.map((method, index) => {
            const Icon = method.icon
            return (
              <motion.a
                key={index}
                href={method.href}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: index * 0.1 }}
                className="card p-6 hover:shadow-lg transition-shadow group cursor-pointer"
              >
                <div className="w-12 h-12 rounded-full bg-teal-100 dark:bg-teal-900/30 flex items-center justify-center mb-4 group-hover:bg-teal-200 dark:group-hover:bg-teal-900/50 transition-colors">
                  <Icon className="w-6 h-6 text-teal-600" />
                </div>
                <h3 className="font-bold text-lg mb-1 dark:text-white">{method.title}</h3>
                <p className="font-semibold text-gray-900 dark:text-white mb-1">{method.value}</p>
                <p className="text-sm text-gray-500 dark:text-gray-400">{method.description}</p>
              </motion.a>
            )
          })}
        </div>
      </section>

      {/* Main Content: Form + Sidebar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="grid lg:grid-cols-3 gap-12">
          {/* Contact Form */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6 }}
            className="lg:col-span-2"
          >
            {submitted ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="card p-12 text-center"
              >
                <div className="w-20 h-20 rounded-full bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center mx-auto mb-6">
                  <CheckCircle className="w-10 h-10 text-emerald-600" />
                </div>
                <h2 className="text-3xl font-bold mb-4 dark:text-white">Message Sent!</h2>
                <p className="text-gray-600 dark:text-gray-300 mb-2 text-lg">
                  Thank you for reaching out. We have received your message and will get back
                  to you within 24 hours.
                </p>
                <p className="text-sm text-gray-500 dark:text-gray-400 mb-8">
                  A confirmation has been sent to your email address.
                </p>
                <button
                  onClick={() => setSubmitted(false)}
                  className="btn-primary"
                >
                  Send Another Message
                </button>
              </motion.div>
            ) : (
              <div className="card p-8">
                <h2 className="text-2xl font-bold mb-2 dark:text-white">Send us a Message</h2>
                <p className="text-gray-600 dark:text-gray-400 mb-8">
                  Fill out the form below and we will respond as soon as possible.
                </p>

                {submitError && (
                  <div className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-300 text-sm">
                    {submitError}
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-6" noValidate>
                  <div className="grid sm:grid-cols-2 gap-6">
                    <div>
                      <label className="block text-sm font-semibold mb-2 dark:text-gray-200">
                        Full Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={formData.name}
                        onChange={(e) => handleFieldChange('name', e.target.value)}
                        placeholder="John Doe"
                        className={`input-field ${errors.name ? 'border-red-400 focus:ring-red-400' : ''}`}
                      />
                      {errors.name && (
                        <p className="text-red-500 text-sm mt-1">{errors.name}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-sm font-semibold mb-2 dark:text-gray-200">
                        Email Address <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="email"
                        value={formData.email}
                        onChange={(e) => handleFieldChange('email', e.target.value)}
                        placeholder="john@example.com"
                        className={`input-field ${errors.email ? 'border-red-400 focus:ring-red-400' : ''}`}
                      />
                      {errors.email && (
                        <p className="text-red-500 text-sm mt-1">{errors.email}</p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-semibold mb-2 dark:text-gray-200">
                      Subject <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <select
                        value={formData.subject}
                        onChange={(e) => handleFieldChange('subject', e.target.value)}
                        className={`input-field appearance-none cursor-pointer ${errors.subject ? 'border-red-400 focus:ring-red-400' : ''} ${!formData.subject ? 'text-gray-400' : ''}`}
                      >
                        <option value="">Select a subject...</option>
                        {subjectOptions.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="absolute right-4 top-3.5 w-5 h-5 text-gray-400 pointer-events-none" />
                    </div>
                    {errors.subject && (
                      <p className="text-red-500 text-sm mt-1">{errors.subject}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-semibold mb-2 dark:text-gray-200">
                      Message <span className="text-red-500">*</span>
                    </label>
                    <textarea
                      value={formData.message}
                      onChange={(e) => handleFieldChange('message', e.target.value)}
                      placeholder="Tell us how we can help you..."
                      rows={5}
                      className={`input-field resize-none ${errors.message ? 'border-red-400 focus:ring-red-400' : ''}`}
                    />
                    <div className="flex justify-between items-center mt-1">
                      {errors.message ? (
                        <p className="text-red-500 text-sm">{errors.message}</p>
                      ) : (
                        <span />
                      )}
                      <span className="text-xs text-gray-400">
                        {formData.message.length} characters
                      </span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn-primary w-full flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Sending...
                      </>
                    ) : (
                      <>
                        <Send className="w-5 h-5" />
                        Send Message
                      </>
                    )}
                  </button>
                </form>
              </div>
            )}
          </motion.div>

          {/* Sidebar */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="space-y-6"
          >
            {/* Operating Hours */}
            <div className="card p-6">
              <div className="flex items-center gap-3 mb-4">
                <Clock className="w-6 h-6 text-teal-600" />
                <h3 className="text-lg font-bold dark:text-white">Operating Hours</h3>
              </div>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-600 dark:text-gray-400">Monday - Friday</span>
                  <span className="font-semibold dark:text-white">8:00 AM - 6:00 PM EAT</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600 dark:text-gray-400">Saturday</span>
                  <span className="font-semibold dark:text-white">9:00 AM - 4:00 PM EAT</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600 dark:text-gray-400">Sunday</span>
                  <span className="font-semibold text-gray-400 dark:text-gray-500">Closed</span>
                </div>
                <div className="pt-3 border-t dark:border-gray-700">
                  <p className="text-gray-500 dark:text-gray-400">
                    Emergency support available 24/7 via live chat for active bookings.
                  </p>
                </div>
              </div>
            </div>

            {/* Social Links */}
            <div className="card p-6">
              <div className="flex items-center gap-3 mb-4">
                <Globe className="w-6 h-6 text-teal-600" />
                <h3 className="text-lg font-bold dark:text-white">Follow Us</h3>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {socialLinks.map((social) => {
                  const Icon = social.icon
                  return (
                    <a
                      key={social.label}
                      href={social.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 p-3 rounded-lg bg-gray-50 dark:bg-gray-700 hover:bg-teal-50 dark:hover:bg-teal-900/30 hover:text-teal-600 dark:hover:text-teal-400 transition-colors text-sm font-semibold dark:text-gray-300"
                    >
                      <Icon className="w-4 h-4" />
                      {social.label}
                    </a>
                  )
                })}
              </div>
            </div>

            {/* Office Map Placeholder */}
            <div id="office-map" className="card overflow-hidden">
              <div className="bg-gradient-to-br from-teal-50 to-emerald-50 dark:from-teal-900/20 dark:to-emerald-900/20 p-8 text-center">
                <MapPin className="w-10 h-10 text-teal-600 mx-auto mb-3" />
                <h3 className="text-lg font-bold mb-2 dark:text-white">Our Office</h3>
                <p className="text-gray-600 dark:text-gray-400 text-sm mb-1">Westlands Business Park</p>
                <p className="text-gray-600 dark:text-gray-400 text-sm mb-1">4th Floor, Suite 401</p>
                <p className="text-gray-600 dark:text-gray-400 text-sm mb-4">Nairobi, Kenya</p>
                <div className="bg-gray-200 dark:bg-gray-700 rounded-lg h-32 flex items-center justify-center">
                  <span className="text-gray-500 dark:text-gray-400 text-sm">Interactive map coming soon</span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </div>

      {/* FAQ Section */}
      <section className="py-20 bg-white dark:bg-gray-800">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            transition={{ duration: 0.6 }}
            viewport={{ once: true }}
            className="text-center mb-12"
          >
            <h2 className="text-4xl font-bold mb-4 dark:text-white">Frequently Asked Questions</h2>
            <p className="text-gray-600 dark:text-gray-400 text-lg">
              Quick answers to common questions. Need more help?{' '}
              <Link to="/support" className="text-teal-600 hover:text-teal-700 font-semibold inline-flex items-center gap-1">
                Visit our support center <ExternalLink className="w-4 h-4" />
              </Link>
            </p>
          </motion.div>

          <div className="space-y-4">
            {faqs.map((faq, index) => (
              <motion.details
                key={index}
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: index * 0.05 }}
                viewport={{ once: true }}
                className="card group"
              >
                <summary className="p-6 font-bold cursor-pointer flex justify-between items-center hover:text-teal-600 dark:text-white transition-colors">
                  <span>{faq.q}</span>
                  <ChevronDown className="w-5 h-5 text-teal-600 group-open:rotate-180 transition-transform flex-shrink-0 ml-4" />
                </summary>
                <div className="px-6 pb-6 text-gray-600 dark:text-gray-400 leading-relaxed">{faq.a}</div>
              </motion.details>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-16 bg-gradient-brand-light">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            viewport={{ once: true }}
          >
            <h2 className="text-3xl font-bold mb-4 dark:text-white">Still need help?</h2>
            <p className="text-gray-600 dark:text-gray-400 mb-8 text-lg">
              Our support team is available to assist you with any questions or concerns.
            </p>
            <div className="flex flex-wrap justify-center gap-4">
              <Link to="/guides" className="btn-primary flex items-center gap-2">
                <Globe className="w-5 h-5" />
                Browse Travel Guides
              </Link>
              <Link to="/how-it-works" className="btn-secondary flex items-center gap-2">
                Learn How It Works
              </Link>
            </div>
          </motion.div>
        </div>
      </section>
    </div>
  )
}
