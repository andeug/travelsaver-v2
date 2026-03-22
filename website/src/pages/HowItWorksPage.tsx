import { useState, useRef, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { motion, useInView } from 'framer-motion'
import {
  UserPlus, Target, Plane, Gift, CheckCircle, ChevronDown, ChevronUp,
  Users, Briefcase, Heart, Globe, DollarSign, Shield, Clock, Zap,
  Star, TrendingUp, Smartphone, MapPin,
} from 'lucide-react'
import { SEOHead } from '../components/shared/SEOHead'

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
    <div ref={ref} className="text-4xl md:text-5xl font-bold text-teal-600">
      {prefix}{count.toLocaleString()}{suffix}
    </div>
  )
}

const steps = [
  {
    number: 1,
    title: 'Create Account',
    description: 'Sign up in minutes with your email. Set your travel preferences and connect your payment method for seamless saving.',
    details: [
      'Fast and secure registration',
      'Verify your email address',
      'Set your travel preferences',
      'Connect payment method',
    ],
    icon: UserPlus,
    emoji: '📝',
    color: 'from-teal-500 to-emerald-500',
    screenshot: 'Sign-up screen with email, name, and preferences',
  },
  {
    number: 2,
    title: 'Save with Goals',
    description: 'Create savings goals for your dream destinations. Set target amounts, deadlines, and enable automatic contributions.',
    details: [
      'Browse 150+ destinations',
      'Set target amounts and deadlines',
      'Automatic monthly savings',
      'AI-powered goal recommendations',
    ],
    icon: Target,
    emoji: '🎯',
    color: 'from-emerald-500 to-cyan-500',
    screenshot: 'Dashboard showing savings goals with progress bars',
  },
  {
    number: 3,
    title: 'Book Your Trip',
    description: 'Once you\'ve saved enough, book flights, hotels, and activities directly through our platform at exclusive member rates.',
    details: [
      'Exclusive member pricing',
      'One-click booking platform',
      'Connect with local guides',
      'Travel insurance included',
    ],
    icon: Plane,
    emoji: '✈️',
    color: 'from-cyan-500 to-blue-500',
    screenshot: 'Booking flow with destination, dates, and payment',
  },
  {
    number: 4,
    title: 'Travel & Earn Rewards',
    description: 'Enjoy your trip and earn loyalty points on every booking. Redeem points for discounts on future adventures.',
    details: [
      'Earn points on every booking',
      'Unlock tier-based benefits',
      'Share travel stories',
      'Get referral bonuses',
    ],
    icon: Gift,
    emoji: '⭐',
    color: 'from-blue-500 to-violet-500',
    screenshot: 'Rewards dashboard with points balance and perks',
  },
]

const journeys = [
  {
    key: 'solo',
    label: 'Solo Traveler',
    icon: Globe,
    description: 'Perfect for independent adventurers exploring the world on their own terms.',
    highlights: [
      'Personal savings goals for bucket-list destinations',
      'AI-powered itinerary tailored to your interests',
      'Connect with local guides for authentic experiences',
      'Earn solo traveler badges and rewards',
    ],
    stat: '40% of our users travel solo',
  },
  {
    key: 'family',
    label: 'Family',
    icon: Heart,
    description: 'Plan unforgettable family vacations with shared savings goals and kid-friendly recommendations.',
    highlights: [
      'Family savings pool with multiple contributors',
      'Kid-friendly destination recommendations',
      'Group booking discounts for families',
      'Family activity packages and guides',
    ],
    stat: 'Families save 25% more with shared goals',
  },
  {
    key: 'group',
    label: 'Group',
    icon: Users,
    description: 'Organize group trips with friends using shared savings pools and collaborative planning.',
    highlights: [
      'Shared savings groups with invite codes',
      'Transparent contribution tracking',
      'Group chat and trip planning tools',
      'Bulk booking discounts',
    ],
    stat: 'Groups of 6+ save up to 30% on bookings',
  },
  {
    key: 'corporate',
    label: 'Corporate',
    icon: Briefcase,
    description: 'Streamline business travel with corporate accounts, expense tracking, and team management.',
    highlights: [
      'Corporate accounts with admin controls',
      'Automated expense reporting',
      'Preferred rate negotiations',
      'Team travel coordination dashboard',
    ],
    stat: 'Trusted by 500+ companies worldwide',
  },
]

