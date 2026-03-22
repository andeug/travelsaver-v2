import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Shield, Loader2, Search, CheckCircle, XCircle, Clock, AlertTriangle } from 'lucide-react'
import { downloadCSV } from '../../utils/csv'
import { insuranceApi } from '../../services/api'

const STATUS_CONFIG: Record<string, { color: string; icon: any }> = {
  active: { color: 'bg-green-100 text-green-700', icon: CheckCircle },
  expired: { color: 'bg-gray-100 text-gray-600', icon: Clock },
  cancelled: { color: 'bg-red-100 text-red-700', icon: XCircle },
  claimed: { color: 'bg-amber-100 text-amber-700', icon: AlertTriangle },
}

const TIER_CONFIG: Record<string, { color: string; label: string }> = {
  basic: { color: 'bg-blue-100 text-blue-700', label: 'Basic' },
  standard: { color: 'bg-purple-100 text-purple-700', label: 'Standard' },
  premium: { color: 'bg-amber-100 text-amber-700', label: 'Premium' },
}

export default function InsurancePage() {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  const { data, isLoading } = useQuery({
    queryKey: ['insurance-policies'],
    queryFn: () => insuranceApi.policies({ limit: 50 }),
  })

  const _raw = data?.data
  const policies = Array.isArray(_raw) ? _raw : (_raw?.items || _raw?.policies || [])

  const filtered = policies.filter((p: any) => {
    if (statusFilter !== 'all' && p.status !== statusFilter) return false
    if (search) {
      const s = search.toLowerCase()
      return (p.id?.toLowerCase().includes(s)) || (p.user_id?.toLowerCase().includes(s)) || (p.tier?.toLowerCase().includes(s))
    }
    return true
  })

  const stats = {
    total: policies.length,
    active: policies.filter((p: any) => p.status === 'active').length,
    totalPremium: policies.reduce((sum: number, p: any) => sum + (p.premium || 0), 0),
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary-700" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Shield size={32} className="text-primary-700" />
        <div>
          <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">Travel Insurance</h1>
          <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">Manage policies and claims</p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        <div className="card">
          <p className="text-sm text-secondary-500">Total Policies</p>
          <p className="text-2xl font-bold text-secondary-900 dark:text-white">{stats.total}</p>
        </div>
        <div className="card">
          <p className="text-sm text-secondary-500">Active Policies</p>
          <p className="text-2xl font-bold text-green-600">{stats.active}</p>
        </div>
        <div className="card">
          <p className="text-sm text-secondary-500">Total Premiums</p>
          <p className="text-2xl font-bold text-primary-700">KES {stats.totalPremium.toLocaleString()}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex gap-4 items-center">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-2.5 w-5 h-5 text-gray-400" />
          <input className="input-field pl-10" placeholder="Search by policy ID or user..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="flex gap-2">
          {['all', 'active', 'expired', 'cancelled'].map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 rounded-full text-sm font-medium ${statusFilter === s ? 'bg-primary-100 text-primary-700 ring-1 ring-primary-500' : 'bg-gray-100 dark:bg-secondary-700 text-gray-600 dark:text-gray-400'}`}
            >
              {s.charAt(0).toUpperCase() + s.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* Policies Table */}
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 dark:bg-secondary-700">
            <tr>
              <th className="px-4 py-3 text-left font-semibold text-secondary-600 dark:text-gray-400">Policy ID</th>
              <th className="px-4 py-3 text-left font-semibold text-secondary-600 dark:text-gray-400">User</th>
              <th className="px-4 py-3 text-left font-semibold text-secondary-600 dark:text-gray-400">Tier</th>
              <th className="px-4 py-3 text-right font-semibold text-secondary-600 dark:text-gray-400">Premium</th>
              <th className="px-4 py-3 text-left font-semibold text-secondary-600 dark:text-gray-400">Coverage</th>
              <th className="px-4 py-3 text-left font-semibold text-secondary-600 dark:text-gray-400">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-secondary-700">
            {filtered.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-12 text-center text-secondary-500">No policies found</td></tr>
            ) : filtered.map((p: any) => {
              const tier = TIER_CONFIG[p.tier] || { color: 'bg-gray-100 text-gray-700', label: p.tier }
              const status = STATUS_CONFIG[p.status] || STATUS_CONFIG.active
              const StatusIcon = status.icon
              return (
                <tr key={p.id} className="hover:bg-gray-50 dark:hover:bg-secondary-700/50">
                  <td className="px-4 py-3 font-mono text-xs text-primary-700">{p.id?.slice(0, 8)}...</td>
                  <td className="px-4 py-3 text-secondary-700 dark:text-gray-300">{p.user_id?.slice(0, 8)}...</td>
                  <td className="px-4 py-3"><span className={`px-2 py-1 rounded-full text-xs font-semibold ${tier.color}`}>{tier.label}</span></td>
                  <td className="px-4 py-3 text-right font-medium">KES {(p.premium || 0).toLocaleString()}</td>
                  <td className="px-4 py-3 text-secondary-500 text-xs">
                    {p.coverage_start ? new Date(p.coverage_start).toLocaleDateString() : '—'} → {p.coverage_end ? new Date(p.coverage_end).toLocaleDateString() : '—'}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-semibold ${status.color}`}>
                      <StatusIcon size={12} /> {p.status}
                    </span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
