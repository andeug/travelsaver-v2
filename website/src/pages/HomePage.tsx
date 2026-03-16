import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Zap, Target, DollarSign, MapPin, Star, TrendingUp, Users, Smartphone, ChevronRight } from 'lucide-react'
import { destinationsApi } from '../services/api'

export function HomePage() {
  const [budgetAmount, setBudgetAmount] = useState(3000)
  const [savingsRate, setSavingsRate] = useState(300)
  const monthsToReach = Math.ceil(budgetAmount / savingsRate)

  const { data, isLoading } = useQuery({
    queryKey: ['featured-destinations'],
    queryFn: () => destinationsApi.featured(),
  })

  const destinations = data?.data ?? []

  const features = [
    {
      icon: Zap,
      title: 'AI-Powered Planning',
      description: 'Get personalized itineraries and recommendations powered by advanced AI',
      color: 'from-amber-500 to-orange-500',
    },
    {
      icon: Target,
      title: 'Smart Savings',
      description: 'Set goals and track your savings with automatic progress tracking',
      color: 'from-emerald-500 to-teal-500',
    },
    {
      icon: DollarSign,
      title: 'Instant Booking',
      description: 'Book flights, hotels, and activities all in one place',
      color: 'from-blue-500 to-cyan-500',
    },
    {
      icon: MapPin,
      title: 'Tourism Guides',
      description: 'Connect with local experts for authentic travel experiences',
      color: 'from-pink-500 to-rose-500',
    },
  ]

  const steps = [
    { number: 1, title: 'Create Account', description: 'Sign up in minutes and verify your email' },
    { number: 2, title: 'Set Goals', description: 'Choose your dream destinations and budgets' },
    { number: 3, title: 'Save & Earn', description: 'Start saving with automated contributions' },
    { number: 4, title: 'Book & Travel', description: 'Transform your savings into memories' },
  ]

  const testimonials = [
    {
      name: 'Sarah Chen',
      role: 'Software Engineer',
      quote: 'TravelSaver helped me save for my dream trip to Japan. The AI planner made everything so easy!',
      avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=sarah',
      rating: 5,
    },
    {
      name: 'Marcus Johnson',
      role: 'Marketing Manager',
      quote: 'The savings tracking and automatic contributions keep me accountable. Best travel app ever!',
      avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=marcus',
      rating: 5,
    },
    {
      name: 'Emma Rodriguez',
      role: 'Designer',
      quote: 'Easy booking, great guides, and smart savings. TravelSaver is a game changer.',
      avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=emma',
      rating: 5,
    },
  ]

  return (
    <div className="min-h-screen">
      {/* Hero Section */}
      <section className="relative overflow-hidden pt-20 pb-32">
        <div className="absolute inset-0 bg-gradient-to-br from-teal-50 via-emerald-50 to-blue-50" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="text-center"
          >
            <h1 className="text-5xl md:text-7xl font-bold mb-6">
              <span className="text-gradient-brand">Save Smart.</span>
              <br />
              <span className="text-slate-900">Travel Far.</span>
            </h1>
            <p className="text-xl md:text-2xl text-gray-600 mb-8 max-w-2xl mx-auto">
              Set savings goals, earn rewards, and book your dream destinations with the world's most intelligent travel fintech platform.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link to="/destinations" className="btn-primary text-lg">
                Explore Destinations <ArrowRight className="ml-2 inline w-5 h-5" />
              </Link>
              <Link to="/ai-planner" className="btn-secondary text-lg">
                Try AI Planner
              </Link>
            </div>
          </motion.div>

          {/* Stats */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="grid md:grid-cols-3 gap-8 mt-20 text-center"
          >
            <div>
              <div className="text-4xl font-bold text-teal-600">50K+</div>
              <div className="text-gray-600">Active Travelers</div>
            </div>
            <div>
              <div className="text-4xl font-bold text-teal-600">KES 250M+</div>
              <div className="text-gray-600">Saved Together</div>
            </div>
            <div>
              <div className="text-4xl font-bold text-teal-600">30+</div>
              <div className="text-gray-600">Destinations</div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            transition={{ duration: 0.6 }}
            className="text-center mb-16"
          >
            <h2 className="text-4xl font-bold mb-4">Why Choose TravelSaver?</h2>
            <p className="text-xl text-gray-600 max-w-2xl mx-auto">
              We combine cutting-edge fintech with travel expertise to make your dream trips a reality.
            </p>
          </motion.div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
            {features.map((feature, index) => {
              const Icon = feature.icon
              return (
                <motion.div
                  key={index}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: index * 0.1 }}
                  className="card card-hover p-6 text-center group"
                >
                  <div className={`inline-flex p-4 rounded-xl bg-gradient-to-br ${feature.color} mb-4 group-hover:scale-110 transition-transform`}>
                    <Icon className="w-8 h-8 text-white" />
                  </div>
                  <h3 className="text-xl font-semibold mb-2">{feature.title}</h3>
                  <p className="text-gray-600">{feature.description}</p>
                </motion.div>
              )
            })}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="py-20 bg-gradient-brand-light">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            transition={{ duration: 0.6 }}
            className="text-center mb-16"
          >
            <h2 className="text-4xl font-bold mb-4">How It Works</h2>
            <p className="text-xl text-gray-600 max-w-2xl mx-auto">
              Get started in 4 simple steps
            </p>
          </motion.div>

          <div className="grid md:grid-cols-4 gap-4 md:gap-8">
            {steps.map((step, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: index * 0.1 }}
                className="relative"
              >
                <div className="card p-8 text-center">
                  <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-gradient-brand text-white font-bold text-lg mb-4">
                    {step.number}
                  </div>
                  <h3 className="text-lg font-semibold mb-2">{step.title}</h3>
                  <p className="text-gray-600 text-sm">{step.description}</p>
                </div>
                {index < steps.length - 1 && (
                  <div className="hidden md:flex absolute top-1/3 -right-4 items-center justify-center w-8 h-8">
                    <ChevronRight className="w-6 h-6 text-teal-600" />
                  </div>
                )}
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Savings Calculator */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            transition={{ duration: 0.6 }}
            className="text-center mb-16"
          >
            <h2 className="text-4xl font-bold mb-4">Savings Calculator</h2>
            <p className="text-xl text-gray-600">See how quickly you can reach your travel goals</p>
          </motion.div>

          <div className="max-w-2xl mx-auto card p-8 md:p-12">
            <div className="space-y-8">
              <div>
                <label className="block text-sm font-semibold mb-4">
                  Trip Budget: KES {budgetAmount.toLocaleString()}
                </label>
                <input
                  type="range"
                  min="1000"
                  max="10000"
                  step="100"
                  value={budgetAmount}
                  onChange={(e) => setBudgetAmount(Number(e.target.value))}
                  className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold mb-4">
                  Monthly Savings: KES {savingsRate.toLocaleString()}
                </label>
                <input
                  type="range"
                  min="50"
                  max="2000"
                  step="50"
                  value={savingsRate}
                  onChange={(e) => setSavingsRate(Number(e.target.value))}
                  className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                />
              </div>

              <div className="bg-gradient-brand-light rounded-xl p-6 text-center">
                <div className="text-4xl font-bold text-teal-600 mb-2">{monthsToReach}</div>
                <div className="text-gray-600">months to reach your goal</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Popular Destinations */}
      <section className="py-20 bg-gradient-brand-light">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            transition={{ duration: 0.6 }}
            className="text-center mb-16"
          >
            <h2 className="text-4xl font-bold mb-4">Popular Destinations</h2>
            <p className="text-xl text-gray-600">Explore trending places our travelers love</p>
          </motion.div>

          {isLoading ? (
            <div className="grid md:grid-cols-3 gap-8">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="card overflow-hidden animate-pulse">
                  <div className="h-48 bg-gray-200" />
                  <div className="p-4 space-y-3">
                    <div className="h-5 bg-gray-200 rounded w-3/4" />
                    <div className="flex justify-between items-center">
                      <div className="h-8 bg-gray-200 rounded w-1/3" />
                      <div className="h-8 bg-gray-200 rounded w-1/4" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid md:grid-cols-3 gap-8">
              {destinations.map((dest: any, index: number) => (
                <motion.div
                  key={dest.id}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: index * 0.1 }}
                  className="card card-hover overflow-hidden group"
                >
                  <div className="relative h-48 overflow-hidden">
                    {dest.images?.[0] ? (
                      <img
                        src={dest.images[0]}
                        alt={dest.name}
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-teal-400 to-emerald-500 flex items-center justify-center">
                        <MapPin className="w-12 h-12 text-white opacity-50" />
                      </div>
                    )}
                    <div className="absolute top-4 right-4 bg-white rounded-full px-3 py-1 flex items-center gap-1">
                      <Star className="w-4 h-4 text-amber-400 fill-current" />
                      <span className="font-semibold text-sm">{dest.rating}</span>
                    </div>
                  </div>
                  <div className="p-4">
                    <h3 className="text-lg font-semibold mb-1">{dest.name}</h3>
                    <p className="text-sm text-gray-500 mb-2">{dest.country}</p>
                    <div className="flex justify-between items-center">
                      <div className="text-2xl font-bold text-teal-600">
                        KES {dest.price_per_night?.toLocaleString()}
                      </div>
                      <Link to={`/destinations/${dest.id}`} className="btn-outline text-sm py-2 px-3">
                        Learn More
                      </Link>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}

          <div className="text-center mt-12">
            <Link to="/destinations" className="btn-primary">
              View All Destinations
            </Link>
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            transition={{ duration: 0.6 }}
            className="text-center mb-16"
          >
            <h2 className="text-4xl font-bold mb-4">What Our Travelers Say</h2>
          </motion.div>

          <div className="grid md:grid-cols-3 gap-8">
            {testimonials.map((testimonial, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: index * 0.1 }}
                className="card p-8"
              >
                <div className="flex gap-1 mb-4">
                  {Array(testimonial.rating).fill(0).map((_, i) => (
                    <Star key={i} className="w-5 h-5 text-amber-400 fill-current" />
                  ))}
                </div>
                <p className="text-gray-600 mb-6 italic">"{testimonial.quote}"</p>
                <div className="flex items-center gap-3">
                  <img src={testimonial.avatar} alt={testimonial.name} className="w-10 h-10 rounded-full" />
                  <div>
                    <div className="font-semibold">{testimonial.name}</div>
                    <div className="text-sm text-gray-500">{testimonial.role}</div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Mobile App Promo */}
      <section className="py-20 bg-gradient-brand-light">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid md:grid-cols-2 gap-12 items-center">
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              whileInView={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.6 }}
            >
              <div className="inline-flex items-center gap-2 badge-primary mb-4">
                <Smartphone className="w-4 h-4" />
                <span>Mobile App Available</span>
              </div>
              <h2 className="text-4xl font-bold mb-4">Travel On The Go</h2>
              <p className="text-xl text-gray-600 mb-6">
                Download our iOS and Android app to manage your bookings, savings, and wallet anytime, anywhere.
              </p>
              <div className="flex gap-4">
                <a href="#" className="inline-flex items-center gap-2 px-4 py-3 bg-black text-white rounded-lg hover:opacity-90">
                  <svg className="w-6 h-6" fill="white" viewBox="0 0 24 24"><path d="M17.05 13.5h.76v-3.58h.76v3.58h.76v.76h-2.28v-.76zM12.37 10.92c-.86 0-1.48.65-1.48 1.53 0 .88.62 1.53 1.48 1.53.87 0 1.49-.65 1.49-1.53 0-.88-.62-1.53-1.49-1.53zm0 2.3c-.43 0-.73-.33-.73-.77s.3-.77.73-.77c.43 0 .73.33.73.77s-.3.77-.73.77zM8.55 10.92c-.86 0-1.49.65-1.49 1.53 0 .88.63 1.53 1.49 1.53.86 0 1.48-.65 1.48-1.53 0-.88-.62-1.53-1.48-1.53zm0 2.3c-.43 0-.73-.33-.73-.77s.3-.77.73-.77c.43 0 .73.33.73.77s-.3.77-.73.77z" /></svg>
                  <div>
                    <div className="text-xs">Download on</div>
                    <div className="text-sm font-semibold">App Store</div>
                  </div>
                </a>
                <a href="#" className="inline-flex items-center gap-2 px-4 py-3 bg-black text-white rounded-lg hover:opacity-90">
                  <svg className="w-6 h-6" fill="white" viewBox="0 0 24 24"><path d="M3.609 1.814L13.792 12 3.609 22.186a1.5 1.5 0 0 0 1.06 2.56c.417 0 .833-.146 1.164-.438l11.445-10.186 1.06.949a1.5 1.5 0 0 0 1.06.438c.417 0 .833-.146 1.164-.438l2.121-1.897a1.5 1.5 0 0 0 0-2.316l-2.121-1.897a1.5 1.5 0 0 0-2.224.438L15.67 11.12 4.225.928a1.5 1.5 0 0 0-2.224.438L1.388.37A1.5 1.5 0 0 0 3.609 1.814z" /></svg>
                  <div>
                    <div className="text-xs">Get it on</div>
                    <div className="text-sm font-semibold">Google Play</div>
                  </div>
                </a>
              </div>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              whileInView={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.6 }}
              className="relative h-96 hidden md:block"
            >
              <div className="absolute inset-0 bg-gradient-brand rounded-3xl opacity-10" />
            </motion.div>
          </div>
        </div>
      </section>

      {/* CTA Banner */}
      <section className="py-20 bg-gradient-brand">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            whileInView={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6 }}
          >
            <h2 className="text-4xl md:text-5xl font-bold text-white mb-6">
              Ready to Start Your Journey?
            </h2>
            <p className="text-xl text-teal-50 mb-8">
              Join thousands of travelers saving smart and living their dream adventures.
            </p>
            <Link
              to="/signup"
              className="inline-block px-8 py-4 bg-white text-teal-600 font-bold rounded-lg hover:bg-gray-50 transition-colors text-lg"
            >
              Start Your Free Account <ArrowRight className="ml-2 inline w-5 h-5" />
            </Link>
          </motion.div>
        </div>
      </section>
    </div>
  )
}
