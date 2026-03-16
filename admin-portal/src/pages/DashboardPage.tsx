import React from 'react'
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts'
import {
  TrendingUp,
  TrendingDown,
  Users,
  Briefcase,
  DollarSign,
  PiggyBank,
  MessageSquare,
  Zap,
  ArrowRight,
} from 'lucide-react'

const revenueData = [
  { month: 'Jan', revenue: 45000, target: 50000 },
  { month: 'Feb', revenue: 52000, target: 50000 },
  { month: 'Mar', revenue: 48000, target: 50000 },
  { month: 'Apr', revenue: 61000, target: 50000 },
  { month: 'May', revenue: 55000, target: 50000 },
  { month: 'Jun', revenue: 67000, target: 50000 },
  { month: 'Jul', revenue: 72000, target: 50000 },
  { month: 'Aug', revenue: 78000, target: 50000 },
  { month: 'Sep', revenue: 85000, target: 50000 },
  { month: 'Oct', revenue: 92000, target: 50000 },
  { month: 'Nov', revenue: 98000, target: 50000 },
  { month: 'Dec', revenue: 105000, target: 50000 },
]

const bookingTrends = [
  { week: 'W1', hotel: 245, flights: 320, car: 180 },
  { week: 'W2', hotel: 301, flights: 290, car: 210 },
  { week: 'W3', hotel: 245, flights: 340, car: 220 },
  { week: 'W4', hotel: 401, flights: 380, car: 280 },
  { week: 'W5', hotel: 315, flights: 350, car: 250 },
]

const recentBookings = [
  {
    id: 'BK001',
    user: 'John Smith',
    destination: 'Paris, France',
    amount: '$2,450',
    status: 'confirmed',
    date: '2024-03-10',
  },
  {
    id: 'BK002',
    user: 'Sarah Johnson',
    destination: 'Tokyo, Japan',
    amount: '$3,200',
    status: 'pending',
    date: '2024-03-10',
  },
  {
    id: 'BK003',
    user: 'Michael Chen',
    destination: 'Barcelona, Spain',
    amount: '$1,850',
    status: 'confirmed',
    date: '2024-03-09',
  },
  {
    id: 'BK004',
    user: 'Emily Davis',
    destination: 'New York, USA',
    amount: '$1,200',
    status: 'cancelled',
    date: '2024-03-09',
  },
  {
    id: 'BK005',
    user: 'David Wilson',
    destination: 'Dubai, UAE',
    amount: '$4,100',
    status: 'confirmed',
    date: '2024-03-08',
  },
]

const supportTickets = [
  { id: 'TK001', user: 'Alice Brown', issue: 'Payment failed', priority: 'high', time: '2h' },
  { id: 'TK002', user: 'Bob Martinez', issue: 'Booking issue', priority: 'medium', time: '4h' },
  { id: 'TK003', user: 'Carol White', issue: 'Refund request', priority: 'high', time: '6h' },
  { id: 'TK004', user: 'Dan Kim', issue: 'Account issue', priority: 'low', time: '1d' },
  { id: 'TK005', user: 'Eve Taylor', issue: 'Guide question', priority: 'low', time: '2d' },
]

const aiInsights = [
  {
    id: 1,
    title: 'Peak Booking Times',
    description: 'Users tend to book Friday-Sunday with 45% higher conversion',
    action: 'Optimize campaigns',
  },
  {
    id: 2,
    title: 'High Churn Risk',
    description: '12% of users show signs of dropping off after first month',
    action: 'Launch retention',
  },
  {
    id: 3,
    title: 'Popular Routes',
    description: 'Europe destinations dominate with 58% of total bookings',
    action: 'Expand content',
  },
  {
    id: 4,
    title: 'Revenue Optimization',
    description: 'Bundled packages show 32% higher margins than single items',
    action: 'Create bundles',
  },
  {
    id: 5,
    title: 'Mobile Growth',
    description: 'Mobile bookings increased 67% YoY, now 72% of traffic',
    action: 'Mobile-first',
  },
]

