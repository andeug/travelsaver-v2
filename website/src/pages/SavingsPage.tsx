import React, { useState, useMemo } from 'react'
import { motion } from 'framer-motion'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts'
import { Plus, Target, TrendingUp, Calendar, Check, Loader2 } from 'lucide-react'
import { savingsApi } from '../services/api'

export function SavingsPage() {
  const queryClient = useQueryClient()
  const [showNewGoal, setShowNewGoal] = useState(false)
  const [showDeposit, setShowDeposit] = useState<string | null>(null)
  const [depositAmount, setDepositAmount] = useState(500)

  const [newGoalForm, setNewGoalForm] = useState({
    name: '',
    description: '',
    target_amount: '',
    deadline: '',
  })

  const { data: goalsData, isLoading } = useQuery({
    queryKey: ['savings'],
    queryFn: () => savingsApi.list(),
  })

  const createGoalMutation = useMutation({
    mutationFn: (data: { name: string; description: string; target_amount: number; deadline: string }) =>
      savingsApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['savings'] })
      setShowNewGoal(false)
      setNewGoalForm({ name: '', description: '', target_amount: '', deadline: '' })
    },
  })

  const depositMutation = useMutation({
    mutationFn: ({ id, amount }: { id: string; amount: number }) =>
      savingsApi.deposit(id, { amount }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['savings'] })
      setShowDeposit(null)
      setDepositAmount(500)
    },
  })

  const goals = Array.isArray(goalsData?.data) ? goalsData.data : []

  const COLORS = ['#EC4899', '#10B981', '#F59E0B', '#6366F1', '#8B5CF6', '#EF4444']
  const GRADIENT_COLORS = [
    'from-pink-500 to-rose-500',
    'from-emerald-500 to-teal-500',
    'from-orange-500 to-amber-500',
    'from-indigo-500 to-purple-500',
    'from-violet-500 to-fuchsia-500',
    'from-red-500 to-orange-500',
  ]

  const totalSaved = goals.reduce((sum: number, goal: any) => sum + (goal.current_amount || 0), 0)
  const totalTarget = goals.reduce((sum: number, goal: any) => sum + (goal.target_amount || 0), 0)

  const pieData = goals.map((goal: any) => ({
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
    return entries.length > 0 ? entries : [{ date: 'Now', amount: totalSaved }]
  }, [goals, totalSaved])

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault()
    createGoalMutation.mutate({
      name: newGoalForm.name,
      description: newGoalForm.description,
      target_amount: Number(newGoalForm.target_amount),
      deadline: newGoalForm.deadline,
    })
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 py-12 flex items-center justify-center">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="flex flex-col items-center gap-4"
        >
          <Loader2 className="w-12 h-12 text-teal-600 animate-spin" />
          <p className="text-gray-600 text-lg">Loading your savings goals...</p>
        </motion.div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="flex justify-between items-center mb-12"
        >
          <div>
            <h1 className="text-4xl font-bold mb-2">Savings Goals</h1>
            <p className="text-xl text-gray-600">Track your travel savings and reach your destinations</p>
          </div>
          <button
            onClick={() => setShowNewGoal(true)}
            className="btn-primary flex items-center gap-2"
          >
            <Plus className="w-5 h-5" />
            New Goal
          </button>
        </motion.div>

        {/* Summary Stats */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="grid md:grid-cols-4 gap-6 mb-12"
        >
          <div className="card p-6">
            <p className="text-sm text-gray-600 mb-1">Total Saved</p>
            <p className="text-3xl font-bold text-emerald-600">KES {totalSaved.toLocaleString()}</p>
          </div>
          <div className="card p-6">
            <p className="text-sm text-gray-600 mb-1">Total Target</p>
            <p className="text-3xl font-bold text-teal-600">KES {totalTarget.toLocaleString()}</p>
          </div>
          <div className="card p-6">
            <p className="text-sm text-gray-600 mb-1">Completion Rate</p>
            <p className="text-3xl font-bold text-teal-600">
              {totalTarget > 0 ? Math.round((totalSaved / totalTarget) * 100) : 0}%
            </p>
          </div>
          <div className="card p-6">
            <p className="text-sm text-gray-600 mb-1">Active Goals</p>
            <p className="text-3xl font-bold text-teal-600">{goals.length}</p>
          </div>
        </motion.div>

        {/* Analytics */}
        <div className="grid lg:grid-cols-2 gap-8 mb-12">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="card p-8"
          >
            <h3 className="text-2xl font-bold mb-6">Savings Growth</h3>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={savingsHistory}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" />
                <YAxis />
                <Tooltip formatter={(value: number) => `KES ${value.toLocaleString()}`} />
                <Line type="monotone" dataKey="amount" stroke="#0F766E" strokeWidth={2} dot={{ fill: '#0F766E', r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="card p-8"
          >
            <h3 className="text-2xl font-bold mb-6">Distribution by Goal</h3>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={100}
                  fill="#8884d8"
                  dataKey="value"
                  label
                >
                  {pieData.map((_entry: any, index: number) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(value: number) => `KES ${value.toLocaleString()}`} />
              </PieChart>
            </ResponsiveContainer>
          </motion.div>
        </div>

        {/* Goals */}
        <div className="space-y-6">
          {goals.length === 0 && (
            <div className="card p-12 text-center">
              <Target className="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <h3 className="text-xl font-bold mb-2">No savings goals yet</h3>
              <p className="text-gray-600 mb-6">Create your first savings goal to start tracking your progress.</p>
              <button
                onClick={() => setShowNewGoal(true)}
                className="btn-primary inline-flex items-center gap-2"
              >
                <Plus className="w-5 h-5" />
                Create Your First Goal
              </button>
            </div>
          )}

          {goals.map((goal: any, index: number) => {
            const progress = goal.target_amount > 0
              ? (goal.current_amount / goal.target_amount) * 100
              : 0
            const daysLeft = goal.deadline
              ? Math.max(0, Math.ceil((new Date(goal.deadline).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24)))
              : 0
            const remaining = goal.target_amount - goal.current_amount
            const monthlyNeeded = daysLeft > 0 ? remaining / (daysLeft / 30) : remaining
            const gradientColor = GRADIENT_COLORS[index % GRADIENT_COLORS.length]

            return (
              <motion.div
                key={goal.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: index * 0.1 }}
                className="card p-8"
              >
                <div className="flex items-start justify-between mb-6">
                  <div className="flex items-start gap-4">
                    <div className={`w-12 h-12 rounded-full bg-gradient-to-r ${gradientColor} flex items-center justify-center text-white font-bold text-lg`}>
                      {goal.name?.charAt(0)?.toUpperCase() || 'G'}
                    </div>
                    <div>
                      <h3 className="text-2xl font-bold">{goal.name}</h3>
                      <p className="text-gray-600">{goal.description}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-3xl font-bold text-teal-600">KES {goal.current_amount?.toLocaleString()}</p>
                    <p className="text-gray-600">of KES {goal.target_amount?.toLocaleString()}</p>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="mb-6">
                  <div className="flex justify-between items-center mb-2">
                    <span className="font-semibold text-sm">Progress</span>
                    <span className="text-sm text-gray-600">{Math.round(progress)}%</span>
                  </div>
                  <div className="w-full h-4 bg-gray-200 rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min(progress, 100)}%` }}
                      transition={{ duration: 1, delay: 0.2 }}
                      className={`h-full bg-gradient-to-r ${gradientColor} rounded-full`}
                    />
                  </div>
                </div>

                {/* Details Grid */}
                <div className="grid md:grid-cols-4 gap-4 mb-6 p-4 bg-gray-50 rounded-lg">
                  <div>
                    <p className="text-xs text-gray-600 mb-1">Deadline</p>
                    <p className="font-semibold flex items-center gap-1">
                      <Calendar className="w-4 h-4" />
                      {goal.deadline
                        ? new Date(goal.deadline).toLocaleDateString()
                        : 'No deadline'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-600 mb-1">Days Left</p>
                    <p className="font-semibold">{daysLeft} days</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-600 mb-1">Monthly Target</p>
                    <p className="font-semibold text-emerald-600">KES {monthlyNeeded > 0 ? monthlyNeeded.toFixed(0) : '0'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-600 mb-1">Status</p>
                    <p className="font-semibold flex items-center gap-1 text-emerald-600 capitalize">
                      <Check className="w-4 h-4" />
                      {goal.status || 'Active'}
                    </p>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex gap-3 mt-6 pt-6 border-t">
                  <button
                    onClick={() => {
                      setShowDeposit(goal.id)
                      setDepositAmount(500)
                    }}
                    className="flex-1 px-4 py-2 bg-teal-50 text-teal-600 rounded-lg font-semibold hover:bg-teal-100"
                  >
                    Add Funds
                  </button>
                  <button className="flex-1 px-4 py-2 border-2 border-gray-300 text-gray-700 rounded-lg font-semibold hover:bg-gray-50">
                    View Details
                  </button>
                </div>
              </motion.div>
            )
          })}
        </div>
      </div>

      {/* New Goal Modal */}
      {showNewGoal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.3 }}
            className="card p-8 max-w-md w-full"
          >
            <h2 className="text-2xl font-bold mb-6">Create New Savings Goal</h2>

            <form onSubmit={handleAddGoal} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold mb-2">Goal Name</label>
                <input
                  type="text"
                  placeholder="e.g., Italy Road Trip"
                  className="input-field"
                  required
                  value={newGoalForm.name}
                  onChange={(e) => setNewGoalForm({ ...newGoalForm, name: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-sm font-semibold mb-2">Description</label>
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
                <label className="block text-sm font-semibold mb-2">Target Amount (KES)</label>
                <div className="relative">
                  <span className="absolute left-4 top-3 text-lg text-gray-500">KES</span>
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
                <label className="block text-sm font-semibold mb-2">Target Date</label>
                <input
                  type="date"
                  className="input-field"
                  required
                  value={newGoalForm.deadline}
                  onChange={(e) => setNewGoalForm({ ...newGoalForm, deadline: e.target.value })}
                />
              </div>

              {createGoalMutation.isError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
                  {(createGoalMutation.error as any)?.response?.data?.detail || 'Failed to create goal. Please try again.'}
                </div>
              )}

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowNewGoal(false)
                    setNewGoalForm({ name: '', description: '', target_amount: '', deadline: '' })
                  }}
                  disabled={createGoalMutation.isPending}
                  className="flex-1 px-4 py-3 rounded-lg font-semibold border-2 border-gray-300 hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createGoalMutation.isPending}
                  className="flex-1 btn-primary flex items-center justify-center gap-2"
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

      {/* Deposit Modal */}
      {showDeposit && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.3 }}
            className="card p-8 max-w-md w-full"
          >
            <h2 className="text-2xl font-bold mb-6">Add Funds to Goal</h2>

            <div className="mb-6">
              <label className="block text-sm font-semibold mb-3">Amount (KES)</label>
              <div className="flex gap-2 mb-4">
                {[500, 1000, 2500, 5000].map((amount) => (
                  <button
                    key={amount}
                    onClick={() => setDepositAmount(amount)}
                    className={`flex-1 py-2 rounded-lg font-semibold transition-colors text-sm ${
                      depositAmount === amount
                        ? 'bg-teal-600 text-white'
                        : 'bg-gray-200 hover:bg-gray-300'
                    }`}
                  >
                    KES {amount.toLocaleString()}
                  </button>
                ))}
              </div>
              <div className="relative">
                <span className="absolute left-4 top-3 text-lg text-gray-500">KES</span>
                <input
                  type="number"
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(Number(e.target.value))}
                  className="input-field pl-14"
                />
              </div>
            </div>

            <div className="mb-6 p-4 bg-gray-100 rounded-lg">
              <p className="text-sm text-gray-600">Deposit Amount</p>
              <p className="text-3xl font-bold text-teal-600">KES {depositAmount?.toLocaleString()}</p>
            </div>

            {depositMutation.isError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
                {(depositMutation.error as any)?.response?.data?.detail || 'Deposit failed. Please try again.'}
              </div>
            )}

            <div className="flex gap-3">
              <button
                onClick={() => {
                  setShowDeposit(null)
                  setDepositAmount(500)
                }}
                disabled={depositMutation.isPending}
                className="flex-1 px-4 py-3 rounded-lg font-semibold border-2 border-gray-300 hover:bg-gray-100"
              >
                Cancel
              </button>
              <button
                onClick={() => depositMutation.mutate({ id: showDeposit, amount: depositAmount })}
                disabled={depositMutation.isPending || depositAmount <= 0}
                className="flex-1 btn-primary flex items-center justify-center gap-2"
              >
                {depositMutation.isPending ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Processing...
                  </>
                ) : (
                  'Add Funds'
                )}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  )
}
