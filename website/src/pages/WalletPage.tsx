import React, { useState, useMemo } from 'react'
import { motion } from 'framer-motion'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { Plus, Send, Download, TrendingUp, Clock, CheckCircle, AlertCircle, Loader2 } from 'lucide-react'
import { walletApi } from '../services/api'

export function WalletPage() {
  const queryClient = useQueryClient()
  const [activeTab, setActiveTab] = useState('overview')
  const [showTopUp, setShowTopUp] = useState(false)
  const [topUpAmount, setTopUpAmount] = useState(500)

  const { data: walletData, isLoading: walletLoading } = useQuery({
    queryKey: ['wallet'],
    queryFn: () => walletApi.get(),
  })

  const { data: balanceData, isLoading: balanceLoading } = useQuery({
    queryKey: ['wallet-balance'],
    queryFn: () => walletApi.balance(),
  })

  const { data: transactionsData, isLoading: transactionsLoading } = useQuery({
    queryKey: ['wallet-transactions'],
    queryFn: () => walletApi.transactions({ limit: 20 }),
  })

  const topUpMutation = useMutation({
    mutationFn: (data: { amount: number }) => walletApi.topUp(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wallet'] })
      queryClient.invalidateQueries({ queryKey: ['wallet-balance'] })
      queryClient.invalidateQueries({ queryKey: ['wallet-transactions'] })
      setShowTopUp(false)
      setTopUpAmount(500)
    },
  })

  const wallet = walletData?.data
  const balanceInfo = balanceData?.data
  const transactions = transactionsData?.data || []

  const balance = wallet?.balance ?? balanceInfo?.balance ?? 0
  const currency = wallet?.currency || 'KES'

  // Compute stats from transactions
  const { totalCredits, totalDebits, monthlyData, balanceHistory } = useMemo(() => {
    const txList = Array.isArray(transactions) ? transactions : []

    let credits = 0
    let debits = 0
    const monthlyMap: Record<string, { income: number; expense: number }> = {}
    const balHist: { date: string; balance: number }[] = []

    let runningBalance = balance

    txList.forEach((tx: any) => {
      if (tx.type === 'credit') {
        credits += tx.amount
      } else {
        debits += tx.amount
      }

      const dateObj = new Date(tx.created_at || tx.date)
      const monthKey = dateObj.toLocaleString('default', { month: 'short' })
      if (!monthlyMap[monthKey]) {
        monthlyMap[monthKey] = { income: 0, expense: 0 }
      }
      if (tx.type === 'credit') {
        monthlyMap[monthKey].income += tx.amount
      } else {
        monthlyMap[monthKey].expense += tx.amount
      }

      const dateLabel = dateObj.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
      balHist.push({ date: dateLabel, balance: runningBalance })
      runningBalance += tx.type === 'debit' ? tx.amount : -tx.amount
    })

    const monthlyArr = Object.entries(monthlyMap).map(([month, data]) => ({
      month,
      income: data.income,
      expense: data.expense,
    }))

    return {
      totalCredits: credits,
      totalDebits: debits,
      monthlyData: monthlyArr.length > 0 ? monthlyArr : [{ month: 'No data', income: 0, expense: 0 }],
      balanceHistory: balHist.length > 0 ? balHist.reverse() : [{ date: 'Now', balance }],
    }
  }, [transactions, balance])

  const monthlyAverage = transactions.length > 0
    ? Math.round((totalCredits + totalDebits) / Math.max(1, new Set(
        (Array.isArray(transactions) ? transactions : []).map((tx: any) => {
          const d = new Date(tx.created_at || tx.date)
          return `${d.getFullYear()}-${d.getMonth()}`
        })
      ).size))
    : 0

  const isLoading = walletLoading || balanceLoading || transactionsLoading

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 py-12 flex items-center justify-center">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="flex flex-col items-center gap-4"
        >
          <Loader2 className="w-12 h-12 text-teal-600 animate-spin" />
          <p className="text-gray-600 text-lg">Loading your wallet...</p>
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
          className="mb-12"
        >
          <h1 className="text-4xl font-bold mb-2">My Wallet</h1>
          <p className="text-xl text-gray-600">Manage your TravelSaver account and funds</p>
        </motion.div>

        {/* Balance Card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="mb-12"
        >
          <div className="bg-gradient-brand rounded-2xl shadow-card-lg p-8 md:p-12 text-white">
            <div className="flex justify-between items-start mb-8">
              <div>
                <p className="text-teal-50 mb-2">Available Balance</p>
                <h2 className="text-5xl font-bold">KES {balance?.toLocaleString()}</h2>
              </div>
              <div className="text-right">
                <p className="text-teal-50 mb-1 text-sm">Currency</p>
                <p className="font-mono text-2xl">{currency}</p>
                {wallet?.daily_limit && (
                  <p className="text-teal-50 text-sm mt-1">Daily limit: KES {wallet.daily_limit?.toLocaleString()}</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => setShowTopUp(true)}
                className="flex items-center gap-2 px-6 py-3 bg-white text-teal-600 rounded-lg font-semibold hover:bg-gray-50 transition-colors"
              >
                <Plus className="w-5 h-5" />
                Top Up
              </button>
              <button className="flex items-center gap-2 px-6 py-3 border-2 border-white text-white rounded-lg font-semibold hover:bg-teal-700 transition-colors">
                <Send className="w-5 h-5" />
                Transfer
              </button>
              <button className="flex items-center gap-2 px-6 py-3 border-2 border-white text-white rounded-lg font-semibold hover:bg-teal-700 transition-colors">
                <Download className="w-5 h-5" />
                Withdraw
              </button>
            </div>
          </div>
        </motion.div>

        {/* Stats Grid */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1 }}
          className="grid md:grid-cols-3 gap-6 mb-12"
        >
          <div className="card p-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-emerald-100 flex items-center justify-center">
                <TrendingUp className="w-6 h-6 text-emerald-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">Total Credits</p>
                <p className="text-2xl font-bold">KES {totalCredits.toLocaleString()}</p>
              </div>
            </div>
          </div>
          <div className="card p-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center">
                <Download className="w-6 h-6 text-blue-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">Total Spent</p>
                <p className="text-2xl font-bold">KES {totalDebits.toLocaleString()}</p>
              </div>
            </div>
          </div>
          <div className="card p-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-amber-100 flex items-center justify-center">
                <Clock className="w-6 h-6 text-amber-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">Monthly Average</p>
                <p className="text-2xl font-bold">KES {monthlyAverage.toLocaleString()}</p>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Tabs */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
        >
          <div className="flex gap-2 mb-6 border-b">
            <button
              onClick={() => setActiveTab('overview')}
              className={`px-6 py-3 font-semibold border-b-2 transition-colors ${
                activeTab === 'overview'
                  ? 'border-teal-600 text-teal-600'
                  : 'border-transparent text-gray-600 hover:text-gray-800'
              }`}
            >
              Overview
            </button>
            <button
              onClick={() => setActiveTab('transactions')}
              className={`px-6 py-3 font-semibold border-b-2 transition-colors ${
                activeTab === 'transactions'
                  ? 'border-teal-600 text-teal-600'
                  : 'border-transparent text-gray-600 hover:text-gray-800'
              }`}
            >
              Transactions
            </button>
            <button
              onClick={() => setActiveTab('analytics')}
              className={`px-6 py-3 font-semibold border-b-2 transition-colors ${
                activeTab === 'analytics'
                  ? 'border-teal-600 text-teal-600'
                  : 'border-transparent text-gray-600 hover:text-gray-800'
              }`}
            >
              Analytics
            </button>
          </div>

          {/* Overview Tab */}
          {activeTab === 'overview' && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.3 }}
              className="space-y-6"
            >
              <div className="card p-8">
                <h3 className="text-2xl font-bold mb-6">Recent Transactions</h3>
                {Array.isArray(transactions) && transactions.length > 0 ? (
                  <div className="space-y-4">
                    {transactions.slice(0, 5).map((transaction: any) => (
                      <div key={transaction.id} className="flex items-center justify-between p-4 hover:bg-gray-50 rounded-lg transition-colors">
                        <div className="flex items-center gap-4 flex-1">
                          <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                            transaction.type === 'credit' ? 'bg-emerald-100' : 'bg-red-100'
                          }`}>
                            {transaction.type === 'credit' ? (
                              <Plus className={`w-6 h-6 ${transaction.type === 'credit' ? 'text-emerald-600' : 'text-red-600'}`} />
                            ) : (
                              <Download className={`w-6 h-6 ${transaction.type === 'credit' ? 'text-emerald-600' : 'text-red-600'}`} />
                            )}
                          </div>
                          <div className="flex-1">
                            <p className="font-semibold">{transaction.description}</p>
                            <p className="text-sm text-gray-600">
                              {new Date(transaction.created_at || transaction.date).toLocaleDateString()}
                            </p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className={`font-bold text-lg ${transaction.type === 'credit' ? 'text-emerald-600' : 'text-gray-900'}`}>
                            {transaction.type === 'credit' ? '+' : '-'}KES {Math.abs(transaction.amount)?.toLocaleString()}
                          </p>
                          <div className="flex items-center gap-1 text-sm justify-end">
                            {transaction.status === 'completed' ? (
                              <>
                                <CheckCircle className="w-4 h-4 text-emerald-600" />
                                <span className="text-emerald-600">Completed</span>
                              </>
                            ) : (
                              <>
                                <AlertCircle className="w-4 h-4 text-amber-600" />
                                <span className="text-amber-600">Pending</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-gray-500 text-center py-8">No transactions yet.</p>
                )}
              </div>
            </motion.div>
          )}

          {/* Transactions Tab */}
          {activeTab === 'transactions' && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.3 }}
              className="card p-8"
            >
              <h3 className="text-2xl font-bold mb-6">All Transactions</h3>
              {Array.isArray(transactions) && transactions.length > 0 ? (
                <div className="space-y-2">
                  {transactions.map((transaction: any) => (
                    <div key={transaction.id} className="flex items-center justify-between p-4 border-b hover:bg-gray-50 transition-colors">
                      <div className="flex items-center gap-4 flex-1">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                          transaction.type === 'credit' ? 'bg-emerald-100' : 'bg-red-100'
                        }`}>
                          {transaction.type === 'credit' ? (
                            <Plus className="w-6 h-6 text-emerald-600" />
                          ) : (
                            <Download className="w-6 h-6 text-red-600" />
                          )}
                        </div>
                        <div className="flex-1">
                          <p className="font-semibold">{transaction.description}</p>
                          <p className="text-sm text-gray-600">
                            {new Date(transaction.created_at || transaction.date).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className={`font-bold text-lg ${transaction.type === 'credit' ? 'text-emerald-600' : 'text-gray-900'}`}>
                          {transaction.type === 'credit' ? '+' : '-'}KES {Math.abs(transaction.amount)?.toLocaleString()}
                        </p>
                        <span className={`text-xs font-semibold ${transaction.status === 'completed' ? 'text-emerald-600' : 'text-amber-600'}`}>
                          {transaction.status?.toUpperCase()}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-gray-500 text-center py-8">No transactions yet.</p>
              )}
            </motion.div>
          )}

          {/* Analytics Tab */}
          {activeTab === 'analytics' && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.3 }}
              className="space-y-6"
            >
              <div className="card p-8">
                <h3 className="text-2xl font-bold mb-6">Monthly Income vs Expenses</h3>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={monthlyData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="month" />
                    <YAxis />
                    <Tooltip formatter={(value: number) => `KES ${value.toLocaleString()}`} />
                    <Bar dataKey="income" fill="#10B981" name="Income" />
                    <Bar dataKey="expense" fill="#EF4444" name="Expenses" />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="card p-8">
                <h3 className="text-2xl font-bold mb-6">Balance History</h3>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={balanceHistory}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis />
                    <Tooltip formatter={(value: number) => `KES ${value.toLocaleString()}`} />
                    <Line type="monotone" dataKey="balance" stroke="#0F766E" strokeWidth={2} dot={{ fill: '#0F766E', r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </motion.div>
          )}
        </motion.div>
      </div>

      {/* Top Up Modal */}
      {showTopUp && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.3 }}
            className="card p-8 max-w-md w-full"
          >
            <h2 className="text-2xl font-bold mb-6">Top Up Your Wallet</h2>

            <div className="mb-6">
              <label className="block text-sm font-semibold mb-3">Amount</label>
              <div className="flex gap-2 mb-4">
                {[500, 1000, 2500, 5000].map((amount) => (
                  <button
                    key={amount}
                    onClick={() => setTopUpAmount(amount)}
                    className={`flex-1 py-2 rounded-lg font-semibold transition-colors ${
                      topUpAmount === amount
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
                  value={topUpAmount}
                  onChange={(e) => setTopUpAmount(Number(e.target.value))}
                  className="input-field pl-14"
                />
              </div>
            </div>

            <div className="mb-6 p-4 bg-gray-100 rounded-lg">
              <p className="text-sm text-gray-600">Total Amount</p>
              <p className="text-3xl font-bold text-teal-600">KES {topUpAmount?.toLocaleString()}</p>
            </div>

            {topUpMutation.isError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
                {(topUpMutation.error as any)?.response?.data?.detail || 'Top up failed. Please try again.'}
              </div>
            )}

            <div className="flex gap-3">
              <button
                onClick={() => {
                  setShowTopUp(false)
                  setTopUpAmount(500)
                }}
                disabled={topUpMutation.isPending}
                className="flex-1 px-4 py-3 rounded-lg font-semibold border-2 border-gray-300 hover:bg-gray-100"
              >
                Cancel
              </button>
              <button
                onClick={() => topUpMutation.mutate({ amount: topUpAmount })}
                disabled={topUpMutation.isPending || topUpAmount <= 0}
                className="flex-1 btn-primary flex items-center justify-center gap-2"
              >
                {topUpMutation.isPending ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Processing...
                  </>
                ) : (
                  'Complete Top Up'
                )}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  )
}
