import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Loader2 } from 'lucide-react'
import api from '../../services/api'

interface CMSSection {
  id: string
  title: string
  content: string
  section_type: string
  sort_order: number
}

interface CMSPageData {
  title: string
  slug: string
  meta_title?: string
  meta_description?: string
  sections: CMSSection[]
}

function SectionRenderer({ section }: { section: CMSSection }) {
  switch (section.section_type) {
    case 'hero':
      return (
        <div className="text-center py-16 px-4 bg-gradient-to-r from-teal-600 to-emerald-600 text-white rounded-2xl mb-8">
          <h1 className="text-4xl md:text-5xl font-bold mb-4">{section.title}</h1>
          <p className="text-lg text-teal-100 max-w-2xl mx-auto">{section.content}</p>
        </div>
      )

    case 'features':
      const features = section.content.split('\n').filter(Boolean)
      return (
        <div className="mb-12">
          <h2 className="text-2xl font-bold mb-6 dark:text-white">{section.title}</h2>
          <div className="grid md:grid-cols-2 gap-4">
            {features.map((f, i) => {
              const [title, ...rest] = f.split(' — ')
              return (
                <div key={i} className="p-5 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700">
                  <h3 className="font-bold text-teal-600 mb-1">{title}</h3>
                  <p className="text-sm text-gray-600 dark:text-gray-400">{rest.join(' — ')}</p>
                </div>
              )
            })}
          </div>
        </div>
      )

    case 'steps':
      const steps = section.content.split('\n').filter(Boolean)
      return (
        <div className="mb-12">
          <h2 className="text-2xl font-bold mb-6 dark:text-white">{section.title}</h2>
          <div className="space-y-4">
            {steps.map((step, i) => (
              <div key={i} className="flex gap-4 items-start p-4 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700">
                <div className="w-8 h-8 rounded-full bg-teal-100 dark:bg-teal-900 flex items-center justify-center flex-shrink-0">
                  <span className="text-sm font-bold text-teal-600">{i + 1}</span>
                </div>
                <p className="text-gray-700 dark:text-gray-300">{step.replace(/^\d+\.\s*/, '')}</p>
              </div>
            ))}
          </div>
        </div>
      )

    case 'testimonials':
      const testimonials = section.content.split('\n').filter(Boolean)
      return (
        <div className="mb-12">
          <h2 className="text-2xl font-bold mb-6 dark:text-white">{section.title}</h2>
          <div className="grid md:grid-cols-3 gap-4">
            {testimonials.map((t, i) => (
              <div key={i} className="p-5 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 italic text-gray-600 dark:text-gray-400">
                <p className="text-sm">{t}</p>
              </div>
            ))}
          </div>
        </div>
      )

    case 'cta':
      return (
        <div className="text-center py-12 px-4 bg-teal-50 dark:bg-teal-900/20 rounded-2xl mb-8">
          <h2 className="text-2xl font-bold mb-3 dark:text-white">{section.title}</h2>
          <p className="text-gray-600 dark:text-gray-400 mb-6">{section.content}</p>
          <a href="/signup" className="btn-primary inline-flex items-center gap-2">Get Started Free</a>
        </div>
      )

    case 'stats':
      const stats = section.content.split('\n').filter(Boolean)
      return (
        <div className="mb-12">
          <h2 className="text-2xl font-bold mb-6 dark:text-white">{section.title}</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {stats.map((s, i) => (
              <div key={i} className="p-4 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 text-center">
                <p className="text-2xl font-bold text-teal-600">{s.split(' ')[0]}</p>
                <p className="text-sm text-gray-500">{s.split(' ').slice(1).join(' ')}</p>
              </div>
            ))}
          </div>
        </div>
      )

    case 'gallery':
    case 'text':
    default:
      return (
        <div className="mb-12">
          <h2 className="text-2xl font-bold mb-4 dark:text-white">{section.title}</h2>
          <div className="prose dark:prose-invert max-w-none">
            {section.content.split('\n').map((p, i) => (
              <p key={i} className="text-gray-700 dark:text-gray-300 mb-3">{p}</p>
            ))}
          </div>
        </div>
      )
  }
}

export function CMSPageRenderer({ slug, fallback }: { slug: string; fallback?: React.ReactNode }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['cms-page', slug],
    queryFn: async () => {
      const res = await api.get(`/cms/pages/slug/${slug}`)
      return res.data as CMSPageData
    },
    staleTime: 5 * 60 * 1000,
  })

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="w-8 h-8 animate-spin text-teal-600" />
      </div>
    )
  }

  if (isError || !data?.sections?.length) {
    return fallback ? <>{fallback}</> : null
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="max-w-4xl mx-auto px-4 py-8"
    >
      {data.sections.map((section) => (
        <SectionRenderer key={section.id} section={section} />
      ))}
    </motion.div>
  )
}
