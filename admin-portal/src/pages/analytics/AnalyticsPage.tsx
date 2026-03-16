import React from 'react'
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
  Legend,
  ResponsiveContainer,
} from 'recharts'
import { TrendingUp, Users, Zap } from 'lucide-react'

const lineData = [
  { date: 'Mar 1', users: 4200, bookings: 240, revenue: 24000 },
  { date: 'Mar 5', users: 5200, bookings: 320, revenue: 28000 },
  { date: 'Mar 10', users: 6800, bookings: 450, revenue: 35000 },
  { date: 'Mar 15', users: 7200, bookings: 380, revenue: 32000 },
  { date: 'Mar 20', users: 8100, bookings: 520, revenue: 42000 },
  { date: 'Mar 25', users: 9200, bookings: 650, revenue: 48000 },
]

const bookingTypeData = [
  { name: 'Hotel', value: 45, color: '#0f766e' },
  { name: 'Flight', value: 30, color: '#14b8a6' },
  { name: 'Car Rental', value: 15, color: '#99f6e4' },
  { name: 'Package', value: 10, color: '#5ee7d9' },
]

const userSourceData = [
  { source: 'Direct', users: 2400 },
  { source: 'Google', users: 2210 },
  { source: 'Social Media', users: 2290 },
  { source: 'Referral', users: 2000 },
  { source: 'Other', users: 1100 },
]

export default function AnalyticsPage() {
  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">Analytics</h1>
        <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
          Platform performance and user insights
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="card">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-secondary-500 text-sm font-medium mb-2">Page Views</p>
              <h3 className="text-3xl font-bold text-secondary-900 dark:text-white">524.2K</h3>
              <p className="text-xs text-green-600 mt-2">+12.5% from last week</p>
            </div>
            <div className="p-3 bg-blue-100 dark:bg-blue-900 rounded-lg">
              <TrendingUp size={24} className="text-blue-600" />
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-secondary-500 text-sm font-medium mb-2">Conversion Rate</p>
              <h3 className="text-3xl font-bold text-secondary-900 dark:text-white">3.24%</h3>
              <p className="text-xs text-red-600 mt-2">-0.8% from last week</p>
            </div>
            <div className="p-3 bg-green-100 dark:bg-green-900 rounded-lg">
              <Users size={24} className="text-green-600" />
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-secondary-500 text-sm font-medium mb-2">User Engagement</p>
              <h3 className="text-3xl font-bold text-secondary-900 dark:text-white">67.8%</h3>
              <p className="text-xs text-green-600 mt-2">+4.2% from last week</p>
            </div>
            <div className="p-3 bg-primary-100 dark:bg-primary-900 rounded-lg">
              <Zap size={24} className="text-primary-700" />
            </div>
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Line Chart */}
        <div className="card">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
            Key Metrics Trend
          </h3>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={lineData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="date" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Line
                type="monotone"
                dataKey="users"
                stroke="#0f766e"
                strokeWidth={2}
                name="Users"
              />
              <Line
                type="monotone"
                dataKey="bookings"
                stroke="#f59e0b"
                strokeWidth={2}
                name="Bookings"
              />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Booking Types Pie */}
        <div className="card">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
            Booking Distribution
          </h3>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={bookingTypeData}
                cx="50%"
                cy="50%"
                labelLine={false}
                label={({ name, value }) => `${name} ${value}%`}
                outerRadius={80}
                fill="#8884d8"
                dataKey="value"
              >
                {bookingTypeData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* User Acquisition */}
      <div className="card">
        <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
          User Acquisition Sources
        </h3>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={userSourceData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="source" />
            <YAxis />
            <Tooltip />
            <Bar dataKey="users" fill="#0f766e" radius={[8, 8, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Bottom Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {[
          { label: 'Bounce Rate', value: '32.5%', trend: '-2.3%' },
          { label: 'Avg Session', value: '4m 23s', trend: '+0.5s' },
          { label: 'Mobile Traffic', value: '72%', trend: '+5.2%' },
          { label: 'Desktop Traffic', value: '28%', trend: '-5.2%' },
        ].map((stat, i) => (
          <div key={i} className="card">
            <p className="text-secondary-500 text-sm mb-2">{stat.label}</p>
            <p className="text-2xl font-bold text-secondary-900 dark:text-white">
              {stat.value}
            </p>
            <p className="text-xs text-green-600 mt-2">{stat.trend}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
