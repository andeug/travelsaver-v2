import { motion } from 'framer-motion'
import { Users, Target, Heart, Zap } from 'lucide-react'
import { SEOHead } from '../components/shared/SEOHead'

export function AboutPage() {
  const values = [
    {
      icon: Target,
      title: 'Mission-Driven',
      description: 'Making travel accessible to everyone through smart savings and financial planning',
    },
    {
      icon: Heart,
      title: 'Customer First',
      description: 'Your satisfaction and success is at the core of everything we do',
    },
    {
      icon: Zap,
      title: 'Innovation',
      description: 'Using cutting-edge AI and fintech to revolutionize travel planning',
    },
    {
      icon: Users,
      title: 'Community',
      description: 'Building a global community of travelers who inspire each other',
    },
  ]

  const team = [
    {
      name: 'Sarah Chen',
      role: 'Co-founder & CEO',
      bio: 'Former travel consultant with 15 years of industry experience',
      image: 'https://api.dicebear.com/7.x/avataaars/svg?seed=sarah',
    },
    {
      name: 'Marcus Johnson',
      role: 'Co-founder & CTO',
      bio: 'Tech visionary with expertise in fintech and AI',
      image: 'https://api.dicebear.com/7.x/avataaars/svg?seed=marcus',
    },
    {
      name: 'Emma Rodriguez',
      role: 'VP of Operations',
      bio: 'Operations expert managing 200+ staff across 30 countries',
      image: 'https://api.dicebear.com/7.x/avataaars/svg?seed=emma',
    },
  ]

  return (
    <div className="min-h-screen bg-gray-50">
      <SEOHead
        title="About Us"
        description="Learn about TravelSaver's mission to make travel accessible through smart savings, group plans, and AI-powered planning."
      />
      {/* Hero */}
      <section className="bg-gradient-brand-light py-20">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <h1 className="text-5xl font-bold mb-4">About TravelSaver</h1>
            <p className="text-xl text-gray-600">
              Empowering travelers worldwide with intelligent savings and seamless booking solutions
            </p>
          </motion.div>
        </div>
      </section>

      {/* Story */}
      <section className="py-20 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="grid md:grid-cols-2 gap-12 items-center mb-20"
        >
          <div>
            <h2 className="text-4xl font-bold mb-6">Our Story</h2>
            <p className="text-gray-700 mb-4 leading-relaxed">
              TravelSaver was born from a simple idea: travel shouldn't require sacrificing your financial health. In 2020, our founders realized that millions of people dream of exploring the world but struggle to afford it.
            </p>
            <p className="text-gray-700 mb-4 leading-relaxed">
              We built TravelSaver to combine the best of fintech innovation with travel expertise. Today, we've helped over 50,000 travelers save more than $25 million while planning unforgettable adventures.
            </p>
            <p className="text-gray-700 leading-relaxed">
              Our mission is simple: make travel accessible to everyone through intelligent savings, smart recommendations, and seamless booking.
            </p>
          </div>
          <div className="bg-gradient-brand-light rounded-2xl h-96" />
        </motion.div>
      </section>

      {/* Values */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            transition={{ duration: 0.6 }}
            className="text-center mb-16"
          >
            <h2 className="text-4xl font-bold mb-4">Our Values</h2>
          </motion.div>

          <div className="grid md:grid-cols-4 gap-8">
            {values.map((value, index) => {
              const Icon = value.icon
              return (
                <motion.div
                  key={index}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: index * 0.1 }}
                  className="card p-8 text-center"
                >
                  <div className="inline-flex p-4 rounded-full bg-teal-100 mb-4">
                    <Icon className="w-8 h-8 text-teal-600" />
                  </div>
                  <h3 className="text-xl font-bold mb-2">{value.title}</h3>
                  <p className="text-gray-600">{value.description}</p>
                </motion.div>
              )
            })}
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          transition={{ duration: 0.6 }}
          className="grid md:grid-cols-4 gap-8 text-center"
        >
          <div>
            <div className="text-4xl font-bold text-teal-600 mb-2">50K+</div>
            <p className="text-gray-600">Active Users</p>
          </div>
          <div>
            <div className="text-4xl font-bold text-teal-600 mb-2">$25M+</div>
            <p className="text-gray-600">Saved Together</p>
          </div>
          <div>
            <div className="text-4xl font-bold text-teal-600 mb-2">150+</div>
            <p className="text-gray-600">Destinations</p>
          </div>
          <div>
            <div className="text-4xl font-bold text-teal-600 mb-2">30</div>
            <p className="text-gray-600">Countries Operating</p>
          </div>
        </motion.div>
      </section>

      {/* Team */}
      <section className="py-20 bg-gradient-brand-light">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            transition={{ duration: 0.6 }}
            className="text-center mb-16"
          >
            <h2 className="text-4xl font-bold mb-4">Leadership Team</h2>
          </motion.div>

          <div className="grid md:grid-cols-3 gap-8">
            {team.map((member, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: index * 0.1 }}
                className="card overflow-hidden"
              >
                <div className="h-48 bg-gradient-brand" />
                <div className="p-6 text-center">
                  <img
                    src={member.image}
                    alt={member.name}
                    className="w-16 h-16 rounded-full mx-auto -mt-12 mb-4 border-4 border-white"
                  />
                  <h3 className="text-xl font-bold mb-1">{member.name}</h3>
                  <p className="text-teal-600 font-semibold text-sm mb-3">{member.role}</p>
                  <p className="text-gray-600 text-sm">{member.bio}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          whileInView={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.6 }}
        >
          <h2 className="text-4xl font-bold mb-4">Join Our Mission</h2>
          <p className="text-xl text-gray-600 mb-8">
            Be part of a global community making travel dreams a reality
          </p>
          <button className="btn-primary">
            Start Your Journey
          </button>
        </motion.div>
      </section>
    </div>
  )
}
