import React, { useState } from 'react'
import { motion } from 'framer-motion'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts'
import { Plus, Target, TrendingUp, Calendar, Check } from 'lucide-react'

export function SavingsPage() {
  const [showNewGoal, setShowNewGoal] = useState(false)
  const [goals, setGoals] = useState([
    {
      id: 1,
      name: 'Paris Trip',
      description: 'Summer vacation to Paris',
      target: 3000,
      saved: 2400,
      deadline: '2026-06-30',
      icon: '🗼',
      color: 'from-pink-500 to-rose-500',
      transactions: [
        { date: '2026-01-15', amount: 500 },
        { date: '2026-02-05', amount: 500 },
        { date: '2026-02-20', amount: 600 },
        { date: '2026-03-10', amount: 800 },
      ]
    },
    {
      id: 2,
      name: 'Bali Adventure',
      description: 'Beach and hiking adventure',
      target: 2500,
      saved: 1200,
      deadline: '2026-08-15',
      icon: '🏝️',
      color: 'from-emerald-500 to-teal-500',
      transactions: [
        { date: '2026-01-20', amount: 400 },
        { date: '2026-02-10', amount: 400 },
        { date: '2026-03-05', amount: 400 },
      ]
    },
    {
      id: 3,
      name: 'Japan Tour',
      description: 'Tokyo, Kyoto, and Osaka',
      target: 4000,
      saved: 800,
      deadline: '2026-11-30',
      icon: '⛩️',
      color: 'from-orange-500 to-amber-500',
      transactions: [
        { date: '2026-01-25', amount: 300 },
        { date: '2026-02-25', amount: 250 },
        { date: '2026-03-15', amount: 250 },
      ]
    },
  ])

  const savingsHistory = [
    { date: 'Jan', amount: 1200 },
    { date: 'Feb', amount: 2050 },
    { date: 'Mar', amount: 4400 },
  ]

  const pieData = goals.map(goal => ({
    name: goal.name,
    value: goal.saved,
  }))

  const COLORS = ['#EC4899', '#10B981', '#F59E0B']

  const totalSaved = goals.reduce((sum, goal) => sum + goal.saved, 0)
  const totalTarget = goals.reduce((sum, goal) => sum + goal.target, 0)

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault()
    setShowNewGoal(false)
    // In real app, would add the new goal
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
            <p className="text-3xl font-bold text-emerald-600">${totalSaved.toLocaleString()}</p>
          </div>
          <div className="card p-6">
            <p className="text-sm text-gray-600 mb-1">Total Target</p>
            <p className="text-3xl font-bold text-teal-600">${totalTarget.toLocaleString()}</p>
          </div>
          <div className="card p-6">
            <p className="text-sm text-gray-600 mb-1">Completion Rate</p>
            <p className="text-3xl font-bold text-teal-600">{Math.round((totalSaved / totalTarget) * 100)}%</p>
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
                <Tooltip />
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
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </motion.div>
        </div>

        {/* Goals */}
        <div className="space-y-6">
          {goals.map((goal, index) => {
            const progress = (goal.saved / goal.target) * 100
            const daysLeft = Math.ceil((new Date(goal.deadline).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24))
            const monthlyNeeded = (goal.target - goal.saved) / (daysLeft / 30)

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
                    <div className="text-4xl">{goal.icon}</div>
                    <div>
                      <h3 className="text-2xl font-bold">{goal.name}</h3>
                      <p className="text-gray-600">{goal.description}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-3xl font-bold text-teal-600">${goal.saved}</p>
                    <p className="text-gray-600">of ${goal.target}</p>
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
                      animate={{ width: `${progress}%` }}
                      transition={{ duration: 1, delay: 0.2 }}
                      className={`h-full bg-gradient-to-r ${goal.color} rounded-full`}
                    />
                  </div>
                </div>

                {/* Details Grid */}
                <div className="grid md:grid-cols-4 gap-4 mb-6 p-4 bg-gray-50 rounded-lg">
                  <div>
                    <p className="text-xs text-gray-600 mb-1">Deadline</p>
                    <p className="font-semibold flex items-center gap-1">
                      <Calendar className="w-4 h-4" />
                      {goal.deadline}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-600 mb-1">Days Left</p>
                    <p className="font-semibold">{daysLeft} days</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-600 mb-1">Monthly Target</p>
                    <p className="font-semibold text-emerald-600">${monthlyNeeded.toFixed(2)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-600 mb-1">Status</p>
                    <p className="font-semibold flex items-center gap-1 text-emerald-600">
                      <Check className="w-4 h-4" />
                      On Track
                    </p>
                  </div>
                </div>

                {/* Transaction History */}
                <div>
                  <h4 className="font-semibold mb-3 flex items-center gap-2">
                    <TrendingUp className="w-4 h-4" />
                    Recent Contributions
                  </h4>
                  <div className="space-y-2">
                    {goal.transactions.map((transaction, idx) => (
                      <div key={idx} className="flex justify-between items-center p-2 text-sm">
                        <span className="text-gray-600">{transaction.date}</span>
                        <span className="font-semibold text-emerald-600">+${transaction.amount}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex gap-3 mt-6 pt-6 border-t">
                  <button className="flex-1 px-4 py-2 bg-teal-50 text-teal-600 rounded-lg font-semibold hover:bg-teal-100">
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
                <input type="text" placeholder="e.g., Italy Road Trip" className="input-field" required />
              </div>

              <div>
                <label className="block text-sm font-semibold mb-2">Description</label>
                <input type="text" placeholder="What's the trip about?" className="input-field" required />
              </div>

              <div>
                <label className="block text-sm font-semibold mb-2">Target Amount</label>
                <div className="relative">
                  <span className="absolute left-4 top-3 text-xl">$</span>
                  <input type="number" placeholder="5000" className="input-field pl-8" required />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold mb-2">Target Date</label>
                <input type="date" className="input-field" required />
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowNewGoal(false)}
                  className="flex-1 px-4 py-3 rounded-lg font-semibold border-2 border-gray-300 hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 btn-primary"
                >
                  Create Goal
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  )
}
