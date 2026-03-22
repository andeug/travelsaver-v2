import React, { useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Send, Sparkles, Save, MapPin, Calendar, DollarSign, Users, Clock, Compass, Heart, Mountain, Gem, MessageSquare, ChevronRight, Star, Thermometer } from 'lucide-react'
import { useMutation } from '@tanstack/react-query'
import { aiApi } from '../services/api'
import { Link } from 'react-router-dom'
import { SEOHead } from '../components/shared/SEOHead'

interface Message {
  id: number
  type: 'user' | 'bot'
  text: string
  suggestions?: DestinationSuggestion[]
  timestamp: Date
}

interface DestinationSuggestion {
  name: string
  description: string
  estimatedBudget: string
  bestTime: string
  rating: number
  image?: string
}

type TravelStyle = 'adventure' | 'relaxation' | 'cultural' | 'luxury'

interface RecentConversation {
  id: number
  title: string
  date: string
  messageCount: number
}

const travelStyleConfig: Record<TravelStyle, { icon: React.ReactNode; label: string; color: string }> = {
  adventure: { icon: <Mountain className="w-4 h-4" />, label: 'Adventure', color: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400' },
  relaxation: { icon: <Heart className="w-4 h-4" />, label: 'Relaxation', color: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400' },
  cultural: { icon: <Compass className="w-4 h-4" />, label: 'Cultural', color: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400' },
  luxury: { icon: <Gem className="w-4 h-4" />, label: 'Luxury', color: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400' },
}

export function AIPlannerPage() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 1,
      type: 'bot',
      text: 'Hello! I\'m your AI Travel Planner. Tell me about your dream trip and I\'ll help you plan the perfect getaway! You can use the quick prompts below or describe what you\'re looking for.',
      timestamp: new Date(),
    }
  ])
  const [input, setInput] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [tripData, setTripData] = useState({
    destination: '',
    budget: 3000,
    duration: 7,
    travelers: 2,
    travelStyle: 'cultural' as TravelStyle,
    interests: ['Culture', 'Food', 'Adventure'] as string[],
  })
  const chatEndRef = useRef<HTMLDivElement>(null)

  const recentConversations: RecentConversation[] = [
    { id: 1, title: 'Beach trip to Mombasa', date: '2 days ago', messageCount: 8 },
    { id: 2, title: 'Safari in Maasai Mara', date: '1 week ago', messageCount: 12 },
    { id: 3, title: 'European backpacking', date: '2 weeks ago', messageCount: 15 },
  ]

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const parseSuggestions = (result: Record<string, unknown>): DestinationSuggestion[] => {
    const suggestions: DestinationSuggestion[] = []
    if (result.recommendations && Array.isArray(result.recommendations)) {
      (result.recommendations as Record<string, unknown>[]).forEach((rec) => {
        suggestions.push({
          name: (rec.name as string) || (rec.title as string) || 'Destination',
          description: (rec.description as string) || '',
          estimatedBudget: (rec.budget as string) || (rec.price as string) || 'Contact for pricing',
          bestTime: (rec.best_time as string) || 'Year-round',
          rating: (rec.rating as number) || 4.5,
        })
      })
    }
    return suggestions
  }

  const planTripMutation = useMutation({
    mutationFn: (data: Record<string, unknown>) => aiApi.planTrip(data),
    onSuccess: (response) => {
      const result = response.data as Record<string, unknown>
      const parts: string[] = []
      const suggestions = parseSuggestions(result)

      if (result.itinerary) {
        if (typeof result.itinerary === 'string') {
          parts.push(result.itinerary)
        } else if (Array.isArray(result.itinerary)) {
          parts.push('Here is your suggested itinerary:\n')
          ;(result.itinerary as Record<string, unknown>[]).forEach((day, index: number) => {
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
          parts.push('\nTop Recommendations:')
          ;(result.recommendations as Record<string, unknown>[]).forEach((rec) => {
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
          Object.entries(result.budget_breakdown as Record<string, unknown>).forEach(([key, value]) => {
            parts.push(`- ${key}: ${value}`)
          })
        }
      }

      if (result.message) {
        parts.push(result.message as string)
      }

      const botText = parts.length > 0
        ? parts.join('\n')
        : 'I\'ve analyzed your trip details. Here are some great options for you! Check out our destinations page for more.'

      setMessages(prev => [...prev, {
        id: Date.now() + 1,
        type: 'bot',
        text: botText,
        suggestions: suggestions.length > 0 ? suggestions : undefined,
        timestamp: new Date(),
      }])
    },
    onError: (error: Error & { response?: { data?: { detail?: string } } }) => {
      const errorMsg = error.response?.data?.detail || error.message || ''
      const fallbackText = errorMsg
        ? `Sorry, something went wrong: ${errorMsg}\n\nI'm still learning! Try exploring our destinations page for inspiration.`
        : "I'm still learning! Try exploring our destinations page for inspiration."
      setMessages(prev => [...prev, { id: Date.now() + 1, type: 'bot', text: fallbackText, timestamp: new Date() }])
    },
  })

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim()) return

    const userMessage: Message = { id: Date.now(), type: 'user', text: input, timestamp: new Date() }
    setMessages(prev => [...prev, userMessage])
    const currentInput = input
    setInput('')

    planTripMutation.mutate({
      destination: tripData.destination || currentInput,
      budget: tripData.budget,
      travelers: tripData.travelers,
      duration: tripData.duration,
      travel_style: tripData.travelStyle,
      preferences: tripData.interests,
    })
  }

  const handleQuickPrompt = (prompt: string) => {
    setInput(prompt)
  }

  const quickPrompts = [
    { icon: <Heart className="w-4 h-4" />, text: 'Plan a beach vacation', color: 'from-cyan-500 to-blue-500' },
    { icon: <DollarSign className="w-4 h-4" />, text: 'Budget trip to Europe', color: 'from-emerald-500 to-teal-500' },
    { icon: <Users className="w-4 h-4" />, text: 'Family safari', color: 'from-orange-500 to-amber-500' },
    { icon: <Sparkles className="w-4 h-4" />, text: 'Honeymoon destinations', color: 'from-pink-500 to-rose-500' },
  ]

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
    <SEOHead title="AI Trip Planner | TravelSaver" description="Let AI plan your perfect trip based on your budget, preferences, and travel style." />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="flex gap-6 h-[calc(100vh-8rem)]">

          {/* Sidebar - Trip Preferences */}
          <AnimatePresence>
            {sidebarOpen && (
              <motion.div
                initial={{ width: 0, opacity: 0 }}
                animate={{ width: 320, opacity: 1 }}
                exit={{ width: 0, opacity: 0 }}
                transition={{ duration: 0.3 }}
                className="hidden lg:flex flex-col gap-4 overflow-hidden flex-shrink-0"
              >
                {/* Preferences Panel */}
                <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-700 p-5 space-y-5">
                  <h3 className="font-bold text-lg flex items-center gap-2 dark:text-white">
                    <Compass className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                    Trip Preferences
                  </h3>

                  {/* Budget Range */}
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400 mb-2 flex items-center gap-1">
                      <DollarSign className="w-3 h-3" />
                      Budget: ${tripData.budget.toLocaleString()}
                    </label>
                    <input
                      type="range"
                      min="500"
                      max="20000"
                      step="100"
                      value={tripData.budget}
                      onChange={(e) => setTripData({ ...tripData, budget: Number(e.target.value) })}
                      className="w-full accent-teal-600"
                    />
                    <div className="flex justify-between text-xs text-gray-400 mt-1">
                      <span>$500</span>
                      <span>$20,000</span>
                    </div>
                  </div>

                  {/* Duration Picker */}
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400 mb-2 flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      Duration: {tripData.duration} days
                    </label>
                    <input
                      type="range"
                      min="1"
                      max="30"
                      step="1"
                      value={tripData.duration}
                      onChange={(e) => setTripData({ ...tripData, duration: Number(e.target.value) })}
                      className="w-full accent-teal-600"
                    />
                    <div className="flex justify-between text-xs text-gray-400 mt-1">
                      <span>1 day</span>
                      <span>30 days</span>
                    </div>
                  </div>

                  {/* Travel Style */}
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400 mb-2">
                      Travel Style
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {(Object.entries(travelStyleConfig) as [TravelStyle, typeof travelStyleConfig[TravelStyle]][]).map(([key, config]) => (
                        <button
                          key={key}
                          onClick={() => setTripData({ ...tripData, travelStyle: key })}
                          className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-all ${
                            tripData.travelStyle === key
                              ? `${config.color} ring-2 ring-offset-1 ring-teal-500 dark:ring-offset-gray-800`
                              : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600'
                          }`}
                        >
                          {config.icon}
                          {config.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Group Size */}
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400 mb-2 flex items-center gap-1">
                      <Users className="w-3 h-3" />
                      Group Size
                    </label>
                    <div className="flex gap-2">
                      {[1, 2, 3, 4, 5, 6].map((num) => (
                        <button
                          key={num}
                          onClick={() => setTripData({ ...tripData, travelers: num })}
                          className={`w-9 h-9 rounded-lg font-semibold text-sm transition-all ${
                            tripData.travelers === num
                              ? 'bg-teal-600 text-white shadow-md'
                              : 'bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 dark:text-gray-300'
                          }`}
                        >
                          {num}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Recent Conversations */}
                <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-700 p-5 flex-1 overflow-y-auto">
                  <h3 className="font-bold text-sm flex items-center gap-2 mb-4 dark:text-white">
                    <Clock className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                    Recent Conversations
                  </h3>
                  <div className="space-y-2">
                    {recentConversations.map((conv) => (
                      <motion.button
                        key={conv.id}
                        whileHover={{ x: 4 }}
                        className="w-full text-left p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors group"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <MessageSquare className="w-4 h-4 text-gray-400" />
                            <span className="text-sm font-medium dark:text-gray-200 truncate">{conv.title}</span>
                          </div>
                          <ChevronRight className="w-4 h-4 text-gray-300 opacity-0 group-hover:opacity-100 transition-opacity" />
                        </div>
                        <div className="flex items-center gap-2 mt-1 ml-6">
                          <span className="text-xs text-gray-400">{conv.date}</span>
                          <span className="text-xs text-gray-400">{conv.messageCount} messages</span>
                        </div>
                      </motion.button>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Main Chat Area */}
          <div className="flex-1 flex flex-col bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
            {/* Chat Header */}
            <motion.div
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="px-6 py-4 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between bg-gradient-to-r from-teal-50 to-emerald-50 dark:from-teal-900/20 dark:to-emerald-900/20"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-gradient-to-br from-teal-500 to-emerald-500 rounded-xl flex items-center justify-center">
                  <Sparkles className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h1 className="text-lg font-bold dark:text-white">AI Trip Planner</h1>
                  <p className="text-xs text-gray-500 dark:text-gray-400">Powered by AI -- your intelligent travel companion</p>
                </div>
              </div>
              <button
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="hidden lg:flex items-center gap-1 text-xs text-teal-600 dark:text-teal-400 hover:text-teal-700 dark:hover:text-teal-300 font-medium"
              >
                <Compass className="w-4 h-4" />
                {sidebarOpen ? 'Hide' : 'Show'} Preferences
              </button>
            </motion.div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
              {/* Quick Prompts - shown when only the welcome message exists */}
              {messages.length === 1 && (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.2 }}
                  className="space-y-4"
                >
                  <p className="text-sm text-gray-500 dark:text-gray-400 text-center">Quick Start</p>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {quickPrompts.map((prompt, index) => (
                      <motion.button
                        key={index}
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.3, delay: 0.3 + index * 0.1 }}
                        whileHover={{ scale: 1.03, y: -2 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => handleQuickPrompt(prompt.text)}
                        className={`relative overflow-hidden p-4 rounded-xl text-left text-white bg-gradient-to-br ${prompt.color} shadow-md hover:shadow-lg transition-shadow`}
                      >
                        <div className="flex items-center gap-2 mb-2">
                          {prompt.icon}
                        </div>
                        <p className="text-sm font-medium leading-tight">{prompt.text}</p>
                      </motion.button>
                    ))}
                  </div>
                </motion.div>
              )}

              {/* Chat Messages */}
              {messages.map((message, index) => (
                <motion.div
                  key={message.id}
                  initial={{ opacity: 0, y: 20, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.3, delay: index * 0.03 }}
                  className={`flex ${message.type === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div className={`max-w-[80%] ${message.type === 'user' ? '' : ''}`}>
                    {/* Avatar + Bubble */}
                    <div className={`flex items-end gap-2 ${message.type === 'user' ? 'flex-row-reverse' : ''}`}>
                      {/* Avatar */}
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                        message.type === 'user'
                          ? 'bg-teal-600'
                          : 'bg-gradient-to-br from-teal-500 to-emerald-500'
                      }`}>
                        {message.type === 'user' ? (
                          <Users className="w-4 h-4 text-white" />
                        ) : (
                          <Sparkles className="w-4 h-4 text-white" />
                        )}
                      </div>

                      {/* Message Bubble */}
                      <div
                        className={`px-5 py-3 ${
                          message.type === 'user'
                            ? 'bg-teal-600 text-white rounded-2xl rounded-br-sm'
                            : 'bg-gray-100 dark:bg-gray-700 rounded-2xl rounded-bl-sm dark:text-gray-100'
                        }`}
                      >
                        <p className="text-sm whitespace-pre-line leading-relaxed">{message.text}</p>
                      </div>
                    </div>

                    {/* Timestamp */}
                    <p className={`text-[10px] text-gray-400 mt-1 ${message.type === 'user' ? 'text-right mr-10' : 'ml-10'}`}>
                      {formatTime(message.timestamp)}
                    </p>

                    {/* Suggestion Cards */}
                    {message.suggestions && message.suggestions.length > 0 && (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.4, delay: 0.2 }}
                        className="mt-4 ml-10 grid gap-3"
                      >
                        {message.suggestions.map((suggestion, sIndex) => (
                          <motion.div
                            key={sIndex}
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ duration: 0.3, delay: 0.3 + sIndex * 0.1 }}
                            className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-600 p-4 hover:shadow-md transition-shadow"
                          >
                            <div className="flex items-start justify-between mb-2">
                              <div>
                                <h4 className="font-semibold dark:text-white">{suggestion.name}</h4>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{suggestion.description}</p>
                              </div>
                              <div className="flex items-center gap-1 bg-amber-50 dark:bg-amber-900/30 px-2 py-1 rounded-lg">
                                <Star className="w-3 h-3 text-amber-500 fill-current" />
                                <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">{suggestion.rating}</span>
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-3 mt-3">
                              <div className="flex items-center gap-1 text-xs text-gray-600 dark:text-gray-300">
                                <DollarSign className="w-3 h-3 text-teal-500" />
                                {suggestion.estimatedBudget}
                              </div>
                              <div className="flex items-center gap-1 text-xs text-gray-600 dark:text-gray-300">
                                <Thermometer className="w-3 h-3 text-orange-500" />
                                {suggestion.bestTime}
                              </div>
                            </div>
                          </motion.div>
                        ))}
                      </motion.div>
                    )}

                    {/* Save Plan Button for bot messages */}
                    {message.type === 'bot' && index > 0 && (
                      <div className="ml-10 mt-2">
                        <Link
                          to="/booking"
                          className="inline-flex items-center gap-1.5 text-xs text-teal-600 dark:text-teal-400 hover:text-teal-700 dark:hover:text-teal-300 font-medium transition-colors"
                        >
                          <Save className="w-3.5 h-3.5" />
                          Save this plan as booking draft
                        </Link>
                      </div>
                    )}
                  </div>
                </motion.div>
              ))}

              {/* Typing Indicator */}
              {planTripMutation.isPending && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex items-end gap-2"
                >
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-teal-500 to-emerald-500 flex items-center justify-center flex-shrink-0">
                    <Sparkles className="w-4 h-4 text-white" />
                  </div>
                  <div className="bg-gray-100 dark:bg-gray-700 px-5 py-3 rounded-2xl rounded-bl-sm">
                    <div className="flex gap-1.5">
                      <motion.div
                        animate={{ y: [0, -6, 0] }}
                        transition={{ duration: 0.6, repeat: Infinity, delay: 0 }}
                        className="w-2 h-2 rounded-full bg-gray-400"
                      />
                      <motion.div
                        animate={{ y: [0, -6, 0] }}
                        transition={{ duration: 0.6, repeat: Infinity, delay: 0.15 }}
                        className="w-2 h-2 rounded-full bg-gray-400"
                      />
                      <motion.div
                        animate={{ y: [0, -6, 0] }}
                        transition={{ duration: 0.6, repeat: Infinity, delay: 0.3 }}
                        className="w-2 h-2 rounded-full bg-gray-400"
                      />
                    </div>
                  </div>
                </motion.div>
              )}

              <div ref={chatEndRef} />
            </div>

            {/* Input Area */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="px-6 py-4 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50"
            >
              {/* Mobile preferences row */}
              <div className="lg:hidden flex gap-2 mb-3 overflow-x-auto pb-2">
                <div className="flex items-center gap-1 bg-white dark:bg-gray-700 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border border-gray-200 dark:border-gray-600 dark:text-gray-300">
                  <DollarSign className="w-3 h-3 text-teal-500" /> ${tripData.budget.toLocaleString()}
                </div>
                <div className="flex items-center gap-1 bg-white dark:bg-gray-700 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border border-gray-200 dark:border-gray-600 dark:text-gray-300">
                  <Calendar className="w-3 h-3 text-teal-500" /> {tripData.duration} days
                </div>
                <div className="flex items-center gap-1 bg-white dark:bg-gray-700 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border border-gray-200 dark:border-gray-600 dark:text-gray-300">
                  <Users className="w-3 h-3 text-teal-500" /> {tripData.travelers} travelers
                </div>
                <div className={`flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap ${travelStyleConfig[tripData.travelStyle].color}`}>
                  {travelStyleConfig[tripData.travelStyle].icon}
                  {travelStyleConfig[tripData.travelStyle].label}
                </div>
              </div>

              <form onSubmit={handleSendMessage} className="flex gap-3">
                <div className="flex-1 relative">
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Tell me about your dream trip..."
                    className="w-full px-4 py-3 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent dark:text-white dark:placeholder-gray-400 pr-10"
                  />
                  <MapPin className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-300" />
                </div>
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  type="submit"
                  disabled={planTripMutation.isPending || !input.trim()}
                  className="bg-gradient-to-r from-teal-600 to-emerald-600 text-white px-5 py-3 rounded-xl font-medium text-sm flex items-center gap-2 whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed hover:shadow-lg transition-shadow"
                >
                  <Send className="w-4 h-4" />
                  Send
                </motion.button>
              </form>
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  )
}
