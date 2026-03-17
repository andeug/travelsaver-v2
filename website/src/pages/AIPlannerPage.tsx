import React, { useState } from 'react'
import { motion } from 'framer-motion'
import { Send, Sparkles } from 'lucide-react'
import { useMutation } from '@tanstack/react-query'
import { aiApi } from '../services/api'

interface Message {
  id: number
  type: 'user' | 'bot'
  text: string
}

export function AIPlannerPage() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 1,
      type: 'bot',
      text: 'Hello! I\'m your AI Travel Planner. I\'ll help you create the perfect trip! What destination are you dreaming of?',
    }
  ])
  const [input, setInput] = useState('')
  const [tripData, setTripData] = useState({
    destination: '',
    budget: 3000,
    startDate: '',
    endDate: '',
    travelers: 2,
    interests: ['Culture', 'Food', 'Adventure'],
  })

  const planTripMutation = useMutation({
    mutationFn: (data: any) => aiApi.planTrip(data),
    onSuccess: (response) => {
      const result = response.data
      const parts: string[] = []

      if (result.itinerary) {
        if (typeof result.itinerary === 'string') {
          parts.push(result.itinerary)
        } else if (Array.isArray(result.itinerary)) {
          parts.push('Here is your suggested itinerary:\n')
          result.itinerary.forEach((day: any, index: number) => {
            if (typeof day === 'string') {
              parts.push(`Day ${index + 1}: ${day}`)
            } else if (day.title || day.description) {
              parts.push(`Day ${index + 1}: ${day.title || ''} - ${day.description || ''}`)
            }
          })
        }
      }

      if (result.recommendations) {
        if (typeof result.recommendations === 'string') {
          parts.push(`\nRecommendations: ${result.recommendations}`)
        } else if (Array.isArray(result.recommendations)) {
          parts.push('\nRecommendations:')
          result.recommendations.forEach((rec: any) => {
            if (typeof rec === 'string') {
              parts.push(`- ${rec}`)
            } else if (rec.name || rec.title) {
              parts.push(`- ${rec.name || rec.title}: ${rec.description || ''}`)
            }
          })
        }
      }

      if (result.budget_breakdown) {
        if (typeof result.budget_breakdown === 'string') {
          parts.push(`\nBudget Breakdown: ${result.budget_breakdown}`)
        } else if (typeof result.budget_breakdown === 'object') {
          parts.push('\nBudget Breakdown:')
          Object.entries(result.budget_breakdown).forEach(([key, value]) => {
            parts.push(`- ${key}: ${value}`)
          })
        }
      }

      if (result.message) {
        parts.push(result.message)
      }

      const botText = parts.length > 0
        ? parts.join('\n')
        : 'I\'ve analyzed your trip details. Check out our destinations page for more options!'

      setMessages(prev => [...prev, { id: Date.now() + 1, type: 'bot', text: botText }])
    },
    onError: (error: any) => {
      const errorMsg = error.response?.data?.detail || error.message || ''
      const fallbackText = errorMsg
        ? `Sorry, something went wrong: ${errorMsg}\n\nI'm still learning! Try exploring our destinations page for inspiration.`
        : "I'm still learning! Try exploring our destinations page for inspiration."
      setMessages(prev => [...prev, { id: Date.now() + 1, type: 'bot', text: fallbackText }])
    },
  })

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim()) return

    const userMessage: Message = { id: Date.now(), type: 'user', text: input }
    setMessages(prev => [...prev, userMessage])
    const currentInput = input
    setInput('')

    planTripMutation.mutate({
      destination: tripData.destination || currentInput,
      budget: tripData.budget,
      travelers: tripData.travelers,
      preferences: tripData.interests,
    })
  }

  const suggestedPrompts = [
    'Plan a 7-day trip to Japan for 2 people with $3000 budget',
    'I love beaches and adventure. What should I visit?',
    'Best budget-friendly destinations in Europe',
    'Help me plan a honeymoon trip',
  ]

  return (
    <div className="min-h-screen bg-gradient-brand-light">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 h-screen flex flex-col">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="py-8 border-b border-gray-200 dark:border-gray-700"
        >
          <div className="flex items-center gap-3 mb-2">
            <Sparkles className="w-8 h-8 text-teal-600" />
            <h1 className="text-3xl font-bold">AI Trip Planner</h1>
          </div>
          <p className="text-gray-600 dark:text-gray-300">Your intelligent travel companion powered by AI</p>
        </motion.div>

        {/* Chat Area */}
        <div className="flex-1 overflow-y-auto py-8 space-y-6">
          {messages.length === 1 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
              className="grid md:grid-cols-2 gap-4"
            >
              <div>
                <h3 className="font-semibold mb-3">Try asking me about:</h3>
                <div className="space-y-2">
                  {suggestedPrompts.map((prompt, index) => (
                    <button
                      key={index}
                      onClick={() => {
                        setInput(prompt)
                      }}
                      className="w-full text-left p-4 card hover:shadow-lg transition-shadow cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700"
                    >
                      <p className="text-sm text-gray-700 dark:text-gray-200">{prompt}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="font-semibold mb-3">Quick Setup:</h3>
                <div className="space-y-3">
                  <div className="card p-4">
                    <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-2">Destination</label>
                    <input
                      type="text"
                      placeholder="Where to?"
                      value={tripData.destination}
                      onChange={(e) => setTripData({ ...tripData, destination: e.target.value })}
                      className="input-field text-sm"
                    />
                  </div>
                  <div className="card p-4">
                    <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-2">Budget: ${tripData.budget}</label>
                    <input
                      type="range"
                      min="500"
                      max="10000"
                      step="100"
                      value={tripData.budget}
                      onChange={(e) => setTripData({ ...tripData, budget: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                  <div className="card p-4">
                    <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-2">Number of Travelers</label>
                    <div className="flex gap-2">
                      {[1, 2, 3, 4].map((num) => (
                        <button
                          key={num}
                          onClick={() => setTripData({ ...tripData, travelers: num })}
                          className={`w-10 h-10 rounded-lg font-semibold text-sm transition-colors ${
                            tripData.travelers === num
                              ? 'bg-teal-600 text-white'
                              : 'bg-white dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700'
                          }`}
                        >
                          {num}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {messages.map((message, index) => (
            <motion.div
              key={message.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: index * 0.05 }}
              className={`flex ${message.type === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-2xl px-6 py-4 rounded-2xl ${
                  message.type === 'user'
                    ? 'bg-teal-600 text-white rounded-br-none'
                    : 'card bg-white dark:bg-gray-800 rounded-bl-none'
                }`}
              >
                <p className="text-sm whitespace-pre-line">{message.text}</p>
              </div>
            </motion.div>
          ))}

          {planTripMutation.isPending && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.3 }}
              className="flex justify-start"
            >
              <div className="card px-6 py-4 rounded-bl-none">
                <div className="flex gap-2">
                  <div className="w-2 h-2 rounded-full bg-gray-400 animate-bounce" />
                  <div className="w-2 h-2 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: '0.1s' }} />
                  <div className="w-2 h-2 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: '0.2s' }} />
                </div>
              </div>
            </motion.div>
          )}
        </div>

        {/* Input Area */}
        <motion.form
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          onSubmit={handleSendMessage}
          className="py-8 border-t border-gray-200 dark:border-gray-700"
        >
          <div className="flex gap-3">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Tell me about your dream trip..."
              className="input-field"
            />
            <button
              type="submit"
              disabled={planTripMutation.isPending}
              className="btn-primary flex items-center gap-2 whitespace-nowrap disabled:opacity-50"
            >
              <Send className="w-5 h-5" />
              Send
            </button>
          </div>
        </motion.form>
      </div>
    </div>
  )
}
