import React from 'react'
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
import { PiggyBank, Target, TrendingUp } from 'lucide-react'

const savingsData = [
  { month: 'Jan', goalAmount: 1000, saved: 850 },
  { month: 'Feb', goalAmount: 1000, saved: 1200 },
  { month: 'Mar', goalAmount: 1000, saved: 1400 },
  { month: 'Apr', goalAmount: 1500, saved: 1800 },
  { month: 'May', goalAmount: 1500, saved: 2100 },
  { month: 'Jun', goalAmount: 1500, saved: 2400 },
]

const savingsGoals = [
  {
    id: 1,
    name: 'Summer European Trip',
    target: '$5,000',
    saved: '$3,500',
    progress: 70,
    deadline: '2024-07-01',
  },
  {
    id: 2,
    name: 'Asia Adventure',
    target: '$8,000',
    saved: '$2,400',
    progress: 30,
    deadline: '2024-10-01',
  },
  {
    id: 3,
    name: 'Caribbean Cruise',
    target: '$6,500',
    saved: '$4,100',
    progress: 63,
    deadline: '2024-12-15',
  },
]

export default function SavingsOverviewPage() {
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
              <h3 className="text-3xl font-bold text-secondary-900 dark:text-white">$2.4M</h3>
              <p className="text-xs text-green-600 mt-2">+12.5% from last month</p>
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
              <h3 className="text-3xl font-bold text-secondary-900 dark:text-white">584</h3>
              <p className="text-xs text-blue-600 mt-2">24 completed this month</p>
            </div>
            <div className="p-3 bg-blue-100 dark:bg-blue-900 rounded-lg">
              <Target size={24} className="text-blue-600" />
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-secondary-500 text-sm font-medium mb-2">Avg Monthly Savings</p>
              <h3 className="text-3xl font-bold text-secondary-900 dark:text-white">$385</h3>
              <p className="text-xs text-primary-700 mt-2">+8.3% increase</p>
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
            Savings Trend
          </h3>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={savingsData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Line
                type="monotone"
                dataKey="goalAmount"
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
            Goals Distribution
          </h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={savingsGoals}>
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
          Top Savings Goals
        </h3>
        <div className="space-y-6">
          {savingsGoals.map((goal) => (
            <div key={goal.id} className="p-4 border border-gray-200 dark:border-secondary-700 rounded-lg">
              <div className="flex items-start justify-between mb-3">
                <h4 className="font-semibold text-secondary-900 dark:text-white">{goal.name}</h4>
                <span className="badge badge-info text-xs">
                  Deadline: {goal.deadline}
                </span>
              </div>

              <div className="flex items-center justify-between mb-3 text-sm">
                <span className="text-secondary-600 dark:text-gray-400">{goal.saved} / {goal.target}</span>
                <span className="font-semibold text-secondary-900 dark:text-white">
                  {goal.progress}%
                </span>
              </div>

              <div className="w-full bg-gray-200 dark:bg-secondary-700 rounded-full h-2">
                <div
                  className="bg-primary-700 h-2 rounded-full transition-all"
                  style={{ width: `${goal.progress}%` }}
                ></div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
