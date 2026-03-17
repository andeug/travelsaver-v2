import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'

const TRAVEL_TIPS = [
  'Pack a portable charger — you will thank yourself later.',
  'Learn a few basic phrases in the local language.',
  'Always keep a digital copy of your passport.',
  'Book flights on Tuesdays for the best deals.',
  'Travel insurance is never a waste of money.',
  'Roll your clothes instead of folding to save space.',
  'Visit popular attractions early in the morning.',
  'Carry a reusable water bottle to stay hydrated.',
  'Notify your bank before traveling internationally.',
  'Download offline maps before your trip.',
  'Try the local street food — it is often the best.',
  'Keep your valuables in a hotel safe.',
  'Carry a small first-aid kit for emergencies.',
  'Set a daily travel budget and stick to it.',
  'Take photos of your luggage tags, just in case.',
]

function getRandomTip(): string {
  return TRAVEL_TIPS[Math.floor(Math.random() * TRAVEL_TIPS.length)]
}

export function PageLoader() {
  const [tip] = useState(getRandomTip)
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    const interval = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 90) return prev
        return prev + Math.random() * 15
      })
    }, 300)
    return () => clearInterval(interval)
  }, [])

  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="flex flex-col items-center gap-6 max-w-sm px-4">
        {/* Logo text animation */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
          className="text-center"
        >
          <h1 className="text-3xl font-bold tracking-tight">
            <span className="text-teal-700 dark:text-teal-400">Travel</span>
            <span className="text-gray-800 dark:text-gray-200">Saver</span>
          </h1>
        </motion.div>

        {/* Progress bar */}
        <div className="w-48 h-1 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
          <motion.div
            className="h-full bg-teal-700 dark:bg-teal-500 rounded-full"
            initial={{ width: '0%' }}
            animate={{ width: `${Math.min(progress, 90)}%` }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
          />
        </div>

        {/* Travel tip */}
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4, duration: 0.5 }}
          className="text-xs text-gray-500 dark:text-gray-400 text-center leading-relaxed"
        >
          <span className="font-medium text-gray-600 dark:text-gray-300">Travel Tip: </span>
          {tip}
        </motion.p>
      </div>
    </div>
  )
}
