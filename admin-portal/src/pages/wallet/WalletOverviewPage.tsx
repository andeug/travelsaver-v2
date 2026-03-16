import React from 'react'
import { CreditCard, TrendingDown, Send, Plus } from 'lucide-react'
import { formatDate } from 'date-fns'

const mockWallets = [
  { id: 1, name: 'Main Wallet', balance: '$2,450.50', currency: 'USD' },
  { id: 2, name: 'Travel Fund', balance: '$1,250.00', currency: 'USD' },
  { id: 3, name: 'Rewards', balance: '$450.75', currency: 'Points' },
]

const mockTransactions = [
  {
    id: 'TXN001',
    description: 'Booking: Paris Hotel',
    amount: '-$1,850.00',
    date: '2024-03-10',
    status: 'completed',
    type: 'expense',
  },
  {
    id: 'TXN002',
    description: 'Referral Bonus',
    amount: '+$50.00',
    date: '2024-03-09',
    status: 'completed',
    type: 'income',
  },
  {
    id: 'TXN003',
    description: 'Refund: Cancelled Flight',
    amount: '+$320.00',
    date: '2024-03-08',
    status: 'completed',
    type: 'income',
  },
  {
    id: 'TXN004',
    description: 'Top-up via Credit Card',
    amount: '+$1,000.00',
    date: '2024-03-07',
    status: 'completed',
    type: 'income',
  },
  {
    id: 'TXN005',
    description: 'Premium Upgrade',
    amount: '-$99.99',
    date: '2024-03-06',
    status: 'completed',
    type: 'expense',
  },
]

export default function WalletOverviewPage() {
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

      {/* Wallet Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {mockWallets.map((wallet) => (
          <div key={wallet.id} className="card relative overflow-hidden group">
            <div className="absolute top-0 right-0 w-32 h-32 bg-primary-700/10 rounded-full -mr-16 -mt-16 group-hover:scale-110 transition-transform"></div>

            <div className="relative z-10">
              <div className="flex items-start justify-between mb-6">
                <div>
                  <p className="text-secondary-500 text-sm font-medium mb-1">{wallet.name}</p>
                  <h3 className="text-3xl font-bold text-secondary-900 dark:text-white">
                    {wallet.balance}
                  </h3>
                </div>
                <div className="p-3 bg-primary-100 dark:bg-primary-900 rounded-lg">
                  <CreditCard size={24} className="text-primary-700" />
                </div>
              </div>

              <p className="text-xs text-secondary-500 dark:text-gray-400">{wallet.currency}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="card">
          <p className="text-secondary-500 text-sm font-medium mb-2">Total Wallet Balance</p>
          <h3 className="text-3xl font-bold text-secondary-900 dark:text-white">$4,151.25</h3>
          <p className="text-xs text-green-600 mt-2">+5.2% from last month</p>
        </div>

        <div className="card">
          <p className="text-secondary-500 text-sm font-medium mb-2">Total Top-ups</p>
          <h3 className="text-3xl font-bold text-secondary-900 dark:text-white">$12.5K</h3>
          <p className="text-xs text-secondary-500 dark:text-gray-400 mt-2">This month</p>
        </div>

        <div className="card">
          <p className="text-secondary-500 text-sm font-medium mb-2">Avg Transaction</p>
          <h3 className="text-3xl font-bold text-secondary-900 dark:text-white">$524</h3>
          <p className="text-xs text-secondary-500 dark:text-gray-400 mt-2">Across all users</p>
        </div>
      </div>

      {/* Transactions Table */}
      <div className="card">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white">
            Recent Transactions
          </h3>
          <a href="#" className="text-primary-700 hover:text-primary-800 text-sm font-medium">
            View All
          </a>
        </div>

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
              {mockTransactions.map((txn) => (
                <tr
                  key={txn.id}
                  className="hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all"
                >
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div
                        className={`p-2 rounded-lg ${
                          txn.type === 'income'
                            ? 'bg-green-100 dark:bg-green-900'
                            : 'bg-red-100 dark:bg-red-900'
                        }`}
                      >
                        {txn.type === 'income' ? (
                          <Plus
                            size={16}
                            className={
                              txn.type === 'income'
                                ? 'text-green-600'
                                : 'text-red-600'
                            }
                          />
                        ) : (
                          <TrendingDown
                            size={16}
                            className={
                              txn.type === 'income'
                                ? 'text-green-600'
                                : 'text-red-600'
                            }
                          />
                        )}
                      </div>
                      <div>
                        <p className="font-semibold text-secondary-900 dark:text-white text-sm">
                          {txn.description}
                        </p>
                        <p className="text-xs text-secondary-500 dark:text-gray-400">
                          {txn.id}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className="text-sm text-secondary-600 dark:text-gray-400">
                      {txn.date}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="badge badge-success text-xs">
                      {txn.status.charAt(0).toUpperCase() + txn.status.slice(1)}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <span
                      className={`font-semibold ${
                        txn.type === 'income'
                          ? 'text-green-600'
                          : 'text-secondary-900 dark:text-white'
                      }`}
                    >
                      {txn.amount}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
