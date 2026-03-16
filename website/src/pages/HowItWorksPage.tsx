import React from 'react'
import { motion } from 'framer-motion'
import { CheckCircle, Users, TrendingUp, Zap } from 'lucide-react'

export function HowItWorksPage() {
  const steps = [
    {
      number: 1,
      title: 'Create Your Account',
      description: 'Sign up in minutes with your email and basic information',
      details: [
        'Fast and secure registration',
        'Verify your email address',
        'Set your travel preferences',
      ],
      icon: Users,
    },
    {
      number: 2,
      title: 'Set Your Savings Goals',
      description: 'Choose your dream destinations and create savings goals',
      details: [
        'Browse 150+ destinations',
        'Set target amounts and deadlines',
        'Get AI-powered recommendations',
      ],
      icon: TrendingUp,
    },
    {
      number: 3,
      title: 'Save Smart',
      description: 'Start saving with automatic contributions and earn rewards',
      details: [
        'Automatic monthly savings',
        'Earn rewards on deposits',
        'Track progress in real-time',
      ],
      icon: Zap,
    },
    {
      number: 4,
      title: 'Book & Travel',
      description: 'Use your savings to book flights, hotels, and activities',
      details: [
        'One-click booking platform',
        'Connect with local guides',
        'Get travel insurance',
      ],
      icon: CheckCircle,
    },
  ]

  const features = [
    {
      title: 'AI Trip Planner',
      description: 'Get personalized itineraries based on your interests and budget',
      icon: '🤖',
    },
    {
      title: 'Smart Wallet',
      description: 'Manage your funds with our integrated fintech wallet',
      icon: '💳',
    },
    {
      title: 'Savings Tracking',
      description: 'Visualize your progress with detailed analytics and charts',
      icon: '📊',
    },
    {
      title: 'Travel Guides',
      description: 'Connect with local experts for authentic experiences',
      icon: '🎯',
    },
    {
      title: 'Instant Booking',
      description: 'Book flights, hotels, and activities all in one place',
      icon: '✈️',
    },
    {
      title: 'Loyalty Rewards',
      description: 'Earn points on every booking and get exclusive benefits',
      icon: '⭐',
    },
  ]

  const faqs = [
    {
      question: 'How do I get started?',
      answer: 'Simply sign up with your email, create a savings goal, and start saving. It takes less than 5 minutes!',
    },
    {
      question: 'Can I set multiple savings goals?',
      answer: 'Yes! You can create unlimited savings goals for different destinations and trips.',
    },
    {
      question: 'What payment methods do you accept?',
      answer: 'We accept all major credit cards, bank transfers, and digital wallets.',
    },
    {
      question: 'Is my money safe?',
      answer: 'Absolutely. Your funds are held in secure, FDIC-insured accounts and protected by bank-level encryption.',
    },
    {
      question: 'Can I withdraw my savings anytime?',
      answer: 'Yes, you can withdraw your savings anytime without penalties.',
    },
    {
      question: 'Do you offer travel insurance?',
      answer: 'Yes! We partner with leading insurance providers to offer comprehensive travel coverage.',
    },
  ]

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Hero */}
      <section className="bg-gradient-brand-light py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <h1 className="text-4xl font-bold mb-4">How It Works</h1>
            <p className="text-xl text-gray-600 max-w-2xl mx-auto">
              Transform your travel dreams into reality with our simple 4-step process
            </p>
          </motion.div>
        </div>
      </section>

      {/* Steps */}
      <section className="py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="space-y-12">
          {steps.map((step, index) => {
            const Icon = step.icon
            return (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6 }}
                className="grid md:grid-cols-2 gap-12 items-center"
              >
                <div className={index % 2 === 1 ? 'md:order-2' : ''}>
                  <div className="flex items-center gap-4 mb-6">
                    <div className="w-16 h-16 rounded-full bg-gradient-brand flex items-center justify-center">
                      <Icon className="w-8 h-8 text-white" />
                    </div>
                    <div>
                      <div className="text-teal-600 font-bold text-lg">Step {step.number}</div>
                      <h2 className="text-3xl font-bold">{step.title}</h2>
                    </div>
                  </div>

                  <p className="text-lg text-gray-600 mb-6">{step.description}</p>

                  <ul className="space-y-3">
                    {step.details.map((detail, idx) => (
                      <li key={idx} className="flex items-center gap-3">
                        <CheckCircle className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                        <span className="text-gray-700">{detail}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className={index % 2 === 1 ? 'md:order-1' : ''}>
                  <div className="bg-gradient-brand-light rounded-2xl h-96 flex items-center justify-center">
                    <div className="text-center">
                      <div className="text-6xl mb-4">
                        {index === 0 && '📝'}
                        {index === 1 && '🎯'}
                        {index === 2 && '💰'}
                        {index === 3 && '✈️'}
                      </div>
                      <p className="text-gray-600 font-semibold">{step.title}</p>
                    </div>
                  </div>
                </div>
              </motion.div>
            )
          })}
        </div>
      </section>

      {/* Features */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            transition={{ duration: 0.6 }}
            className="text-center mb-16"
          >
            <h2 className="text-4xl font-bold mb-4">Powerful Features</h2>
            <p className="text-xl text-gray-600">Everything you need for your perfect trip</p>
          </motion.div>

          <div className="grid md:grid-cols-3 gap-8">
            {features.map((feature, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: index * 0.1 }}
                className="card p-8 text-center"
              >
                <div className="text-5xl mb-4">{feature.icon}</div>
                <h3 className="text-xl font-bold mb-2">{feature.title}</h3>
                <p className="text-gray-600">{feature.description}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQs */}
      <section className="py-20 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          transition={{ duration: 0.6 }}
          className="text-center mb-16"
        >
          <h2 className="text-4xl font-bold mb-4">Frequently Asked Questions</h2>
        </motion.div>

        <div className="space-y-4">
          {faqs.map((faq, index) => (
            <motion.details
              key={index}
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: index * 0.05 }}
              className="card group"
            >
              <summary className="p-6 font-bold text-lg cursor-pointer flex justify-between items-center">
                <span>{faq.question}</span>
                <span className="text-teal-600 group-open:rotate-180 transition-transform">▼</span>
              </summary>
              <div className="px-6 pb-6 text-gray-600">{faq.answer}</div>
            </motion.details>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 bg-gradient-brand">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            whileInView={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6 }}
          >
            <h2 className="text-4xl font-bold text-white mb-4">Ready to Start?</h2>
            <p className="text-xl text-teal-50 mb-8">
              Join thousands of travelers already saving for their dream trips
            </p>
            <button className="inline-block px-8 py-4 bg-white text-teal-600 font-bold rounded-lg hover:bg-gray-50 transition-colors">
              Create Your Account
            </button>
          </motion.div>
        </div>
      </section>
    </div>
  )
}
