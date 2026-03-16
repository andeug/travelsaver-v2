import React, { useState } from 'react'
import { motion } from 'framer-motion'
import { Send, MapPin, DollarSign, Calendar, Users, Sparkles } from 'lucide-react'

export function AIPlannerPage() {
  const [messages, setMessages] = useState([
    {
      id: 1,
      type: 'bot',
      text: 'Hello! I\'m your AI Travel Planner. I\'ll help you create the perfect trip! What destination are you dreaming of?',
    }
  ])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [tripData, setTripData] = useState({
    destination: '',
    budget: 3000,
    startDate: '',
    endDate: '',
    travelers: 2,
    interests: ['Culture', 'Food', 'Adventure'],
  })

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim()) return

    const userMessage = { id: Date.now(), type: 'user', text: input }
    setMessages([...messages, userMessage])
    setInput('')
    setIsLoading(true)

    // Simulate AI response
    setTimeout(() => {
      const botResponses = [
        'That sounds amazing! Let me help you plan the perfect trip to that destination.',
        'Great choice! Based on your preferences, I\'ve generated some recommendations.',
        'With your budget, I suggest checking out these amazing deals.',
        'Perfect! Here\'s a tailored itinerary for your trip.',
      ]
      const randomResponse = botResponses[Math.floor(Math.random() * botResponses.length)]
      setMessages(prev => [...prev, { id: Date.now() + 1, type: 'bot', text: randomResponse }])
      setIsLoading(false)
    }, 1000)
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
          className="py-8 border-b border-gray-200"
        >
          <div className="flex items-center gap-3 mb-2">
            <Sparkles className="w-8 h-8 text-teal-600" />
            <h1 className="text-3xl font-bold">AI Trip Planner</h1>
          </div>
          <p className="text-gray-600">Your intelligent travel companion powered by AI</p>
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
                      className="w-full text-left p-4 card hover:shadow-lg transition-shadow cursor-pointer hover:bg-gray-50"
                    >
                      <p className="text-sm text-gray-700">{prompt}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="font-semibold mb-3">Quick Setup:</h3>
                <div className="space-y-3">
                  <div className="card p-4">
                    <label className="block text-xs font-semibold text-gray-600 mb-2">Destination</label>
                    <input
                      type="text"
                      placeholder="Where to?"
                      value={tripData.destination}
                      onChange={(e) => setTripData({ ...tripData, destination: e.target.value })}
                      className="input-field text-sm"
                    />
                  </div>
                  <div className="card p-4">
                    <label className="block text-xs font-semibold text-gray-600 mb-2">Budget: ${tripData.budget}</label>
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
                    <label className="block text-xs font-semibold text-gray-600 mb-2">Number of Travelers</label>
                    <div className="flex gap-2">
                      {[1, 2, 3, 4].map((num) => (
                        <button
                          key={num}
                          onClick={() => setTripData({ ...tripData, travelers: num })}
                          className={`w-10 h-10 rounded-lg font-semibold text-sm transition-colors ${
                            tripData.travelers === num
                              ? 'bg-teal-600 text-white'
                              : 'bg-white hover:bg-gray-100'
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
                    : 'card bg-white rounded-bl-none'
                }`}
              >
                <p className="text-sm">{message.text}</p>
              </div>
            </motion.div>
          ))}

          {isLoading && (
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
          className="py-8 border-t border-gray-200"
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
              disabled={isLoading}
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
