import { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts'
import {
  PiggyBank,
  Target,
  TrendingUp,
  Loader2,
  CheckCircle,
  Users,
  Calendar,
  Banknote,
  Download,
} from 'lucide-react'
import { savingsApi } from '../../services/api'

function formatKES(amount: number): string {
  return `KES ${amount.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

const PIE_COLORS = ['#0f766e', '#14b8a6', '#f59e0b', '#ef4444', '#6366f1']

function downloadSavingsCSV(data: any[], filename: string) {
  const headers = ['Goal Name', 'User ID', 'Status', 'Target Amount', 'Current Amount', 'Progress %', 'Currency', 'Interest Earned', 'Deadline', 'Created']
  const rows = data.map((g: any) => {
    const progress = g.target_amount > 0 ? Math.round((g.current_amount / g.target_amount) * 100) : 0
    const status = g.status ?? (g.is_completed ? 'completed' : 'active')
    const deadline = g.deadline ?? g.target_date ?? null
    return [
      g.name ?? '',
      g.user_id ?? '',
      status,
      g.target_amount ?? 0,
      g.current_amount ?? 0,
      `${progress}%`,
      g.currency ?? 'KES',
      g.interest_earned ?? 0,
      deadline ? new Date(deadline).toLocaleDateString() : '',
      g.created_at ? new Date(g.created_at).toLocaleDateString() : '',
    ]
  })
  const escapeCsv = (val: any) => {
    const str = String(val ?? '')
    return str.includes(',') || str.includes('"') ? `"${str.replace(/"/g, '""')}"` : str
  }
  const csv = [headers.join(','), ...rows.map((r: any[]) => r.map(escapeCsv).join(','))].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export default function SavingsOverviewPage() {
  const [dateRange, setDateRange] = useState<'7d' | '30d' | '90d' | 'all'>('30d')

  const { data, isLoading, error } = useQuery({
    queryKey: ['savings'],
    queryFn: () => savingsApi.list(),
  })

  const rawData = data?.data
  const rawGoals = Array.isArray(rawData) ? rawData : (rawData?.items ?? rawData?.data ?? [])
  // Normalize backend field names: is_completed → status, target_date → deadline
  const goals = rawGoals.map((g: any) => ({
    ...g,
    status: g.status ?? (g.is_completed ? 'completed' : 'active'),
    deadline: g.deadline ?? g.target_date ?? null,
  }))

  // Filter by date range
  const filteredGoals = useMemo(() => {
    if (dateRange === 'all') return goals
    const now = new Date()
    const daysMap = { '7d': 7, '30d': 30, '90d': 90 }
    const cutoff = new Date(now.getTime() - daysMap[dateRange] * 24 * 60 * 60 * 1000)
    return goals.filter((g: any) => {
      const created = g.created_at ? new Date(g.created_at) : null
      return created ? created >= cutoff : true
    })
  }, [goals, dateRange])

  // KPI calculations
  const totalSaved = goals.reduce((sum: number, g: any) => sum + (g.current_amount ?? 0), 0)
  const activeGoals = goals.filter((g: any) => g.status === 'active')
  const completedGoals = goals.filter((g: any) => g.status === 'completed')
  const uniqueUsers = new Set(goals.map((g: any) => g.user_id)).size
  const avgSavedPerUser = uniqueUsers > 0 ? totalSaved / uniqueUsers : 0

  // Goal completion rate for pie chart
  const completionData = useMemo(() => {
    const active = goals.filter((g: any) => g.status === 'active').length
    const completed = goals.filter((g: any) => g.status === 'completed').length
    const paused = goals.filter((g: any) => g.status === 'paused').length
    const cancelled = goals.filter((g: any) => g.status === 'cancelled' || g.status === 'failed').length
    const other = goals.length - active - completed - paused - cancelled
    return [
      { name: 'Active', value: active },
      { name: 'Completed', value: completed },
      { name: 'Paused', value: paused },
      { name: 'Cancelled', value: cancelled },
      ...(other > 0 ? [{ name: 'Other', value: other }] : []),
    ].filter((d) => d.value > 0)
  }, [goals])

  // Savings growth chart (last 30 days simulated from goal data)
  const growthData = useMemo(() => {
    const days = dateRange === '7d' ? 7 : dateRange === '90d' ? 90 : 30
    const now = new Date()
    const points: { date: string; savings: number }[] = []
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000)
      const dateStr = d.toLocaleDateString('en-KE', { month: 'short', day: 'numeric' })
      // Accumulate goals created before this date
      const accumulated = goals
        .filter((g: any) => {
          const created = g.created_at ? new Date(g.created_at) : null
          return created ? created <= d : true
        })
        .reduce((sum: number, g: any) => sum + (g.current_amount ?? 0), 0)
      points.push({ date: dateStr, savings: accumulated })
    }
    return points
  }, [goals, dateRange])

  // Top savers
  const topSavers = useMemo(() => {
    const userMap: Record<string, { userId: string; total: number; goalCount: number }> = {}
    goals.forEach((g: any) => {
      const uid = g.user_id ?? 'unknown'
      if (!userMap[uid]) {
        userMap[uid] = { userId: uid, total: 0, goalCount: 0 }
      }
      userMap[uid].total += g.current_amount ?? 0
      userMap[uid].goalCount += 1
    })
    return Object.values(userMap)
      .sort((a, b) => b.total - a.total)
      .slice(0, 10)
  }, [goals])

  // Interest paid summary
  const totalInterest = goals.reduce((sum: number, g: any) => sum + (g.interest_earned ?? 0), 0)
  const totalTarget = goals.reduce((sum: number, g: any) => sum + (g.target_amount ?? 0), 0)

  // Chart data for target vs saved
  const chartData = filteredGoals.map((g: any) => ({
    name: g.name?.length > 15 ? g.name.substring(0, 15) + '...' : g.name,
    target: g.target_amount,
    saved: g.current_amount,
    progress: g.target_amount > 0 ? Math.round((g.current_amount / g.target_amount) * 100) : 0,
  }))

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-96">
        <Loader2 className="animate-spin text-primary-700" size={48} />
      </div>
    )
  }

  if (error) {
    return (
      <div className="card text-center py-12">
        <p className="text-red-600 text-lg mb-2">Failed to load savings data</p>
        <p className="text-secondary-500 dark:text-gray-400 text-sm">
          {(error as Error).message}
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">Savings</h1>
          <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
            Monitor and manage user savings goals
          </p>
        </div>
        {/* Export + Date Range Filter */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => downloadSavingsCSV(goals, `savings-export-${new Date().toISOString().slice(0, 10)}.csv`)}
            className="btn-secondary flex items-center gap-2"
          >
            <Download size={18} />
            Export CSV
          </button>
          <Calendar size={18} className="text-secondary-500" />
          {(['7d', '30d', '90d', 'all'] as const).map((range) => (
            <button
              key={range}
              onClick={() => setDateRange(range)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                dateRange === range
                  ? 'bg-primary-700 text-white'
                  : 'bg-gray-100 dark:bg-secondary-700 text-secondary-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-secondary-600'
              }`}
            >
              {range === 'all' ? 'All Time' : range === '7d' ? '7 Days' : range === '30d' ? '30 Days' : '90 Days'}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="card">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-secondary-500 dark:text-gray-400 text-sm font-medium mb-2">Total Savings</p>
              <h3 className="text-3xl font-bold text-secondary-900 dark:text-white">
                {formatKES(totalSaved)}
              </h3>
              <p className="text-xs text-green-600 mt-2">
                Target: {formatKES(totalTarget)}
              </p>
            </div>
            <div className="p-3 bg-green-100 dark:bg-green-900 rounded-lg">
              <PiggyBank size={24} className="text-green-600" />
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-secondary-500 dark:text-gray-400 text-sm font-medium mb-2">Active Goals</p>
              <h3 className="text-3xl font-bold text-secondary-900 dark:text-white">
                {activeGoals.length}
              </h3>
              <p className="text-xs text-blue-600 mt-2">
                {goals.length} total goals
              </p>
            </div>
            <div className="p-3 bg-blue-100 dark:bg-blue-900 rounded-lg">
              <Target size={24} className="text-blue-600" />
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-secondary-500 dark:text-gray-400 text-sm font-medium mb-2">Completed Goals</p>
              <h3 className="text-3xl font-bold text-secondary-900 dark:text-white">
                {completedGoals.length}
              </h3>
              <p className="text-xs text-green-600 mt-2">
                {goals.length > 0
                  ? `${Math.round((completedGoals.length / goals.length) * 100)}% completion rate`
                  : '0% completion rate'}
              </p>
            </div>
            <div className="p-3 bg-green-100 dark:bg-green-900 rounded-lg">
              <CheckCircle size={24} className="text-green-600" />
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-secondary-500 dark:text-gray-400 text-sm font-medium mb-2">Avg Savings / User</p>
              <h3 className="text-3xl font-bold text-secondary-900 dark:text-white">
                {formatKES(avgSavedPerUser)}
              </h3>
              <p className="text-xs text-primary-700 mt-2">
                {uniqueUsers} unique savers
              </p>
            </div>
            <div className="p-3 bg-primary-100 dark:bg-primary-900 rounded-lg">
              <Users size={24} className="text-primary-700" />
            </div>
          </div>
        </div>
      </div>

      {/* Interest Summary Card */}
      <div className="card">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-yellow-100 dark:bg-yellow-900 rounded-lg">
            <Banknote size={24} className="text-yellow-600" />
          </div>
          <div className="flex-1">
            <p className="text-secondary-500 text-sm font-medium">Total Interest Paid</p>
            <h3 className="text-2xl font-bold text-secondary-900 dark:text-white">
              {formatKES(totalInterest)}
            </h3>
          </div>
          <div className="text-right">
            <p className="text-secondary-500 text-sm font-medium">Avg Interest / Goal</p>
            <p className="text-lg font-bold text-secondary-900 dark:text-white">
              {formatKES(goals.length > 0 ? totalInterest / goals.length : 0)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-secondary-500 text-sm font-medium">Overall Progress</p>
            <p className="text-lg font-bold text-secondary-900 dark:text-white">
              {totalTarget > 0 ? Math.round((totalSaved / totalTarget) * 100) : 0}%
            </p>
          </div>
        </div>
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Savings Growth Chart */}
        <div className="card">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
            <div className="flex items-center gap-2">
              <TrendingUp size={20} className="text-primary-700" />
              Savings Growth
            </div>
          </h3>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={growthData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip formatter={(value: number) => formatKES(value)} />
              <Line
                type="monotone"
                dataKey="savings"
                stroke="#0f766e"
                name="Total Savings"
                strokeWidth={2}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Goal Completion Rate Pie Chart */}
        <div className="card">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
            Goal Completion Rate
          </h3>
          {completionData.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={completionData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={100}
                  paddingAngle={5}
                  dataKey="value"
                  label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                >
                  {completionData.map((_entry, index) => (
                    <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex items-center justify-center h-[300px] text-secondary-500 dark:text-gray-400">
              No data available
            </div>
          )}
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
            Target vs Saved
          </h3>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip formatter={(value: number) => formatKES(value)} />
              <Legend />
              <Line
                type="monotone"
                dataKey="target"
                stroke="#0f766e"
                name="Target"
                strokeDasharray="5 5"
              />
              <Line type="monotone" dataKey="saved" stroke="#14b8a6" name="Saved" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="card">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
            Goals Progress (%)
          </h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip formatter={(value: number) => `${value}%`} />
              <Bar dataKey="progress" fill="#0f766e" radius={[8, 8, 0, 0]} name="Progress %" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Top Savers Table */}
      <div className="card">
        <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
          Top Savers
        </h3>
        {topSavers.length === 0 ? (
          <p className="text-secondary-500 dark:text-gray-400 text-center py-8">
            No savings data available.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 dark:bg-secondary-700 border-b border-gray-200 dark:border-secondary-600">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                    Rank
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                    User ID
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                    Total Saved
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                    Goals
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-secondary-700">
                {topSavers.map((saver, idx) => (
                  <tr
                    key={saver.userId}
                    className="hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all"
                  >
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center justify-center w-8 h-8 rounded-full text-sm font-bold ${
                        idx === 0
                          ? 'bg-yellow-100 text-yellow-700'
                          : idx === 1
                            ? 'bg-gray-200 text-gray-700'
                            : idx === 2
                              ? 'bg-orange-100 text-orange-700'
                              : 'bg-gray-100 text-gray-600'
                      }`}>
                        {idx + 1}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm font-medium text-secondary-900 dark:text-white">
                      {saver.userId}
                    </td>
                    <td className="px-6 py-4 text-right text-sm font-semibold text-green-600">
                      {formatKES(saver.total)}
                    </td>
                    <td className="px-6 py-4 text-right text-sm text-secondary-700 dark:text-gray-300">
                      {saver.goalCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Savings Goals List */}
      <div className="card">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white">
            All Savings Goals
          </h3>
          <span className="text-sm text-secondary-500 dark:text-gray-400">
            Showing {filteredGoals.length} of {goals.length} goals
          </span>
        </div>
        {filteredGoals.length === 0 ? (
          <p className="text-secondary-500 dark:text-gray-400 text-center py-8">
            No savings goals found for the selected period.
          </p>
        ) : (
          <div className="space-y-6">
            {filteredGoals.map((goal: any) => {
              const progress = goal.target_amount > 0
                ? Math.round((goal.current_amount / goal.target_amount) * 100)
                : 0
              return (
                <div key={goal.id} className="p-4 border border-gray-200 dark:border-secondary-700 rounded-lg">
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <h4 className="font-semibold text-secondary-900 dark:text-white">{goal.name}</h4>
                      <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
                        User: {goal.user_id} | Status:{' '}
                        <span className={`font-medium ${
                          goal.status === 'completed' ? 'text-green-600' :
                          goal.status === 'active' ? 'text-blue-600' :
                          'text-secondary-500'
                        }`}>
                          {goal.status}
                        </span>{' '}
                        | Currency: {goal.currency}
                        {goal.interest_earned ? ` | Interest: ${formatKES(goal.interest_earned)}` : ''}
                      </p>
                    </div>
                    {goal.deadline && (
                      <span className="badge badge-info text-xs">
                        Deadline: {new Date(goal.deadline).toLocaleDateString()}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between mb-3 text-sm">
                    <span className="text-secondary-600 dark:text-gray-400">
                      {formatKES(goal.current_amount)} / {formatKES(goal.target_amount)}
                    </span>
                    <span className={`font-semibold ${
                      progress >= 100 ? 'text-green-600' :
                      progress >= 50 ? 'text-blue-600' :
                      'text-secondary-900 dark:text-white'
                    }`}>
                      {progress}%
                    </span>
                  </div>

                  <div className="w-full bg-gray-200 dark:bg-secondary-700 rounded-full h-2">
                    <div
                      className={`h-2 rounded-full transition-all ${
                        progress >= 100 ? 'bg-green-500' :
                        progress >= 50 ? 'bg-primary-700' :
                        'bg-yellow-500'
                      }`}
                      style={{ width: `${Math.min(progress, 100)}%` }}
                    ></div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
