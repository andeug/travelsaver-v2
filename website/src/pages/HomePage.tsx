import { useState, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { SEOHead } from '../components/shared/SEOHead'
import { motion, useInView, AnimatePresence, useScroll, useTransform } from 'framer-motion'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight, Zap, Target, DollarSign, MapPin, Star,
  Smartphone, ChevronRight, ChevronLeft, Globe, Users,
  TrendingUp, Shield, Mail, Sparkles, CheckCircle,
  Heart, Award, Plane, PiggyBank, Search, AlertTriangle,
} from 'lucide-react'
import { destinationsApi, publicApi } from '../services/api'

function AnimatedCounter({ end, suffix = '', prefix = '' }: { end: number; suffix?: string; prefix?: string }) {
  const [count, setCount] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  const isInView = useInView(ref, { once: true })

  useEffect(() => {
    if (!isInView) return
    let start = 0
    const duration = 2000
    const increment = end / (duration / 16)
    const timer = setInterval(() => {
      start += increment
      if (start >= end) {
        setCount(end)
        clearInterval(timer)
      } else {
        setCount(Math.floor(start))
      }
    }, 16)
    return () => clearInterval(timer)
  }, [end, isInView])

  return (
    <div ref={ref} className="text-4xl md:text-5xl font-bold text-teal-600 dark:text-teal-400">
      {prefix}{count.toLocaleString()}{suffix}
    </div>
  )
}

const heroWords = ['Smart', 'Together', 'Further', 'Better']

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.08 },
  },
}

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.5 } },
}

