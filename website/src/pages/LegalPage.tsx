import { useParams } from 'react-router-dom'
import { CMSPageRenderer } from '../components/cms/CMSPageRenderer'
import { SEOHead } from '../components/shared/SEOHead'

const LEGAL_FALLBACKS: Record<string, { title: string; content: string }> = {
  terms: {
    title: 'Terms of Service',
    content: 'By using TravelSaver, you agree to our terms of service. TravelSaver provides travel savings, booking, and community services. All financial transactions are processed through licensed payment providers.',
  },
  privacy: {
    title: 'Privacy Policy',
    content: 'TravelSaver respects your privacy. We collect only the information necessary to provide our services. Your personal data is encrypted and never sold to third parties. You can request deletion of your data at any time.',
  },
  cookies: {
    title: 'Cookie Policy',
    content: 'TravelSaver uses essential cookies to provide our services and optional analytics cookies to improve your experience. You can manage your cookie preferences in your browser settings.',
  },
}

export function LegalPage() {
  const { slug } = useParams<{ slug: string }>()
  const fallback = LEGAL_FALLBACKS[slug || 'terms']

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-gray-900 py-12">
    <SEOHead title="Legal | TravelSaver" description="TravelSaver legal documents — terms, privacy policy, and cookie policy." />
      <CMSPageRenderer
        slug={slug || 'terms'}
        fallback={
          <div className="max-w-3xl mx-auto px-4">
            <h1 className="text-3xl font-bold mb-6 dark:text-white">{fallback?.title || 'Legal'}</h1>
            <div className="bg-white dark:bg-gray-800 rounded-2xl p-8 border border-gray-200 dark:border-gray-700">
              <p className="text-gray-700 dark:text-gray-300 leading-relaxed">{fallback?.content || ''}</p>
            </div>
          </div>
        }
      />
    </div>
  )
}
