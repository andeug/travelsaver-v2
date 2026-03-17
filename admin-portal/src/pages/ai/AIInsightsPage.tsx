import { useQuery } from '@tanstack/react-query'
import { Brain, TrendingUp, AlertCircle, Lightbulb, ArrowRight, Loader2 } from 'lucide-react'
import { analyticsApi } from '../../services/api'

const ICON_MAP: Record<string, any> = {
  'Booking Patterns': TrendingUp,
  'User Retention': AlertCircle,
  'Content Strategy': Lightbulb,
  'Product Mix': TrendingUp,
  'Platform Strategy': TrendingUp,
  'Payment': Lightbulb,
}

export default function AIInsightsPage() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['ai-insights'],
    queryFn: () => analyticsApi.insights(),
  })

  const _rawInsights = data?.data?.data ?? data?.data
  const insights = Array.isArray(_rawInsights) ? _rawInsights : (_rawInsights?.items ?? _rawInsights?.data ?? [])

  const getPriorityColor = (priority: string) => {
    return priority === 'high' || priority === 'urgent'
      ? 'border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-900/20'
      : 'border-yellow-200 dark:border-yellow-900 bg-yellow-50 dark:bg-yellow-900/20'
  }

  const getIcon = (category: string) => {
    return ICON_MAP[category] || Lightbulb
  }

  const highPriorityCount = insights.filter((i: any) => i.priority === 'high' || i.priority === 'urgent').length

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary-700" />
        <span className="ml-3 text-secondary-600 dark:text-gray-400">Loading AI insights...</span>
      </div>
    )
  }

  if (isError) {
    return (
      <div className="flex items-center justify-center h-64">
        <AlertCircle className="w-8 h-8 text-red-500" />
        <span className="ml-3 text-red-600">Failed to load insights. Please try again.</span>
      </div>
    )
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Brain size={32} className="text-primary-700" />
        <div>
          <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">AI Insights</h1>
          <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
            Machine learning powered recommendations to grow your business
          </p>
        </div>
      </div>

      {/* Summary Card */}
      <div className="card border-2 border-primary-200 dark:border-primary-900">
        <div className="flex items-start gap-4">
          <div className="p-4 bg-primary-100 dark:bg-primary-900 rounded-lg">
            <Brain size={32} className="text-primary-700" />
          </div>
          <div className="flex-1">
            <h3 className="text-xl font-bold text-secondary-900 dark:text-white mb-2">
              AI Analysis Summary
            </h3>
            <p className="text-secondary-700 dark:text-gray-300 mb-3">
              Our AI detected {insights.length} significant opportunities.
              {highPriorityCount > 0 && ` ${highPriorityCount} are high priority.`}
              {' '}We recommend prioritizing high-impact items first.
            </p>
            <div className="flex items-center gap-4">
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Total Insights
                </p>
                <p className="text-2xl font-bold text-primary-700 mt-1">{insights.length}</p>
              </div>
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  High Priority
                </p>
                <p className="text-2xl font-bold text-red-600 mt-1">{highPriorityCount}</p>
              </div>
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Categories
                </p>
                <p className="text-2xl font-bold text-blue-600 mt-1">
                  {new Set(insights.map((i: any) => i.category).filter(Boolean)).size}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Insights Grid */}
      <div className="space-y-4">
        {insights.length === 0 ? (
          <div className="card text-center py-12">
            <Lightbulb size={48} className="mx-auto text-secondary-400 dark:text-gray-500 mb-4" />
            <p className="text-secondary-600 dark:text-gray-400">
              No insights available at this time. Check back later.
            </p>
          </div>
        ) : (
          insights.map((insight: any) => {
            const Icon = getIcon(insight.category)
            return (
              <div
                key={insight.id}
                className={`card border-l-4 ${getPriorityColor(insight.priority)}`}
              >
                <div className="flex items-start gap-4">
                  <div className="p-3 bg-white dark:bg-secondary-800 rounded-lg">
                    <Icon size={24} className="text-primary-700" />
                  </div>

                  <div className="flex-1">
                    <div className="flex items-start justify-between gap-4 mb-2">
                      <div>
                        <h3 className="text-lg font-bold text-secondary-900 dark:text-white">
                          {insight.title}
                        </h3>
                        <p className="text-xs text-secondary-500 dark:text-gray-400 uppercase font-semibold mt-1">
                          {insight.category}
                        </p>
                      </div>
                      <span
                        className={`badge text-xs ${
                          insight.priority === 'high' || insight.priority === 'urgent'
                            ? 'badge-danger'
                            : 'badge-warning'
                        }`}
                      >
                        {insight.priority ? insight.priority.charAt(0).toUpperCase() + insight.priority.slice(1) : 'Unknown'}
                      </span>
                    </div>

                    <p className="text-secondary-700 dark:text-gray-300 text-sm mb-4">
                      {insight.description}
                    </p>

                    <div className="flex items-center justify-between pt-4 border-t border-gray-200 dark:border-secondary-700">
                      <div>
                        <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                          Created
                        </p>
                        <p className="text-sm font-bold text-secondary-700 dark:text-gray-300 mt-1">
                          {insight.created_at
                            ? new Date(insight.created_at).toLocaleDateString()
                            : '-'}
                        </p>
                      </div>
                      <button className="btn-primary flex items-center gap-2 text-sm">
                        View Details
                        <ArrowRight size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>

      {/* Implementation Timeline */}
      <div className="card">
        <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
          Recommended Implementation Timeline
        </h3>

        <div className="space-y-4">
          {[
            {
              phase: 'Phase 1 (Week 1-2)',
              title: 'Quick Wins',
              items: [
                'Address high-priority insights immediately',
                'Implement quick optimization recommendations',
              ],
            },
            {
              phase: 'Phase 2 (Week 2-3)',
              title: 'Medium Term',
              items: [
                'Develop strategic initiatives from medium-priority insights',
                'Create action plans for longer-term recommendations',
              ],
            },
            {
              phase: 'Phase 3 (Week 3-4)',
              title: 'Long Term',
              items: [
                'Execute broader platform improvements',
                'Review and measure impact of implemented changes',
              ],
            },
          ].map((phase, i) => (
            <div key={i} className="p-4 border border-gray-200 dark:border-secondary-700 rounded-lg">
              <h4 className="font-semibold text-secondary-900 dark:text-white mb-3">
                {phase.phase}: {phase.title}
              </h4>
              <ul className="space-y-2">
                {phase.items.map((item, j) => (
                  <li key={j} className="flex items-center gap-2 text-secondary-700 dark:text-gray-300">
                    <div className="w-2 h-2 bg-primary-700 rounded-full"></div>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      {/* Disclaimer */}
      <div className="card bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-900">
        <p className="text-sm text-blue-900 dark:text-blue-200">
          <strong>Note:</strong> These insights are generated by machine learning algorithms trained on
          historical data and industry benchmarks. We recommend validating recommendations with your
          product and business teams before implementation.
        </p>
      </div>
    </div>
  )
}
