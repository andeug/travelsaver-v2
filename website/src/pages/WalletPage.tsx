import { useState, useMemo, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts'
import {
  Plus, Send, TrendingUp, TrendingDown, Clock, CheckCircle, AlertCircle,
  Loader2, X, CreditCard, Smartphone, Wallet, ArrowUpRight, ArrowDownLeft,
  Search, ChevronLeft, ChevronRight, Eye, EyeOff, Receipt,
  Calendar, PiggyBank, ArrowRight, Shield, Zap, Hash, Lock, User, Globe,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { walletApi, searchApi } from '../services/api'
import { Breadcrumbs } from '../components/shared/Breadcrumbs'
import { ErrorState } from '../components/shared/EmptyState'
import { SEOHead } from '../components/shared/SEOHead'

type ModalType = 'topup' | 'send' | 'pay' | null
type ModalStep = 'form' | 'processing' | 'success' | 'error'
type TxFilter = 'all' | 'credit' | 'debit'
type DateRange = 'all' | '7d' | '30d' | '90d' | 'custom'

// Classify backend transaction types into credit/debit
const CREDIT_TYPES = ['top_up', 'refund', 'cashback', 'transfer_in', 'savings_withdraw', 'credit']
const isCredit = (tx: any): boolean => {
  if (CREDIT_TYPES.includes(tx.type)) return true
  // Fallback: positive amount indicates credit
  if (tx.amount > 0 && !['payment', 'transfer_out', 'savings_deposit', 'debit'].includes(tx.type)) return true
  return false
}

export function WalletPage() {
  const queryClient = useQueryClient()
  const [activeTab, setActiveTab] = useState('overview')
  const [activeModal, setActiveModal] = useState<ModalType>(null)
  const [modalStep, setModalStep] = useState<ModalStep>('form')
  const [balanceVisible, setBalanceVisible] = useState(true)

  // Top Up state
  const [topUpAmount, setTopUpAmount] = useState(1000)
  const [topUpMethod, setTopUpMethod] = useState<string>('mpesa')
  const [topUpPhone, setTopUpPhone] = useState('')
  const [cardNumber, setCardNumber] = useState('')
  const [cardExpiry, setCardExpiry] = useState('')
  const [cardCvc, setCardCvc] = useState('')
  const [cardName, setCardName] = useState('')

  // Send Money state
  const [sendEmail, setSendEmail] = useState('')
  const [sendAmount, setSendAmount] = useState(0)
  const [sendDescription, setSendDescription] = useState('')
  const [sendConfirm, setSendConfirm] = useState(false)
  const [recipientSuggestions, setRecipientSuggestions] = useState<{ email: string; name: string }[]>([])
  const [showRecipientDropdown, setShowRecipientDropdown] = useState(false)

  // Pay state
  const [payAmount, setPayAmount] = useState(0)
  const [payDescription, setPayDescription] = useState('')
  const [payBookingRef, setPayBookingRef] = useState('')

  // Transaction filters
  const [txFilter, setTxFilter] = useState<TxFilter>('all')
  const [txSearch, setTxSearch] = useState('')
  const [txPage, setTxPage] = useState(1)
  const [dateRange, setDateRange] = useState<DateRange>('all')
  const [customStart, setCustomStart] = useState('')
  const [customEnd, setCustomEnd] = useState('')
  const TX_PER_PAGE = 10

  const { data: walletData, isLoading: walletLoading, isError: walletError } = useQuery({
    queryKey: ['wallet'],
    queryFn: () => walletApi.get(),
  })

  const { data: balanceData, isLoading: balanceLoading, isError: balanceError } = useQuery({
    queryKey: ['wallet-balance'],
    queryFn: () => walletApi.balance(),
  })

  const { data: transactionsData, isLoading: transactionsLoading, isError: txError } = useQuery({
    queryKey: ['wallet-transactions'],
    queryFn: () => walletApi.transactions({ limit: 200 }),
  })

  const refreshAllWalletData = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['wallet'] })
    queryClient.invalidateQueries({ queryKey: ['wallet-balance'] })
    queryClient.invalidateQueries({ queryKey: ['wallet-transactions'] })
  }, [queryClient])

  const topUpMutation = useMutation({
    mutationFn: (data: { amount: number }) => walletApi.topUp(data),
    onSuccess: () => {
      refreshAllWalletData()
      setModalStep('success')
    },
    onError: () => {
      setModalStep('error')
    },
  })

  const transferMutation = useMutation({
    mutationFn: (data: { recipient_email: string; amount: number; description: string }) =>
      walletApi.transfer(data),
    onSuccess: () => {
      refreshAllWalletData()
      setModalStep('success')
    },
    onError: () => {
      setModalStep('error')
    },
  })

  const payMutation = useMutation({
    mutationFn: (data: { amount: number; description: string; booking_reference?: string }) => walletApi.pay(data),
    onSuccess: () => {
      refreshAllWalletData()
      setModalStep('success')
    },
    onError: () => {
      setModalStep('error')
    },
  })

  const closeModal = useCallback(() => {
    setActiveModal(null)
    setModalStep('form')
    setTopUpAmount(1000)
    setTopUpPhone('')
    setCardNumber('')
    setCardExpiry('')
    setCardCvc('')
    setCardName('')
    setSendEmail('')
    setSendAmount(0)
    setSendDescription('')
    setSendConfirm(false)
    setRecipientSuggestions([])
    setShowRecipientDropdown(false)
    setPayAmount(0)
    setPayDescription('')
    setPayBookingRef('')
  }, [])

  // Recipient email search debounce
  useEffect(() => {
    if (sendEmail.length < 2 || sendEmail.includes('@') && sendEmail.split('@')[1]?.includes('.')) {
      setShowRecipientDropdown(false)
      return
    }
    const timer = setTimeout(async () => {
      try {
        const res = await searchApi.search(sendEmail, 'user')
        const results = res?.data?.results || res?.data || []
        const mapped = results.slice(0, 5).map((r: { email?: string; first_name?: string; last_name?: string; name?: string }) => ({
          email: r.email || '',
          name: r.first_name ? `${r.first_name} ${r.last_name || ''}`.trim() : r.name || r.email || '',
        })).filter((r: { email: string }) => r.email)
        setRecipientSuggestions(mapped)
        setShowRecipientDropdown(mapped.length > 0)
      } catch {
        setRecipientSuggestions([])
        setShowRecipientDropdown(false)
      }
    }, 400)
    return () => clearTimeout(timer)
  }, [sendEmail])

  // Format card number with spaces
  const formatCardNumber = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 16)
    return digits.replace(/(\d{4})(?=\d)/g, '$1 ')
  }

  // Format expiry as MM/YY
  const formatExpiry = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 4)
    if (digits.length >= 3) return `${digits.slice(0, 2)}/${digits.slice(2)}`
    return digits
  }

  const wallet = walletData?.data
  const balanceInfo = balanceData?.data
  const transactionsRaw = transactionsData?.data
  const transactions = Array.isArray(transactionsRaw)
    ? transactionsRaw
    : Array.isArray(transactionsRaw?.items)
    ? transactionsRaw.items
    : []

  const balance = wallet?.balance ?? balanceInfo?.balance ?? 0
  const currency = wallet?.currency || 'KES'

  // Date filter helper
  const getDateCutoff = (range: DateRange): Date | null => {
    const now = new Date()
    switch (range) {
      case '7d': return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
      case '30d': return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
      case '90d': return new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000)
      default: return null
    }
  }

  // Computed analytics
  const analytics = useMemo(() => {
    const txList = Array.isArray(transactions) ? transactions : []
    let totalCredits = 0
    let totalDebits = 0
    const monthlyMap: Record<string, { income: number; expense: number }> = {}
    const dailyMap: Record<string, { income: number; expense: number }> = {}

    txList.forEach((tx: any) => {
      if (isCredit(tx)) {
        totalCredits += tx.amount
      } else {
        totalDebits += tx.amount
      }

      const dateObj = new Date(tx.created_at || tx.date)
      const monthKey = dateObj.toLocaleString('default', { month: 'short' })
      if (!monthlyMap[monthKey]) monthlyMap[monthKey] = { income: 0, expense: 0 }
      if (isCredit(tx)) {
        monthlyMap[monthKey].income += tx.amount
      } else {
        monthlyMap[monthKey].expense += tx.amount
      }

      const dayKey = dateObj.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
      if (!dailyMap[dayKey]) dailyMap[dayKey] = { income: 0, expense: 0 }
      if (isCredit(tx)) {
        dailyMap[dayKey].income += tx.amount
      } else {
        dailyMap[dayKey].expense += tx.amount
      }
    })

    const monthlyData = Object.entries(monthlyMap).map(([month, data]) => ({
      month,
      income: data.income,
      expense: data.expense,
    }))

    const dailyData = Object.entries(dailyMap)
      .slice(-30)
      .map(([date, data]) => ({
        date,
        spending: data.expense,
        income: data.income,
        net: data.income - data.expense,
      }))

    const netChange = totalCredits - totalDebits
    const months = Object.keys(monthlyMap).length || 1
    const txCount = txList.length
    const avgTransaction = txCount > 0 ? Math.round((totalCredits + totalDebits) / txCount) : 0

    return {
      totalCredits,
      totalDebits,
      netChange,
      monthlyAvgSpend: Math.round(totalDebits / months),
      monthlyAvgIncome: Math.round(totalCredits / months),
      monthlyData: monthlyData.length > 0 ? monthlyData : [{ month: 'No data', income: 0, expense: 0 }],
      dailySpending: dailyData.length > 0 ? dailyData : [{ date: 'Today', spending: 0, income: 0, net: 0 }],
      txCount,
      avgTransaction,
    }
  }, [transactions])

  // Filtered transactions with date range
  const filteredTx = useMemo(() => {
    const txList = Array.isArray(transactions) ? transactions : []
    const dateCutoff = getDateCutoff(dateRange)

    return txList.filter((tx: any) => {
      if (txFilter === 'credit' && !isCredit(tx)) return false
      if (txFilter === 'debit' && isCredit(tx)) return false
      if (txSearch) {
        const search = txSearch.toLowerCase()
        const desc = (tx.description || '').toLowerCase()
        if (!desc.includes(search)) return false
      }
      if (dateCutoff) {
        const txDate = new Date(tx.created_at || tx.date)
        if (txDate < dateCutoff) return false
      }
      if (dateRange === 'custom' && customStart && customEnd) {
        const txDate = new Date(tx.created_at || tx.date)
        const start = new Date(customStart)
        const end = new Date(customEnd)
        end.setHours(23, 59, 59)
        if (txDate < start || txDate > end) return false
      }
      return true
    })
  }, [transactions, txFilter, txSearch, dateRange, customStart, customEnd])

  const totalPages = Math.max(1, Math.ceil(filteredTx.length / TX_PER_PAGE))
  const paginatedTx = filteredTx.slice((txPage - 1) * TX_PER_PAGE, txPage * TX_PER_PAGE)

  const isLoading = walletLoading || balanceLoading || transactionsLoading
  const hasError = walletError || balanceError || txError

  if (hasError && !isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 py-12">
      <SEOHead title="My Wallet | TravelSaver" description="Manage your TravelSaver wallet — top up, send money, view transactions." />
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <ErrorState
            title="Couldn't load wallet"
            message="We had trouble loading your wallet data. Please check your connection and try again."
            onRetry={refreshAllWalletData}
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
            <div className="space-y-3">
              <div className="h-10 w-48 bg-gray-200 dark:bg-gray-700 rounded" />
              <div className="h-5 w-64 bg-gray-200 dark:bg-gray-700 rounded" />
            </div>
            <div className="h-56 bg-gray-200 dark:bg-gray-700 rounded-2xl" />
            <div className="grid md:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-24 bg-gray-200 dark:bg-gray-700 rounded-xl" />
              ))}
            </div>
            <div className="h-80 bg-gray-200 dark:bg-gray-700 rounded-xl" />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 py-8 md:py-12">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <Breadcrumbs />
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="mb-8"
        >
          <h1 className="text-3xl md:text-4xl font-bold mb-2 dark:text-white">My Wallet</h1>
          <p className="text-lg text-gray-600 dark:text-gray-300">Manage your TravelSaver funds securely</p>
        </motion.div>

        {/* Large Balance Card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="mb-8"
        >
          <div className="bg-gradient-to-br from-teal-600 via-teal-700 to-emerald-700 rounded-2xl shadow-xl p-6 md:p-10 text-white relative overflow-hidden">
            {/* Decorative elements */}
            <div className="absolute -top-20 -right-20 w-64 h-64 bg-white/5 rounded-full" />
            <div className="absolute -bottom-16 -left-16 w-48 h-48 bg-white/5 rounded-full" />
            <div className="absolute top-1/2 right-1/4 w-32 h-32 bg-white/3 rounded-full" />

            <div className="relative z-10">
              <div className="flex flex-col md:flex-row justify-between items-start gap-6 mb-8">
                <div>
                  <p className="text-teal-100 mb-2 text-sm font-medium uppercase tracking-wider flex items-center gap-2">
                    <Shield className="w-4 h-4" /> Available Balance
                  </p>
                  <div className="flex items-center gap-3">
                    <motion.h2
                      key={balanceVisible ? balance : 'hidden'}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight"
                    >
                      {balanceVisible ? `KES ${balance?.toLocaleString()}` : 'KES ****'}
                    </motion.h2>
                    <button
                      onClick={() => setBalanceVisible(!balanceVisible)}
                      className="p-2 hover:bg-white/10 rounded-lg transition-colors"
                    >
                      {balanceVisible ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                  {wallet?.last_activity && (
                    <p className="text-teal-200 text-sm mt-2">
                      Last activity: {new Date(wallet.last_activity).toLocaleDateString()}
                    </p>
                  )}
                </div>
                <div className="text-right hidden md:block">
                  <p className="text-teal-100 text-sm mb-1">Currency</p>
                  <p className="font-mono text-2xl font-bold">{currency}</p>
                  {wallet?.daily_limit && (
                    <p className="text-teal-200 text-xs mt-1">Daily limit: KES {wallet.daily_limit?.toLocaleString()}</p>
                  )}
                </div>
              </div>

              {/* Action Buttons Row */}
              <div className="flex flex-wrap gap-3">
                <button
                  onClick={() => setActiveModal('topup')}
                  className="flex items-center gap-2 px-6 py-3 bg-white dark:bg-gray-800 text-teal-700 rounded-xl font-semibold hover:bg-gray-50 dark:hover:bg-gray-700 transition-all shadow-lg hover:shadow-xl hover:scale-105"
                >
                  <Plus className="w-5 h-5" />
                  Top Up
                </button>
                <button
                  onClick={() => setActiveModal('send')}
                  className="flex items-center gap-2 px-6 py-3 bg-white/15 backdrop-blur-sm text-white rounded-xl font-semibold hover:bg-white/25 transition-all border border-white/20"
                >
                  <Send className="w-5 h-5" />
                  Send Money
                </button>
                <button
                  onClick={() => setActiveModal('pay')}
                  className="flex items-center gap-2 px-6 py-3 bg-white/15 backdrop-blur-sm text-white rounded-xl font-semibold hover:bg-white/25 transition-all border border-white/20"
                >
                  <CreditCard className="w-5 h-5" />
                  Pay
                </button>
                <button
                  onClick={() => setActiveTab('transactions')}
                  className="flex items-center gap-2 px-6 py-3 bg-white/15 backdrop-blur-sm text-white rounded-xl font-semibold hover:bg-white/25 transition-all border border-white/20"
                >
                  <Receipt className="w-5 h-5" />
                  History
                </button>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Monthly Summary Cards */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8"
        >
          {[
            {
              icon: ArrowDownLeft,
              iconBg: 'bg-emerald-100',
              iconColor: 'text-emerald-600',
              label: 'Total Income',
              value: analytics.totalCredits,
              valueColor: 'text-emerald-600',
            },
            {
              icon: ArrowUpRight,
              iconBg: 'bg-red-100',
              iconColor: 'text-red-600',
              label: 'Total Spent',
              value: analytics.totalDebits,
              valueColor: 'text-red-600',
            },
            {
              icon: analytics.netChange >= 0 ? TrendingUp : TrendingDown,
              iconBg: analytics.netChange >= 0 ? 'bg-teal-100' : 'bg-amber-100',
              iconColor: analytics.netChange >= 0 ? 'text-teal-600' : 'text-amber-600',
              label: 'Net Change',
              value: analytics.netChange,
              valueColor: analytics.netChange >= 0 ? 'text-teal-600' : 'text-amber-600',
              prefix: analytics.netChange >= 0 ? '+' : '',
            },
            {
              icon: Clock,
              iconBg: 'bg-blue-100',
              iconColor: 'text-blue-600',
              label: 'Avg Monthly Spend',
              value: analytics.monthlyAvgSpend,
              valueColor: 'text-blue-600',
            },
          ].map((card, index) => {
            const Icon = card.icon
            return (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 + index * 0.05 }}
                whileHover={{ y: -3 }}
                className="card p-5 hover:shadow-card-lg transition-all"
              >
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl ${card.iconBg} flex items-center justify-center flex-shrink-0`}>
                    <Icon className={`w-5 h-5 ${card.iconColor}`} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-gray-500 dark:text-gray-400 font-medium truncate">{card.label}</p>
                    <p className={`text-lg md:text-xl font-bold ${card.valueColor} truncate`}>
                      {card.prefix || ''}KES {card.value.toLocaleString()}
                    </p>
                  </div>
                </div>
              </motion.div>
            )
          })}
        </motion.div>

        {/* Tabs */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
        >
          <div className="flex gap-1 mb-6 bg-gray-100 dark:bg-gray-800 rounded-xl p-1">
            {['overview', 'transactions', 'analytics'].map((tab) => (
              <button
                key={tab}
                onClick={() => { setActiveTab(tab); setTxPage(1) }}
                className={`flex-1 px-6 py-2.5 rounded-lg font-semibold text-sm capitalize transition-all ${
                  activeTab === tab
                    ? 'bg-white dark:bg-gray-700 text-teal-600 shadow-sm'
                    : 'text-gray-600 dark:text-gray-300 hover:text-gray-800 dark:hover:text-gray-100'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <AnimatePresence mode="wait">
            {/* Overview Tab */}
            {activeTab === 'overview' && (
              <motion.div
                key="overview"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="space-y-6"
              >
                {/* Spending Chart */}
                <div className="card p-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
                    <h3 className="text-lg font-bold dark:text-white">Last 30 Days Activity</h3>
                    <div className="flex items-center gap-4 text-sm">
                      <span className="flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded-full bg-emerald-500" />
                        Income
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded-full bg-teal-600" />
                        Spending
                      </span>
                    </div>
                  </div>
                  <ResponsiveContainer width="100%" height={280}>
                    <AreaChart data={analytics.dailySpending}>
                      <defs>
                        <linearGradient id="colorSpending" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#0F766E" stopOpacity={0.3} />
                          <stop offset="95%" stopColor="#0F766E" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="colorIncome" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10B981" stopOpacity={0.3} />
                          <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip
                        contentStyle={{ borderRadius: '12px', border: '1px solid #e5e7eb' }}
                        formatter={(value: number) => `KES ${value.toLocaleString()}`}
                      />
                      <Area type="monotone" dataKey="income" stroke="#10B981" fill="url(#colorIncome)" strokeWidth={2} name="Income" />
                      <Area type="monotone" dataKey="spending" stroke="#0F766E" fill="url(#colorSpending)" strokeWidth={2} name="Spending" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>

                {/* Quick Actions + Recent Transactions side by side */}
                <div className="grid lg:grid-cols-3 gap-6">
                  {/* Quick Actions */}
                  <div className="card p-6">
                    <h3 className="text-lg font-bold mb-4 dark:text-white">Quick Actions</h3>
                    <div className="space-y-3">
                      <button
                        onClick={() => setActiveModal('topup')}
                        className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-teal-50 dark:hover:bg-teal-900/20 transition-colors group"
                      >
                        <div className="w-10 h-10 rounded-xl bg-teal-100 flex items-center justify-center group-hover:scale-110 transition-transform">
                          <Plus className="w-5 h-5 text-teal-600" />
                        </div>
                        <div className="text-left">
                          <p className="font-semibold text-sm dark:text-white">Top Up Wallet</p>
                          <p className="text-xs text-gray-500 dark:text-gray-400">Add funds via M-Pesa or card</p>
                        </div>
                        <ArrowRight className="w-4 h-4 text-gray-400 ml-auto" />
                      </button>
                      <button
                        onClick={() => setActiveModal('send')}
                        className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors group"
                      >
                        <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center group-hover:scale-110 transition-transform">
                          <Send className="w-5 h-5 text-blue-600" />
                        </div>
                        <div className="text-left">
                          <p className="font-semibold text-sm dark:text-white">Send Money</p>
                          <p className="text-xs text-gray-500 dark:text-gray-400">Transfer to another user</p>
                        </div>
                        <ArrowRight className="w-4 h-4 text-gray-400 ml-auto" />
                      </button>
                      <Link
                        to="/savings"
                        className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-emerald-50 dark:hover:bg-emerald-900/20 transition-colors group"
                      >
                        <div className="w-10 h-10 rounded-xl bg-emerald-100 flex items-center justify-center group-hover:scale-110 transition-transform">
                          <PiggyBank className="w-5 h-5 text-emerald-600" />
                        </div>
                        <div className="text-left">
                          <p className="font-semibold text-sm dark:text-white">Save for a Trip</p>
                          <p className="text-xs text-gray-500 dark:text-gray-400">Start a savings goal</p>
                        </div>
                        <ArrowRight className="w-4 h-4 text-gray-400 ml-auto" />
                      </Link>
                    </div>
                  </div>

                  {/* Recent Transactions */}
                  <div className="card p-6 lg:col-span-2">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-lg font-bold dark:text-white">Recent Transactions</h3>
                      <button
                        onClick={() => setActiveTab('transactions')}
                        className="text-sm text-teal-600 font-semibold hover:text-teal-700 flex items-center gap-1"
                      >
                        View All <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {Array.isArray(transactions) && transactions.length > 0 ? (
                      <div className="space-y-1">
                        {transactions.slice(0, 6).map((transaction: any) => (
                          <motion.div
                            key={transaction.id}
                            whileHover={{ backgroundColor: 'rgba(0,0,0,0.02)' }}
                            className="flex items-center justify-between p-3 rounded-xl transition-colors"
                          >
                            <div className="flex items-center gap-3 flex-1 min-w-0">
                              <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                                isCredit(transaction) ? 'bg-emerald-100' : 'bg-red-100'
                              }`}>
                                {isCredit(transaction) ? (
                                  <ArrowDownLeft className="w-5 h-5 text-emerald-600" />
                                ) : (
                                  <ArrowUpRight className="w-5 h-5 text-red-600" />
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="font-semibold text-sm truncate dark:text-white">{transaction.description}</p>
                                <p className="text-xs text-gray-500 dark:text-gray-400">
                                  {new Date(transaction.created_at || transaction.date).toLocaleDateString('en-GB', {
                                    day: 'numeric', month: 'short', year: 'numeric',
                                  })}
                                </p>
                              </div>
                            </div>
                            <div className="text-right flex-shrink-0 ml-3">
                              <p className={`font-bold text-sm ${isCredit(transaction) ? 'text-emerald-600' : 'text-gray-900 dark:text-white'}`}>
                                {isCredit(transaction) ? '+' : '-'}KES {Math.abs(transaction.amount)?.toLocaleString()}
                              </p>
                              <div className="flex items-center gap-1 text-xs justify-end">
                                {transaction.status === 'completed' ? (
                                  <span className="text-emerald-600 flex items-center gap-0.5">
                                    <CheckCircle className="w-3 h-3" /> Done
                                  </span>
                                ) : (
                                  <span className="text-amber-600 flex items-center gap-0.5">
                                    <AlertCircle className="w-3 h-3" /> Pending
                                  </span>
                                )}
                              </div>
                            </div>
                          </motion.div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-8">
                        <Receipt className="w-10 h-10 text-gray-300 mx-auto mb-2" />
                        <p className="text-gray-500 dark:text-gray-400 text-sm">No transactions yet</p>
                        <button
                          onClick={() => setActiveModal('topup')}
                          className="text-teal-600 text-sm font-semibold mt-2"
                        >
                          Make your first top up
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}

            {/* Transactions Tab */}
            {activeTab === 'transactions' && (
              <motion.div
                key="transactions"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="card p-6"
              >
                <div className="flex flex-col gap-4 mb-6">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <h3 className="text-lg font-bold dark:text-white">Transaction History</h3>
                    <div className="flex gap-2 flex-wrap">
                      {/* Search */}
                      <div className="relative flex-1 md:w-56">
                        <Search className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" />
                        <input
                          type="text"
                          placeholder="Search transactions..."
                          value={txSearch}
                          onChange={(e) => { setTxSearch(e.target.value); setTxPage(1) }}
                          className="input-field pl-9 py-2 text-sm"
                        />
                      </div>
                      {/* Type Filter */}
                      <div className="flex bg-gray-100 dark:bg-gray-800 rounded-lg p-0.5">
                        {[
                          { key: 'all', label: 'All' },
                          { key: 'credit', label: 'Income' },
                          { key: 'debit', label: 'Expense' },
                        ].map(({ key, label }) => (
                          <button
                            key={key}
                            onClick={() => { setTxFilter(key as TxFilter); setTxPage(1) }}
                            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                              txFilter === key
                                ? 'bg-white dark:bg-gray-700 text-teal-600 shadow-sm'
                                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Date Range Filter */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <Calendar className="w-4 h-4 text-gray-400" />
                    <span className="text-sm text-gray-500 dark:text-gray-400 mr-1">Period:</span>
                    {[
                      { key: 'all', label: 'All Time' },
                      { key: '7d', label: 'Last 7 Days' },
                      { key: '30d', label: 'Last 30 Days' },
                      { key: '90d', label: 'Last 90 Days' },
                      { key: 'custom', label: 'Custom' },
                    ].map(({ key, label }) => (
                      <button
                        key={key}
                        onClick={() => { setDateRange(key as DateRange); setTxPage(1) }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                          dateRange === key
                            ? 'bg-teal-100 text-teal-700'
                            : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-600'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {dateRange === 'custom' && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      className="flex gap-3 items-center"
                    >
                      <input
                        type="date"
                        value={customStart}
                        onChange={(e) => { setCustomStart(e.target.value); setTxPage(1) }}
                        className="input-field py-2 text-sm w-auto"
                      />
                      <span className="text-gray-400 text-sm">to</span>
                      <input
                        type="date"
                        value={customEnd}
                        onChange={(e) => { setCustomEnd(e.target.value); setTxPage(1) }}
                        className="input-field py-2 text-sm w-auto"
                      />
                    </motion.div>
                  )}
                </div>

                {/* Results info */}
                <div className="flex items-center justify-between mb-4 text-sm text-gray-500 dark:text-gray-400">
                  <span>{filteredTx.length} transaction{filteredTx.length !== 1 ? 's' : ''} found</span>
                </div>

                {/* Table */}
                {paginatedTx.length > 0 ? (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead>
                          <tr className="border-b dark:border-gray-700 text-left">
                            <th className="pb-3 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase">Type</th>
                            <th className="pb-3 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase">Description</th>
                            <th className="pb-3 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase">Date</th>
                            <th className="pb-3 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase">Status</th>
                            <th className="pb-3 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y dark:divide-gray-700">
                          {paginatedTx.map((tx: any) => (
                            <tr key={tx.id} className="hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
                              <td className="py-3">
                                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                                  isCredit(tx) ? 'bg-emerald-100' : 'bg-red-100'
                                }`}>
                                  {isCredit(tx) ? (
                                    <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
                                  ) : (
                                    <ArrowUpRight className="w-4 h-4 text-red-600" />
                                  )}
                                </div>
                              </td>
                              <td className="py-3">
                                <p className="font-medium text-sm dark:text-white">{tx.description}</p>
                              </td>
                              <td className="py-3 text-sm text-gray-500 dark:text-gray-400">
                                {new Date(tx.created_at || tx.date).toLocaleDateString('en-GB', {
                                  day: 'numeric', month: 'short', year: 'numeric',
                                })}
                              </td>
                              <td className="py-3">
                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${
                                  tx.status === 'completed'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-amber-50 text-amber-700'
                                }`}>
                                  {tx.status === 'completed' ? (
                                    <CheckCircle className="w-3 h-3" />
                                  ) : (
                                    <Clock className="w-3 h-3" />
                                  )}
                                  {tx.status || 'pending'}
                                </span>
                              </td>
                              <td className={`py-3 text-right font-bold text-sm ${
                                isCredit(tx) ? 'text-emerald-600' : 'text-gray-900 dark:text-white'
                              }`}>
                                {isCredit(tx) ? '+' : '-'}KES {Math.abs(tx.amount)?.toLocaleString()}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Pagination */}
                    {totalPages > 1 && (
                      <div className="flex items-center justify-between mt-6 pt-4 border-t dark:border-gray-700">
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                          Showing {(txPage - 1) * TX_PER_PAGE + 1}-{Math.min(txPage * TX_PER_PAGE, filteredTx.length)} of {filteredTx.length}
                        </p>
                        <div className="flex gap-1">
                          <button
                            onClick={() => setTxPage(Math.max(1, txPage - 1))}
                            disabled={txPage === 1}
                            className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          {Array.from({ length: Math.min(5, totalPages) }).map((_, i) => {
                            const page = txPage <= 3 ? i + 1 : txPage - 2 + i
                            if (page < 1 || page > totalPages) return null
                            return (
                              <button
                                key={page}
                                onClick={() => setTxPage(page)}
                                className={`w-8 h-8 rounded-lg text-sm font-semibold transition-colors ${
                                  txPage === page
                                    ? 'bg-teal-600 text-white'
                                    : 'hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300'
                                }`}
                              >
                                {page}
                              </button>
                            )
                          })}
                          <button
                            onClick={() => setTxPage(Math.min(totalPages, txPage + 1))}
                            disabled={txPage === totalPages}
                            className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-center py-12">
                    <Receipt className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                    <p className="text-gray-500 dark:text-gray-400 font-semibold">
                      {txSearch || txFilter !== 'all' || dateRange !== 'all' ? 'No matching transactions found.' : 'No transactions yet.'}
                    </p>
                    {(txSearch || txFilter !== 'all' || dateRange !== 'all') && (
                      <button
                        onClick={() => { setTxSearch(''); setTxFilter('all'); setDateRange('all'); setTxPage(1) }}
                        className="text-teal-600 text-sm font-semibold mt-2"
                      >
                        Clear all filters
                      </button>
                    )}
                  </div>
                )}
              </motion.div>
            )}

            {/* Analytics Tab */}
            {activeTab === 'analytics' && (
              <motion.div
                key="analytics"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="space-y-6"
              >
                {/* Summary Stats */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="card p-5 text-center">
                    <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">Total Transactions</p>
                    <p className="text-2xl font-bold text-teal-600">{analytics.txCount}</p>
                  </div>
                  <div className="card p-5 text-center">
                    <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">Avg Transaction</p>
                    <p className="text-2xl font-bold text-blue-600">KES {analytics.avgTransaction.toLocaleString()}</p>
                  </div>
                  <div className="card p-5 text-center">
                    <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">Avg Monthly Income</p>
                    <p className="text-2xl font-bold text-emerald-600">KES {analytics.monthlyAvgIncome.toLocaleString()}</p>
                  </div>
                  <div className="card p-5 text-center">
                    <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">Avg Monthly Spend</p>
                    <p className="text-2xl font-bold text-red-600">KES {analytics.monthlyAvgSpend.toLocaleString()}</p>
                  </div>
                </div>

                <div className="card p-6">
                  <h3 className="text-lg font-bold mb-4 dark:text-white">Monthly Income vs Expenses</h3>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={analytics.monthlyData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                      <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip
                        contentStyle={{ borderRadius: '12px', border: '1px solid #e5e7eb' }}
                        formatter={(value: number) => `KES ${value.toLocaleString()}`}
                      />
                      <Bar dataKey="income" fill="#10B981" name="Income" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="expense" fill="#EF4444" name="Expenses" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="card p-6">
                  <h3 className="text-lg font-bold mb-4 dark:text-white">Spending Trend (30 Days)</h3>
                  <ResponsiveContainer width="100%" height={300}>
                    <AreaChart data={analytics.dailySpending}>
                      <defs>
                        <linearGradient id="spendGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#EF4444" stopOpacity={0.2} />
                          <stop offset="95%" stopColor="#EF4444" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip
                        contentStyle={{ borderRadius: '12px', border: '1px solid #e5e7eb' }}
                        formatter={(value: number) => `KES ${value.toLocaleString()}`}
                      />
                      <Area type="monotone" dataKey="spending" stroke="#EF4444" fill="url(#spendGradient)" strokeWidth={2} name="Spending" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </div>

      {/* Top Up Modal */}
      <AnimatePresence>
        {activeModal === 'topup' && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onClick={closeModal}>
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.3 }}
              className="card p-8 max-w-md w-full max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Success State */}
              {modalStep === 'success' && (
                <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="text-center py-6">
                  <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
                    <CheckCircle className="w-8 h-8 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <h3 className="text-xl font-bold mb-2 dark:text-white">Top Up Successful!</h3>
                  <p className="text-gray-500 dark:text-gray-400 mb-2">KES {topUpAmount.toLocaleString()} has been added to your wallet.</p>
                  <p className="text-sm text-gray-400 dark:text-gray-500 mb-6">Your balance has been updated.</p>
                  <button onClick={closeModal} className="btn-primary w-full py-3 rounded-xl">Done</button>
                </motion.div>
              )}

              {/* Error State */}
              {modalStep === 'error' && (
                <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="text-center py-6">
                  <div className="w-16 h-16 bg-red-100 dark:bg-red-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
                    <AlertCircle className="w-8 h-8 text-red-600 dark:text-red-400" />
                  </div>
                  <h3 className="text-xl font-bold mb-2 dark:text-white">Top Up Failed</h3>
                  <p className="text-gray-500 dark:text-gray-400 mb-6">
                    {(topUpMutation.error as any)?.response?.data?.detail || 'Something went wrong. Please try again.'}
                  </p>
                  <div className="flex gap-3">
                    <button onClick={closeModal} className="flex-1 px-4 py-3 rounded-xl font-semibold border-2 border-gray-300 dark:border-gray-600 dark:text-white">Close</button>
                    <button onClick={() => setModalStep('form')} className="flex-1 btn-primary py-3 rounded-xl">Try Again</button>
                  </div>
                </motion.div>
              )}

              {/* Processing State */}
              {modalStep === 'processing' && (
                <div className="text-center py-10">
                  <Loader2 className="w-12 h-12 text-teal-600 animate-spin mx-auto mb-4" />
                  <h3 className="text-lg font-bold dark:text-white">Processing Top Up...</h3>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Please wait while we process your payment.</p>
                </div>
              )}

              {/* Form State */}
              {modalStep === 'form' && (
                <>
                  <div className="flex items-center justify-between mb-6">
                    <h2 className="text-2xl font-bold dark:text-white">Top Up Wallet</h2>
                    <button onClick={closeModal} className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg">
                      <X className="w-5 h-5 dark:text-gray-300" />
                    </button>
                  </div>

                  {/* Amount Presets */}
                  <div className="mb-4">
                    <label className="block text-sm font-semibold mb-3 dark:text-gray-200">Select Amount</label>
                    <div className="grid grid-cols-4 gap-2 mb-4">
                      {[500, 1000, 5000, 10000].map((amount) => (
                        <button
                          key={amount}
                          onClick={() => setTopUpAmount(amount)}
                          className={`py-2.5 rounded-xl font-semibold text-sm transition-all ${
                            topUpAmount === amount
                              ? 'bg-teal-600 text-white shadow-md'
                              : 'bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200'
                          }`}
                        >
                          {amount >= 1000 ? `${amount / 1000}K` : amount}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-4 gap-2 mb-4">
                      {[20000, 50000, 100000, 200000].map((amount) => (
                        <button
                          key={amount}
                          onClick={() => setTopUpAmount(amount)}
                          className={`py-2.5 rounded-xl font-semibold text-sm transition-all ${
                            topUpAmount === amount
                              ? 'bg-teal-600 text-white shadow-md'
                              : 'bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200'
                          }`}
                        >
                          {amount / 1000}K
                        </button>
                      ))}
                    </div>
                    <div className="relative">
                      <span className="absolute left-4 top-3 text-gray-500 dark:text-gray-400 font-medium">KES</span>
                      <input
                        type="number"
                        value={topUpAmount}
                        onChange={(e) => setTopUpAmount(Number(e.target.value))}
                        className="input-field pl-14"
                        placeholder="Enter amount"
                        min={10}
                      />
                    </div>
                    {topUpAmount > 0 && topUpAmount < 10 && (
                      <p className="text-xs text-red-500 mt-1">Minimum top-up amount is KES 10</p>
                    )}
                  </div>

                  {/* Payment Method */}
                  <div className="mb-6">
                    <label className="block text-sm font-semibold mb-3 dark:text-gray-200">Payment Method</label>
                    <div className="space-y-2">
                      {[
                        { key: 'mpesa', label: 'M-Pesa', icon: Smartphone, desc: 'Pay via M-Pesa STK Push', badge: 'Instant' },
                        { key: 'pesalink', label: 'PesaLink', icon: Globe, desc: 'Interbank transfer' },
                        { key: 'card', label: 'Debit/Credit Card', icon: CreditCard, desc: 'Visa, Mastercard' },
                        { key: 'bank', label: 'Bank Transfer', icon: Wallet, desc: 'Direct bank transfer' },
                      ].map(({ key, label, icon: Icon, desc, badge }) => (
                        <button
                          key={key}
                          onClick={() => setTopUpMethod(key)}
                          className={`w-full flex items-center gap-3 p-3 rounded-xl border-2 text-left transition-all ${
                            topUpMethod === key
                              ? 'border-teal-600 bg-teal-50 dark:bg-teal-900/20'
                              : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
                          }`}
                        >
                          <Icon className={`w-5 h-5 ${topUpMethod === key ? 'text-teal-600' : 'text-gray-400'}`} />
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <p className="font-semibold text-sm dark:text-gray-200">{label}</p>
                              {badge && (
                                <span className="badge-success text-[10px] py-0 px-1.5">{badge}</span>
                              )}
                            </div>
                            <p className="text-xs text-gray-500 dark:text-gray-400">{desc}</p>
                          </div>
                          {topUpMethod === key && <CheckCircle className="w-5 h-5 text-teal-600" />}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* M-Pesa Phone Input */}
                  {topUpMethod === 'mpesa' && (
                    <div className="mb-6">
                      <label className="block text-sm font-semibold mb-2 dark:text-gray-200">M-Pesa Phone Number</label>
                      <div className="relative">
                        <span className="absolute left-4 top-3 text-gray-500 dark:text-gray-400">+254</span>
                        <input
                          type="tel"
                          placeholder="7XX XXX XXX"
                          value={topUpPhone}
                          onChange={(e) => setTopUpPhone(e.target.value.replace(/\D/g, '').slice(0, 9))}
                          className="input-field pl-16"
                        />
                      </div>
                      <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">You will receive an STK push on this number</p>
                    </div>
                  )}

                  {/* Card Input Fields */}
                  {topUpMethod === 'card' && (
                    <div className="mb-6 space-y-4">
                      <div>
                        <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Cardholder Name</label>
                        <div className="relative">
                          <User className="absolute left-3 top-3 w-4 h-4 text-gray-400" />
                          <input
                            type="text"
                            placeholder="Name on card"
                            value={cardName}
                            onChange={(e) => setCardName(e.target.value)}
                            className="input-field pl-10"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Card Number</label>
                        <div className="relative">
                          <CreditCard className="absolute left-3 top-3 w-4 h-4 text-gray-400" />
                          <input
                            type="text"
                            placeholder="1234 5678 9012 3456"
                            value={cardNumber}
                            onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
                            maxLength={19}
                            className="input-field pl-10 font-mono"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Expiry</label>
                          <input
                            type="text"
                            placeholder="MM/YY"
                            value={cardExpiry}
                            onChange={(e) => setCardExpiry(formatExpiry(e.target.value))}
                            maxLength={5}
                            className="input-field font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-semibold mb-2 dark:text-gray-200">CVC</label>
                          <div className="relative">
                            <Lock className="absolute left-3 top-3 w-4 h-4 text-gray-400" />
                            <input
                              type="text"
                              placeholder="123"
                              value={cardCvc}
                              onChange={(e) => setCardCvc(e.target.value.replace(/\D/g, '').slice(0, 4))}
                              maxLength={4}
                              className="input-field pl-10 font-mono"
                            />
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-gray-400 dark:text-gray-500">
                        <Shield className="w-3.5 h-3.5" />
                        <span>Your card details are encrypted and secure</span>
                      </div>
                    </div>
                  )}

                  <div className="mb-6 p-4 bg-gradient-to-r from-teal-50 to-emerald-50 dark:from-teal-900/20 dark:to-emerald-900/20 rounded-xl border border-teal-100 dark:border-teal-800">
                    <div className="flex items-center justify-between">
                      <p className="text-sm text-gray-600 dark:text-gray-300">Top Up Amount</p>
                      <div className="flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
                        <Zap className="w-3 h-3" /> No fees
                      </div>
                    </div>
                    <p className="text-3xl font-bold text-teal-600 dark:text-teal-400">KES {topUpAmount?.toLocaleString()}</p>
                  </div>

                  <div className="flex gap-3">
                    <button
                      onClick={closeModal}
                      disabled={topUpMutation.isPending}
                      className="flex-1 px-4 py-3 rounded-xl font-semibold border-2 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 dark:text-white transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => {
                        setModalStep('processing')
                        topUpMutation.mutate({ amount: topUpAmount })
                      }}
                      disabled={
                        topUpMutation.isPending ||
                        topUpAmount < 10 ||
                        (topUpMethod === 'mpesa' && topUpPhone.length < 9) ||
                        (topUpMethod === 'card' && (!cardNumber || !cardExpiry || !cardCvc || !cardName))
                      }
                      className="flex-1 btn-primary flex items-center justify-center gap-2 rounded-xl disabled:opacity-50"
                    >
                      Top Up Now
                    </button>
                  </div>
                </>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Send Money Modal */}
      <AnimatePresence>
        {activeModal === 'send' && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onClick={closeModal}>
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.3 }}
              className="card p-8 max-w-md w-full max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Success State */}
              {modalStep === 'success' && (
                <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="text-center py-6">
                  <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
                    <CheckCircle className="w-8 h-8 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <h3 className="text-xl font-bold mb-2 dark:text-white">Transfer Successful!</h3>
                  <p className="text-gray-500 dark:text-gray-400 mb-1">KES {sendAmount.toLocaleString()} sent to</p>
                  <p className="font-semibold dark:text-white mb-6">{sendEmail}</p>
                  <button onClick={closeModal} className="btn-primary w-full py-3 rounded-xl">Done</button>
                </motion.div>
              )}

              {/* Error State */}
              {modalStep === 'error' && (
                <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="text-center py-6">
                  <div className="w-16 h-16 bg-red-100 dark:bg-red-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
                    <AlertCircle className="w-8 h-8 text-red-600 dark:text-red-400" />
                  </div>
                  <h3 className="text-xl font-bold mb-2 dark:text-white">Transfer Failed</h3>
                  <p className="text-gray-500 dark:text-gray-400 mb-6">
                    {(transferMutation.error as any)?.response?.data?.detail || 'Something went wrong. Please try again.'}
                  </p>
                  <div className="flex gap-3">
                    <button onClick={closeModal} className="flex-1 px-4 py-3 rounded-xl font-semibold border-2 border-gray-300 dark:border-gray-600 dark:text-white">Close</button>
                    <button onClick={() => { setModalStep('form'); setSendConfirm(false) }} className="flex-1 btn-primary py-3 rounded-xl">Try Again</button>
                  </div>
                </motion.div>
              )}

              {/* Processing State */}
              {modalStep === 'processing' && (
                <div className="text-center py-10">
                  <Loader2 className="w-12 h-12 text-teal-600 animate-spin mx-auto mb-4" />
                  <h3 className="text-lg font-bold dark:text-white">Sending Money...</h3>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Transferring KES {sendAmount.toLocaleString()} to {sendEmail}</p>
                </div>
              )}

              {/* Form State */}
              {modalStep === 'form' && (
                <>
                  <div className="flex items-center justify-between mb-6">
                    <h2 className="text-2xl font-bold dark:text-white">Send Money</h2>
                    <button onClick={closeModal} className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg">
                      <X className="w-5 h-5 dark:text-gray-300" />
                    </button>
                  </div>

                  {!sendConfirm ? (
                    <div className="space-y-4">
                      <div className="relative">
                        <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Recipient Email</label>
                        <div className="relative">
                          <Search className="absolute left-3 top-3 w-4 h-4 text-gray-400" />
                          <input
                            type="email"
                            placeholder="Search by name or email..."
                            value={sendEmail}
                            onChange={(e) => setSendEmail(e.target.value)}
                            onFocus={() => { if (recipientSuggestions.length > 0) setShowRecipientDropdown(true) }}
                            onBlur={() => setTimeout(() => setShowRecipientDropdown(false), 200)}
                            className="input-field pl-10"
                          />
                        </div>
                        {/* Recipient Autocomplete Dropdown */}
                        {showRecipientDropdown && recipientSuggestions.length > 0 && (
                          <div className="absolute z-10 top-full left-0 right-0 mt-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-lg overflow-hidden">
                            {recipientSuggestions.map((r, i) => (
                              <button
                                key={i}
                                onMouseDown={() => {
                                  setSendEmail(r.email)
                                  setShowRecipientDropdown(false)
                                }}
                                className="w-full text-left px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-700 flex items-center gap-3 transition-colors"
                              >
                                <div className="w-8 h-8 rounded-full bg-teal-100 dark:bg-teal-900/30 flex items-center justify-center flex-shrink-0">
                                  <User className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                                </div>
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold dark:text-white truncate">{r.name}</p>
                                  <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{r.email}</p>
                                </div>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      <div>
                        <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Amount (KES)</label>
                        <div className="relative">
                          <span className="absolute left-4 top-3 text-gray-500 dark:text-gray-400 font-medium">KES</span>
                          <input
                            type="number"
                            value={sendAmount || ''}
                            onChange={(e) => setSendAmount(Number(e.target.value))}
                            placeholder="0"
                            className="input-field pl-14"
                          />
                        </div>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Available: KES {balance.toLocaleString()}</p>
                        {sendAmount > 0 && sendAmount < 10 && (
                          <p className="text-xs text-red-500 mt-1">Minimum transfer amount is KES 10</p>
                        )}
                        {sendAmount > balance && (
                          <p className="text-xs text-red-500 mt-1">Insufficient balance</p>
                        )}
                      </div>
                      <div>
                        <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Description (Optional)</label>
                        <input
                          type="text"
                          placeholder="e.g., Trip contribution"
                          value={sendDescription}
                          onChange={(e) => setSendDescription(e.target.value)}
                          className="input-field"
                        />
                      </div>
                      <button
                        onClick={() => setSendConfirm(true)}
                        disabled={!sendEmail || sendAmount < 10 || sendAmount > balance}
                        className="w-full btn-primary py-3 rounded-xl disabled:opacity-50"
                      >
                        Review Transfer
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="p-4 bg-gray-50 dark:bg-gray-900 rounded-xl space-y-3">
                        <div className="flex justify-between text-sm">
                          <span className="text-gray-600 dark:text-gray-300">To</span>
                          <span className="font-semibold dark:text-white">{sendEmail}</span>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-gray-600 dark:text-gray-300">Amount</span>
                          <span className="font-semibold dark:text-white">KES {sendAmount.toLocaleString()}</span>
                        </div>
                        {sendDescription && (
                          <div className="flex justify-between text-sm">
                            <span className="text-gray-600 dark:text-gray-300">Note</span>
                            <span className="font-semibold dark:text-white">{sendDescription}</span>
                          </div>
                        )}
                        <hr className="dark:border-gray-700" />
                        <div className="flex justify-between text-sm">
                          <span className="text-gray-600 dark:text-gray-300">Fee</span>
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400">Free</span>
                        </div>
                      </div>

                      <div className="flex gap-3">
                        <button
                          onClick={() => setSendConfirm(false)}
                          disabled={transferMutation.isPending}
                          className="flex-1 px-4 py-3 rounded-xl font-semibold border-2 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 dark:text-white"
                        >
                          Back
                        </button>
                        <button
                          onClick={() => {
                            setModalStep('processing')
                            transferMutation.mutate({
                              recipient_email: sendEmail,
                              amount: sendAmount,
                              description: sendDescription,
                            })
                          }}
                          disabled={transferMutation.isPending}
                          className="flex-1 btn-primary flex items-center justify-center gap-2 rounded-xl"
                        >
                          Confirm & Send
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Pay Modal */}
      <AnimatePresence>
        {activeModal === 'pay' && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onClick={closeModal}>
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.3 }}
              className="card p-8 max-w-md w-full max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Success State */}
              {modalStep === 'success' && (
                <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="text-center py-6">
                  <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
                    <CheckCircle className="w-8 h-8 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <h3 className="text-xl font-bold mb-2 dark:text-white">Payment Successful!</h3>
                  <p className="text-gray-500 dark:text-gray-400 mb-1">KES {payAmount.toLocaleString()} paid</p>
                  {payBookingRef && (
                    <p className="text-sm text-gray-400 dark:text-gray-500 mb-1">Booking Ref: {payBookingRef}</p>
                  )}
                  <p className="text-sm text-gray-400 dark:text-gray-500 mb-6">{payDescription}</p>
                  <button onClick={closeModal} className="btn-primary w-full py-3 rounded-xl">Done</button>
                </motion.div>
              )}

              {/* Error State */}
              {modalStep === 'error' && (
                <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="text-center py-6">
                  <div className="w-16 h-16 bg-red-100 dark:bg-red-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
                    <AlertCircle className="w-8 h-8 text-red-600 dark:text-red-400" />
                  </div>
                  <h3 className="text-xl font-bold mb-2 dark:text-white">Payment Failed</h3>
                  <p className="text-gray-500 dark:text-gray-400 mb-6">
                    {(payMutation.error as any)?.response?.data?.detail || 'Something went wrong. Please try again.'}
                  </p>
                  <div className="flex gap-3">
                    <button onClick={closeModal} className="flex-1 px-4 py-3 rounded-xl font-semibold border-2 border-gray-300 dark:border-gray-600 dark:text-white">Close</button>
                    <button onClick={() => setModalStep('form')} className="flex-1 btn-primary py-3 rounded-xl">Try Again</button>
                  </div>
                </motion.div>
              )}

              {/* Processing State */}
              {modalStep === 'processing' && (
                <div className="text-center py-10">
                  <Loader2 className="w-12 h-12 text-teal-600 animate-spin mx-auto mb-4" />
                  <h3 className="text-lg font-bold dark:text-white">Processing Payment...</h3>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Please wait while we process KES {payAmount.toLocaleString()}</p>
                </div>
              )}

              {/* Form State */}
              {modalStep === 'form' && (
                <>
                  <div className="flex items-center justify-between mb-6">
                    <h2 className="text-2xl font-bold dark:text-white">Make Payment</h2>
                    <button onClick={closeModal} className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg">
                      <X className="w-5 h-5 dark:text-gray-300" />
                    </button>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Payment Description</label>
                      <input
                        type="text"
                        placeholder="e.g., Hotel booking, Flight payment"
                        value={payDescription}
                        onChange={(e) => setPayDescription(e.target.value)}
                        className="input-field"
                      />
                    </div>

                    {/* Booking Reference */}
                    <div>
                      <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Booking Reference (Optional)</label>
                      <div className="relative">
                        <Hash className="absolute left-3 top-3 w-4 h-4 text-gray-400" />
                        <input
                          type="text"
                          placeholder="e.g., TS-ABC123"
                          value={payBookingRef}
                          onChange={(e) => setPayBookingRef(e.target.value)}
                          className="input-field pl-10 font-mono"
                        />
                      </div>
                      <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">Link this payment to an existing booking</p>
                    </div>

                    <div>
                      <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Amount (KES)</label>
                      <div className="grid grid-cols-4 gap-2 mb-3">
                        {[2000, 5000, 10000, 25000].map((amount) => (
                          <button
                            key={amount}
                            onClick={() => setPayAmount(amount)}
                            className={`py-2 rounded-xl font-semibold text-sm transition-all ${
                              payAmount === amount
                                ? 'bg-teal-600 text-white shadow-md'
                                : 'bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200'
                            }`}
                          >
                            {amount >= 1000 ? `${amount / 1000}K` : amount}
                          </button>
                        ))}
                      </div>
                      <div className="relative">
                        <span className="absolute left-4 top-3 text-gray-500 dark:text-gray-400 font-medium">KES</span>
                        <input
                          type="number"
                          value={payAmount || ''}
                          onChange={(e) => setPayAmount(Number(e.target.value))}
                          placeholder="0"
                          className="input-field pl-14"
                        />
                      </div>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Available: KES {balance.toLocaleString()}</p>
                      {payAmount > 0 && payAmount < 10 && (
                        <p className="text-xs text-red-500 mt-1">Minimum payment amount is KES 10</p>
                      )}
                      {payAmount > balance && (
                        <p className="text-xs text-red-500 mt-1">Insufficient balance</p>
                      )}
                    </div>

                    <div className="p-4 bg-gradient-to-r from-teal-50 to-emerald-50 dark:from-teal-900/20 dark:to-emerald-900/20 rounded-xl border border-teal-100 dark:border-teal-800">
                      <div className="flex justify-between text-sm mb-1">
                        <span className="text-gray-600 dark:text-gray-300">Payment Amount</span>
                        <span className="font-bold text-teal-600 dark:text-teal-400">KES {payAmount.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600 dark:text-gray-300">Remaining Balance</span>
                        <span className="font-semibold text-gray-700 dark:text-gray-200">KES {Math.max(0, balance - payAmount).toLocaleString()}</span>
                      </div>
                      {payBookingRef && (
                        <div className="flex justify-between text-sm mt-1">
                          <span className="text-gray-600 dark:text-gray-300">Booking Ref</span>
                          <span className="font-mono font-semibold text-gray-700 dark:text-gray-200">{payBookingRef}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex gap-3">
                      <button
                        onClick={closeModal}
                        disabled={payMutation.isPending}
                        className="flex-1 px-4 py-3 rounded-xl font-semibold border-2 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 dark:text-white"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => {
                          setModalStep('processing')
                          payMutation.mutate({
                            amount: payAmount,
                            description: payDescription,
                            booking_reference: payBookingRef || undefined,
                          })
                        }}
                        disabled={payMutation.isPending || payAmount < 10 || payAmount > balance || !payDescription}
                        className="flex-1 btn-primary flex items-center justify-center gap-2 rounded-xl disabled:opacity-50"
                      >
                        Pay Now
                      </button>
                    </div>

                    <p className="text-xs text-center text-gray-400 dark:text-gray-500">
                      You can also pay directly from booking and service pages.
                    </p>
                  </div>
                </>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  )
}
