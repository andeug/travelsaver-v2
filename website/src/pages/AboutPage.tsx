import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Target, Heart, Zap, Users, Globe, Shield, TrendingUp,
  MapPin, DollarSign, Mail, Briefcase, ArrowRight,
} from 'lucide-react'
import { SEOHead } from '../components/shared/SEOHead'

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1 },
  },
}

const itemVariants = {
  hidden: { opacity: 0, y: 30 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6 } },
}

const values = [
  {
    icon: Target,
    title: 'Mission-Driven',
    description: 'Making travel accessible to everyone through smart savings and financial planning. We believe every person deserves to explore the world.',
    color: 'bg-teal-50 dark:bg-teal-900/30',
    iconColor: 'text-teal-600',
  },
  {
    icon: Heart,
    title: 'Customer First',
    description: 'Your satisfaction and success is at the core of everything we do. We listen, we adapt, and we deliver beyond expectations.',
    color: 'bg-rose-50 dark:bg-rose-900/30',
    iconColor: 'text-rose-600',
  },
  {
    icon: Zap,
    title: 'Innovation',
    description: 'Using cutting-edge AI and fintech to revolutionize travel planning. We constantly push the boundaries of what\'s possible.',
    color: 'bg-amber-50 dark:bg-amber-900/30',
    iconColor: 'text-amber-600',
  },
  {
    icon: Shield,
    title: 'Trust & Security',
    description: 'Building a platform where your money and data are always safe. Bank-level security with complete transparency.',
    color: 'bg-blue-50 dark:bg-blue-900/30',
    iconColor: 'text-blue-600',
  },
]

const milestones = [
  { year: '2020', title: 'Founded', description: 'TravelSaver was born from the idea that travel should be accessible to everyone.' },
  { year: '2021', title: 'First 1,000 Users', description: 'Reached our first milestone and launched the savings goal feature.' },
  { year: '2022', title: 'AI Integration', description: 'Introduced AI-powered trip planning and personalized recommendations.' },
  { year: '2023', title: 'Group Savings Launch', description: 'Launched group savings pools, enabling friends and families to save together.' },
  { year: '2024', title: '50K Users', description: 'Crossed 50,000 active users and $25M in total savings facilitated.' },
  { year: '2025', title: 'Global Expansion', description: 'Expanded to 30+ countries with multi-currency wallet support.' },
]

const team = [
  {
    name: 'Sarah Chen',
    role: 'Co-founder & CEO',
    bio: 'Former travel consultant with 15 years of industry experience. Passionate about making travel accessible.',
    image: 'https://api.dicebear.com/7.x/avataaars/svg?seed=sarah',
  },
  {
    name: 'Marcus Johnson',
    role: 'Co-founder & CTO',
    bio: 'Tech visionary with expertise in fintech and AI. Previously led engineering at a Fortune 500 company.',
    image: 'https://api.dicebear.com/7.x/avataaars/svg?seed=marcus',
  },
  {
    name: 'Emma Rodriguez',
    role: 'VP of Operations',
    bio: 'Operations expert managing 200+ staff across 30 countries. Masters in International Business.',
    image: 'https://api.dicebear.com/7.x/avataaars/svg?seed=emma',
  },
  {
    name: 'David Park',
    role: 'Head of Product',
    bio: 'Product leader with a track record of building user-loved travel and fintech products.',
    image: 'https://api.dicebear.com/7.x/avataaars/svg?seed=david',
  },
  {
    name: 'Amira Hassan',
    role: 'VP of Marketing',
    bio: 'Brand strategist who has grown travel startups from zero to millions of users.',
    image: 'https://api.dicebear.com/7.x/avataaars/svg?seed=amira',
  },
  {
    name: 'James Wright',
    role: 'Head of Partnerships',
    bio: 'Relationship builder with deep connections across the global travel and hospitality industry.',
    image: 'https://api.dicebear.com/7.x/avataaars/svg?seed=james',
  },
]

