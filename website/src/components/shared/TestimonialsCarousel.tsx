import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Star, Quote } from 'lucide-react'

export interface Testimonial {
  name: string
  role: string
  content: string
  rating: number
  avatar?: string
  destination?: string
}

interface TestimonialsCarouselProps {
  testimonials: Testimonial[]
  title?: string
  subtitle?: string
  autoPlayInterval?: number
}

export function TestimonialsCarousel({
  testimonials,
  title = 'What Our Travelers Say',
  subtitle = 'Real stories from real travelers who achieved their dreams with TravelSaver.',
  autoPlayInterval = 5000,
}: TestimonialsCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0)

  const next = useCallback(() => {
    setActiveIndex((prev) => (prev + 1) % testimonials.length)
  }, [testimonials.length])

  useEffect(() => {
    if (testimonials.length <= 1) return
    const timer = setInterval(next, autoPlayInterval)
    return () => clearInterval(timer)
  }, [next, autoPlayInterval, testimonials.length])

  if (testimonials.length === 0) return null

  const current = testimonials[activeIndex]

  return (
    <section className="py-16 bg-white dark:bg-gray-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="text-center mb-12">
          <h2 className="text-3xl md:text-4xl font-bold text-gray-900 dark:text-white mb-4">
            {title}
          </h2>
          <p className="text-lg text-gray-600 dark:text-gray-300 max-w-2xl mx-auto">
            {subtitle}
          </p>
        </div>

        {/* Featured Testimonial */}
        <div className="relative max-w-3xl mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeIndex}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.4 }}
              className="bg-gray-50 dark:bg-gray-700 rounded-2xl p-8 md:p-10 shadow-lg relative"
            >
              {/* Quote Icon */}
              <Quote className="absolute top-6 left-6 w-10 h-10 text-teal-200 dark:text-teal-800" />

              {/* Star Rating */}
              <div className="flex gap-1 mb-4 justify-center">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star
                    key={i}
                    className={`w-5 h-5 ${
                      i < current.rating
                        ? 'text-amber-400 fill-current'
                        : 'text-gray-300 dark:text-gray-500'
                    }`}
                  />
                ))}
              </div>

              {/* Content */}
              <p className="text-lg md:text-xl text-gray-700 dark:text-gray-200 text-center italic leading-relaxed mb-6">
                &ldquo;{current.content}&rdquo;
              </p>

              {/* Author */}
              <div className="flex items-center justify-center gap-4">
                {current.avatar && (
                  <img
                    src={current.avatar}
                    alt={current.name}
                    className="w-12 h-12 rounded-full bg-gray-200 dark:bg-gray-600"
                  />
                )}
                <div className="text-center">
                  <div className="font-bold text-gray-900 dark:text-white">{current.name}</div>
                  <div className="text-sm text-gray-500 dark:text-gray-400">{current.role}</div>
                  {current.destination && (
                    <div className="text-xs text-teal-600 dark:text-teal-400 mt-1">
                      {current.destination}
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Dots Navigation */}
          {testimonials.length > 1 && (
            <div className="flex justify-center gap-2 mt-6">
              {testimonials.map((_, i) => (
                <button
                  key={i}
                  onClick={() => setActiveIndex(i)}
                  className={`rounded-full transition-all duration-300 ${
                    i === activeIndex
                      ? 'w-8 h-3 bg-teal-600'
                      : 'w-3 h-3 bg-gray-300 dark:bg-gray-600 hover:bg-teal-400'
                  }`}
                  aria-label={`Go to testimonial ${i + 1}`}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
