import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plane, Facebook, Twitter, Instagram, Youtube, Mail, CreditCard, Smartphone, Globe } from 'lucide-react'
import { useToast } from '../shared/Toast'

export function Footer() {
  const [email, setEmail] = useState('')
  const { addToast } = useToast()

  const handleNewsletterSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const { publicApi } = await import('../../services/api')
      await publicApi.newsletterSubscribe(email, 'footer')
    } catch { /* non-fatal */ }
    addToast('success', `Successfully subscribed with ${email}!`)
    setEmail('')
  }

  const companyLinks = [
    { label: 'About', to: '/about' },
    { label: 'How It Works', to: '/how-it-works' },
    { label: 'Destinations', to: '/destinations' },
    { label: 'Community', to: '/community' },
  ]

  const productLinks = [
    { label: 'Savings Plans', to: '/savings' },
    { label: 'Travel Guides', to: '/guides' },
    { label: 'AI Planner', to: '/ai-planner' },
    { label: 'Deals', to: '/deals' },
    { label: 'Compare', to: '/compare' },
  ]

  const supportLinks = [
    { label: 'Contact Us', to: '/contact' },
    { label: 'Support Tickets', to: '/my-tickets' },
    { label: 'Referral Program', to: '/referral' },
    { label: 'Wishlist', to: '/wishlist' },
  ]

  const legalLinks = [
    { label: 'Terms of Service', to: '/legal/terms' },
    { label: 'Privacy Policy', to: '/legal/privacy' },
    { label: 'Cookie Policy', to: '/legal/cookies' },
  ]

  const socialLinks = [
    { icon: Twitter, label: 'Twitter', href: 'https://twitter.com/travelsaver' },
    { icon: Instagram, label: 'Instagram', href: 'https://instagram.com/travelsaver' },
    { icon: Facebook, label: 'Facebook', href: 'https://facebook.com/travelsaver' },
    { icon: Youtube, label: 'YouTube', href: 'https://youtube.com/@travelsaver' },
  ]

  return (
    <footer className="bg-slate-900 dark:bg-gray-950 text-white pt-16 pb-8 transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Newsletter Section */}
        <div className="bg-gradient-brand rounded-xl p-8 mb-12">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div className="max-w-md">
              <h3 className="text-2xl font-bold mb-2">Get Travel Inspiration</h3>
              <p className="text-teal-50">
                Subscribe to our newsletter for exclusive deals, travel guides, and savings tips.
              </p>
            </div>
            <form onSubmit={handleNewsletterSubmit} className="flex gap-2 w-full md:w-auto">
              <div className="relative flex-1 md:w-72">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
                <input
                  type="email"
                  placeholder="Enter your email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-300"
                  required
                />
              </div>
              <button
                type="submit"
                className="px-6 py-3 bg-white text-teal-600 font-semibold rounded-lg hover:bg-gray-50 transition-colors whitespace-nowrap"
              >
                Subscribe
              </button>
            </form>
          </div>
        </div>

        {/* Footer Content - 4 Column Grid + Brand */}
        <div className="grid grid-cols-2 md:grid-cols-6 gap-8 mb-12">
          {/* Brand Column */}
          <div className="col-span-2">
            <div className="flex items-center gap-2 mb-4">
              <div className="w-8 h-8 bg-gradient-brand rounded-lg flex items-center justify-center">
                <Plane className="w-5 h-5" />
              </div>
              <span className="font-bold text-lg">TravelSaver</span>
            </div>
            <p className="text-gray-400 text-sm mb-6 max-w-xs">
              Save Smart. Travel Far. Your fintech companion for affordable adventures across Africa and beyond.
            </p>
            {/* Social Media Links */}
            <div className="flex gap-3">
              {socialLinks.map((social) => (
                <a
                  key={social.label}
                  href={social.href}
                  className="text-gray-400 hover:text-white transition-colors p-2 rounded-lg hover:bg-slate-800 dark:hover:bg-gray-800"
                  aria-label={social.label}
                >
                  <social.icon className="w-5 h-5" />
                </a>
              ))}
            </div>
          </div>

          {/* Company */}
          <div>
            <h4 className="font-semibold mb-4">Company</h4>
            <ul className="space-y-2.5 text-sm text-gray-400">
              {companyLinks.map((link) => (
                <li key={link.label}>
                  {link.to ? (
                    <Link to={link.to} className="hover:text-white transition-colors">
                      {link.label}
                    </Link>
                  ) : (
                    <a href={link.href} className="hover:text-white transition-colors">
                      {link.label}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </div>

          {/* Product */}
          <div>
            <h4 className="font-semibold mb-4">Product</h4>
            <ul className="space-y-2.5 text-sm text-gray-400">
              {productLinks.map((link) => (
                <li key={link.label}>
                  <Link to={link.to} className="hover:text-white transition-colors">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Support */}
          <div>
            <h4 className="font-semibold mb-4">Support</h4>
            <ul className="space-y-2.5 text-sm text-gray-400">
              {supportLinks.map((link) => (
                <li key={link.label}>
                  {link.to ? (
                    <Link to={link.to} className="hover:text-white transition-colors">
                      {link.label}
                    </Link>
                  ) : (
                    <a href={link.href} className="hover:text-white transition-colors">
                      {link.label}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </div>

          {/* Legal */}
          <div>
            <h4 className="font-semibold mb-4">Legal</h4>
            <ul className="space-y-2.5 text-sm text-gray-400">
              {legalLinks.map((link) => (
                <li key={link.label}>
                  {link.to ? (
                    <Link to={link.to} className="hover:text-white transition-colors">
                      {link.label}
                    </Link>
                  ) : (
                    <a href={link.href} className="hover:text-white transition-colors">
                      {link.label}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Payment Methods & Bottom Bar */}
        <div className="border-t border-slate-800 dark:border-gray-800 pt-8">
          <div className="flex flex-col md:flex-row justify-between items-center gap-6">
            {/* Copyright */}
            <p className="text-gray-400 text-sm">
              &copy; 2024 TravelSaver. All rights reserved.
            </p>

            {/* Payment Method Badges */}
            <div className="flex items-center gap-3">
              <span className="text-xs text-gray-500 mr-1">We accept:</span>
              <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-800 dark:bg-gray-800 px-3 py-1.5 text-xs font-medium text-gray-300">
                <Smartphone className="h-3.5 w-3.5 text-green-400" />
                M-Pesa
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-800 dark:bg-gray-800 px-3 py-1.5 text-xs font-medium text-gray-300">
                <CreditCard className="h-3.5 w-3.5 text-blue-400" />
                Visa
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-800 dark:bg-gray-800 px-3 py-1.5 text-xs font-medium text-gray-300">
                <CreditCard className="h-3.5 w-3.5 text-orange-400" />
                Mastercard
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-800 dark:bg-gray-800 px-3 py-1.5 text-xs font-medium text-gray-300">
                <Globe className="h-3.5 w-3.5 text-blue-300" />
                PayPal
              </span>
            </div>

            {/* Made with love */}
            <div className="flex items-center gap-1 text-gray-400 text-sm">
              <span>Made with</span>
              <span className="text-red-500">&#9829;</span>
              <span>for wanderers worldwide</span>
            </div>
          </div>
        </div>
      </div>
    </footer>
  )
}
