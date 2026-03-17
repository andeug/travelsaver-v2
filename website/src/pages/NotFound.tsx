import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Home, ArrowRight } from 'lucide-react'

export function NotFound() {
  return (
    <div className="min-h-screen bg-gradient-brand-light flex items-center justify-center px-4">
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="text-center"
      >
        <div className="mb-8">
          <h1 className="text-9xl font-bold text-gradient-brand">404</h1>
          <p className="text-4xl font-bold text-slate-800 dark:text-gray-100 mt-4">Page Not Found</p>
        </div>

        <p className="text-xl text-gray-600 dark:text-gray-300 mb-8 max-w-md mx-auto">
          Oops! We can't seem to find the page you're looking for. Maybe it got lost in translation on one of our exotic destinations!
        </p>

        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <Link
            to="/"
            className="btn-primary flex items-center justify-center gap-2"
          >
            <Home className="w-5 h-5" />
            Go Home
          </Link>
          <Link
            to="/destinations"
            className="btn-secondary flex items-center justify-center gap-2"
          >
            Explore Destinations
            <ArrowRight className="w-5 h-5" />
          </Link>
        </div>

        <motion.div
          animate={{ y: [0, 10, 0] }}
          transition={{ duration: 2, repeat: Infinity }}
          className="mt-16"
        >
          <div className="text-6xl">✈️</div>
        </motion.div>
      </motion.div>
    </div>
  )
}
