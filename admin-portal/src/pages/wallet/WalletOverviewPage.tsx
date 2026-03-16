import React from 'react'
import { useQuery } from '@tanstack/react-query'
import { CreditCard, TrendingDown, Send, Plus, Loader2 } from 'lucide-react'
import { walletApi } from '../../services/api'

function formatKES(amount: number): string {
  return `KES ${Math.abs(amount).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export default function WalletOverviewPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['wallet-transactions'],
    queryFn: () => walletApi.transactions({ limit: 20 }),
  })

  const transactions = data?.data ?? []

  const totalIncome = transactions
    .filter((t: any) => t.type === 'credit' || t.type === 'deposit' || t.type === 'refund')
    .reduce((sum: number, t: any) => sum + Math.abs(t.amount), 0)

  const totalExpense = transactions
    .filter((t: any) => t.type === 'debit' || t.type === 'withdrawal' || t.type === 'payment')
    .reduce((sum: number, t: any) => sum + Math.abs(t.amount), 0)

  const avgTransaction = transactions.length > 0
    ? transactions.reduce((sum: number, t: any) => sum + Math.abs(t.amount), 0) / transactions.length
    : 0

  const isIncome = (type: string) =>
    ['credit', 'deposit', 'refund', 'top-up', 'topup'].includes(type)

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
        <button className="btn-primary flex items-center gap-2">
          <Plus size={18} />
          Add Top-up Promo
        </button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="card">
          <p className="text-secondary-500 text-sm font-medium mb-2">Total Credits</p>
          <h3 className="text-3xl font-bold text-secondary-900 dark:text-white">
            {formatKES(totalIncome)}
          </h3>
          <p className="text-xs text-green-600 mt-2">From recent transactions</p>
        </div>

        <div className="card">
          <p className="text-secondary-500 text-sm font-medium mb-2">Total Debits</p>
          <h3 className="text-3xl font-bold text-secondary-900 dark:text-white">
            {formatKES(totalExpense)}
          </h3>
          <p className="text-xs text-secondary-500 dark:text-gray-400 mt-2">From recent transactions</p>
        </div>

        <div className="card">
          <p className="text-secondary-500 text-sm font-medium mb-2">Avg Transaction</p>
          <h3 className="text-3xl font-bold text-secondary-900 dark:text-white">
            {formatKES(avgTransaction)}
          </h3>
          <p className="text-xs text-secondary-500 dark:text-gray-400 mt-2">
            Across {transactions.length} transactions
          </p>
        </div>
      </div>

      {/* Transactions Table */}
      <div className="card">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white">
            Recent Transactions
          </h3>
          <span className="text-sm text-secondary-500 dark:text-gray-400">
            {transactions.length} transactions
          </span>
        </div>

        {transactions.length === 0 ? (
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
                {transactions.map((txn: any) => {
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

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button className="card text-center hover:shadow-lg transition-all p-6 cursor-pointer">
          <Send size={32} className="mx-auto text-primary-700 mb-3" />
          <p className="font-semibold text-secondary-900 dark:text-white">Send Refund</p>
        </button>
        <button className="card text-center hover:shadow-lg transition-all p-6 cursor-pointer">
          <Plus size={32} className="mx-auto text-primary-700 mb-3" />
          <p className="font-semibold text-secondary-900 dark:text-white">Create Promo</p>
        </button>
        <button className="card text-center hover:shadow-lg transition-all p-6 cursor-pointer">
          <CreditCard size={32} className="mx-auto text-primary-700 mb-3" />
          <p className="font-semibold text-secondary-900 dark:text-white">View Reconciliation</p>
        </button>
      </div>
    </div>
  )
}