export function HomePage() {
  const [budgetAmount, setBudgetAmount] = useState(3000)
  const [savingsRate, setSavingsRate] = useState(300)
  const monthsToReach = Math.ceil(budgetAmount / savingsRate)
  const [heroWordIndex, setHeroWordIndex] = useState(0)
  const [carouselIndex, setCarouselIndex] = useState(0)
  const [email, setEmail] = useState('')
  const [subscribed, setSubscribed] = useState(false)
  const [activeTestimonial, setActiveTestimonial] = useState(0)
  const [newsletterError, setNewsletterError] = useState('')

  const heroRef = useRef<HTMLElement>(null)
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  })
  const heroOpacity = useTransform(scrollYProgress, [0, 1], [1, 0])
  const heroY = useTransform(scrollYProgress, [0, 1], [0, 100])

  useEffect(() => {
    const interval = setInterval(() => {
      setHeroWordIndex((prev) => (prev + 1) % heroWords.length)
    }, 3000)
    return () => clearInterval(interval)
  }, [])

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['featured-destinations'],
    queryFn: () => destinationsApi.featured(),
  })

  const destRaw = data?.data
  const destinations = Array.isArray(destRaw)
    ? destRaw
    : Array.isArray(destRaw?.items)
    ? destRaw.items
    : []

  // Auto-advance carousel
  useEffect(() => {
    if (destinations.length === 0) return
    const interval = setInterval(() => {
      setCarouselIndex((prev) => (prev + 1) % Math.max(1, Math.ceil(destinations.length / 3)))
    }, 5000)
    return () => clearInterval(interval)
  }, [destinations.length])

  // Auto-advance testimonials
  useEffect(() => {
    const interval = setInterval(() => {
      setActiveTestimonial((prev) => (prev + 1) % 4)
    }, 6000)
    return () => clearInterval(interval)
  }, [])

  const features = [
    {
      icon: Zap,
      title: 'AI-Powered Planning',
      description: 'Get personalized itineraries and recommendations powered by advanced AI that learns your preferences.',
      color: 'from-amber-500 to-orange-500',
      bgLight: 'bg-amber-50',
    },
    {
      icon: Target,
      title: 'Smart Savings',
      description: 'Set goals, automate deposits, and track your progress with real-time analytics and insights.',
      color: 'from-emerald-500 to-teal-500',
      bgLight: 'bg-emerald-50',
    },
    {
      icon: DollarSign,
      title: 'Instant Booking',
      description: 'Book flights, hotels, and activities all in one place with the best available prices.',
      color: 'from-blue-500 to-cyan-500',
      bgLight: 'bg-blue-50',
    },
    {
      icon: MapPin,
      title: 'Local Guides',
      description: 'Connect with verified local experts for authentic, immersive travel experiences.',
      color: 'from-pink-500 to-rose-500',
      bgLight: 'bg-pink-50',
    },
    {
      icon: Shield,
      title: 'Secure Wallet',
      description: 'Manage your travel funds with bank-grade encryption and multi-factor authentication.',
      color: 'from-violet-500 to-purple-500',
      bgLight: 'bg-violet-50',
    },
    {
      icon: Globe,
      title: 'Global Coverage',
      description: 'Access 30+ curated destinations across Africa and beyond with real-time availability.',
      color: 'from-indigo-500 to-blue-500',
      bgLight: 'bg-indigo-50',
    },
  ]

  const steps = [
    {
      number: 1,
      title: 'Create Your Account',
      description: 'Sign up in under 2 minutes with just your email. Set up your travel profile and preferences.',
      icon: Users,
      color: 'from-teal-500 to-teal-600',
    },
    {
      number: 2,
      title: 'Set Savings Goals',
      description: 'Pick dream destinations, set monthly targets, and let our smart system do the rest.',
      icon: Target,
      color: 'from-emerald-500 to-emerald-600',
    },
    {
      number: 3,
      title: 'Save & Earn Rewards',
      description: 'Watch your savings grow with 5% annual interest and earn points on every deposit.',
      icon: TrendingUp,
      color: 'from-amber-500 to-amber-600',
    },
    {
      number: 4,
      title: 'Book & Travel',
      description: 'Use your savings to book and enjoy the adventure of a lifetime, hassle-free.',
      icon: Sparkles,
      color: 'from-rose-500 to-rose-600',
    },
  ]

  const testimonials = [
    {
      name: 'Sarah Chen',
      role: 'Software Engineer',
      quote: 'TravelSaver helped me save for my dream trip to Japan. The AI planner made everything so easy! I saved 30% more than I thought possible.',
      avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=sarah',
      rating: 5,
      destination: 'Tokyo, Japan',
      savedAmount: 'KES 120,000',
    },
    {
      name: 'Marcus Johnson',
      role: 'Marketing Manager',
      quote: 'The savings tracking and automatic contributions keep me accountable. I have already completed 3 trips this year thanks to TravelSaver.',
      avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=marcus',
      rating: 5,
      destination: 'Zanzibar, Tanzania',
      savedAmount: 'KES 85,000',
    },
    {
      name: 'Emma Rodriguez',
      role: 'Designer',
      quote: 'Easy booking, great guides, and smart savings. The group savings feature made our family trip to Mombasa a reality.',
      avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=emma',
      rating: 5,
      destination: 'Mombasa, Kenya',
      savedAmount: 'KES 200,000',
    },
    {
      name: 'David Okafor',
      role: 'Entrepreneur',
      quote: 'The wallet and M-Pesa integration is seamless. I love how I can track every shilling towards my travel goals.',
      avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=david',
      rating: 5,
      destination: 'Cape Town, South Africa',
      savedAmount: 'KES 150,000',
    },
  ]

  const stats = [
    { label: 'Active Travelers', value: 50000, suffix: '+', icon: Users },
    { label: 'Saved Together', value: 250, suffix: 'M+', prefix: 'KES ', icon: PiggyBank },
    { label: 'Destinations', value: 30, suffix: '+', icon: MapPin },
    { label: 'Five Star Reviews', value: 12000, suffix: '+', icon: Star },
  ]

  const totalPages = Math.max(1, Math.ceil(destinations.length / 3))

  const handleNewsletterSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (email) {
      setNewsletterError('')
      try {
        await publicApi.newsletterSubscribe(email, 'homepage')
        setSubscribed(true)
        setEmail('')
      } catch {
        setNewsletterError('Something went wrong. Please try again.')
      }
    }
  }

  return (
    <div className="min-h-screen dark:bg-gray-900">
      <SEOHead
        title="Save Smart, Travel Further"
        description="TravelSaver helps you save for your dream trips with smart savings plans, group savings, and AI-powered travel planning."
      />
      {/* Hero Section */}
      <section ref={heroRef} className="relative overflow-hidden pt-20 pb-32 lg:pt-28 lg:pb-40">
        <div className="absolute inset-0 bg-gradient-to-br from-teal-50 via-emerald-50 to-blue-50 dark:from-gray-900 dark:via-gray-800 dark:to-gray-900" />
        {/* Animated background blobs */}
        <motion.div
          animate={{ x: [0, 30, 0], y: [0, -20, 0] }}
          transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute top-20 left-10 w-72 h-72 bg-teal-200 rounded-full mix-blend-multiply filter blur-xl opacity-30"
        />
        <motion.div
          animate={{ x: [0, -20, 0], y: [0, 30, 0] }}
          transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut', delay: 1 }}
          className="absolute top-40 right-10 w-72 h-72 bg-emerald-200 rounded-full mix-blend-multiply filter blur-xl opacity-30"
        />
        <motion.div
          animate={{ x: [0, 15, 0], y: [0, 15, 0] }}
          transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut', delay: 2 }}
          className="absolute bottom-10 left-1/3 w-72 h-72 bg-blue-200 rounded-full mix-blend-multiply filter blur-xl opacity-30"
        />

        <motion.div style={{ opacity: heroOpacity, y: heroY }} className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            className="text-center"
          >
            <motion.div
              variants={itemVariants}
              className="inline-flex items-center gap-2 px-4 py-2 bg-teal-100 text-teal-700 rounded-full text-sm font-semibold mb-6"
            >
              <Sparkles className="w-4 h-4" />
              Africa's #1 Travel Fintech Platform
            </motion.div>

            <motion.h1 variants={itemVariants} className="text-5xl md:text-7xl lg:text-8xl font-bold mb-6 leading-tight">
              <span className="text-slate-900 dark:text-white">Save </span>
              <span className="relative inline-block w-[200px] md:w-[300px] lg:w-[380px] text-left">
                <AnimatePresence mode="wait">
                  <motion.span
                    key={heroWordIndex}
                    initial={{ opacity: 0, y: 40, rotateX: -90 }}
                    animate={{ opacity: 1, y: 0, rotateX: 0 }}
                    exit={{ opacity: 0, y: -40, rotateX: 90 }}
                    transition={{ duration: 0.5, ease: 'easeOut' }}
                    className="text-gradient-brand absolute left-0"
                  >
                    {heroWords[heroWordIndex]}.
                  </motion.span>
                </AnimatePresence>
              </span>
              <br />
              <span className="text-slate-900 dark:text-white">Travel Far.</span>
            </motion.h1>

            <motion.p
              variants={itemVariants}
              className="text-lg md:text-xl lg:text-2xl text-gray-600 dark:text-gray-300 mb-8 max-w-3xl mx-auto leading-relaxed"
            >
              Set savings goals, earn rewards, and book your dream destinations.
              The world's most intelligent travel fintech platform.
            </motion.p>

            {/* Hero Search Bar */}
            <motion.div
              variants={itemVariants}
              className="max-w-2xl mx-auto mb-8"
            >
              <div
                className="relative flex items-center bg-white dark:bg-gray-800 rounded-2xl shadow-xl border border-gray-200 dark:border-gray-700 px-4 py-3 cursor-pointer hover:shadow-2xl transition-shadow"
                onClick={() => window.location.href = '/destinations'}
              >
                <MapPin className="w-5 h-5 text-teal-600 mr-3 flex-shrink-0" />
                <span className="flex-1 text-left text-gray-400 dark:text-gray-500 text-base md:text-lg">
                  Where do you want to go? Try "Mombasa", "Zanzibar"...
                </span>
                <button
                  onClick={(e) => { e.stopPropagation(); window.location.href = '/destinations' }}
                  className="ml-3 bg-teal-600 hover:bg-teal-700 text-white px-6 py-2.5 rounded-xl font-semibold text-sm transition-colors flex items-center gap-2"
                >
                  <Search className="w-4 h-4" />
                  <span className="hidden sm:inline">Explore</span>
                </button>
              </div>
            </motion.div>

            <motion.div
              variants={itemVariants}
              className="flex flex-col sm:flex-row gap-4 justify-center"
            >
              <Link to="/signup" className="btn-primary text-lg px-10 py-4 flex items-center justify-center gap-2 group shadow-lg shadow-teal-600/25 hover:shadow-xl hover:shadow-teal-600/30 transition-all">
                Start Saving Free
                <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </Link>
              <Link to="/contact?subject=demo" className="btn-secondary text-lg px-8 py-4 flex items-center justify-center gap-2 group border-2 hover:bg-amber-50 dark:hover:bg-amber-900/20 border-amber-400 text-amber-700 dark:text-amber-400 transition-all">
                Request Demo
                <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </Link>
            </motion.div>

            {/* Trust Indicators */}
            <motion.div
              variants={itemVariants}
              className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-8"
            >
              <div className="flex items-center gap-2">
                <div className="flex -space-x-2">
                  {['sarah', 'marcus', 'emma', 'david'].map((seed) => (
                    <img
                      key={seed}
                      src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${seed}`}
                      alt={`${seed} avatar`}
                      className="w-8 h-8 rounded-full border-2 border-white dark:border-gray-800"
                    />
                  ))}
                </div>
                <div className="text-sm text-gray-600 dark:text-gray-300">
                  <span className="font-bold text-gray-900 dark:text-white">50,000+</span> happy travelers
                </div>
              </div>
              <div className="hidden sm:block w-px h-6 bg-gray-300 dark:bg-gray-600" />
              <div className="flex items-center gap-1.5">
                <div className="flex">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <Star key={i} className="w-4 h-4 text-amber-400 fill-amber-400" />
                  ))}
                </div>
                <span className="text-sm font-bold text-gray-900 dark:text-white">4.9/5</span>
                <span className="text-sm text-gray-500 dark:text-gray-400">(12K+ reviews)</span>
              </div>
              <div className="hidden sm:block w-px h-6 bg-gray-300 dark:bg-gray-600" />
              <div className="flex items-center gap-1.5 text-sm text-gray-500 dark:text-gray-400">
                <Shield className="w-4 h-4 text-emerald-500" />
                <span>Bank-grade security</span>
              </div>
            </motion.div>
          </motion.div>

          {/* Stats Counter */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.6 }}
            className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6 mt-20"
          >
            {stats.map((stat, index) => {
              const Icon = stat.icon
              return (
                <motion.div
                  key={stat.label}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: index * 0.1 }}
                  viewport={{ once: true }}
                  whileHover={{ y: -4 }}
                  className="text-center bg-white/70 dark:bg-gray-800/70 backdrop-blur-sm rounded-2xl p-6 shadow-card hover:shadow-card-lg transition-shadow"
                >
                  <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-900/50 mb-3">
                    <Icon className="w-5 h-5 text-teal-600" />
                  </div>
                  <AnimatedCounter end={stat.value} suffix={stat.suffix} prefix={stat.prefix || ''} />
                  <div className="text-gray-600 dark:text-gray-300 mt-1 text-sm md:text-base">{stat.label}</div>
                </motion.div>
              )
            })}
          </motion.div>
        </motion.div>
      </section>

      {/* Features Section */}
      <section className="py-20 lg:py-28 bg-white dark:bg-gray-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center mb-16"
          >
            <span className="badge-primary text-sm mb-4 inline-block">Why TravelSaver</span>
            <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-4 dark:text-white">Everything You Need to Travel Smarter</h2>
            <p className="text-lg md:text-xl text-gray-600 dark:text-gray-300 max-w-2xl mx-auto">
              We combine cutting-edge fintech with travel expertise to make your dream trips a reality.
            </p>
          </motion.div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
            {features.map((feature, index) => {
              const Icon = feature.icon
              return (
                <motion.div
                  key={index}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.5, delay: index * 0.08 }}
                  whileHover={{ y: -6 }}
                  className="card p-8 group cursor-default border border-gray-100 dark:border-gray-700 hover:border-teal-100 dark:hover:border-teal-800 transition-colors"
                >
                  <div className={`inline-flex p-4 rounded-2xl bg-gradient-to-br ${feature.color} mb-5 group-hover:scale-110 group-hover:shadow-lg transition-all duration-300`}>
                    <Icon className="w-7 h-7 text-white" />
                  </div>
                  <h3 className="text-xl font-bold mb-3 group-hover:text-teal-700 transition-colors dark:text-white">{feature.title}</h3>
                  <p className="text-gray-600 dark:text-gray-400 leading-relaxed">{feature.description}</p>
                  <div className="mt-4 flex items-center text-teal-600 text-sm font-semibold opacity-0 group-hover:opacity-100 transition-opacity">
                    Learn more <ArrowRight className="w-4 h-4 ml-1" />
                  </div>
                </motion.div>
              )
            })}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="py-20 lg:py-28 bg-gradient-brand-light dark:bg-gray-800 relative overflow-hidden">
        <div className="absolute inset-0 opacity-30">
          <div className="absolute top-20 right-20 w-40 h-40 border-2 border-teal-200 rounded-full" />
          <div className="absolute bottom-20 left-20 w-24 h-24 border-2 border-emerald-200 rounded-full" />
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center mb-16"
          >
            <span className="badge-primary text-sm mb-4 inline-block">Simple Process</span>
            <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-4 dark:text-white">How It Works</h2>
            <p className="text-lg md:text-xl text-gray-600 dark:text-gray-300 max-w-2xl mx-auto">
              Get started in 4 simple steps and start your journey today
            </p>
          </motion.div>

          <div className="grid md:grid-cols-4 gap-4 md:gap-6 relative">
            {/* Connector line (desktop) */}
            <div className="hidden md:block absolute top-[72px] left-[12%] right-[12%] h-0.5 bg-gradient-to-r from-teal-200 via-emerald-200 to-amber-200" />

            {steps.map((step, index) => {
              const StepIcon = step.icon
              return (
                <motion.div
                  key={index}
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.6, delay: index * 0.15 }}
                  className="relative"
                >
                  <div className="card p-8 text-center h-full hover:shadow-card-lg transition-all duration-300 group">
                    <div className="relative z-10">
                      <motion.div
                        whileHover={{ rotate: [0, -5, 5, 0], scale: 1.1 }}
                        transition={{ duration: 0.4 }}
                        className={`inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br ${step.color} text-white font-bold text-lg mb-5 shadow-md`}
                      >
                        <StepIcon className="w-7 h-7" />
                      </motion.div>
                    </div>
                    <div className="text-xs font-bold text-teal-600 mb-2 uppercase tracking-wider">Step {step.number}</div>
                    <h3 className="text-lg font-bold mb-2 group-hover:text-teal-700 transition-colors dark:text-white">{step.title}</h3>
                    <p className="text-gray-600 dark:text-gray-300 text-sm leading-relaxed">{step.description}</p>
                  </div>
                </motion.div>
              )
            })}
          </div>

          <div className="text-center mt-12">
            <Link to="/how-it-works" className="btn-outline inline-flex items-center gap-2 group">
              Learn More <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>
        </div>
      </section>

      {/* Savings Calculator */}
      <section className="py-20 lg:py-28 bg-white dark:bg-gray-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <motion.div
              initial={{ opacity: 0, x: -30 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
            >
              <span className="badge-primary text-sm mb-4 inline-block">Plan Ahead</span>
              <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-4 dark:text-white">Savings Calculator</h2>
              <p className="text-lg text-gray-600 dark:text-gray-300 mb-8">
                See how quickly you can reach your travel goals. Adjust your budget and monthly savings to find the perfect plan.
              </p>
              <div className="space-y-4 bg-gray-50 dark:bg-gray-800 rounded-2xl p-6">
                {[
                  { color: 'bg-teal-500', text: 'Earn 5% annual interest on your savings' },
                  { color: 'bg-emerald-500', text: 'Loyalty points on every contribution' },
                  { color: 'bg-blue-500', text: 'No penalties for early withdrawal' },
                  { color: 'bg-amber-500', text: 'Automatic monthly savings from wallet' },
                ].map((item, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, x: -10 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: i * 0.1 }}
                    className="flex items-center gap-4 text-sm"
                  >
                    <div className={`w-3 h-3 rounded-full ${item.color}`} />
                    <span className="text-gray-600 dark:text-gray-300">{item.text}</span>
                  </motion.div>
                ))}
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, x: 30 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
              className="card p-8 md:p-10 border border-gray-100 dark:border-gray-700"
            >
              <div className="space-y-8">
                <div>
                  <div className="flex justify-between items-center mb-4">
                    <label className="text-sm font-bold text-gray-700 dark:text-gray-300">Trip Budget</label>
                    <span className="text-lg font-bold text-teal-600">KES {budgetAmount.toLocaleString()}</span>
                  </div>
                  <input
                    type="range"
                    min="1000"
                    max="10000"
                    step="100"
                    value={budgetAmount}
                    onChange={(e) => setBudgetAmount(Number(e.target.value))}
                    className="w-full h-2 bg-gray-200 dark:bg-gray-600 rounded-lg appearance-none cursor-pointer accent-teal-600"
                  />
                  <div className="flex justify-between text-xs text-gray-400 mt-1">
                    <span>KES 1,000</span>
                    <span>KES 10,000</span>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between items-center mb-4">
                    <label className="text-sm font-bold text-gray-700 dark:text-gray-300">Monthly Savings</label>
                    <span className="text-lg font-bold text-teal-600">KES {savingsRate.toLocaleString()}</span>
                  </div>
                  <input
                    type="range"
                    min="50"
                    max="2000"
                    step="50"
                    value={savingsRate}
                    onChange={(e) => setSavingsRate(Number(e.target.value))}
                    className="w-full h-2 bg-gray-200 dark:bg-gray-600 rounded-lg appearance-none cursor-pointer accent-teal-600"
                  />
                  <div className="flex justify-between text-xs text-gray-400 mt-1">
                    <span>KES 50</span>
                    <span>KES 2,000</span>
                  </div>
                </div>

                <motion.div
                  key={monthsToReach}
                  className="bg-gradient-brand rounded-2xl p-8 text-center text-white relative overflow-hidden"
                >
                  <div className="absolute -top-8 -right-8 w-32 h-32 bg-white/10 rounded-full" />
                  <div className="absolute -bottom-4 -left-4 w-20 h-20 bg-white/10 rounded-full" />
                  <div className="relative">
                    <motion.div
                      key={monthsToReach}
                      initial={{ scale: 0.5, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ type: 'spring', stiffness: 200 }}
                      className="text-5xl md:text-6xl font-bold mb-2"
                    >
                      {monthsToReach}
                    </motion.div>
                    <div className="text-teal-50 text-lg">months to reach your goal</div>
                    <div className="text-teal-100 text-sm mt-2 flex items-center justify-center gap-1">
                      <TrendingUp className="w-4 h-4" />
                      + estimated KES {Math.round(budgetAmount * 0.05).toLocaleString()} in interest earned
                    </div>
                  </div>
                </motion.div>

                <Link to="/savings" className="btn-primary w-full text-center block group">
                  Start Saving Today
                  <ArrowRight className="w-4 h-4 inline-block ml-2 group-hover:translate-x-1 transition-transform" />
                </Link>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Popular Destinations Carousel */}
      <section className="py-20 lg:py-28 bg-gradient-brand-light dark:bg-gray-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="flex flex-col md:flex-row md:items-end justify-between mb-12 gap-4"
          >
            <div>
              <span className="badge-primary text-sm mb-4 inline-block">Trending Now</span>
              <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-2 dark:text-white">Popular Destinations</h2>
              <p className="text-lg text-gray-600 dark:text-gray-300">Explore trending places our travelers love</p>
            </div>
            {destinations.length > 3 && (
              <div className="flex gap-2">
                <button
                  onClick={() => setCarouselIndex((prev) => (prev - 1 + totalPages) % totalPages)}
                  className="p-3 rounded-full bg-white dark:bg-gray-700 shadow-card hover:shadow-card-lg transition-all hover:scale-105"
                >
                  <ChevronLeft className="w-5 h-5 text-gray-600 dark:text-gray-300" />
                </button>
                <button
                  onClick={() => setCarouselIndex((prev) => (prev + 1) % totalPages)}
                  className="p-3 rounded-full bg-white dark:bg-gray-700 shadow-card hover:shadow-card-lg transition-all hover:scale-105"
                >
                  <ChevronRight className="w-5 h-5 text-gray-600 dark:text-gray-300" />
                </button>
              </div>
            )}
          </motion.div>

          {isError ? (
            <div className="card p-12 text-center dark:bg-gray-800">
              <AlertTriangle className="w-16 h-16 text-amber-400 mx-auto mb-4" />
              <h3 className="text-xl font-bold mb-2 dark:text-white">Could not load destinations</h3>
              <p className="text-gray-600 dark:text-gray-400 mb-6">Something went wrong while fetching destinations.</p>
              <button
                onClick={() => refetch()}
                className="btn-primary inline-flex items-center gap-2"
              >
                Try Again
              </button>
            </div>
          ) : isLoading ? (
            <div className="grid md:grid-cols-3 gap-8">
              {[1, 2, 3].map((i) => (
                <div key={i} className="card overflow-hidden animate-pulse dark:bg-gray-800">
                  <div className="h-56 bg-gray-200 dark:bg-gray-700" />
                  <div className="p-5 space-y-3">
                    <div className="h-5 bg-gray-200 dark:bg-gray-700 rounded w-3/4" />
                    <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-1/2" />
                    <div className="flex justify-between items-center">
                      <div className="h-8 bg-gray-200 dark:bg-gray-700 rounded w-1/3" />
                      <div className="h-10 bg-gray-200 dark:bg-gray-700 rounded w-1/4" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : destinations.length > 0 ? (
            <div className="overflow-hidden">
              <AnimatePresence mode="wait">
                <motion.div
                  key={carouselIndex}
                  initial={{ opacity: 0, x: 60 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -60 }}
                  transition={{ duration: 0.4 }}
                  className="grid md:grid-cols-3 gap-8"
                >
                  {destinations.slice(carouselIndex * 3, carouselIndex * 3 + 3).map((dest: any, index: number) => (
                    <motion.div
                      key={dest.id}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.4, delay: index * 0.1 }}
                      whileHover={{ y: -8 }}
                      className="card overflow-hidden group"
                    >
                      <div className="relative h-56 overflow-hidden">
                        {dest.images?.[0] ? (
                          <img
                            src={(dest.images[0]?.url || dest.images[0])}
                            alt={dest.name}
                            className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-teal-400 to-emerald-500 flex items-center justify-center">
                            <MapPin className="w-12 h-12 text-white opacity-50" />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
                        <div className="absolute top-4 right-4 bg-white/90 backdrop-blur-sm rounded-full px-3 py-1 flex items-center gap-1 shadow-sm">
                          <Star className="w-4 h-4 text-amber-400 fill-current" />
                          <span className="font-semibold text-sm">{dest.rating}</span>
                        </div>
                        <div className="absolute top-4 left-4 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button className="p-2 bg-white/90 backdrop-blur-sm rounded-full hover:bg-white transition-colors">
                            <Heart className="w-4 h-4 text-gray-600" />
                          </button>
                        </div>
                        <div className="absolute bottom-4 left-4 text-white">
                          <p className="text-sm opacity-90 flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5" />
                            {dest.country}
                          </p>
                        </div>
                      </div>
                      <div className="p-5">
                        <h3 className="text-lg font-bold mb-1 group-hover:text-teal-700 transition-colors dark:text-white">{dest.name}</h3>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mb-3 line-clamp-2">{dest.description}</p>
                        <div className="flex justify-between items-center">
                          <div>
                            <span className="text-xs text-gray-500 dark:text-gray-400">From</span>
                            <div className="text-2xl font-bold text-teal-600 dark:text-teal-400">
                              KES {dest.price_from?.toLocaleString()}
                            </div>
                            <span className="text-xs text-gray-500 dark:text-gray-400">per night</span>
                          </div>
                          <Link to={`/destinations/${dest.id}`} className="btn-outline text-sm py-2 px-4 group/btn">
                            Explore
                            <ArrowRight className="w-3.5 h-3.5 inline-block ml-1 group-hover/btn:translate-x-0.5 transition-transform" />
                          </Link>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </motion.div>
              </AnimatePresence>

              {/* Carousel dots */}
              {totalPages > 1 && (
                <div className="flex justify-center gap-2 mt-8">
                  {Array.from({ length: totalPages }).map((_, i) => (
                    <button
                      key={i}
                      onClick={() => setCarouselIndex(i)}
                      className={`h-3 rounded-full transition-all duration-300 ${
                        carouselIndex === i ? 'bg-teal-600 w-8' : 'bg-gray-300 dark:bg-gray-600 hover:bg-gray-400 dark:hover:bg-gray-500 w-3'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="card p-12 text-center dark:bg-gray-800">
              <MapPin className="w-16 h-16 text-gray-300 dark:text-gray-600 mx-auto mb-4" />
              <h3 className="text-xl font-bold mb-2 dark:text-white">No Destinations Found</h3>
              <p className="text-gray-600 dark:text-gray-400 mb-6">We are curating the best destinations for you.</p>
              <Link to="/destinations" className="btn-outline inline-flex items-center gap-2 group">
                Browse All Destinations
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </Link>
            </div>
          )}

          <div className="text-center mt-12">
            <Link to="/destinations" className="btn-primary inline-flex items-center gap-2 group">
              View All Destinations
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="py-20 lg:py-28 bg-white dark:bg-gray-900 overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center mb-16"
          >
            <span className="badge-primary text-sm mb-4 inline-block">Testimonials</span>
            <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-4 dark:text-white">What Our Travelers Say</h2>
            <p className="text-lg text-gray-600 dark:text-gray-300 max-w-2xl mx-auto">
              Join thousands of happy travelers who have achieved their dream trips with TravelSaver
            </p>
          </motion.div>

          {/* Featured testimonial */}
          <div className="max-w-4xl mx-auto mb-12">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTestimonial}
                initial={{ opacity: 0, x: 30 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -30 }}
                transition={{ duration: 0.4 }}
                className="card p-8 md:p-12 bg-gradient-to-br from-teal-50 via-white to-emerald-50 dark:from-gray-800 dark:via-gray-800 dark:to-gray-800 border border-teal-100 dark:border-gray-700"
              >
                <div className="flex flex-col md:flex-row gap-8 items-center">
                  <div className="flex-shrink-0">
                    <img
                      src={testimonials[activeTestimonial].avatar}
                      alt={testimonials[activeTestimonial].name}
                      className="w-20 h-20 md:w-24 md:h-24 rounded-full bg-gray-100 ring-4 ring-teal-100"
                    />
                  </div>
                  <div className="flex-1 text-center md:text-left">
                    <div className="flex gap-1 justify-center md:justify-start mb-4">
                      {Array(testimonials[activeTestimonial].rating).fill(0).map((_, i) => (
                        <Star key={i} className="w-5 h-5 text-amber-400 fill-current" />
                      ))}
                    </div>
                    <p className="text-gray-700 dark:text-gray-300 text-lg md:text-xl leading-relaxed italic mb-6">
                      "{testimonials[activeTestimonial].quote}"
                    </p>
                    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
                      <div>
                        <div className="font-bold text-lg dark:text-white">{testimonials[activeTestimonial].name}</div>
                        <div className="text-gray-500 dark:text-gray-400 text-sm">{testimonials[activeTestimonial].role}</div>
                      </div>
                      <div className="flex items-center gap-4 text-sm">
                        <span className="flex items-center gap-1 text-teal-600 font-semibold">
                          <MapPin className="w-4 h-4" />
                          {testimonials[activeTestimonial].destination}
                        </span>
                        <span className="badge-primary text-xs">
                          Saved {testimonials[activeTestimonial].savedAmount}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>

            {/* Testimonial navigation */}
            <div className="flex justify-center gap-3 mt-6">
              {testimonials.map((t, i) => (
                <button
                  key={i}
                  onClick={() => setActiveTestimonial(i)}
                  className={`transition-all duration-300 ${
                    activeTestimonial === i
                      ? 'ring-2 ring-teal-600 ring-offset-2 scale-110'
                      : 'opacity-60 hover:opacity-100'
                  }`}
                >
                  <img src={t.avatar} alt={t.name} className="w-10 h-10 rounded-full bg-gray-100" />
                </button>
              ))}
            </div>
          </div>

          {/* Testimonial cards grid */}
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {testimonials.map((testimonial, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: index * 0.1 }}
                whileHover={{ y: -4 }}
                className={`card p-6 transition-all duration-300 flex flex-col cursor-pointer ${
                  activeTestimonial === index ? 'ring-2 ring-teal-200 shadow-card-lg' : 'hover:shadow-card-lg'
                }`}
                onClick={() => setActiveTestimonial(index)}
              >
                <div className="flex gap-1 mb-3">
                  {Array(testimonial.rating).fill(0).map((_, i) => (
                    <Star key={i} className="w-4 h-4 text-amber-400 fill-current" />
                  ))}
                </div>
                <p className="text-gray-600 dark:text-gray-400 mb-5 italic text-sm leading-relaxed flex-1 line-clamp-3">
                  "{testimonial.quote}"
                </p>
                <div className="flex items-center gap-3 pt-4 border-t dark:border-gray-700">
                  <img src={testimonial.avatar} alt={testimonial.name} className="w-10 h-10 rounded-full bg-gray-100 dark:bg-gray-700" />
                  <div>
                    <div className="font-semibold text-sm dark:text-white">{testimonial.name}</div>
                    <div className="text-xs text-gray-500 dark:text-gray-400">{testimonial.destination}</div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Mobile App Promo */}
      <section className="py-20 lg:py-28 bg-gradient-brand-light dark:bg-gray-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid md:grid-cols-2 gap-12 items-center">
            <motion.div
              initial={{ opacity: 0, x: -30 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
            >
              <div className="inline-flex items-center gap-2 badge-primary mb-4">
                <Smartphone className="w-4 h-4" />
                <span>Mobile App Available</span>
              </div>
              <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-4 dark:text-white">Travel On The Go</h2>
              <p className="text-lg text-gray-600 dark:text-gray-300 mb-6 leading-relaxed">
                Download our iOS and Android app to manage your bookings, savings, and wallet anytime, anywhere.
                Get push notifications for deals and track your goals on the move.
              </p>
              <div className="space-y-3 mb-8">
                {[
                  'Biometric login for quick access',
                  'Offline access to your itineraries',
                  'Real-time price alerts and deals',
                  'Instant M-Pesa top-ups',
                ].map((text, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, x: -10 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: i * 0.1 }}
                    className="flex items-center gap-3 text-gray-700 dark:text-gray-300"
                  >
                    <div className="w-6 h-6 rounded-full bg-teal-100 dark:bg-teal-900/50 flex items-center justify-center flex-shrink-0">
                      <CheckCircle className="w-4 h-4 text-teal-600" />
                    </div>
                    <span>{text}</span>
                  </motion.div>
                ))}
              </div>
              <div className="flex gap-4">
                <a href="#" className="inline-flex items-center gap-3 px-5 py-3 bg-black text-white rounded-xl hover:opacity-90 transition-all hover:scale-105">
                  <svg className="w-7 h-7" fill="white" viewBox="0 0 24 24"><path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" /></svg>
                  <div>
                    <div className="text-[10px] leading-tight">Download on the</div>
                    <div className="text-sm font-semibold">App Store</div>
                  </div>
                </a>
                <a href="#" className="inline-flex items-center gap-3 px-5 py-3 bg-black text-white rounded-xl hover:opacity-90 transition-all hover:scale-105">
                  <svg className="w-7 h-7" fill="white" viewBox="0 0 24 24"><path d="M3 20.5v-17c0-.59.34-1.11.84-1.35L13.69 12l-9.85 9.85c-.5-.24-.84-.76-.84-1.35zm13.81-5.38L6.05 21.34l8.49-8.49 2.27 2.27zm.91-.91L19.59 12l-1.87-2.21-2.27 2.27 2.27 2.15zM6.05 2.66l10.76 6.22-2.27 2.27-8.49-8.49z" /></svg>
                  <div>
                    <div className="text-[10px] leading-tight">Get it on</div>
                    <div className="text-sm font-semibold">Google Play</div>
                  </div>
                </a>
              </div>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, x: 30 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
              className="relative hidden md:flex items-center justify-center"
            >
              <div className="relative w-64 h-[500px]">
                <motion.div
                  animate={{ y: [0, -8, 0] }}
                  transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
                >
                  <div className="absolute inset-0 bg-gradient-brand rounded-[3rem] shadow-card-lg" />
                  <div className="absolute inset-2 bg-white rounded-[2.5rem] overflow-hidden flex flex-col">
                    <div className="bg-gradient-brand p-4 pt-8 text-white text-center">
                      <p className="text-xs opacity-80">My Balance</p>
                      <p className="text-2xl font-bold">KES 45,230</p>
                    </div>
                    <div className="p-4 space-y-3 flex-1">
                      <div className="bg-teal-50 rounded-xl p-3">
                        <p className="text-xs text-gray-500">Savings Goal</p>
                        <p className="font-semibold text-sm">Zanzibar Trip</p>
                        <div className="w-full h-2 bg-gray-200 rounded-full mt-2">
                          <motion.div
                            initial={{ width: 0 }}
                            whileInView={{ width: '68%' }}
                            viewport={{ once: true }}
                            transition={{ duration: 1.5, delay: 0.5 }}
                            className="h-full bg-gradient-brand rounded-full"
                          />
                        </div>
                        <p className="text-xs text-teal-600 mt-1">68% complete</p>
                      </div>
                      <div className="bg-amber-50 rounded-xl p-3">
                        <p className="text-xs text-gray-500">Next Trip</p>
                        <p className="font-semibold text-sm">Mombasa, Kenya</p>
                        <p className="text-xs text-amber-600 mt-1">In 23 days</p>
                      </div>
                      <div className="bg-emerald-50 rounded-xl p-3">
                        <p className="text-xs text-gray-500">Rewards Points</p>
                        <p className="font-bold text-emerald-600">2,450 pts</p>
                      </div>
                    </div>
                  </div>
                </motion.div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Newsletter Section */}
      <section className="py-20 bg-white dark:bg-gray-900">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="card p-8 md:p-12 bg-gradient-to-br from-teal-50 via-white to-emerald-50 dark:from-gray-800 dark:via-gray-800 dark:to-gray-800 text-center border border-teal-100 dark:border-gray-700"
          >
            <motion.div
              whileHover={{ rotate: 12 }}
              className="inline-flex p-4 rounded-2xl bg-teal-100 dark:bg-teal-900/50 mb-6"
            >
              <Mail className="w-8 h-8 text-teal-600" />
            </motion.div>
            <h2 className="text-3xl md:text-4xl font-bold mb-4 dark:text-white">Stay in the Loop</h2>
            <p className="text-lg text-gray-600 dark:text-gray-300 mb-8 max-w-xl mx-auto">
              Get exclusive travel deals, savings tips, and destination inspiration delivered to your inbox weekly.
            </p>
            {subscribed ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="bg-emerald-50 border border-emerald-200 rounded-xl p-6 max-w-md mx-auto"
              >
                <div className="w-12 h-12 rounded-full bg-emerald-100 flex items-center justify-center mx-auto mb-3">
                  <CheckCircle className="w-6 h-6 text-emerald-600" />
                </div>
                <p className="font-semibold text-emerald-700">You are subscribed!</p>
                <p className="text-sm text-emerald-600 mt-1">Check your inbox for a welcome email.</p>
              </motion.div>
            ) : (
              <>
                <form onSubmit={handleNewsletterSubmit} className="flex flex-col sm:flex-row gap-3 max-w-lg mx-auto">
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email address"
                    required
                    className="input-field flex-1"
                  />
                  <button type="submit" className="btn-primary whitespace-nowrap px-8">
                    Subscribe
                  </button>
                </form>
                {newsletterError && (
                  <p className="text-red-600 dark:text-red-400 text-sm mt-3">{newsletterError}</p>
                )}
              </>
            )}
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-4">No spam, unsubscribe anytime. We respect your privacy.</p>
          </motion.div>
        </div>
      </section>

      {/* CTA Banner */}
      <section className="py-20 lg:py-28 bg-gradient-brand relative overflow-hidden">
        <div className="absolute inset-0">
          <motion.div
            animate={{ x: [0, 40, 0], y: [0, -30, 0] }}
            transition={{ duration: 15, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute top-0 left-0 w-96 h-96 bg-teal-500 rounded-full mix-blend-multiply filter blur-3xl opacity-30"
          />
          <motion.div
            animate={{ x: [0, -30, 0], y: [0, 40, 0] }}
            transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute bottom-0 right-0 w-96 h-96 bg-emerald-400 rounded-full mix-blend-multiply filter blur-3xl opacity-30"
          />
        </div>
        <div className="relative max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="inline-flex items-center gap-2 px-4 py-2 bg-white/15 backdrop-blur-sm text-white rounded-full text-sm font-semibold mb-8"
            >
              <Award className="w-4 h-4" />
              Trusted by 50,000+ travelers across Africa
            </motion.div>
            <h2 className="text-3xl md:text-5xl lg:text-6xl font-bold text-white mb-6 leading-tight">
              Ready to Start Your Journey?
            </h2>
            <p className="text-lg md:text-xl text-teal-50 mb-10 max-w-2xl mx-auto">
              Join 50,000+ travelers saving smart and living their dream adventures.
              Your next trip is just a few clicks away.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                to="/signup"
                className="inline-flex items-center justify-center gap-2 px-8 py-4 bg-white text-teal-600 font-bold rounded-lg hover:bg-gray-50 transition-all text-lg hover:scale-105 shadow-lg group"
              >
                Start Your Free Account
                <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </Link>
              <Link
                to="/destinations"
                className="inline-flex items-center justify-center gap-2 px-8 py-4 border-2 border-white text-white font-bold rounded-lg hover:bg-teal-700 transition-all text-lg group"
              >
                <Plane className="w-5 h-5 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 transition-transform" />
                Explore Destinations
              </Link>
            </div>
          </motion.div>
        </div>
      </section>
    </div>
  )
}
