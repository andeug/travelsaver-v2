import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Mail, Lock, User, ChevronRight, Check } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'

export function SignUpPage() {
  const [step, setStep] = useState(1)
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    email: '',
    password: '',
    confirmPassword: '',
    preferences: [] as string[],
    budget: 'medium',
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const { signup } = useAuth()
  const navigate = useNavigate()

  const preferences = [
    { id: 'beach', label: 'Beach', emoji: '🏖️' },
    { id: 'mountain', label: 'Mountain', emoji: '⛰️' },
    { id: 'city', label: 'City', emoji: '🏙️' },
    { id: 'adventure', label: 'Adventure', emoji: '🎒' },
    { id: 'cultural', label: 'Cultural', emoji: '🏛️' },
    { id: 'food', label: 'Food', emoji: '🍽️' },
  ]

  const budgetOptions = [
    { value: 'low', label: 'Budget ($1000-2000)', description: 'Affordable adventures' },
    { value: 'medium', label: 'Mid-range ($2000-5000)', description: 'Comfortable experiences' },
    { value: 'high', label: 'Luxury ($5000+)', description: 'Premium getaways' },
  ]

  const togglePreference = (id: string) => {
    setFormData(prev => ({
      ...prev,
      preferences: prev.preferences.includes(id)
        ? prev.preferences.filter(p => p !== id)
        : [...prev.preferences, id]
    }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (step < 3) {
      if (step === 1) {
        if (!formData.first_name.trim()) {
          setError('First name is required')
          return
        }
        if (!formData.email.trim()) {
          setError('Email is required')
          return
        }
        if (formData.password !== formData.confirmPassword) {
          setError('Passwords do not match')
          return
        }
      }
      setStep(step + 1)
      return
    }

    setLoading(true)
    try {
      const firstName = formData.first_name.trim()
      const lastName = formData.last_name.trim() || firstName
      await signup(formData.email, formData.password, firstName, lastName)
      navigate('/')
    } catch (err: any) {
      setError(err.message || 'Signup failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handlePrev = () => {
    if (step > 1) setStep(step - 1)
  }

  return (
    <div className="min-h-screen bg-gradient-brand-light py-12">
      <div className="max-w-md mx-auto px-4">
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="text-center mb-8"
        >
          <h1 className="text-4xl font-bold mb-2">Join TravelSaver</h1>
          <p className="text-gray-600">Start your savings journey today</p>
        </motion.div>

        {/* Progress Indicator */}
        <div className="flex justify-between mb-8">
          {[1, 2, 3].map((s) => (
            <div key={s} className="flex flex-col items-center flex-1">
              <motion.div
                animate={{
                  backgroundColor: s <= step ? '#0F766E' : '#E5E7EB',
                  color: s <= step ? '#ffffff' : '#6B7280',
                }}
                transition={{ duration: 0.3 }}
                className="w-10 h-10 rounded-full flex items-center justify-center font-bold mb-2"
              >
                {s < step ? <Check className="w-6 h-6" /> : s}
              </motion.div>
              <span className="text-xs font-semibold text-center">
                {s === 1 && 'Personal'}
                {s === 2 && 'Preferences'}
                {s === 3 && 'Verify'}
              </span>
            </div>
          ))}
        </div>

        {/* Form */}
        <motion.form
          onSubmit={handleSubmit}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3 }}
          className="card p-8"
        >
          {/* Step 1: Personal Info */}
          {step === 1 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
              className="space-y-6"
            >
              <h2 className="text-2xl font-bold mb-6">Create Your Account</h2>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold mb-2">First Name</label>
                  <div className="relative">
                    <User className="absolute left-4 top-3.5 w-5 h-5 text-gray-400" />
                    <input
                      type="text"
                      value={formData.first_name}
                      onChange={(e) => setFormData({ ...formData, first_name: e.target.value })}
                      placeholder="John"
                      className="input-field pl-12"
                      required
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-semibold mb-2">Last Name</label>
                  <div className="relative">
                    <User className="absolute left-4 top-3.5 w-5 h-5 text-gray-400" />
                    <input
                      type="text"
                      value={formData.last_name}
                      onChange={(e) => setFormData({ ...formData, last_name: e.target.value })}
                      placeholder="Doe"
                      className="input-field pl-12"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold mb-2">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-4 top-3.5 w-5 h-5 text-gray-400" />
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="name@example.com"
                    className="input-field pl-12"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold mb-2">Password</label>
                <div className="relative">
                  <Lock className="absolute left-4 top-3.5 w-5 h-5 text-gray-400" />
                  <input
                    type="password"
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    placeholder="••••••••"
                    className="input-field pl-12"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold mb-2">Confirm Password</label>
                <div className="relative">
                  <Lock className="absolute left-4 top-3.5 w-5 h-5 text-gray-400" />
                  <input
                    type="password"
                    value={formData.confirmPassword}
                    onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                    placeholder="••••••••"
                    className="input-field pl-12"
                    required
                  />
                </div>
              </div>

              <label className="flex items-start gap-3 cursor-pointer">
                <input type="checkbox" className="w-5 h-5 mt-1" required />
                <span className="text-sm text-gray-700">
                  I agree to the Terms of Service and Privacy Policy
                </span>
              </label>
            </motion.div>
          )}

          {/* Step 2: Preferences */}
          {step === 2 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
              className="space-y-6"
            >
              <h2 className="text-2xl font-bold">Travel Preferences</h2>
              <p className="text-gray-600 text-sm">Help us personalize your experience</p>

              <div>
                <label className="block text-sm font-semibold mb-4">What interests you?</label>
                <div className="grid grid-cols-2 gap-3">
                  {preferences.map((pref) => (
                    <button
                      key={pref.id}
                      type="button"
                      onClick={() => togglePreference(pref.id)}
                      className={`p-4 rounded-lg text-center transition-all ${
                        formData.preferences.includes(pref.id)
                          ? 'bg-teal-600 text-white ring-2 ring-teal-300'
                          : 'bg-gray-100 hover:bg-gray-200'
                      }`}
                    >
                      <div className="text-2xl mb-2">{pref.emoji}</div>
                      <div className="text-sm font-semibold">{pref.label}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold mb-4">What's your budget range?</label>
                <div className="space-y-3">
                  {budgetOptions.map((option) => (
                    <label
                      key={option.value}
                      className={`p-4 rounded-lg border-2 cursor-pointer transition-all ${
                        formData.budget === option.value
                          ? 'border-teal-600 bg-teal-50'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="radio"
                          name="budget"
                          value={option.value}
                          checked={formData.budget === option.value}
                          onChange={(e) => setFormData({ ...formData, budget: e.target.value })}
                          className="mt-1"
                        />
                        <div>
                          <div className="font-semibold">{option.label}</div>
                          <div className="text-sm text-gray-600">{option.description}</div>
                        </div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            </motion.div>
          )}

          {/* Step 3: Verify */}
          {step === 3 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
              className="space-y-6 text-center"
            >
              <div className="w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center mx-auto">
                <Check className="w-8 h-8 text-emerald-600" />
              </div>

              <h2 className="text-2xl font-bold">Almost There!</h2>

              <div className="space-y-3 text-left bg-gray-50 p-6 rounded-lg">
                <div className="flex items-center gap-3">
                  <Check className="w-5 h-5 text-emerald-600" />
                  <span>Account created successfully</span>
                </div>
                <div className="flex items-center gap-3">
                  <Check className="w-5 h-5 text-emerald-600" />
                  <span>Preferences saved</span>
                </div>
                <div className="flex items-center gap-3">
                  <Check className="w-5 h-5 text-emerald-600" />
                  <span>Ready to start saving!</span>
                </div>
              </div>

              <p className="text-gray-600 text-sm">
                A verification email will be sent to <strong>{formData.email}</strong>
              </p>
            </motion.div>
          )}

          {/* Error Display */}
          {error && (
            <div className="mt-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
              {error}
            </div>
          )}

          {/* Buttons */}
          <div className="flex gap-3 mt-8 pt-8 border-t">
            <button
              type="button"
              onClick={handlePrev}
              disabled={step === 1}
              className="flex-1 px-4 py-3 rounded-lg font-semibold border-2 border-gray-300 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 btn-primary flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {step < 3 ? (
                <>
                  Next <ChevronRight className="w-5 h-5" />
                </>
              ) : (
                loading ? 'Creating...' : 'Create Account'
              )}
            </button>
          </div>
        </motion.form>

        {/* Login Link */}
        <p className="text-center text-gray-600 mt-6">
          Already have an account?{' '}
          <Link to="/login" className="text-teal-600 hover:text-teal-700 font-semibold">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  )
}
