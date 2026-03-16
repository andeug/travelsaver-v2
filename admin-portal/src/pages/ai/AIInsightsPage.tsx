import React from 'react'
import { Brain, TrendingUp, AlertCircle, Lightbulb, ArrowRight } from 'lucide-react'

const mockInsights = [
  {
    id: 1,
    title: 'Peak Booking Times',
    description: 'Users tend to book Friday-Sunday with 45% higher conversion rates during evening hours',
    category: 'Booking Patterns',
    priority: 'high',
    action: 'Optimize Campaigns',
    impact: '+$5,200 potential weekly revenue',
    icon: TrendingUp,
  },
  {
    id: 2,
    title: 'High Churn Risk',
    description: '12% of new users show signs of dropping off after their first month. Target with personalized offers.',
    category: 'User Retention',
    priority: 'high',
    action: 'Launch Retention Campaign',
    impact: 'Save ~180 users/month',
    icon: AlertCircle,
  },
  {
    id: 3,
    title: 'Popular Destination Trend',
    description: 'Europe destinations dominate with 58% of total bookings. Consider expanding content and guides.',
    category: 'Content Strategy',
    priority: 'medium',
    action: 'Expand Guide Network',
    impact: '+25% guide availability',
    icon: Lightbulb,
  },
  {
    id: 4,
    title: 'Revenue Optimization',
    description: 'Bundled packages show 32% higher margins than single items. Recommend bundling more products.',
    category: 'Product Mix',
    priority: 'high',
    action: 'Create Bundle Offers',
    impact: '+$8,500 monthly revenue',
    icon: TrendingUp,
  },
  {
    id: 5,
    title: 'Mobile Growth Momentum',
    description: 'Mobile bookings increased 67% YoY and now represent 72% of traffic. Mobile-first approach critical.',
    category: 'Platform Strategy',
    priority: 'high',
    action: 'Optimize Mobile UX',
    impact: '+15% conversion rate',
    icon: TrendingUp,
  },
  {
    id: 6,
    title: 'Payment Method Preference',
    description: 'Apple Pay and Google Pay usage grew 45% QoQ. Prioritize mobile wallet integration.',
    category: 'Payment',
    priority: 'medium',
    action: 'Prioritize Mobile Wallets',
    impact: '+10% checkout completion',
    icon: Lightbulb,
  },
]

export default function AIInsightsPage() {
  const getPriorityColor = (priority: string) => {
    return priority === 'high'
      ? 'border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-900/20'
      : 'border-yellow-200 dark:border-yellow-900 bg-yellow-50 dark:bg-yellow-900/20'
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
              Our AI detected 6 significant opportunities that could drive $50,000+ in additional
              annual revenue. We recommend prioritizing high-impact items first.
            </p>
            <div className="flex items-center gap-4">
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Confidence Score
                </p>
                <p className="text-2xl font-bold text-primary-700 mt-1">94.2%</p>
              </div>
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Potential Impact
                </p>
                <p className="text-2xl font-bold text-green-600 mt-1">+$50K/year</p>
              </div>
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Implementation Time
                </p>
                <p className="text-2xl font-bold text-blue-600 mt-1">2-4 weeks</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Insights Grid */}
      <div className="space-y-4">
        {mockInsights.map((insight) => {
          const Icon = insight.icon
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
                        insight.priority === 'high' ? 'badge-danger' : 'badge-warning'
                      }`}
                    >
                      {insight.priority.charAt(0).toUpperCase() + insight.priority.slice(1)}
                    </span>
                  </div>

                  <p className="text-secondary-700 dark:text-gray-300 text-sm mb-4">
                    {insight.description}
                  </p>

                  <div className="flex items-center justify-between pt-4 border-t border-gray-200 dark:border-secondary-700">
                    <div>
                      <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                        Potential Impact
                      </p>
                      <p className="text-sm font-bold text-green-600 mt-1">{insight.impact}</p>
                    </div>
                    <button className="btn-primary flex items-center gap-2 text-sm">
                      {insight.action}
                      <ArrowRight size={16} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )
        })}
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
                'Launch peak time booking campaigns',
                'Implement mobile wallet integration',
              ],
            },
            {
              phase: 'Phase 2 (Week 2-3)',
              title: 'Medium Term',
              items: [
                'Develop retention campaign',
                'Create bundled package offers',
              ],
            },
            {
              phase: 'Phase 3 (Week 3-4)',
              title: 'Long Term',
              items: [
                'Expand Europe guide network',
                'Optimize full mobile UX',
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