const KPICard = ({
  icon: Icon,
  label,
  value,
  change,
  isPositive,
}: {
  icon: React.ComponentType<any>
  label: string
  value: string
  change: string
  isPositive: boolean
}) => (
  <div className="card">
    <div className="flex items-start justify-between">
      <div>
        <p className="text-secondary-500 text-sm font-medium mb-2">{label}</p>
        <h3 className="text-3xl font-bold text-secondary-900 dark:text-white">{value}</h3>
        <div className="flex items-center gap-1 mt-2">
          {isPositive ? (
            <TrendingUp size={16} className="text-green-500" />
          ) : (
            <TrendingDown size={16} className="text-red-500" />
          )}
          <span
            className={`text-sm font-semibold ${
              isPositive ? 'text-green-500' : 'text-red-500'
            }`}
          >
            {change}
          </span>
          <span className="text-secondary-500 text-sm">vs last month</span>
        </div>
      </div>
      <div className="p-3 bg-primary-100 dark:bg-primary-900 rounded-lg">
        <Icon size={24} className="text-primary-700" />
      </div>
    </div>
  </div>
)

export default function DashboardPage() {
  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div>
        <h1 className="text-4xl font-bold text-secondary-900 dark:text-white mb-2">
          Dashboard
        </h1>
        <p className="text-secondary-600 dark:text-gray-400">
          Welcome back! Here's your platform overview.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <KPICard
          icon={Users}
          label="Total Users"
          value="24,580"
          change="+12.5%"
          isPositive={true}
        />
        <KPICard
          icon={Briefcase}
          label="Active Bookings"
          value="1,247"
          change="+8.2%"
          isPositive={true}
        />
        <KPICard
          icon={DollarSign}
          label="Revenue (MTD)"
          value="$485,230"
          change="+18.7%"
          isPositive={true}
        />
        <KPICard
          icon={PiggyBank}
          label="Savings Balance"
          value="$1.2M"
          change="-2.1%"
          isPositive={false}
        />
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Revenue Chart */}
        <div className="card lg:col-span-2">
          <div className="mb-6">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white">
              Revenue Trend
            </h3>
            <p className="text-secondary-500 text-sm">Last 12 months</p>
          </div>
          <ResponsiveContainer width="100%" height={300}>
            <AreaChart data={revenueData}>
              <defs>
                <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0f766e" stopOpacity={0.8} />
                  <stop offset="95%" stopColor="#0f766e" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="month" />
              <YAxis />
              <Tooltip />
              <Area
                type="monotone"
                dataKey="revenue"
                stroke="#0f766e"
                fillOpacity={1}
                fill="url(#colorRevenue)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Top Destinations */}
        <div className="card">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
            Top Destinations
          </h3>
          <div className="space-y-3">
            {[
              { name: 'Paris, France', bookings: 245, percentage: 24 },
              { name: 'Tokyo, Japan', bookings: 198, percentage: 20 },
              { name: 'New York, USA', bookings: 156, percentage: 16 },
              { name: 'Barcelona, Spain', bookings: 134, percentage: 14 },
              { name: 'Dubai, UAE', bookings: 109, percentage: 11 },
            ].map((dest) => (
              <div key={dest.name}>
                <div className="flex justify-between mb-1">
                  <span className="text-sm font-medium text-secondary-700 dark:text-gray-300">
                    {dest.name}
                  </span>
                  <span className="text-sm font-semibold text-primary-700">{dest.bookings}</span>
                </div>
                <div className="w-full bg-gray-200 dark:bg-secondary-700 rounded-full h-2">
                  <div
                    className="bg-primary-700 h-2 rounded-full transition-all"
                    style={{ width: `${dest.percentage * 4}%` }}
                  ></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Booking Trends */}
      <div className="card">
        <div className="mb-6">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white">
            Booking Trends
          </h3>
          <p className="text-secondary-500 text-sm">This month by booking type</p>
        </div>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={bookingTrends}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="week" />
            <YAxis />
            <Tooltip />
            <Legend />
            <Bar dataKey="hotel" stackId="a" fill="#0f766e" radius={[8, 8, 0, 0]} />
            <Bar dataKey="flights" stackId="a" fill="#14b8a6" radius={[8, 8, 0, 0]} />
            <Bar dataKey="car" stackId="a" fill="#99f6e4" radius={[8, 8, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Bookings */}
        <div className="card">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white">
              Recent Bookings
            </h3>
            <a href="/bookings" className="text-primary-700 hover:text-primary-800 text-sm font-medium flex items-center gap-1">
              View All <ArrowRight size={16} />
            </a>
          </div>
          <div className="space-y-3">
            {recentBookings.map((booking) => (
              <div
                key={booking.id}
                className="flex items-center justify-between p-3 hover:bg-gray-50 dark:hover:bg-secondary-700 rounded-lg transition-all"
              >
                <div>
                  <p className="font-semibold text-secondary-900 dark:text-white text-sm">
                    {booking.user}
                  </p>
                  <p className="text-xs text-secondary-500 dark:text-gray-400">
                    {booking.destination}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-semibold text-secondary-900 dark:text-white text-sm">
                    {booking.amount}
                  </p>
                  <span
                    className={`badge text-xs ${
                      booking.status === 'confirmed'
                        ? 'badge-success'
                        : booking.status === 'pending'
                          ? 'badge-warning'
                          : 'badge-danger'
                    }`}
                  >
                    {booking.status.charAt(0).toUpperCase() + booking.status.slice(1)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Support Tickets */}
        <div className="card">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white">
              Support Tickets
            </h3>
            <a href="/support/tickets" className="text-primary-700 hover:text-primary-800 text-sm font-medium flex items-center gap-1">
              View All <ArrowRight size={16} />
            </a>
          </div>
          <div className="space-y-3">
            {supportTickets.map((ticket) => (
              <div
                key={ticket.id}
                className="flex items-center justify-between p-3 hover:bg-gray-50 dark:hover:bg-secondary-700 rounded-lg transition-all"
              >
                <div>
                  <p className="font-semibold text-secondary-900 dark:text-white text-sm">
                    {ticket.user}
                  </p>
                  <p className="text-xs text-secondary-500 dark:text-gray-400">{ticket.issue}</p>
                </div>
                <div className="text-right">
                  <span
                    className={`badge text-xs ${
                      ticket.priority === 'high'
                        ? 'badge-danger'
                        : ticket.priority === 'medium'
                          ? 'badge-warning'
                          : 'badge-info'
                    }`}
                  >
                    {ticket.priority.charAt(0).toUpperCase() + ticket.priority.slice(1)}
                  </span>
                  <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
                    {ticket.time} ago
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* AI Insights */}
      <div className="card">
        <div className="flex items-center gap-2 mb-6">
          <Zap size={24} className="text-accent-500" />
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white">AI Insights</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          {aiInsights.map((insight) => (
            <div
              key={insight.id}
              className="p-4 border border-gray-200 dark:border-secondary-700 rounded-lg hover:shadow-md dark:hover:bg-secondary-700 transition-all"
            >
              <h4 className="font-semibold text-secondary-900 dark:text-white text-sm mb-2">
                {insight.title}
              </h4>
              <p className="text-xs text-secondary-600 dark:text-gray-400 mb-4">
                {insight.description}
              </p>
              <button className="text-xs font-medium text-primary-700 hover:text-primary-800 flex items-center gap-1">
                {insight.action} <ArrowRight size={12} />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {[
          { title: 'Create Promotion', icon: '🎯', color: 'blue' },
          { title: 'Export Report', icon: '📊', color: 'green' },
          { title: 'Send Announcement', icon: '📢', color: 'orange' },
          { title: 'System Settings', icon: '⚙️', color: 'purple' },
        ].map((action, i) => (
          <button
            key={i}
            className="card text-center hover:shadow-lg transition-all group"
          >
            <div className="text-4xl mb-3">{action.icon}</div>
            <p className="font-semibold text-secondary-900 dark:text-white text-sm">
              {action.title}
            </p>
          </button>
        ))}
      </div>
    </div>
  )
}
