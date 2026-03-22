import { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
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
  CreditCard,
  TrendingDown,
  TrendingUp,
  Send,
  Plus,
  Loader2,
  AlertTriangle,
  Shield,
  Wallet,
  Lock,
  Unlock,
  ArrowUpDown,
} from 'lucide-react'
import { walletApi, paymentsApi } from '../../services/api'

function formatKES(amount: number): string {
  return `KES ${Math.abs(amount).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

const TIER_COLORS = ['#0f766e', '#14b8a6', '#f59e0b', '#6366f1', '#ef4444']

export default function WalletOverviewPage() {
  const [showFreezeModal, setShowFreezeModal] = useState(false)
  const [showAdjustModal, setShowAdjustModal] = useState(false)
  const [showRefundModal, setShowRefundModal] = useState(false)
  const [freezeWalletId, setFreezeWalletId] = useState('')
  const [adjustWalletId, setAdjustWalletId] = useState('')
  const [adjustAmount, setAdjustAmount] = useState('')
  const [adjustReason, setAdjustReason] = useState('')
  const [refundWalletId, setRefundWalletId] = useState('')
  const [refundAmount, setRefundAmount] = useState('')
  const [refundReason, setRefundReason] = useState('')
  const [actionLoading, setActionLoading] = useState(false)
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['wallet-transactions'],
    queryFn: () => walletApi.transactions({ limit: 100 }),
  })

  const _rawTxns = data?.data
  const transactions = Array.isArray(_rawTxns) ? _rawTxns : (_rawTxns?.items ?? _rawTxns?.data ?? [])

  const isIncome = (type: string) =>
    ['top_up', 'transfer_in', 'refund'].includes(type)

  // System wallet stats
  const totalDeposits = transactions
    .filter((t: any) => isIncome(t.type))
    .reduce((sum: number, t: any) => sum + Math.abs(t.amount), 0)

  const totalWithdrawals = transactions
    .filter((t: any) => !isIncome(t.type))
    .reduce((sum: number, t: any) => sum + Math.abs(t.amount), 0)

  const uniqueWallets = new Set(transactions.map((t: any) => t.wallet_id ?? t.user_id)).size
  const frozenWallets = transactions.filter((t: any) => t.wallet_status === 'frozen').length

  // Transaction volume by day (bar chart)
  const volumeByDay = useMemo(() => {
    const dayMap: Record<string, { date: string; deposits: number; withdrawals: number }> = {}
    transactions.forEach((t: any) => {
      const dateStr = t.created_at
        ? new Date(t.created_at).toLocaleDateString('en-KE', { month: 'short', day: 'numeric' })
        : 'Unknown'
      if (!dayMap[dateStr]) {
        dayMap[dateStr] = { date: dateStr, deposits: 0, withdrawals: 0 }
      }
      if (isIncome(t.type)) {
        dayMap[dateStr].deposits += Math.abs(t.amount)
      } else {
        dayMap[dateStr].withdrawals += Math.abs(t.amount)
      }
    })
    return Object.values(dayMap).slice(-14) // last 14 days
  }, [transactions])

  // Top transactions (largest recent)
  const topTransactions = useMemo(() => {
    return [...transactions]
      .sort((a: any, b: any) => Math.abs(b.amount) - Math.abs(a.amount))
      .slice(0, 10)
  }, [transactions])

  // Wallet distribution by tier (simulated from transaction data)
  const tierDistribution = useMemo(() => {
    const tierMap: Record<string, number> = {}
    transactions.forEach((t: any) => {
      const tier = t.tier ?? t.wallet_tier ?? 'Standard'
      tierMap[tier] = (tierMap[tier] ?? 0) + 1
    })
    if (Object.keys(tierMap).length === 0) {
      return [
        { name: 'Standard', value: Math.max(uniqueWallets, 1) },
      ]
    }
    return Object.entries(tierMap).map(([name, value]) => ({ name, value }))
  }, [transactions, uniqueWallets])

  // Suspicious activity detection
  const suspiciousTransactions = useMemo(() => {
    const avgAmount = transactions.length > 0
      ? transactions.reduce((sum: number, t: any) => sum + Math.abs(t.amount), 0) / transactions.length
      : 0
    const threshold = avgAmount * 5 // 5x average is suspicious

    const large = transactions
      .filter((t: any) => Math.abs(t.amount) > threshold && threshold > 0)
      .map((t: any) => ({ ...t, reason: 'Large transaction' }))

    // Rapid transfers: multiple transactions from same wallet within short time
    const walletTxns: Record<string, any[]> = {}
    transactions.forEach((t: any) => {
      const wid = t.wallet_id ?? t.user_id ?? 'unknown'
      if (!walletTxns[wid]) walletTxns[wid] = []
      walletTxns[wid].push(t)
    })

    const rapid: any[] = []
    Object.values(walletTxns).forEach((txns) => {
      if (txns.length >= 5) {
        const sorted = txns.sort((a: any, b: any) =>
          new Date(a.created_at ?? 0).getTime() - new Date(b.created_at ?? 0).getTime()
        )
        const first = new Date(sorted[0].created_at ?? 0).getTime()
        const last = new Date(sorted[sorted.length - 1].created_at ?? 0).getTime()
        const hours = (last - first) / (1000 * 60 * 60)
        if (hours < 1 && hours > 0) {
          rapid.push({ ...sorted[0], reason: `Rapid transfers: ${txns.length} txns in < 1 hour` })
        }
      }
    })

    return [...large, ...rapid].slice(0, 10)
  }, [transactions])

  const handleFreeze = async () => {
    if (!freezeWalletId.trim()) return
    setActionLoading(true)
    setActionMessage(null)
    try {
      await walletApi.freeze(freezeWalletId.trim())
      setActionMessage({ type: 'success', text: `Wallet ${freezeWalletId} frozen successfully` })
      setFreezeWalletId('')
      refetch()
    } catch (err: any) {
      setActionMessage({ type: 'error', text: err?.response?.data?.detail ?? err.message ?? 'Failed to freeze wallet' })
    } finally {
      setActionLoading(false)
    }
  }

  const handleUnfreeze = async () => {
    if (!freezeWalletId.trim()) return
    setActionLoading(true)
    setActionMessage(null)
    try {
      await walletApi.unfreeze(freezeWalletId.trim())
      setActionMessage({ type: 'success', text: `Wallet ${freezeWalletId} unfrozen successfully` })
      setFreezeWalletId('')
      refetch()
    } catch (err: any) {
      setActionMessage({ type: 'error', text: err?.response?.data?.detail ?? err.message ?? 'Failed to unfreeze wallet' })
    } finally {
      setActionLoading(false)
    }
  }

  const handleAdjust = async () => {
    if (!adjustWalletId.trim() || !adjustAmount || !adjustReason.trim()) return
    setActionLoading(true)
    setActionMessage(null)
    try {
      await walletApi.adjust({
        wallet_id: adjustWalletId.trim(),
        amount: parseFloat(adjustAmount),
        reason: adjustReason.trim(),
      })
      setActionMessage({ type: 'success', text: `Adjustment of KES ${adjustAmount} applied to wallet ${adjustWalletId}` })
      setAdjustWalletId('')
      setAdjustAmount('')
      setAdjustReason('')
      refetch()
    } catch (err: any) {
      setActionMessage({ type: 'error', text: err?.response?.data?.detail ?? err.message ?? 'Failed to apply adjustment' })
    } finally {
      setActionLoading(false)
    }
  }

  const handleRefund = async () => {
    if (!refundWalletId.trim() || !refundAmount || !refundReason.trim()) return
    setActionLoading(true)
    setActionMessage(null)
    try {
      await paymentsApi.adminRefund({
        transaction_id: refundWalletId.trim(),
        amount: parseFloat(refundAmount),
        reason: refundReason.trim(),
      })
      setActionMessage({ type: 'success', text: `Refund of KES ${refundAmount} sent to wallet ${refundWalletId}` })
      setRefundWalletId('')
      setRefundAmount('')
      setRefundReason('')
      refetch()
    } catch (err: any) {
      setActionMessage({ type: 'error', text: err?.response?.data?.detail ?? err.message ?? 'Failed to send refund' })
    } finally {
      setActionLoading(false)
    }
  }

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
        <p className="text-red-600 text-lg mb-2">Failed to load wallet data</p>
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
          <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">Wallet</h1>
          <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
            Monitor user wallet balances and transactions
          </p>
        </div>
        <div className="flex gap-2">
          <button
            className="btn-primary flex items-center gap-2"
            onClick={() => {
              setAdjustReason('Promotional top-up bonus')
              setShowAdjustModal(true)
            }}
          >
            <Plus size={18} />
            Add Top-up Promo
          </button>
        </div>
      </div>

      {/* System Wallet Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="card">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-secondary-500 dark:text-gray-400 text-sm font-medium mb-2">Total Deposits</p>
              <h3 className="text-3xl font-bold text-green-600">
                {formatKES(totalDeposits)}
              </h3>
              <p className="text-xs text-green-600 mt-2">Incoming funds</p>
            </div>
            <div className="p-3 bg-green-100 dark:bg-green-900 rounded-lg">
              <TrendingUp size={24} className="text-green-600" />
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-secondary-500 dark:text-gray-400 text-sm font-medium mb-2">Total Withdrawals</p>
              <h3 className="text-3xl font-bold text-red-600">
                {formatKES(totalWithdrawals)}
              </h3>
              <p className="text-xs text-red-600 mt-2">Outgoing funds</p>
            </div>
            <div className="p-3 bg-red-100 dark:bg-red-900 rounded-lg">
              <TrendingDown size={24} className="text-red-600" />
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-secondary-500 dark:text-gray-400 text-sm font-medium mb-2">Active Wallets</p>
              <h3 className="text-3xl font-bold text-secondary-900 dark:text-white">
                {uniqueWallets}
              </h3>
              <p className="text-xs text-blue-600 mt-2">Unique wallets</p>
            </div>
            <div className="p-3 bg-blue-100 dark:bg-blue-900 rounded-lg">
              <Wallet size={24} className="text-blue-600" />
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-secondary-500 dark:text-gray-400 text-sm font-medium mb-2">Frozen Wallets</p>
              <h3 className="text-3xl font-bold text-secondary-900 dark:text-white">
                {frozenWallets}
              </h3>
              <p className="text-xs text-orange-600 mt-2">Requires review</p>
            </div>
            <div className="p-3 bg-orange-100 dark:bg-orange-900 rounded-lg">
              <Shield size={24} className="text-orange-600" />
            </div>
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Transaction Volume Chart */}
        <div className="card">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
            Transaction Volume by Day
          </h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={volumeByDay}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip formatter={(value: number) => formatKES(value)} />
              <Legend />
              <Bar dataKey="deposits" fill="#10b981" name="Deposits" radius={[4, 4, 0, 0]} />
              <Bar dataKey="withdrawals" fill="#ef4444" name="Withdrawals" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Wallet Distribution Pie Chart */}
        <div className="card">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
            Wallet Distribution by Tier
          </h3>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={tierDistribution}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={100}
                paddingAngle={5}
                dataKey="value"
                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
              >
                {tierDistribution.map((_entry, index) => (
                  <Cell key={`cell-${index}`} fill={TIER_COLORS[index % TIER_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Suspicious Activity Alerts */}
      <div className="card">
        <div className="flex items-center gap-3 mb-6">
          <AlertTriangle size={20} className="text-orange-600" />
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white">
            Suspicious Activity Alerts
          </h3>
          {suspiciousTransactions.length > 0 && (
            <span className="badge badge-warning text-xs">
              {suspiciousTransactions.length} alerts
            </span>
          )}
        </div>
        {suspiciousTransactions.length === 0 ? (
          <div className="text-center py-8">
            <Shield size={48} className="mx-auto text-green-600 mb-3" />
            <p className="text-secondary-600 dark:text-gray-400">
              No suspicious activity detected. All clear!
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {suspiciousTransactions.map((txn: any, idx: number) => (
              <div
                key={txn.id ?? idx}
                className="flex items-center justify-between p-4 bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800 rounded-lg"
              >
                <div className="flex items-center gap-3">
                  <AlertTriangle size={18} className="text-orange-600" />
                  <div>
                    <p className="font-semibold text-secondary-900 dark:text-white text-sm">
                      {txn.reason}
                    </p>
                    <p className="text-xs text-secondary-500 dark:text-gray-400">
                      {txn.description || txn.type} - Wallet: {txn.wallet_id ?? txn.user_id ?? 'N/A'}
                      {txn.created_at && ` - ${new Date(txn.created_at).toLocaleString()}`}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-bold text-red-600">{formatKES(txn.amount)}</p>
                  <button className="text-xs text-primary-700 hover:underline mt-1">
                    Investigate
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Top Transactions Table */}
      <div className="card">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white">
            <div className="flex items-center gap-2">
              <ArrowUpDown size={18} className="text-primary-700" />
              Largest Recent Transactions
            </div>
          </h3>
          <span className="text-sm text-secondary-500 dark:text-gray-400">
            Top {topTransactions.length} by amount
          </span>
        </div>

        {topTransactions.length === 0 ? (
          <p className="text-secondary-500 dark:text-gray-400 text-center py-8">
            No transactions found.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 dark:bg-secondary-700 border-b border-gray-200 dark:border-secondary-600">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                    Transaction
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                    Date
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                    Status
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-secondary-700">
                {topTransactions.map((txn: any) => {
                  const income = isIncome(txn.type)
                  return (
                    <tr
                      key={txn.id}
                      className="hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all"
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div
                            className={`p-2 rounded-lg ${
                              income
                                ? 'bg-green-100 dark:bg-green-900'
                                : 'bg-red-100 dark:bg-red-900'
                            }`}
                          >
                            {income ? (
                              <Plus size={16} className="text-green-600" />
                            ) : (
                              <TrendingDown size={16} className="text-red-600" />
                            )}
                          </div>
                          <div>
                            <p className="font-semibold text-secondary-900 dark:text-white text-sm">
                              {txn.description || txn.type}
                            </p>
                            <p className="text-xs text-secondary-500 dark:text-gray-400">
                              {txn.id}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-sm text-secondary-600 dark:text-gray-400">
                          {txn.created_at
                            ? new Date(txn.created_at).toLocaleDateString()
                            : '-'}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`badge text-xs ${
                            txn.status === 'completed'
                              ? 'badge-success'
                              : txn.status === 'pending'
                                ? 'badge-warning'
                                : 'badge-danger'
                          }`}
                        >
                          {txn.status
                            ? txn.status.charAt(0).toUpperCase() + txn.status.slice(1)
                            : '-'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <span
                          className={`font-semibold ${
                            income
                              ? 'text-green-600'
                              : 'text-secondary-900 dark:text-white'
                          }`}
                        >
                          {income ? '+' : '-'}{formatKES(txn.amount)}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Action Status Message */}
      {actionMessage && (
        <div className={`card border-2 ${actionMessage.type === 'success' ? 'border-green-300 dark:border-green-600 bg-green-50 dark:bg-green-900/20' : 'border-red-300 dark:border-red-600 bg-red-50 dark:bg-red-900/20'}`}>
          <p className={`text-sm font-medium ${actionMessage.type === 'success' ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-400'}`}>
            {actionMessage.text}
          </p>
        </div>
      )}

      {/* Admin Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          onClick={() => { setShowFreezeModal(!showFreezeModal); setShowAdjustModal(false); setShowRefundModal(false); setActionMessage(null) }}
          className="card text-center hover:shadow-lg transition-all p-6 cursor-pointer"
        >
          <Lock size={32} className="mx-auto text-orange-600 mb-3" />
          <p className="font-semibold text-secondary-900 dark:text-white">Freeze / Unfreeze Wallet</p>
          <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
            Lock or unlock a user wallet
          </p>
        </button>
        <button
          onClick={() => { setShowAdjustModal(!showAdjustModal); setShowFreezeModal(false); setShowRefundModal(false); setActionMessage(null) }}
          className="card text-center hover:shadow-lg transition-all p-6 cursor-pointer"
        >
          <CreditCard size={32} className="mx-auto text-primary-700 mb-3" />
          <p className="font-semibold text-secondary-900 dark:text-white">Adjust Balance</p>
          <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
            Manually credit or debit a wallet
          </p>
        </button>
        <button
          onClick={() => { setShowRefundModal(!showRefundModal); setShowFreezeModal(false); setShowAdjustModal(false); setActionMessage(null) }}
          className="card text-center hover:shadow-lg transition-all p-6 cursor-pointer"
        >
          <Send size={32} className="mx-auto text-primary-700 mb-3" />
          <p className="font-semibold text-secondary-900 dark:text-white">Send Refund</p>
          <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
            Issue a refund to a user wallet
          </p>
        </button>
      </div>

      {/* Freeze Wallet Modal */}
      {showFreezeModal && (
        <div className="card border-2 border-orange-300 dark:border-orange-600">
          <div className="flex items-center gap-3 mb-4">
            <Lock size={20} className="text-orange-600" />
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white">
              Freeze / Unfreeze Wallet
            </h3>
          </div>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1">
                Wallet ID or User ID
              </label>
              <input
                type="text"
                value={freezeWalletId}
                onChange={(e) => setFreezeWalletId(e.target.value)}
                placeholder="Enter wallet or user ID..."
                className="input-field w-full dark:bg-gray-700 dark:text-white dark:border-gray-600"
              />
            </div>
            <div className="flex gap-3">
              <button
                onClick={handleFreeze}
                disabled={actionLoading || !freezeWalletId.trim()}
                className="btn-primary flex items-center gap-2 flex-1 disabled:opacity-50"
              >
                {actionLoading ? <Loader2 size={16} className="animate-spin" /> : <Lock size={16} />}
                Freeze Wallet
              </button>
              <button
                onClick={handleUnfreeze}
                disabled={actionLoading || !freezeWalletId.trim()}
                className="btn-secondary flex items-center gap-2 flex-1 disabled:opacity-50"
              >
                {actionLoading ? <Loader2 size={16} className="animate-spin" /> : <Unlock size={16} />}
                Unfreeze Wallet
              </button>
              <button
                onClick={() => { setShowFreezeModal(false); setActionMessage(null) }}
                className="btn-ghost border border-gray-300 dark:border-secondary-600 px-4"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Adjust Balance Modal */}
      {showAdjustModal && (
        <div className="card border-2 border-primary-300 dark:border-primary-600">
          <div className="flex items-center gap-3 mb-4">
            <CreditCard size={20} className="text-primary-700" />
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white">
              Adjust Wallet Balance
            </h3>
          </div>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1">
                Wallet ID or User ID
              </label>
              <input
                type="text"
                value={adjustWalletId}
                onChange={(e) => setAdjustWalletId(e.target.value)}
                placeholder="Enter wallet or user ID..."
                className="input-field w-full dark:bg-gray-700 dark:text-white dark:border-gray-600"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1">
                Amount (KES)
              </label>
              <input
                type="number"
                value={adjustAmount}
                onChange={(e) => setAdjustAmount(e.target.value)}
                placeholder="Enter amount (positive to credit, negative to debit)..."
                className="input-field w-full dark:bg-gray-700 dark:text-white dark:border-gray-600"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1">
                Reason
              </label>
              <textarea
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                placeholder="Provide a reason for this adjustment..."
                className="input-field w-full dark:bg-gray-700 dark:text-white dark:border-gray-600"
                rows={3}
              />
            </div>
            <div className="flex gap-3">
              <button
                onClick={handleAdjust}
                disabled={actionLoading || !adjustWalletId.trim() || !adjustAmount || !adjustReason.trim()}
                className="btn-primary flex-1 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {actionLoading && <Loader2 size={16} className="animate-spin" />}
                Apply Adjustment
              </button>
              <button
                onClick={() => { setShowAdjustModal(false); setActionMessage(null) }}
                className="btn-ghost border border-gray-300 dark:border-secondary-600 px-4"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Send Refund Modal */}
      {showRefundModal && (
        <div className="card border-2 border-green-300 dark:border-green-600">
          <div className="flex items-center gap-3 mb-4">
            <Send size={20} className="text-green-600" />
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white">
              Send Refund
            </h3>
          </div>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1">
                Transaction ID
              </label>
              <input
                type="text"
                value={refundWalletId}
                onChange={(e) => setRefundWalletId(e.target.value)}
                placeholder="Enter payment transaction ID..."
                className="input-field w-full dark:bg-gray-700 dark:text-white dark:border-gray-600"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1">
                Refund Amount (KES)
              </label>
              <input
                type="number"
                min="0"
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
                placeholder="Enter refund amount..."
                className="input-field w-full dark:bg-gray-700 dark:text-white dark:border-gray-600"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1">
                Reason
              </label>
              <textarea
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="Provide a reason for this refund..."
                className="input-field w-full dark:bg-gray-700 dark:text-white dark:border-gray-600"
                rows={3}
              />
            </div>
            <div className="flex gap-3">
              <button
                onClick={handleRefund}
                disabled={actionLoading || !refundWalletId.trim() || !refundAmount || !refundReason.trim()}
                className="btn-primary flex-1 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {actionLoading && <Loader2 size={16} className="animate-spin" />}
                Send Refund
              </button>
              <button
                onClick={() => { setShowRefundModal(false); setActionMessage(null) }}
                className="btn-ghost border border-gray-300 dark:border-secondary-600 px-4"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
