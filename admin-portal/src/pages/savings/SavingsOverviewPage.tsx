import React from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts'
import { PiggyBank, Target, TrendingUp, Loader2 } from 'lucide-react'
import { savingsApi } from '../../services/api'

function formatKES(amount: number): string {
  return `KES ${amount.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export default function SavingsOverviewPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['savings'],
    queryFn: () => savingsApi.list(),
  })

  const goals = data?.data ?? []

  const totalSaved = goals.reduce((sum: number, g: any) => sum + (g.current_amount ?? 0), 0)
  const activeGoals = goals.filter((g: any) => g.status === 'active')
  const avgSaved = activeGoals.length > 0
    ? activeGoals.reduce((sum: number, g: any) => sum + (g.current_amount ?? 0), 0) / activeGoals.length
    : 0

  const chartData = goals.map((g: any) => ({
    name: g.name,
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
      <div>
        <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">Savings</h1>
        <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
          Monitor and manage user savings goals
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="card">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-secondary-500 text-sm font-medium mb-2">Total Savings</p>
              <h3 className="text-3xl font-bold text-secondary-900 dark:text-white">
                {formatKES(totalSaved)}
              </h3>
              <p className="text-xs text-green-600 mt-2">{goals.length} goals total</p>
            </div>
            <div className="p-3 bg-green-100 dark:bg-green-900 rounded-lg">
              <PiggyBank size={24} className="text-green-600" />
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-secondary-500 text-sm font-medium mb-2">Active Goals</p>
              <h3 className="text-3xl font-bold text-secondary-900 dark:text-white">
                {activeGoals.length}
              </h3>
              <p className="text-xs text-blue-600 mt-2">
                {goals.filter((g: any) => g.status === 'completed').length} completed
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
              <p className="text-secondary-500 text-sm font-medium mb-2">Avg Saved per Goal</p>
              <h3 className="text-3xl font-bold text-secondary-900 dark:text-white">
                {formatKES(avgSaved)}
              </h3>
              <p className="text-xs text-primary-700 mt-2">Across active goals</p>
            </div>
            <div className="p-3 bg-primary-100 dark:bg-primary-900 rounded-lg">
              <TrendingUp size={24} className="text-primary-700" />
            </div>
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
            Target vs Saved
          </h3>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis />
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
            Goals Progress
          </h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="progress" fill="#0f766e" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Savings Goals */}
      <div className="card">
        <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
          Savings Goals
        </h3>
        {goals.length === 0 ? (
          <p className="text-secondary-500 dark:text-gray-400 text-center py-8">
            No savings goals found.
          </p>
        ) : (
          <div className="space-y-6">
            {goals.map((goal: any) => {
              const progress = goal.target_amount > 0
                ? Math.round((goal.current_amount / goal.target_amount) * 100)
                : 0
              return (
                <div key={goal.id} className="p-4 border border-gray-200 dark:border-secondary-700 rounded-lg">
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <h4 className="font-semibold text-secondary-900 dark:text-white">{goal.name}</h4>
                      <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
                        User: {goal.user_id} | Status: {goal.status} | Currency: {goal.currency}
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
                    <span className="font-semibold text-secondary-900 dark:text-white">
                      {progress}%
                    </span>
                  </div>

                  <div className="w-full bg-gray-200 dark:bg-secondary-700 rounded-full h-2">
                    <div
                      className="bg-primary-700 h-2 rounded-full transition-all"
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