const partners = [
  'Booking.com', 'Airbnb', 'Skyscanner', 'TripAdvisor',
  'Visa', 'Mastercard', 'Stripe', 'World Travel Awards',
]

import { CMSPageRenderer } from '../components/cms/CMSPageRenderer'

function AboutContent() {
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <SEOHead
        title="About Us"
        description="Learn about TravelSaver's mission to make travel accessible through smart savings, group plans, and AI-powered planning."
      />

      {/* Hero with Mission Statement */}
      <section className="relative bg-gradient-to-br from-teal-700 via-teal-600 to-emerald-600 py-28 overflow-hidden">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-20 left-10 w-72 h-72 bg-white rounded-full blur-3xl" />
          <div className="absolute bottom-10 right-20 w-96 h-96 bg-emerald-300 rounded-full blur-3xl" />
        </div>
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center relative z-10">
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <span className="inline-block px-4 py-1.5 bg-white/20 text-white text-sm font-semibold rounded-full mb-6">
              Our Mission
            </span>
            <h1 className="text-4xl md:text-6xl font-bold text-white mb-6">
              Making Travel Accessible for Everyone
            </h1>
            <p className="text-xl text-teal-100 max-w-2xl mx-auto leading-relaxed">
              We believe everyone deserves to explore the world. TravelSaver combines smart savings, AI-powered planning, and community to turn travel dreams into reality.
            </p>
          </motion.div>
        </div>
      </section>

      {/* Company Story */}
      <section className="py-24 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="grid md:grid-cols-2 gap-16 items-center"
        >
          <div>
            <h2 className="text-4xl font-bold mb-6 dark:text-white">Our Story</h2>
            <p className="text-gray-700 dark:text-gray-300 mb-4 leading-relaxed text-lg">
              TravelSaver was born from a simple idea: travel shouldn't require sacrificing your financial health. In 2020, our founders realized that millions of people dream of exploring the world but struggle to afford it.
            </p>
            <p className="text-gray-700 dark:text-gray-300 mb-4 leading-relaxed text-lg">
              We built TravelSaver to combine the best of fintech innovation with travel expertise. Our platform empowers travelers to save intelligently, plan with AI assistance, and book with confidence.
            </p>
            <p className="text-gray-700 dark:text-gray-300 leading-relaxed text-lg">
              Today, we've helped over 50,000 travelers save more than $25 million while planning unforgettable adventures across 150+ destinations worldwide.
            </p>
          </div>
          <div className="relative">
            <div className="bg-gradient-to-br from-teal-50 to-emerald-50 dark:from-teal-900/20 dark:to-emerald-900/20 rounded-2xl h-96 flex items-center justify-center">
              <div className="text-center">
                <Globe className="w-24 h-24 text-teal-600 mx-auto mb-4" />
                <p className="text-gray-600 dark:text-gray-400 font-semibold">Connecting Travelers Worldwide</p>
              </div>
            </div>
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: 0.3 }}
              className="absolute -bottom-6 -left-6 bg-white dark:bg-gray-800 rounded-xl shadow-xl p-4 flex items-center gap-3"
            >
              <div className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center">
                <TrendingUp className="w-6 h-6 text-emerald-600" />
              </div>
              <div>
                <div className="font-bold dark:text-white">$25M+</div>
                <div className="text-sm text-gray-500 dark:text-gray-400">Saved Together</div>
              </div>
            </motion.div>
          </div>
        </motion.div>
      </section>

      {/* Timeline */}
      <section className="py-24 bg-white dark:bg-gray-800">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center mb-16"
          >
            <h2 className="text-4xl font-bold mb-4 dark:text-white">Our Journey</h2>
            <p className="text-xl text-gray-600 dark:text-gray-400">Key milestones that shaped who we are</p>
          </motion.div>

          <div className="relative">
            {/* Center line */}
            <div className="hidden md:block absolute left-1/2 top-0 bottom-0 w-0.5 bg-teal-200 dark:bg-teal-800 -translate-x-1/2" />

            <div className="space-y-12">
              {milestones.map((milestone, index) => {
                const isLeft = index % 2 === 0
                return (
                  <motion.div
                    key={index}
                    initial={{ opacity: 0, x: isLeft ? -30 : 30 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.6, delay: 0.1 }}
                    className={`relative grid md:grid-cols-2 gap-8 items-center ${isLeft ? '' : 'md:text-right'}`}
                  >
                    {/* Dot on the line */}
                    <div className="hidden md:flex absolute left-1/2 -translate-x-1/2 z-10">
                      <div className="w-10 h-10 rounded-full bg-teal-600 shadow-lg flex items-center justify-center">
                        <span className="text-white text-xs font-bold">{milestone.year.slice(2)}</span>
                      </div>
                    </div>

                    <div className={isLeft ? 'md:pr-16' : 'md:order-2 md:pl-16 md:text-left'}>
                      <div className="bg-gray-50 dark:bg-gray-700 rounded-xl p-6">
                        <div className="text-teal-600 font-bold text-lg mb-1">{milestone.year}</div>
                        <h3 className="text-xl font-bold mb-2 dark:text-white">{milestone.title}</h3>
                        <p className="text-gray-600 dark:text-gray-400">{milestone.description}</p>
                      </div>
                    </div>

                    <div className={isLeft ? 'hidden md:block' : 'hidden md:block md:order-1'} />
                  </motion.div>
                )
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Values */}
      <section className="py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center mb-16"
          >
            <h2 className="text-4xl font-bold mb-4 dark:text-white">Our Values</h2>
            <p className="text-xl text-gray-600 dark:text-gray-400">The principles that guide everything we do</p>
          </motion.div>

          <motion.div
            variants={containerVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            className="grid md:grid-cols-2 lg:grid-cols-4 gap-8"
          >
            {values.map((value, index) => {
              const Icon = value.icon
              return (
                <motion.div
                  key={index}
                  variants={itemVariants}
                  className="bg-white dark:bg-gray-800 rounded-2xl p-8 shadow-sm hover:shadow-lg transition-all border border-gray-100 dark:border-gray-700 text-center group"
                >
                  <div className={`inline-flex p-4 rounded-2xl ${value.color} mb-6 group-hover:scale-110 transition-transform`}>
                    <Icon className={`w-8 h-8 ${value.iconColor}`} />
                  </div>
                  <h3 className="text-xl font-bold mb-3 dark:text-white">{value.title}</h3>
                  <p className="text-gray-600 dark:text-gray-400 leading-relaxed">{value.description}</p>
                </motion.div>
              )
            })}
          </motion.div>
        </div>
      </section>

      {/* Stats Section */}
      <section className="py-24 bg-gradient-to-br from-teal-700 via-teal-600 to-emerald-600 relative overflow-hidden">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-10 left-20 w-64 h-64 bg-white rounded-full blur-3xl" />
          <div className="absolute bottom-10 right-10 w-80 h-80 bg-emerald-300 rounded-full blur-3xl" />
        </div>
        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-2 md:grid-cols-4 gap-12 text-center relative z-10"
        >
          {[
            { end: 50000, suffix: '+', label: 'Active Users', icon: Users },
            { end: 150, suffix: '+', label: 'Destinations', icon: MapPin },
            { end: 25, prefix: '$', suffix: 'M+', label: 'Savings Facilitated', icon: DollarSign },
            { end: 30, suffix: '+', label: 'Countries', icon: Globe },
          ].map((stat, idx) => {
            const Icon = stat.icon
            return (
              <motion.div key={idx} variants={itemVariants} className="flex flex-col items-center">
                <Icon className="w-8 h-8 text-teal-200 mb-3" />
                <div className="text-4xl md:text-5xl font-bold text-white">
                  {stat.prefix || ''}{stat.end.toLocaleString()}{stat.suffix}
                </div>
                <p className="text-teal-200 mt-2 font-medium">{stat.label}</p>
              </motion.div>
            )
          })}
        </motion.div>
      </section>

      {/* Team */}
      <section className="py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center mb-16"
          >
            <h2 className="text-4xl font-bold mb-4 dark:text-white">Leadership Team</h2>
            <p className="text-xl text-gray-600 dark:text-gray-400">The people behind TravelSaver's mission</p>
          </motion.div>

          <motion.div
            variants={containerVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            className="grid md:grid-cols-2 lg:grid-cols-3 gap-8"
          >
            {team.map((member, index) => (
              <motion.div
                key={index}
                variants={itemVariants}
                className="bg-white dark:bg-gray-800 rounded-2xl overflow-hidden shadow-sm hover:shadow-lg transition-all border border-gray-100 dark:border-gray-700 group"
              >
                <div className="h-32 bg-gradient-to-br from-teal-500 to-emerald-500 relative">
                  <div className="absolute inset-0 opacity-20">
                    <div className="absolute top-4 right-4 w-16 h-16 bg-white rounded-full blur-xl" />
                  </div>
                </div>
                <div className="p-6 text-center -mt-12">
                  <img
                    src={member.image}
                    alt={member.name}
                    className="w-20 h-20 rounded-full mx-auto mb-4 border-4 border-white dark:border-gray-800 bg-white shadow-md group-hover:scale-105 transition-transform"
                  />
                  <h3 className="text-xl font-bold mb-1 dark:text-white">{member.name}</h3>
                  <p className="text-teal-600 font-semibold text-sm mb-3">{member.role}</p>
                  <p className="text-gray-600 dark:text-gray-400 text-sm leading-relaxed">{member.bio}</p>
                </div>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* Partners / Press */}
      <section className="py-20 bg-white dark:bg-gray-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center mb-12"
          >
            <h2 className="text-3xl font-bold mb-4 dark:text-white">Trusted Partners</h2>
            <p className="text-gray-600 dark:text-gray-400">Working with industry leaders to deliver the best experience</p>
          </motion.div>

          <motion.div
            variants={containerVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            className="grid grid-cols-2 md:grid-cols-4 gap-6"
          >
            {partners.map((partner, index) => (
              <motion.div
                key={index}
                variants={itemVariants}
                className="bg-gray-50 dark:bg-gray-700 rounded-xl p-6 flex items-center justify-center h-24 hover:bg-gray-100 dark:hover:bg-gray-600 transition-colors"
              >
                <span className="text-lg font-bold text-gray-400 dark:text-gray-500">{partner}</span>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="grid md:grid-cols-2 gap-8"
          >
            {/* Join Our Team */}
            <div className="bg-gradient-to-br from-teal-600 to-emerald-600 rounded-2xl p-10 text-white relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full blur-2xl" />
              <div className="relative z-10">
                <Briefcase className="w-10 h-10 mb-4 text-teal-200" />
                <h3 className="text-2xl font-bold mb-3">Join Our Team</h3>
                <p className="text-teal-100 mb-6 leading-relaxed">
                  We're always looking for talented people who share our passion for making travel accessible.
                </p>
                <Link
                  to="/contact"
                  className="inline-flex items-center gap-2 px-6 py-3 bg-white text-teal-700 font-bold rounded-xl hover:bg-gray-100 transition-all"
                >
                  View Openings <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            {/* Contact Us */}
            <div className="bg-white dark:bg-gray-800 rounded-2xl p-10 border border-gray-200 dark:border-gray-700 shadow-sm">
              <Mail className="w-10 h-10 mb-4 text-teal-600" />
              <h3 className="text-2xl font-bold mb-3 dark:text-white">Get In Touch</h3>
              <p className="text-gray-600 dark:text-gray-400 mb-6 leading-relaxed">
                Have questions, partnership inquiries, or press requests? We'd love to hear from you.
              </p>
              <Link
                to="/contact"
                className="inline-flex items-center gap-2 px-6 py-3 bg-teal-600 text-white font-bold rounded-xl hover:bg-teal-700 transition-all"
              >
                Contact Us <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </motion.div>
        </div>
      </section>
    </div>
  )
}

export function AboutPage() {
  return <CMSPageRenderer slug="about" fallback={<AboutContent />} />
}
