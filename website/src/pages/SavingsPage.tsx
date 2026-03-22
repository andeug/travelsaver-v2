import React, { useState, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, AreaChart, Area,
} from 'recharts'
import {
  Plus, Target, Calendar, Loader2, X, TrendingUp, ArrowUpRight,
  ArrowDownLeft, Wallet, ChevronDown, ChevronUp, Percent,
  PiggyBank, Award, Sparkles, ArrowRight, MapPin,
  CheckCircle, AlertCircle, Zap,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { savingsApi, walletApi, destinationsApi } from '../services/api'
import { Breadcrumbs } from '../components/shared/Breadcrumbs'
import { TestimonialsCarousel } from '../components/shared/TestimonialsCarousel'
import { ErrorState } from '../components/shared/EmptyState'
import { SEOHead } from '../components/shared/SEOHead'

const savingsTestimonials = [
  {
    name: 'Amina Wanjiku',
    role: 'Teacher',
    content: 'I never thought I could afford a trip abroad, but TravelSaver\'s savings goals helped me put away a little each month. Six months later, I was in Zanzibar!',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=amina',
    rating: 5,
    destination: 'Zanzibar, Tanzania',
  },
  {
    name: 'James Mwangi',
    role: 'Accountant',
    content: 'The automatic savings feature is brilliant. I set it and forget it. My savings grew faster than I expected, and the interest is a nice bonus.',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=james',
    rating: 5,
    destination: 'Naivasha, Kenya',
  },
  {
    name: 'Grace Achieng',
    role: 'Nurse',
    content: 'Group savings changed everything for our friend group. We all contributed and went on the best trip of our lives together.',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=grace',
    rating: 5,
    destination: 'Diani Beach, Kenya',
  },
  {
    name: 'Peter Kamau',
    role: 'Freelancer',
    content: 'Tracking my progress towards my savings goal kept me motivated. The visual charts and milestones make saving feel rewarding.',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=peter',
    rating: 5,
    destination: 'Maasai Mara, Kenya',
  },
]

export function SavingsPage() {
  const queryClient = useQueryClient()
  const [showNewGoal, setShowNewGoal] = useState(false)
  const [showDeposit, setShowDeposit] = useState<string | null>(null)
  const [showWithdraw, setShowWithdraw] = useState<string | null>(null)
  const [depositAmount, setDepositAmount] = useState(500)
  const [withdrawAmount, setWithdrawAmount] = useState(0)
  const [expandedGoal, setExpandedGoal] = useState<string | null>(null)
  const [goalFilter, setGoalFilter] = useState<'all' | 'active' | 'completed'>('all')

  const [newGoalForm, setNewGoalForm] = useState({
    name: '',
    description: '',
    target_amount: '',
    deadline: '',
    auto_save: false,
    auto_save_amount: '',
    auto_save_frequency: 'monthly',
  })

  const { data: goalsData, isLoading, isError: goalsError, refetch: refetchGoals } = useQuery({
    queryKey: ['savings'],
    queryFn: () => savingsApi.list(),
  })

  const { data: walletData } = useQuery({
    queryKey: ['wallet-balance'],
    queryFn: () => walletApi.balance(),
  })

  const { data: destinationsData } = useQuery({
    queryKey: ['featured-destinations'],
    queryFn: () => destinationsApi.featured(),
  })

  const walletBalance = walletData?.data?.balance ?? 0
  const destRaw = destinationsData?.data
  const featuredDestinations = Array.isArray(destRaw)
    ? destRaw
    : Array.isArray(destRaw?.items)
    ? destRaw.items
    : []

  const createGoalMutation = useMutation({
    mutationFn: (data: { name: string; description: string; target_amount: number; target_date?: string; auto_save_enabled?: boolean; auto_save_amount?: number; auto_save_frequency?: string }) =>
      savingsApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['savings'] })
      setShowNewGoal(false)
      setNewGoalForm({ name: '', description: '', target_amount: '', deadline: '', auto_save: false, auto_save_amount: '', auto_save_frequency: 'monthly' })
    },
  })

  const depositMutation = useMutation({
    mutationFn: ({ id, amount }: { id: string; amount: number }) =>
      savingsApi.deposit(id, { amount }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['savings'] })
      queryClient.invalidateQueries({ queryKey: ['wallet-balance'] })
      setShowDeposit(null)
      setDepositAmount(500)
    },
    onError: () => {
      // Error is displayed inline via depositMutation.isError
    },
  })

  const withdrawMutation = useMutation({
    mutationFn: ({ id, amount }: { id: string; amount: number }) =>
      savingsApi.withdraw(id, { amount }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['savings'] })
      queryClient.invalidateQueries({ queryKey: ['wallet-balance'] })
      setShowWithdraw(null)
      setWithdrawAmount(0)
    },
    onError: () => {
      // Error is displayed inline via withdrawMutation.isError
    },
  })

  const goalsRaw = goalsData?.data
  const rawGoalItems = Array.isArray(goalsRaw)
    ? goalsRaw
    : Array.isArray(goalsRaw?.items)
    ? goalsRaw.items
    : []
  // Normalize backend field names: target_date → deadline, is_completed → status
  const goals = rawGoalItems.map((g: any) => ({
    ...g,
    deadline: g.deadline ?? g.target_date ?? null,
    status: g.status ?? (g.is_completed ? 'completed' : 'active'),
  }))

  const COLORS = ['#0F766E', '#10B981', '#F59E0B', '#6366F1', '#EC4899', '#EF4444']
  const GRADIENT_COLORS = [
    'from-teal-500 to-emerald-500',
    'from-emerald-500 to-green-500',
    'from-amber-500 to-orange-500',
    'from-indigo-500 to-purple-500',
    'from-pink-500 to-rose-500',
    'from-red-500 to-orange-500',
  ]

  // Filter goals
  const filteredGoals = useMemo(() => {
    return goals.filter((g: any) => {
      if (goalFilter === 'completed') return (g.current_amount || 0) >= (g.target_amount || 1)
      if (goalFilter === 'active') return (g.current_amount || 0) < (g.target_amount || 1)
      return true
    })
  }, [goals, goalFilter])

  // Analytics
  const stats = useMemo(() => {
    const totalSaved = goals.reduce((sum: number, g: any) => sum + (g.current_amount || 0), 0)
    const totalTarget = goals.reduce((sum: number, g: any) => sum + (g.target_amount || 0), 0)
    const completedGoals = goals.filter((g: any) => (g.current_amount || 0) >= (g.target_amount || 1)).length
    const completionRate = goals.length > 0 ? Math.round((completedGoals / goals.length) * 100) : 0
    const avgProgress = goals.length > 0
      ? Math.round(goals.reduce((sum: number, g: any) => {
          const p = g.target_amount > 0 ? (g.current_amount / g.target_amount) * 100 : 0
          return sum + Math.min(p, 100)
        }, 0) / goals.length)
      : 0
    const overallProgress = totalTarget > 0 ? Math.round((totalSaved / totalTarget) * 100) : 0

    // Simulated interest (0.5% monthly on total saved)
    const monthlyInterest = Math.round(totalSaved * 0.005)
    const dailyInterest = Math.round(totalSaved * 0.005 / 30)
    const yearlyInterest = monthlyInterest * 12

    return { totalSaved, totalTarget, completedGoals, completionRate, avgProgress, overallProgress, monthlyInterest, dailyInterest, yearlyInterest }
  }, [goals])

  const pieData = goals
    .filter((g: any) => (g.current_amount || 0) > 0)
    .map((goal: any) => ({
      name: goal.name,
      value: goal.current_amount || 0,
    }))

  const savingsHistory = useMemo(() => {
    if (goals.length === 0) return [{ date: 'No data', amount: 0 }]
    const monthMap: Record<string, number> = {}
    goals.forEach((goal: any) => {
      const dateObj = new Date(goal.created_at || Date.now())
      const monthKey = dateObj.toLocaleString('default', { month: 'short' })
      monthMap[monthKey] = (monthMap[monthKey] || 0) + (goal.current_amount || 0)
    })
    const entries = Object.entries(monthMap).map(([date, amount]) => ({ date, amount }))
    return entries.length > 0 ? entries : [{ date: 'Now', amount: stats.totalSaved }]
  }, [goals, stats.totalSaved])

  // Projected completion data for expanded goal
  const getProjectionData = (goal: any) => {
    const current = goal.current_amount || 0
    const target = goal.target_amount || 0
    const remaining = Math.max(0, target - current)
    const deadline = goal.deadline ? new Date(goal.deadline) : null
    const now = new Date()
    const monthsLeft = deadline
      ? Math.max(1, Math.ceil((deadline.getTime() - now.getTime()) / (1000 * 60 * 60 * 24 * 30)))
      : 6
    const monthlyNeeded = remaining / monthsLeft

    const data = []
    let running = current
    for (let i = 0; i <= monthsLeft && i <= 12; i++) {
      const d = new Date(now)
      d.setMonth(d.getMonth() + i)
      data.push({
        month: d.toLocaleString('default', { month: 'short' }),
        projected: Math.min(Math.round(running), target),
        target,
      })
      running += monthlyNeeded
    }
    return data
  }

  const [formError, setFormError] = useState<string | null>(null)

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)
    if (!newGoalForm.name.trim()) { setFormError('Goal name is required.'); return }
    const targetAmount = Number(newGoalForm.target_amount)
    if (!targetAmount || targetAmount <= 0) { setFormError('Target amount must be a positive number.'); return }
    if (newGoalForm.deadline) {
      const deadlineDate = new Date(newGoalForm.deadline)
      const today = new Date()
      today.setHours(0, 0, 0, 0)
      if (deadlineDate < today) { setFormError('Deadline must be a future date.'); return }
    }
    if (newGoalForm.auto_save && (!Number(newGoalForm.auto_save_amount) || Number(newGoalForm.auto_save_amount) <= 0)) {
      setFormError('Auto-save amount must be a positive number.'); return
    }
    createGoalMutation.mutate({
      name: newGoalForm.name.trim(),
      description: newGoalForm.description,
      target_amount: targetAmount,
      target_date: newGoalForm.deadline || undefined,
      ...(newGoalForm.auto_save && {
        auto_save_enabled: true,
        auto_save_amount: Number(newGoalForm.auto_save_amount) || 0,
        auto_save_frequency: newGoalForm.auto_save_frequency || 'monthly',
      }),
    })
  }

  // Circular progress component
  const CircularProgress = ({ progress, size = 80, strokeWidth = 8, color = '#0F766E' }: {
    progress: number; size?: number; strokeWidth?: number; color?: string
  }) => {
    const radius = (size - strokeWidth) / 2
    const circumference = 2 * Math.PI * radius
    const offset = circumference - (Math.min(progress, 100) / 100) * circumference

    return (
      <svg width={size} height={size} className="transform -rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#e5e7eb"
          strokeWidth={strokeWidth}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 1.5, ease: 'easeOut' }}
        />
      </svg>
    )
  }

  if (goalsError && !isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 py-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <ErrorState
            title="Couldn't load savings goals"
            message="We had trouble loading your savings data. Please check your connection and try again."
            onRetry={() => refetchGoals()}
          />
        </div>
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 py-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="animate-pulse space-y-6">
            <div className="flex justify-between">
              <div className="space-y-3">
                <div className="h-10 w-48 bg-gray-200 dark:bg-gray-700 rounded" />
                <div className="h-5 w-72 bg-gray-200 dark:bg-gray-700 rounded" />
              </div>
              <div className="h-12 w-32 bg-gray-200 dark:bg-gray-700 rounded-lg" />
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-28 bg-gray-200 dark:bg-gray-700 rounded-xl" />
              ))}
            </div>
            <div className="grid lg:grid-cols-2 gap-6">
              <div className="h-80 bg-gray-200 dark:bg-gray-700 rounded-xl" />
              <div className="h-80 bg-gray-200 dark:bg-gray-700 rounded-xl" />
            </div>
            <div className="grid md:grid-cols-3 gap-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-64 bg-gray-200 dark:bg-gray-700 rounded-xl" />
              ))}
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 py-8 md:py-12">
      <SEOHead title="Savings Goals | TravelSaver" description="Set and track travel savings goals. Deposit, withdraw, and watch your progress." />
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <Breadcrumbs />
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="flex flex-col md:flex-row md:justify-between md:items-center gap-4 mb-8"
        >
          <div>
            <h1 className="text-3xl md:text-4xl font-bold mb-2 dark:text-white">Savings Goals</h1>
            <p className="text-lg text-gray-600 dark:text-gray-300">Track your travel savings and reach your destinations faster</p>
          </div>
          <button
            onClick={() => setShowNewGoal(true)}
            className="btn-primary flex items-center gap-2 self-start md:self-auto group"
          >
            <Plus className="w-5 h-5 group-hover:rotate-90 transition-transform" />
            New Goal
          </button>
        </motion.div>

        {/* Overview Stats */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8"
        >
          <motion.div
            whileHover={{ y: -3 }}
            className="card p-5 col-span-2 lg:col-span-1 bg-gradient-to-br from-teal-600 to-emerald-600 text-white relative overflow-hidden"
          >
            <div className="absolute -top-4 -right-4 w-16 h-16 bg-white/10 rounded-full" />
            <div className="flex items-center gap-2 mb-2">
              <PiggyBank className="w-5 h-5 text-teal-100" />
              <p className="text-sm text-teal-100 font-medium">Total Saved</p>
            </div>
            <p className="text-2xl md:text-3xl font-bold">KES {stats.totalSaved.toLocaleString()}</p>
            {stats.totalTarget > 0 && (
              <div className="mt-2">
                <div className="flex justify-between text-xs text-teal-100 mb-1">
                  <span>Overall Progress</span>
                  <span>{stats.overallProgress}%</span>
                </div>
                <div className="w-full h-1.5 bg-white/20 rounded-full">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.min(stats.overallProgress, 100)}%` }}
                    transition={{ duration: 1, delay: 0.3 }}
                    className="h-full bg-white rounded-full"
                  />
                </div>
              </div>
            )}
          </motion.div>
          {[
            { icon: Target, label: 'Total Target', value: `KES ${stats.totalTarget.toLocaleString()}`, color: 'text-teal-600' },
            { icon: Sparkles, label: 'Interest Earned', value: `KES ${stats.monthlyInterest.toLocaleString()}`, subtext: `~KES ${stats.dailyInterest}/day`, color: 'text-amber-600' },
            { icon: Award, label: 'Goals', value: goals.length.toString(), subtext: `${stats.completedGoals} completed`, color: 'text-purple-600' },
            { icon: Percent, label: 'Avg Progress', value: `${stats.avgProgress}%`, color: 'text-teal-600' },
          ].map((stat, index) => {
            const Icon = stat.icon
            return (
              <motion.div
                key={index}
                whileHover={{ y: -3 }}
                className="card p-5 hover:shadow-card-lg transition-all"
              >
                <div className="flex items-center gap-2 mb-2">
                  <Icon className="w-5 h-5 text-gray-400" />
                  <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">{stat.label}</p>
                </div>
                <p className={`text-xl md:text-2xl font-bold ${stat.color}`}>{stat.value}</p>
                {stat.subtext && <p className="text-xs text-gray-400 mt-0.5">{stat.subtext}</p>}
              </motion.div>
            )
          })}
        </motion.div>

        {/* Charts Row */}
        <div className="grid lg:grid-cols-2 gap-6 mb-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="card p-6"
          >
            <h3 className="text-lg font-bold mb-4 dark:text-white">Savings Growth</h3>
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={savingsHistory}>
                <defs>
                  <linearGradient id="savingsGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0F766E" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#0F766E" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip
                  contentStyle={{ borderRadius: '12px', border: '1px solid #e5e7eb' }}
                  formatter={(value: number) => `KES ${value.toLocaleString()}`}
                />
                <Area type="monotone" dataKey="amount" stroke="#0F766E" fill="url(#savingsGrad)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="card p-6"
          >
            <h3 className="text-lg font-bold mb-4 dark:text-white">Distribution by Goal</h3>
            {pieData.length > 0 ? (
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={95}
                    fill="#8884d8"
                    dataKey="value"
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                  >
                    {pieData.map((_entry: any, index: number) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ borderRadius: '12px', border: '1px solid #e5e7eb' }}
                    formatter={(value: number) => `KES ${value.toLocaleString()}`}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex flex-col items-center justify-center h-[260px] text-gray-400">
                <PiggyBank className="w-10 h-10 mb-2 text-gray-300" />
                <p className="text-sm">No savings data to display</p>
                <button
                  onClick={() => setShowNewGoal(true)}
                  className="text-teal-600 text-sm font-semibold mt-2"
                >
                  Create your first goal
                </button>
              </div>
            )}
          </motion.div>
        </div>

        {/* Interest Tracker */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.15 }}
          className="card p-6 mb-8 bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-900/20 dark:to-orange-900/20 border-amber-100 dark:border-amber-800"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <motion.div
                animate={{ rotate: [0, 10, -10, 0] }}
                transition={{ duration: 2, repeat: Infinity, repeatDelay: 3 }}
                className="w-12 h-12 bg-amber-100 rounded-xl flex items-center justify-center"
              >
                <Sparkles className="w-6 h-6 text-amber-600" />
              </motion.div>
              <div>
                <h3 className="font-bold text-lg dark:text-white">Interest Tracker</h3>
                <p className="text-sm text-gray-600 dark:text-gray-300">Earn 0.5% monthly interest on your savings</p>
              </div>
            </div>
            <div className="flex gap-6 md:gap-8">
              {[
                { period: 'Daily', amount: stats.dailyInterest },
                { period: 'Monthly', amount: stats.monthlyInterest },
                { period: 'Yearly (est)', amount: stats.yearlyInterest },
              ].map((item) => (
                <div key={item.period} className="text-center">
                  <p className="text-xs text-gray-500 dark:text-gray-400">{item.period}</p>
                  <p className="text-lg font-bold text-amber-600">+KES {item.amount.toLocaleString()}</p>
                </div>
              ))}
            </div>
          </div>
        </motion.div>

        {/* Goals Section */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-2xl font-bold dark:text-white">Your Goals</h2>
            <div className="flex bg-gray-100 dark:bg-gray-800 rounded-lg p-0.5">
              {[
                { key: 'all', label: `All (${goals.length})` },
                { key: 'active', label: 'Active' },
                { key: 'completed', label: 'Completed' },
              ].map(({ key, label }) => (
                <button
                  key={key}
                  onClick={() => setGoalFilter(key as any)}
                  className={`px-4 py-2 rounded-md text-sm font-semibold transition-all ${
                    goalFilter === key
                      ? 'bg-white dark:bg-gray-700 text-teal-600 shadow-sm'
                      : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredGoals.length === 0 && goals.length === 0 && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="card p-12 text-center"
            >
              <div className="w-20 h-20 rounded-full bg-teal-50 dark:bg-teal-900/30 flex items-center justify-center mx-auto mb-4">
                <Target className="w-10 h-10 text-teal-300" />
              </div>
              <h3 className="text-xl font-bold mb-2 dark:text-white">No savings goals yet</h3>
              <p className="text-gray-600 dark:text-gray-300 mb-6 max-w-md mx-auto">
                Create your first savings goal to start tracking your progress toward your dream trip.
              </p>
              <button
                onClick={() => setShowNewGoal(true)}
                className="btn-primary inline-flex items-center gap-2"
              >
                <Plus className="w-5 h-5" />
                Create Your First Goal
              </button>

              {/* Destination suggestions */}
              {featuredDestinations.length > 0 && (
                <div className="mt-8 pt-8 border-t dark:border-gray-700">
                  <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">Or save for one of these popular destinations</p>
                  <div className="flex gap-3 justify-center flex-wrap">
                    {featuredDestinations.slice(0, 3).map((dest: any) => (
                      <button
                        key={dest.id}
                        onClick={() => {
                          setNewGoalForm({
                            ...newGoalForm,
                            name: `${dest.name} Trip`,
                            description: `Saving for a trip to ${dest.name}, ${dest.country}`,
                            target_amount: String((dest.price_from || 5000) * 7),
                          })
                          setShowNewGoal(true)
                        }}
                        className="flex items-center gap-2 px-4 py-2 bg-teal-50 text-teal-700 rounded-xl text-sm font-semibold hover:bg-teal-100 transition-colors"
                      >
                        <MapPin className="w-4 h-4" />
                        {dest.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {filteredGoals.length === 0 && goals.length > 0 && (
            <div className="card p-8 text-center">
              <p className="text-gray-500 dark:text-gray-400">No {goalFilter} goals found.</p>
            </div>
          )}

          {/* Goals as cards with circular progress */}
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredGoals.map((goal: any, index: number) => {
              const progress = goal.target_amount > 0
                ? (goal.current_amount / goal.target_amount) * 100
                : 0
              const isComplete = progress >= 100
              const daysLeft = goal.deadline
                ? Math.max(0, Math.ceil((new Date(goal.deadline).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24)))
                : 0
              const gradientColor = GRADIENT_COLORS[index % GRADIENT_COLORS.length]
              const color = COLORS[index % COLORS.length]
              const isExpanded = expandedGoal === goal.id
              const remaining = Math.max(0, (goal.target_amount || 0) - (goal.current_amount || 0))

              return (
                <motion.div
                  key={goal.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: index * 0.05 }}
                  layout
                  className={`card overflow-hidden transition-all hover:shadow-card-lg ${isExpanded ? 'md:col-span-2 lg:col-span-3' : ''}`}
                >
                  {/* Top gradient strip */}
                  <div className={`h-1.5 bg-gradient-to-r ${gradientColor}`} />

                  <div className="p-6">
                    {/* Header with circular progress */}
                    <div className="flex items-start gap-4 mb-4">
                      <div className="relative flex-shrink-0">
                        <CircularProgress progress={progress} size={70} color={color} />
                        <div className="absolute inset-0 flex items-center justify-center">
                          {isComplete ? (
                            <CheckCircle className="w-5 h-5 text-emerald-500" />
                          ) : (
                            <span className="text-sm font-bold">{Math.round(progress)}%</span>
                          )}
                        </div>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-lg font-bold truncate">{goal.name}</h3>
                          {isComplete && (
                            <span className="badge-success text-xs flex-shrink-0">Complete</span>
                          )}
                        </div>
                        <p className="text-sm text-gray-500 dark:text-gray-400 truncate">{goal.description}</p>
                        <div className="mt-2">
                          <p className="text-xl font-bold text-teal-600">
                            KES {(goal.current_amount || 0).toLocaleString()}
                          </p>
                          <p className="text-xs text-gray-400">of KES {(goal.target_amount || 0).toLocaleString()}</p>
                        </div>
                      </div>
                    </div>

                    {/* Progress bar */}
                    <div className="mb-4">
                      <div className="w-full h-2 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.min(progress, 100)}%` }}
                          transition={{ duration: 1, delay: index * 0.1 }}
                          className={`h-full rounded-full bg-gradient-to-r ${gradientColor}`}
                        />
                      </div>
                    </div>

                    {/* Quick stats */}
                    <div className="flex gap-4 mb-4 text-xs">
                      <div className="flex items-center gap-1 text-gray-500 dark:text-gray-400">
                        <Calendar className="w-3.5 h-3.5" />
                        {goal.deadline ? (daysLeft > 0 ? `${daysLeft}d left` : 'Past deadline') : 'No deadline'}
                      </div>
                      {!isComplete && remaining > 0 && (
                        <div className="flex items-center gap-1 text-teal-600">
                          <Target className="w-3.5 h-3.5" />
                          KES {remaining.toLocaleString()} to go
                        </div>
                      )}
                      <div className="flex items-center gap-1 text-emerald-600">
                        <Sparkles className="w-3.5 h-3.5" />
                        +KES {Math.round((goal.current_amount || 0) * 0.005).toLocaleString()}/mo
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex gap-2 mb-3">
                      <button
                        onClick={() => { setShowDeposit(goal.id); setDepositAmount(500) }}
                        disabled={isComplete}
                        className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 bg-teal-50 text-teal-600 rounded-xl text-sm font-semibold hover:bg-teal-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <ArrowDownLeft className="w-4 h-4" />
                        Deposit
                      </button>
                      <button
                        onClick={() => { setShowWithdraw(goal.id); setWithdrawAmount(0) }}
                        disabled={(goal.current_amount || 0) <= 0}
                        className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 rounded-xl text-sm font-semibold hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <ArrowUpRight className="w-4 h-4" />
                        Withdraw
                      </button>
                    </div>

                    {/* Expand/Collapse */}
                    <button
                      onClick={() => setExpandedGoal(isExpanded ? null : goal.id)}
                      className="w-full flex items-center justify-center gap-1 text-xs text-gray-400 hover:text-gray-600 py-1 transition-colors"
                    >
                      {isExpanded ? (
                        <>Less details <ChevronUp className="w-3.5 h-3.5" /></>
                      ) : (
                        <>View details <ChevronDown className="w-3.5 h-3.5" /></>
                      )}
                    </button>

                    {/* Expanded Detail View */}
                    <AnimatePresence>
                      {isExpanded && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.3 }}
                          className="overflow-hidden"
                        >
                          <div className="pt-4 border-t dark:border-gray-700 mt-3 space-y-6">
                            {/* Details Grid */}
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                              <div className="p-3 bg-gray-50 dark:bg-gray-900 rounded-xl">
                                <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">Remaining</p>
                                <p className="font-bold text-sm">
                                  KES {remaining.toLocaleString()}
                                </p>
                              </div>
                              <div className="p-3 bg-gray-50 dark:bg-gray-900 rounded-xl">
                                <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">Deadline</p>
                                <p className="font-bold text-sm">
                                  {goal.deadline ? new Date(goal.deadline).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'N/A'}
                                </p>
                              </div>
                              <div className="p-3 bg-gray-50 dark:bg-gray-900 rounded-xl">
                                <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">Monthly Needed</p>
                                <p className="font-bold text-sm text-teal-600">
                                  KES {daysLeft > 0
                                    ? Math.ceil(remaining / Math.max(1, daysLeft / 30)).toLocaleString()
                                    : '0'}
                                </p>
                              </div>
                              <div className="p-3 bg-gray-50 dark:bg-gray-900 rounded-xl">
                                <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">Interest Earned</p>
                                <p className="font-bold text-sm text-amber-600">
                                  ~KES {Math.round((goal.current_amount || 0) * 0.005).toLocaleString()}/mo
                                </p>
                              </div>
                            </div>

                            {/* Projected Completion Chart */}
                            <div>
                              <h4 className="text-sm font-bold mb-3 flex items-center gap-2">
                                <TrendingUp className="w-4 h-4 text-teal-600" />
                                Projected Completion
                              </h4>
                              <ResponsiveContainer width="100%" height={200}>
                                <AreaChart data={getProjectionData(goal)}>
                                  <defs>
                                    <linearGradient id={`projGrad-${goal.id}`} x1="0" y1="0" x2="0" y2="1">
                                      <stop offset="5%" stopColor={color} stopOpacity={0.2} />
                                      <stop offset="95%" stopColor={color} stopOpacity={0} />
                                    </linearGradient>
                                  </defs>
                                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                                  <YAxis tick={{ fontSize: 11 }} />
                                  <Tooltip
                                    contentStyle={{ borderRadius: '12px', border: '1px solid #e5e7eb' }}
                                    formatter={(value: number) => `KES ${value.toLocaleString()}`}
                                  />
                                  <Area
                                    type="monotone"
                                    dataKey="projected"
                                    stroke={color}
                                    fill={`url(#projGrad-${goal.id})`}
                                    strokeWidth={2}
                                    name="Projected"
                                  />
                                  <Line
                                    type="monotone"
                                    dataKey="target"
                                    stroke="#EF4444"
                                    strokeDasharray="5 5"
                                    strokeWidth={1.5}
                                    dot={false}
                                    name="Target"
                                  />
                                </AreaChart>
                              </ResponsiveContainer>
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </motion.div>
              )
            })}
          </div>
        </div>

        {/* Wallet Balance Reminder */}
        {goals.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="mt-8 card p-6 bg-gradient-to-r from-teal-50 to-emerald-50 dark:from-teal-900/20 dark:to-emerald-900/20 border-teal-100 dark:border-teal-800"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-teal-100 flex items-center justify-center">
                  <Wallet className="w-6 h-6 text-teal-600" />
                </div>
                <div>
                  <p className="text-sm text-gray-600 dark:text-gray-300">Wallet Balance</p>
                  <p className="text-xl font-bold text-teal-600">KES {walletBalance.toLocaleString()}</p>
                </div>
              </div>
              <Link
                to="/wallet"
                className="btn-outline text-sm flex items-center gap-2"
              >
                Go to Wallet <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </motion.div>
        )}
      </div>

      {/* New Goal Modal */}
      <AnimatePresence>
        {showNewGoal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onClick={() => setShowNewGoal(false)}>
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.3 }}
              className="card p-8 max-w-md w-full max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold dark:text-white">Create New Goal</h2>
                <button onClick={() => setShowNewGoal(false)} className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Destination Quick Picks */}
              {featuredDestinations.length > 0 && !newGoalForm.name && (
                <div className="mb-6">
                  <p className="text-sm text-gray-500 dark:text-gray-400 mb-3">Quick picks from popular destinations</p>
                  <div className="flex gap-2 flex-wrap">
                    {featuredDestinations.slice(0, 4).map((dest: any) => (
                      <button
                        key={dest.id}
                        onClick={() => setNewGoalForm({
                          ...newGoalForm,
                          name: `${dest.name} Trip`,
                          description: `Saving for a trip to ${dest.name}, ${dest.country}`,
                          target_amount: String((dest.price_from || 5000) * 7),
                        })}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-teal-50 text-teal-700 rounded-lg text-xs font-semibold hover:bg-teal-100 transition-colors"
                      >
                        <MapPin className="w-3 h-3" />
                        {dest.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <form onSubmit={handleAddGoal} className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Goal Name</label>
                  <input
                    type="text"
                    placeholder="e.g., Maldives Getaway"
                    className="input-field"
                    required
                    value={newGoalForm.name}
                    onChange={(e) => setNewGoalForm({ ...newGoalForm, name: e.target.value })}
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Description</label>
                  <input
                    type="text"
                    placeholder="What's the trip about?"
                    className="input-field"
                    required
                    value={newGoalForm.description}
                    onChange={(e) => setNewGoalForm({ ...newGoalForm, description: e.target.value })}
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Target Amount (KES)</label>
                  <div className="grid grid-cols-4 gap-2 mb-3">
                    {[10000, 25000, 50000, 100000].map((amount) => (
                      <button
                        key={amount}
                        type="button"
                        onClick={() => setNewGoalForm({ ...newGoalForm, target_amount: String(amount) })}
                        className={`py-2 rounded-xl font-semibold text-xs transition-all ${
                          Number(newGoalForm.target_amount) === amount
                            ? 'bg-teal-600 text-white'
                            : 'bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-600'
                        }`}
                      >
                        {amount / 1000}K
                      </button>
                    ))}
                  </div>
                  <div className="relative">
                    <span className="absolute left-4 top-3 text-lg text-gray-500 dark:text-gray-400">KES</span>
                    <input
                      type="number"
                      placeholder="50000"
                      className="input-field pl-14"
                      required
                      value={newGoalForm.target_amount}
                      onChange={(e) => setNewGoalForm({ ...newGoalForm, target_amount: e.target.value })}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Target Date</label>
                  <input
                    type="date"
                    className="input-field"
                    required
                    min={new Date().toISOString().split('T')[0]}
                    value={newGoalForm.deadline}
                    onChange={(e) => setNewGoalForm({ ...newGoalForm, deadline: e.target.value })}
                  />
                  {newGoalForm.deadline && newGoalForm.target_amount && (
                    <p className="text-xs text-teal-600 mt-1.5 flex items-center gap-1">
                      <Zap className="w-3 h-3" />
                      Save ~KES {Math.ceil(
                        Number(newGoalForm.target_amount) / Math.max(1,
                          Math.ceil((new Date(newGoalForm.deadline).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24 * 30))
                        )
                      ).toLocaleString()}/month to reach your goal
                    </p>
                  )}
                </div>

                {/* Auto-save toggle */}
                <div className="p-4 bg-teal-50 dark:bg-teal-900/20 rounded-xl border border-teal-100 dark:border-teal-800">
                  <label className="flex items-center justify-between cursor-pointer">
                    <div>
                      <p className="font-semibold text-sm dark:text-white">Auto-save</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">Automatically save from your wallet monthly</p>
                    </div>
                    <div className="relative">
                      <input
                        type="checkbox"
                        className="sr-only peer"
                        checked={newGoalForm.auto_save}
                        onChange={(e) => setNewGoalForm({ ...newGoalForm, auto_save: e.target.checked })}
                      />
                      <div className="w-11 h-6 bg-gray-200 dark:bg-gray-700 peer-checked:bg-teal-600 rounded-full transition-colors" />
                      <div className={`absolute left-0.5 top-0.5 w-5 h-5 bg-white rounded-full transition-transform ${newGoalForm.auto_save ? 'translate-x-5' : ''}`} />
                    </div>
                  </label>
                  {newGoalForm.auto_save && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      className="mt-3"
                    >
                      <label className="block text-xs font-semibold mb-1.5">Monthly Amount (KES)</label>
                      <div className="relative">
                        <span className="absolute left-3 top-2 text-sm text-gray-500 dark:text-gray-400">KES</span>
                        <input
                          type="number"
                          placeholder="5000"
                          className="input-field pl-12 py-2 text-sm"
                          value={newGoalForm.auto_save_amount}
                          onChange={(e) => setNewGoalForm({ ...newGoalForm, auto_save_amount: e.target.value })}
                        />
                      </div>
                    </motion.div>
                  )}
                </div>

                {formError && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-700 text-sm">
                    {formError}
                  </div>
                )}

                {createGoalMutation.isError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
                    {(createGoalMutation.error as any)?.response?.data?.detail || 'Failed to create goal. Please try again.'}
                  </div>
                )}

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowNewGoal(false)}
                    disabled={createGoalMutation.isPending}
                    className="flex-1 px-4 py-3 rounded-xl font-semibold border-2 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={createGoalMutation.isPending}
                    className="flex-1 btn-primary flex items-center justify-center gap-2 rounded-xl"
                  >
                    {createGoalMutation.isPending ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Creating...
                      </>
                    ) : (
                      'Create Goal'
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Deposit Modal */}
      <AnimatePresence>
        {showDeposit && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onClick={() => setShowDeposit(null)}>
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.3 }}
              className="card p-8 max-w-md w-full"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold dark:text-white">Deposit to Goal</h2>
                <button onClick={() => setShowDeposit(null)} className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="mb-4 p-3 bg-blue-50 rounded-xl border border-blue-100 text-sm text-blue-700 flex items-center gap-2">
                <Wallet className="w-4 h-4 flex-shrink-0" />
                Source: Wallet (KES {walletBalance.toLocaleString()})
              </div>

              <div className="mb-6">
                <label className="block text-sm font-semibold mb-3">Amount (KES)</label>
                <div className="grid grid-cols-4 gap-2 mb-3">
                  {[500, 1000, 5000, 10000].map((amount) => (
                    <button
                      key={amount}
                      onClick={() => setDepositAmount(amount)}
                      className={`py-2.5 rounded-xl font-semibold text-sm transition-all ${
                        depositAmount === amount
                          ? 'bg-teal-600 text-white shadow-md'
                          : 'bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-600'
                      }`}
                    >
                      {amount >= 1000 ? `${amount / 1000}K` : amount}
                    </button>
                  ))}
                </div>
                <div className="relative">
                  <span className="absolute left-4 top-3 text-gray-500 dark:text-gray-400">KES</span>
                  <input
                    type="number"
                    value={depositAmount}
                    onChange={(e) => setDepositAmount(Number(e.target.value))}
                    className="input-field pl-14"
                  />
                </div>
              </div>

              <div className="mb-6 p-4 bg-gradient-to-r from-teal-50 to-emerald-50 rounded-xl border border-teal-100">
                <p className="text-sm text-gray-600 dark:text-gray-300">Deposit Amount</p>
                <p className="text-3xl font-bold text-teal-600">KES {depositAmount?.toLocaleString()}</p>
              </div>

              {depositAmount > 0 && depositAmount < 10 && (
                <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-700 text-sm">
                  Minimum deposit amount is KES 10
                </div>
              )}
              {depositAmount > walletBalance && (
                <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-700 text-sm">
                  Insufficient wallet balance
                </div>
              )}

              {depositMutation.isError && (
                <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
                  {(depositMutation.error as any)?.response?.data?.detail || 'Deposit failed. Please try again.'}
                </div>
              )}

              <div className="flex gap-3">
                <button
                  onClick={() => setShowDeposit(null)}
                  disabled={depositMutation.isPending}
                  className="flex-1 px-4 py-3 rounded-xl font-semibold border-2 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700"
                >
                  Cancel
                </button>
                <button
                  onClick={() => depositMutation.mutate({ id: showDeposit, amount: depositAmount })}
                  disabled={depositMutation.isPending || depositAmount < 10 || depositAmount > walletBalance}
                  className="flex-1 btn-primary flex items-center justify-center gap-2 rounded-xl"
                >
                  {depositMutation.isPending ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Processing...
                    </>
                  ) : (
                    'Deposit'
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Withdraw Modal */}
      <AnimatePresence>
        {showWithdraw && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onClick={() => setShowWithdraw(null)}>
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.3 }}
              className="card p-8 max-w-md w-full"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold dark:text-white">Withdraw from Goal</h2>
                <button onClick={() => setShowWithdraw(null)} className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {(() => {
                const goal = goals.find((g: any) => g.id === showWithdraw)
                const maxWithdraw = goal?.current_amount || 0
                return (
                  <>
                    <div className="mb-4 p-3 bg-amber-50 rounded-xl border border-amber-100 text-sm text-amber-700 flex items-center gap-2">
                      <Wallet className="w-4 h-4 flex-shrink-0" />
                      Destination: Wallet | Available in goal: KES {maxWithdraw.toLocaleString()}
                    </div>

                    <div className="mb-6">
                      <label className="block text-sm font-semibold mb-3">Amount (KES)</label>
                      <div className="relative">
                        <span className="absolute left-4 top-3 text-gray-500 dark:text-gray-400">KES</span>
                        <input
                          type="number"
                          value={withdrawAmount || ''}
                          onChange={(e) => setWithdrawAmount(Math.min(maxWithdraw, Number(e.target.value)))}
                          max={maxWithdraw}
                          placeholder="0"
                          className="input-field pl-14"
                        />
                      </div>
                      <button
                        onClick={() => setWithdrawAmount(maxWithdraw)}
                        className="text-xs text-teal-600 font-semibold mt-2 hover:text-teal-700"
                      >
                        Withdraw all (KES {maxWithdraw.toLocaleString()})
                      </button>
                    </div>

                    <div className="mb-6 p-4 bg-gradient-to-r from-amber-50 to-orange-50 rounded-xl border border-amber-100">
                      <p className="text-sm text-gray-600 dark:text-gray-300">Withdraw Amount</p>
                      <p className="text-3xl font-bold text-amber-600">KES {withdrawAmount?.toLocaleString()}</p>
                    </div>

                    <div className="mb-4 p-3 bg-gray-50 dark:bg-gray-900 rounded-xl text-xs text-gray-500 dark:text-gray-400">
                      <p className="flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5" />
                        Withdrawn funds will be returned to your wallet. No penalties apply.
                      </p>
                    </div>

                    {withdrawAmount > 0 && withdrawAmount < 10 && (
                      <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-700 text-sm">
                        Minimum withdrawal amount is KES 10
                      </div>
                    )}
                    {withdrawAmount > maxWithdraw && (
                      <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-700 text-sm">
                        Amount exceeds available goal balance
                      </div>
                    )}

                    {withdrawMutation.isError && (
                      <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
                        {(withdrawMutation.error as any)?.response?.data?.detail || 'Withdrawal failed. Please try again.'}
                      </div>
                    )}

                    <div className="flex gap-3">
                      <button
                        onClick={() => setShowWithdraw(null)}
                        disabled={withdrawMutation.isPending}
                        className="flex-1 px-4 py-3 rounded-xl font-semibold border-2 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => withdrawMutation.mutate({ id: showWithdraw!, amount: withdrawAmount })}
                        disabled={withdrawMutation.isPending || withdrawAmount < 10 || withdrawAmount > maxWithdraw}
                        className="flex-1 bg-amber-600 hover:bg-amber-700 text-white px-4 py-3 rounded-xl font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                      >
                        {withdrawMutation.isPending ? (
                          <>
                            <Loader2 className="w-5 h-5 animate-spin" />
                            Processing...
                          </>
                        ) : (
                          'Withdraw'
                        )}
                      </button>
                    </div>
                  </>
                )
              })()}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Testimonials */}
      <TestimonialsCarousel
        testimonials={savingsTestimonials}
        title="Savers Who Made It Happen"
        subtitle="Hear from people who reached their travel goals through smart saving."
      />
    </div>
  )
}