const comparisonRows = [
  { feature: 'Savings Goals', travelSaver: true, traditional: false },
  { feature: 'Automatic Savings', travelSaver: true, traditional: false },
  { feature: 'Reward Points', travelSaver: true, traditional: true },
  { feature: 'AI Trip Planning', travelSaver: true, traditional: false },
  { feature: 'Local Guide Connections', travelSaver: true, traditional: false },
  { feature: 'Group Savings Pools', travelSaver: true, traditional: false },
  { feature: 'Integrated Wallet', travelSaver: true, traditional: false },
  { feature: 'Price Alerts', travelSaver: true, traditional: true },
  { feature: 'Travel Insurance', travelSaver: true, traditional: true },
  { feature: 'No Hidden Fees', travelSaver: true, traditional: false },
]

const faqs = [
  {
    question: 'How do I get started?',
    answer: 'Simply sign up with your email, create a savings goal for your dream destination, and start saving. It takes less than 5 minutes to set up your account and first goal!',
  },
  {
    question: 'Can I set multiple savings goals?',
    answer: 'Yes! You can create unlimited savings goals for different destinations and trips. Each goal has its own target amount, deadline, and progress tracking.',
  },
  {
    question: 'What payment methods do you accept?',
    answer: 'We accept all major credit/debit cards (Visa, Mastercard, Amex), bank transfers, M-Pesa, PayPal, and digital wallets. You can save your preferred methods for quick access.',
  },
  {
    question: 'Is my money safe?',
    answer: 'Absolutely. Your funds are held in secure, FDIC-insured accounts and protected by bank-level 256-bit encryption. We also support two-factor authentication for added security.',
  },
  {
    question: 'Can I withdraw my savings anytime?',
    answer: 'Yes, you can withdraw your savings anytime without penalties or fees. Your money is always accessible when you need it.',
  },
  {
    question: 'How do rewards work?',
    answer: 'You earn TravelSaver points on every deposit and booking. Points can be redeemed for discounts on future trips, upgrades, and exclusive experiences. Higher tiers unlock better rewards.',
  },
  {
    question: 'Do you offer travel insurance?',
    answer: 'Yes! We partner with leading insurance providers to offer comprehensive travel coverage including trip cancellation, medical emergencies, and baggage protection.',
  },
  {
    question: 'How does group savings work?',
    answer: 'Create a group savings pool and invite friends or family with a unique code. Everyone can contribute, and you can track progress together. Group bookings unlock additional discounts.',
  },
]

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.15 },
  },
}

const itemVariants = {
  hidden: { opacity: 0, y: 30 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6 } },
}

import { CMSPageRenderer } from '../components/cms/CMSPageRenderer'

