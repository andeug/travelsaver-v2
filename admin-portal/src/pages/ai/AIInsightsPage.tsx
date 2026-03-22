import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Brain, TrendingUp, AlertCircle, Lightbulb, ArrowRight, Loader2, X, CheckCircle, Target, BarChart3 } from 'lucide-react'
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
  const [selectedInsight, setSelectedInsight] = useState<any>(null)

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
                      <button
                        onClick={() => setSelectedInsight(insight)}
                        className="btn-primary flex items-center gap-2 text-sm"
                      >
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
      {/* Insight Detail Modal */}
      {selectedInsight && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-secondary-800 rounded-2xl w-full max-w-2xl max-h-[85vh] overflow-y-auto p-6">
            <div className="flex justify-between items-start mb-6">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-primary-100 dark:bg-primary-900 rounded-lg">
                  <Brain size={24} className="text-primary-700" />
                </div>
                <div>
                  <h2 className="text-xl font-bold dark:text-white">{selectedInsight.title}</h2>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-xs font-semibold text-secondary-500 uppercase">{selectedInsight.category || selectedInsight.insight_type}</span>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                      selectedInsight.priority === 'high' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'
                    }`}>{selectedInsight.priority || 'medium'}</span>
                  </div>
                </div>
              </div>
              <button onClick={() => setSelectedInsight(null)} className="text-secondary-400 hover:text-secondary-600">
                <X size={24} />
              </button>
            </div>

            {/* Description */}
            <div className="mb-6">
              <h3 className="text-sm font-semibold text-secondary-500 uppercase mb-2">Analysis</h3>
              <p className="text-secondary-700 dark:text-gray-300 leading-relaxed">{selectedInsight.description}</p>
            </div>

            {/* Key Metrics */}
            <div className="grid grid-cols-3 gap-4 mb-6">
              <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-xl text-center">
                <BarChart3 className="w-6 h-6 text-blue-600 mx-auto mb-2" />
                <p className="text-xs text-blue-600 font-semibold">Confidence</p>
                <p className="text-lg font-bold text-blue-700">{selectedInsight.confidence || '85%'}</p>
              </div>
              <div className="p-4 bg-green-50 dark:bg-green-900/20 rounded-xl text-center">
                <Target className="w-6 h-6 text-green-600 mx-auto mb-2" />
                <p className="text-xs text-green-600 font-semibold">Impact</p>
                <p className="text-lg font-bold text-green-700">{selectedInsight.impact || 'High'}</p>
              </div>
              <div className="p-4 bg-purple-50 dark:bg-purple-900/20 rounded-xl text-center">
                <TrendingUp className="w-6 h-6 text-purple-600 mx-auto mb-2" />
                <p className="text-xs text-purple-600 font-semibold">Type</p>
                <p className="text-lg font-bold text-purple-700 capitalize">{selectedInsight.insight_type || 'trend'}</p>
              </div>
            </div>

            {/* Recommendations */}
            <div className="mb-6">
              <h3 className="text-sm font-semibold text-secondary-500 uppercase mb-3">Recommended Actions</h3>
              <div className="space-y-2">
                {(selectedInsight.recommendations || [
                  'Review the data patterns identified in this insight',
                  'Discuss findings with relevant team members',
                  'Create an action plan based on the priority level',
                  'Monitor metrics after implementing changes',
                ]).map((rec: string, i: number) => (
                  <div key={i} className="flex items-start gap-3 p-3 bg-gray-50 dark:bg-secondary-700 rounded-lg">
                    <CheckCircle className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
                    <p className="text-sm text-secondary-700 dark:text-gray-300">{rec}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Meta */}
            <div className="flex items-center justify-between pt-4 border-t border-gray-200 dark:border-secondary-700">
              <p className="text-xs text-secondary-500">
                Generated: {selectedInsight.created_at ? new Date(selectedInsight.created_at).toLocaleString() : 'N/A'}
              </p>
              <button onClick={() => setSelectedInsight(null)} className="btn-secondary text-sm">Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