function HowItWorksContent() {
  const [activeJourney, setActiveJourney] = useState('solo')
  const [openFaq, setOpenFaq] = useState<number | null>(null)
  const stepsRef = useRef<HTMLDivElement>(null)
  const stepsInView = useInView(stepsRef, { once: true, margin: '-100px' })

  const currentJourney = journeys.find(j => j.key === activeJourney)!

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <SEOHead
        title="How It Works"
        description="Learn how TravelSaver helps you save smarter, book easier, and travel better in 4 simple steps."
      />

      {/* Hero */}
      <section className="relative bg-gradient-to-br from-teal-700 via-teal-600 to-emerald-600 py-24 overflow-hidden">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-20 left-10 w-72 h-72 bg-white dark:bg-gray-800 rounded-full blur-3xl" />
          <div className="absolute bottom-10 right-20 w-96 h-96 bg-emerald-300 rounded-full blur-3xl" />
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center relative z-10">
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <span className="inline-block px-4 py-1.5 bg-white/20 text-white text-sm font-semibold rounded-full mb-6">
              Simple 4-Step Process
            </span>
            <h1 className="text-4xl md:text-6xl font-bold text-white mb-6">
              How TravelSaver Works
            </h1>
            <p className="text-xl text-teal-100 max-w-2xl mx-auto mb-10">
              Transform your travel dreams into reality. Save smarter, book easier, and earn rewards on every journey.
            </p>
            <div className="flex flex-wrap justify-center gap-4">
              <Link
                to="/signup"
                className="px-8 py-4 bg-white dark:bg-gray-800 text-teal-700 font-bold rounded-xl hover:bg-gray-100 dark:hover:bg-gray-700 transition-all shadow-lg hover:shadow-xl"
              >
                Start Saving Today
              </Link>
              <a
                href="#steps"
                className="px-8 py-4 border-2 border-white/40 text-white font-bold rounded-xl hover:bg-white/10 transition-all"
              >
                See How It Works
              </a>
            </div>
          </motion.div>

          {/* Mini step indicators */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="mt-16 flex justify-center items-center gap-2 md:gap-4"
          >
            {steps.map((step, i) => {
              const Icon = step.icon
              return (
                <div key={step.number} className="flex items-center">
                  <div className="flex flex-col items-center">
                    <div className="w-12 h-12 md:w-14 md:h-14 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center">
                      <Icon className="w-5 h-5 md:w-6 md:h-6 text-white" />
                    </div>
                    <span className="text-xs text-teal-200 mt-2 hidden sm:block">{step.title}</span>
                  </div>
                  {i < steps.length - 1 && (
                    <div className="w-8 md:w-16 h-0.5 bg-white/30 mx-1 md:mx-2 mb-5 sm:mb-0" />
                  )}
                </div>
              )
            })}
          </motion.div>
        </div>
      </section>

      {/* Animated Steps with Connecting Lines */}
      <section id="steps" className="py-24 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8" ref={stepsRef}>
        <motion.div
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          transition={{ duration: 0.6 }}
          className="text-center mb-20"
        >
          <h2 className="text-4xl font-bold mb-4 dark:text-white">Your Journey in 4 Simple Steps</h2>
          <p className="text-xl text-gray-600 dark:text-gray-400 max-w-2xl mx-auto">
            From sign-up to take-off, we make every step easy and rewarding
          </p>
        </motion.div>

        <div className="relative">
          {/* Vertical connecting line */}
          <div className="hidden md:block absolute left-1/2 top-0 bottom-0 w-0.5 -translate-x-1/2">
            <motion.div
              className="w-full bg-gradient-to-b from-teal-500 via-cyan-500 to-violet-500 rounded-full"
              initial={{ height: '0%' }}
              animate={stepsInView ? { height: '100%' } : { height: '0%' }}
              transition={{ duration: 1.5, ease: 'easeInOut' }}
            />
          </div>

          <div className="space-y-20 md:space-y-32">
            {steps.map((step, index) => {
              const Icon = step.icon
              const isEven = index % 2 === 0
              return (
                <motion.div
                  key={step.number}
                  initial={{ opacity: 0, y: 40 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-50px' }}
                  transition={{ duration: 0.7, delay: 0.1 }}
                  className="relative grid md:grid-cols-2 gap-8 md:gap-16 items-center"
                >
                  {/* Step number on the line */}
                  <div className="hidden md:flex absolute left-1/2 -translate-x-1/2 z-10">
                    <motion.div
                      initial={{ scale: 0 }}
                      whileInView={{ scale: 1 }}
                      viewport={{ once: true }}
                      transition={{ duration: 0.5, delay: 0.3, type: 'spring' }}
                      className={`w-14 h-14 rounded-full bg-gradient-to-br ${step.color} shadow-lg flex items-center justify-center`}
                    >
                      <span className="text-white font-bold text-lg">{step.number}</span>
                    </motion.div>
                  </div>

                  {/* Content */}
                  <div className={isEven ? 'md:pr-16' : 'md:order-2 md:pl-16'}>
                    <div className="flex items-center gap-4 mb-6">
                      <div className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${step.color} flex items-center justify-center shadow-lg md:hidden`}>
                        <span className="text-white font-bold text-xl">{step.number}</span>
                      </div>
                      <div className={`hidden md:flex w-16 h-16 rounded-2xl bg-gradient-to-br ${step.color} items-center justify-center shadow-lg`}>
                        <Icon className="w-8 h-8 text-white" />
                      </div>
                      <div>
                        <div className="text-sm font-bold text-teal-600 dark:text-teal-400 uppercase tracking-wider">Step {step.number}</div>
                        <h3 className="text-2xl md:text-3xl font-bold dark:text-white">{step.title}</h3>
                      </div>
                    </div>

                    <p className="text-lg text-gray-600 dark:text-gray-400 mb-6 leading-relaxed">
                      {step.description}
                    </p>

                    <ul className="space-y-3">
                      {step.details.map((detail, idx) => (
                        <motion.li
                          key={idx}
                          initial={{ opacity: 0, x: -10 }}
                          whileInView={{ opacity: 1, x: 0 }}
                          viewport={{ once: true }}
                          transition={{ duration: 0.4, delay: 0.4 + idx * 0.1 }}
                          className="flex items-center gap-3"
                        >
                          <CheckCircle className="w-5 h-5 text-emerald-500 flex-shrink-0" />
                          <span className="text-gray-700 dark:text-gray-300">{detail}</span>
                        </motion.li>
                      ))}
                    </ul>
                  </div>

                  {/* Screenshot placeholder */}
                  <div className={isEven ? '' : 'md:order-1 md:pr-16'}>
                    <motion.div
                      initial={{ opacity: 0, scale: 0.9 }}
                      whileInView={{ opacity: 1, scale: 1 }}
                      viewport={{ once: true }}
                      transition={{ duration: 0.6, delay: 0.2 }}
                      className={`bg-gradient-to-br ${step.color} rounded-2xl p-1 shadow-xl`}
                    >
                      <div className="bg-white dark:bg-gray-800 rounded-xl p-8 h-72 md:h-80 flex flex-col items-center justify-center">
                        <div className="text-6xl mb-4">{step.emoji}</div>
                        <p className="text-gray-500 dark:text-gray-400 font-semibold text-center">{step.screenshot}</p>
                        <div className="mt-4 px-4 py-2 bg-gray-100 dark:bg-gray-700 rounded-lg">
                          <span className="text-xs text-gray-400 dark:text-gray-500">Screenshot Placeholder</span>
                        </div>
                      </div>
                    </motion.div>
                  </div>
                </motion.div>
              )
            })}
          </div>
        </div>
      </section>

      {/* User Journeys Tabs */}
      <section className="py-24 bg-white dark:bg-gray-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center mb-16"
          >
            <h2 className="text-4xl font-bold mb-4 dark:text-white">Your Journey, Your Way</h2>
            <p className="text-xl text-gray-600 dark:text-gray-400 max-w-2xl mx-auto">
              TravelSaver adapts to how you travel. Explore features tailored to your style.
            </p>
          </motion.div>

          {/* Tabs */}
          <div className="flex flex-wrap justify-center gap-3 mb-12">
            {journeys.map((journey) => {
              const Icon = journey.icon
              const isActive = activeJourney === journey.key
              return (
                <button
                  key={journey.key}
                  onClick={() => setActiveJourney(journey.key)}
                  className={`flex items-center gap-2 px-6 py-3 rounded-xl font-semibold transition-all ${
                    isActive
                      ? 'bg-teal-600 text-white shadow-lg shadow-teal-200 dark:shadow-teal-900'
                      : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  {journey.label}
                </button>
              )
            })}
          </div>

          {/* Journey Content */}
          <motion.div
            key={activeJourney}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="grid md:grid-cols-2 gap-12 items-center"
          >
            <div>
              <div className="flex items-center gap-3 mb-4">
                {(() => {
                  const Icon = currentJourney.icon
                  return <Icon className="w-8 h-8 text-teal-600" />
                })()}
                <h3 className="text-2xl font-bold dark:text-white">{currentJourney.label} Journey</h3>
              </div>
              <p className="text-lg text-gray-600 dark:text-gray-400 mb-8 leading-relaxed">
                {currentJourney.description}
              </p>
              <ul className="space-y-4 mb-8">
                {currentJourney.highlights.map((highlight, idx) => (
                  <li key={idx} className="flex items-start gap-3">
                    <CheckCircle className="w-5 h-5 text-emerald-500 flex-shrink-0 mt-0.5" />
                    <span className="text-gray-700 dark:text-gray-300">{highlight}</span>
                  </li>
                ))}
              </ul>
              <div className="inline-flex items-center gap-2 px-4 py-2 bg-teal-50 dark:bg-teal-900/30 rounded-lg">
                <TrendingUp className="w-4 h-4 text-teal-600" />
                <span className="text-sm font-semibold text-teal-700 dark:text-teal-400">{currentJourney.stat}</span>
              </div>
            </div>

            <div className="bg-gradient-to-br from-teal-50 to-emerald-50 dark:from-teal-900/20 dark:to-emerald-900/20 rounded-2xl p-8 h-80 flex flex-col items-center justify-center">
              {(() => {
                const Icon = currentJourney.icon
                return <Icon className="w-20 h-20 text-teal-600 mb-4" />
              })()}
              <p className="text-gray-600 dark:text-gray-400 font-semibold text-center">{currentJourney.label} Dashboard Preview</p>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Comparison Table */}
      <section className="py-24 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center mb-16"
        >
          <h2 className="text-4xl font-bold mb-4 dark:text-white">Why TravelSaver?</h2>
          <p className="text-xl text-gray-600 dark:text-gray-400">
            See how we compare to traditional booking platforms
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl overflow-hidden"
        >
          <div className="grid grid-cols-3 bg-gray-50 dark:bg-gray-700 p-4 font-bold text-center">
            <div className="text-left text-gray-700 dark:text-gray-300">Feature</div>
            <div className="text-teal-600">TravelSaver</div>
            <div className="text-gray-500 dark:text-gray-400">Traditional</div>
          </div>
          {comparisonRows.map((row, idx) => (
            <motion.div
              key={idx}
              initial={{ opacity: 0, x: -10 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.3, delay: idx * 0.05 }}
              className={`grid grid-cols-3 p-4 items-center ${idx % 2 === 0 ? '' : 'bg-gray-50 dark:bg-gray-800/50'}`}
            >
              <div className="text-gray-700 dark:text-gray-300 font-medium">{row.feature}</div>
              <div className="text-center">
                {row.travelSaver ? (
                  <CheckCircle className="w-6 h-6 text-emerald-500 mx-auto" />
                ) : (
                  <span className="text-gray-300 dark:text-gray-600 text-xl">-</span>
                )}
              </div>
              <div className="text-center">
                {row.traditional ? (
                  <CheckCircle className="w-6 h-6 text-gray-400 mx-auto" />
                ) : (
                  <span className="text-gray-300 dark:text-gray-600 text-xl">-</span>
                )}
              </div>
            </motion.div>
          ))}
        </motion.div>
      </section>

      {/* Stats */}
      <section className="py-20 bg-white dark:bg-gray-800">
        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-2 md:grid-cols-4 gap-8 text-center"
        >
          {[
            { end: 50000, suffix: '+', label: 'Happy Travelers', icon: Users },
            { end: 25, prefix: '$', suffix: 'M+', label: 'Saved Together', icon: DollarSign },
            { end: 150, suffix: '+', label: 'Destinations', icon: MapPin },
            { end: 30, suffix: '+', label: 'Countries', icon: Globe },
          ].map((stat, idx) => {
            const Icon = stat.icon
            return (
              <motion.div key={idx} variants={itemVariants} className="flex flex-col items-center">
                <Icon className="w-8 h-8 text-teal-600 mb-3" />
                <AnimatedCounter end={stat.end} suffix={stat.suffix} prefix={stat.prefix || ''} />
                <p className="text-gray-600 dark:text-gray-400 mt-2 font-medium">{stat.label}</p>
              </motion.div>
            )
          })}
        </motion.div>
      </section>

      {/* Features Grid */}
      <section className="py-24 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center mb-16"
        >
          <h2 className="text-4xl font-bold mb-4 dark:text-white">Powerful Features</h2>
          <p className="text-xl text-gray-600 dark:text-gray-400">Everything you need for your perfect trip</p>
        </motion.div>

        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          className="grid md:grid-cols-3 gap-8"
        >
          {[
            { icon: Smartphone, title: 'AI Trip Planner', description: 'Get personalized itineraries based on your interests and budget' },
            { icon: Shield, title: 'Smart Wallet', description: 'Manage your funds with our integrated fintech wallet' },
            { icon: TrendingUp, title: 'Savings Tracking', description: 'Visualize your progress with detailed analytics and charts' },
            { icon: MapPin, title: 'Travel Guides', description: 'Connect with local experts for authentic experiences' },
            { icon: Zap, title: 'Instant Booking', description: 'Book flights, hotels, and activities all in one place' },
            { icon: Star, title: 'Loyalty Rewards', description: 'Earn points on every booking and get exclusive benefits' },
            { icon: Clock, title: 'Price Alerts', description: 'Get notified when prices drop for your saved destinations' },
            { icon: Users, title: 'Group Savings', description: 'Save together with friends and family for shared trips' },
            { icon: Globe, title: 'Multi-Currency', description: 'Pay and save in multiple currencies with great exchange rates' },
          ].map((feature, index) => {
            const Icon = feature.icon
            return (
              <motion.div
                key={index}
                variants={itemVariants}
                className="bg-white dark:bg-gray-800 rounded-2xl p-8 shadow-sm hover:shadow-lg transition-all border border-gray-100 dark:border-gray-700 group"
              >
                <div className="inline-flex p-3 rounded-xl bg-teal-50 dark:bg-teal-900/30 mb-4 group-hover:bg-teal-100 dark:group-hover:bg-teal-900/50 transition-colors">
                  <Icon className="w-6 h-6 text-teal-600" />
                </div>
                <h3 className="text-xl font-bold mb-2 dark:text-white">{feature.title}</h3>
                <p className="text-gray-600 dark:text-gray-400">{feature.description}</p>
              </motion.div>
            )
          })}
        </motion.div>
      </section>

      {/* FAQ Section */}
      <section className="py-24 bg-white dark:bg-gray-800">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center mb-16"
          >
            <h2 className="text-4xl font-bold mb-4 dark:text-white">Frequently Asked Questions</h2>
            <p className="text-xl text-gray-600 dark:text-gray-400">
              Got questions? We have answers.
            </p>
          </motion.div>

          <div className="space-y-4">
            {faqs.map((faq, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: index * 0.05 }}
                className="bg-gray-50 dark:bg-gray-700 rounded-xl overflow-hidden"
              >
                <button
                  onClick={() => setOpenFaq(openFaq === index ? null : index)}
                  className="w-full flex items-center justify-between p-6 text-left"
                >
                  <span className="font-bold text-lg dark:text-white pr-4">{faq.question}</span>
                  {openFaq === index ? (
                    <ChevronUp className="w-5 h-5 text-teal-600 flex-shrink-0" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-gray-400 flex-shrink-0" />
                  )}
                </button>
                {openFaq === index && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    transition={{ duration: 0.3 }}
                    className="px-6 pb-6"
                  >
                    <p className="text-gray-600 dark:text-gray-400 leading-relaxed">{faq.answer}</p>
                  </motion.div>
                )}
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24 bg-gradient-to-br from-teal-700 via-teal-600 to-emerald-600 relative overflow-hidden">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-10 right-10 w-64 h-64 bg-white dark:bg-gray-800 rounded-full blur-3xl" />
          <div className="absolute bottom-10 left-20 w-80 h-80 bg-emerald-300 rounded-full blur-3xl" />
        </div>
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center relative z-10">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <h2 className="text-4xl md:text-5xl font-bold text-white mb-6">Ready to Start Saving?</h2>
            <p className="text-xl text-teal-100 mb-10 max-w-xl mx-auto">
              Join thousands of travelers already saving smarter and traveling better with TravelSaver.
            </p>
            <div className="flex flex-wrap justify-center gap-4">
              <Link
                to="/signup"
                className="px-10 py-4 bg-white dark:bg-gray-800 text-teal-700 font-bold rounded-xl hover:bg-gray-100 dark:hover:bg-gray-700 transition-all shadow-lg hover:shadow-xl text-lg"
              >
                Start Saving Today
              </Link>
              <Link
                to="/destinations"
                className="px-10 py-4 border-2 border-white/40 text-white font-bold rounded-xl hover:bg-white/10 transition-all text-lg"
              >
                Explore Destinations
              </Link>
            </div>
          </motion.div>
        </div>
      </section>
    </div>
  )
}

export function HowItWorksPage() {
  return <CMSPageRenderer slug="how-it-works" fallback={<HowItWorksContent />} />
}
