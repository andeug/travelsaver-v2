import { useState } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  Mail,
  Phone,
  Shield,
  Loader2,
  Wallet,
  PiggyBank,
  Briefcase,
  Activity,
  Clock,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Send,
  Key,
  Bell,
  Ban,
  UserCheck,
  TrendingUp,
  DollarSign,
  ChevronRight,
  CreditCard,
  Target,
  Star,
  Trash2,
  Globe,
  Smartphone,
} from 'lucide-react'
import * as Dialog from '@radix-ui/react-dialog'
import { format, formatDistanceToNow } from 'date-fns'
import { usersApi, bookingsApi, walletApi, savingsApi, supportApi, communicationsApi } from '../../services/api'
import { useSuperUser } from '../../contexts/SuperUserContext'
import { useAuth } from '../../contexts/AuthContext'

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function formatRole(role: string): string {
  return role.split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
}

function formatDate(dateStr: string): string {
  if (!dateStr) return '-'
  try {
    return format(new Date(dateStr), 'MMM d, yyyy')
  } catch {
    return '-'
  }
}

function formatDateTime(dateStr: string): string {
  if (!dateStr) return '-'
  try {
    return format(new Date(dateStr), 'MMM d, yyyy h:mm a')
  } catch {
    return '-'
  }
}

function timeAgo(dateStr: string): string {
  if (!dateStr) return '-'
  try {
    return formatDistanceToNow(new Date(dateStr), { addSuffix: true })
  } catch {
    return '-'
  }
}

function extractArray(raw: any): any[] {
  if (Array.isArray(raw)) return raw
  if (raw?.items) return raw.items
  if (raw?.data && Array.isArray(raw.data)) return raw.data
  return []
}

const ROLES = [
  'super_admin', 'admin', 'support_agent', 'content_manager',
  'data_analyst', 'guide_manager', 'finance_manager', 'user',
]

/* ------------------------------------------------------------------ */
/*  Tabs                                                               */
/* ------------------------------------------------------------------ */

const tabs = ['Overview', 'Bookings', 'Wallet', 'Savings', 'Support', 'Activity'] as const
type Tab = (typeof tabs)[number]

/* ------------------------------------------------------------------ */
/*  Tier Badge                                                         */
/* ------------------------------------------------------------------ */

function TierBadge({ tier }: { tier?: string }) {
  if (!tier) return null
  const colors: Record<string, string> = {
    platinum: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400 border-purple-300',
    gold: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 border-amber-300',
    silver: 'bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-300 border-gray-300',
    bronze: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400 border-orange-300',
  }
  const cls = colors[tier.toLowerCase()] ?? colors.bronze
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border capitalize ${cls}`}>
      <Star size={12} />
      {tier}
    </span>
  )
}

/* ------------------------------------------------------------------ */
/*  Confirm Dialog                                                     */
/* ------------------------------------------------------------------ */

function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  onConfirm,
  isLoading,
  variant = 'danger',
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  onConfirm: () => void
  isLoading: boolean
  variant?: 'danger' | 'primary'
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/50 z-50" />
        <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-white dark:bg-secondary-800 rounded-xl shadow-xl max-w-md w-full p-6 z-50">
          <Dialog.Title className="text-lg font-bold text-secondary-900 dark:text-white mb-2">
            {title}
          </Dialog.Title>
          <Dialog.Description className="text-sm text-secondary-600 dark:text-gray-400 mb-6">
            {description}
          </Dialog.Description>
          <div className="flex gap-2">
            <button onClick={() => onOpenChange(false)} className="btn-secondary flex-1" disabled={isLoading}>
              Cancel
            </button>
            <button
              onClick={onConfirm}
              disabled={isLoading}
              className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-white transition-colors disabled:opacity-50 ${
                variant === 'danger' ? 'bg-red-600 hover:bg-red-700' : 'bg-primary-700 hover:bg-primary-800'
              }`}
            >
              {isLoading && <Loader2 size={16} className="animate-spin" />}
              {isLoading ? 'Processing...' : 'Confirm'}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/* ------------------------------------------------------------------ */
/*  Main Page                                                          */
/* ------------------------------------------------------------------ */

export default function UserDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { canEnableSuperUser } = useSuperUser()
  const { user: currentUser } = useAuth()

  // Role hierarchy: super_admin can assign any role, admin can assign non-admin roles
  const assignableRoles = ROLES.filter((r) => {
    if (currentUser?.role === 'super_admin') return true
    // Admins can't assign super_admin or admin roles
    return r !== 'super_admin' && r !== 'admin'
  })
  const [activeTab, setActiveTab] = useState<Tab>('Overview')
  const [showRoleModal, setShowRoleModal] = useState(false)
  const [newRole, setNewRole] = useState('')
  const [showNotifyModal, setShowNotifyModal] = useState(false)
  const [notifyMessage, setNotifyMessage] = useState('')
  const [showSuspendDialog, setShowSuspendDialog] = useState(false)
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)

  /* ---- Queries ---- */
  const { data: userData, isLoading: userLoading, isError: userError } = useQuery({
    queryKey: ['user', id],
    queryFn: () => usersApi.get(id!),
    enabled: !!id,
  })

  const { data: bookingsData, isLoading: bookingsLoading } = useQuery({
    queryKey: ['user-bookings', id],
    queryFn: () => bookingsApi.adminUserBookings(id!, { limit: 20 }),
    enabled: !!id,
  })

  const { data: walletData, isLoading: walletLoading } = useQuery({
    queryKey: ['user-wallet', id],
    queryFn: () => walletApi.adminUserHistory(id!, { limit: 10 }),
    enabled: !!id,
  })

  const { data: savingsData, isLoading: savingsLoading } = useQuery({
    queryKey: ['user-savings', id],
    queryFn: () => savingsApi.adminUserSavings(id!, { limit: 10 }),
    enabled: !!id,
  })

  const { data: ticketsData, isLoading: ticketsLoading } = useQuery({
    queryKey: ['user-tickets', id],
    queryFn: () => supportApi.tickets({ user_id: id, limit: 10 }),
    enabled: !!id,
  })

  const { data: activityData, isLoading: activityLoading } = useQuery({
    queryKey: ['user-activity', id],
    queryFn: () => usersApi.getActivity(id!, { limit: 20 }),
    enabled: !!id,
  })

  const { data: commData } = useQuery({
    queryKey: ['user-comms', id],
    queryFn: () => communicationsApi.adminLogs({ user_id: id, limit: 10 }),
    enabled: !!id,
  })

  /* ---- Mutations ---- */
  const statusMutation = useMutation({
    mutationFn: (is_active: boolean) => usersApi.changeStatus(id!, is_active),
    onSuccess: () => {
      setShowSuspendDialog(false)
      queryClient.invalidateQueries({ queryKey: ['user', id] })
      queryClient.invalidateQueries({ queryKey: ['users'] })
    },
  })

  const roleMutation = useMutation({
    mutationFn: (role: string) => usersApi.changeRole(id!, role),
    onSuccess: () => {
      setShowRoleModal(false)
      queryClient.invalidateQueries({ queryKey: ['user', id] })
      queryClient.invalidateQueries({ queryKey: ['users'] })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: () => usersApi.delete(id!),
    onSuccess: () => {
      navigate('/users')
    },
  })

  const notifyMutation = useMutation({
    mutationFn: (message: string) => communicationsApi.adminSend({ user_id: id, message, type: 'notification' }),
    onSuccess: () => {
      setShowNotifyModal(false)
      setNotifyMessage('')
    },
  })

  /* ---- Data ---- */
  const user = userData?.data
  const bookings = extractArray(bookingsData?.data)
  const walletTransactions = extractArray(walletData?.data)
  const savingsGoals = extractArray(savingsData?.data)
  const supportTickets = extractArray(ticketsData?.data)
  const activityLog = extractArray(activityData?.data)
  const commLog = extractArray(commData?.data)

  /* ---- Loading/Error ---- */
  if (userLoading) {
    return (
      <div className="flex items-center justify-center py-32">
        <Loader2 size={40} className="animate-spin text-primary-700" />
        <span className="ml-3 text-lg text-secondary-600 dark:text-gray-400">Loading user...</span>
      </div>
    )
  }

  if (userError || !user) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Link to="/users" className="p-2 hover:bg-gray-100 dark:hover:bg-secondary-700 rounded-lg transition-all">
            <ArrowLeft size={20} />
          </Link>
          <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">User Profile</h1>
        </div>
        <div className="card text-center py-12">
          <AlertTriangle size={48} className="text-amber-500 mx-auto mb-4" />
          <p className="text-red-500 mb-4">Failed to load user data.</p>
          <Link to="/users" className="btn-primary">Back to Users</Link>
        </div>
      </div>
    )
  }

  const name = `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim() || user.email
  const status = user.is_active ? 'active' : 'inactive'
  const avatarUrl = `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.email}`
  const walletBalance = user.wallet_balance ?? walletTransactions.reduce((s: number, t: any) => s + (t.amount ?? 0), 0)
  const totalBookingValue = bookings.reduce((s: number, b: any) => s + (b.total_amount ?? 0), 0)
  const totalSavings = savingsGoals.reduce((s: number, g: any) => s + (g.current_amount ?? g.amount ?? 0), 0)

  // Lifetime value = total booking value + total savings + wallet balance
  const lifetimeValue = totalBookingValue + totalSavings + walletBalance

  // Risk indicators
  const openTickets = supportTickets.filter((t: any) => t.status === 'open').length
  const cancelledBookings = bookings.filter((b: any) => b.status === 'cancelled').length
  const hasRiskFactors = openTickets >= 3 || cancelledBookings >= 3 || !user.is_active

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link to="/users" className="p-2 hover:bg-gray-100 dark:hover:bg-secondary-700 rounded-lg transition-all">
          <ArrowLeft size={20} />
        </Link>
        <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">User Profile</h1>
        <div className="ml-auto">
          {canEnableSuperUser && (
            <Link
              to={`/users/${id}/360`}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-400 border border-purple-300 dark:border-purple-700 hover:bg-purple-200 dark:hover:bg-purple-900/50 transition-colors"
            >
              <Smartphone size={13} />
              360 View
            </Link>
          )}
        </div>
      </div>

      {/* Risk Banner */}
      {hasRiskFactors && (
        <div className="p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg flex items-center gap-3">
          <AlertTriangle size={18} className="text-amber-600 flex-shrink-0" />
          <div className="flex-1">
            <p className="text-sm font-medium text-amber-800 dark:text-amber-400">Account Attention Required</p>
            <p className="text-xs text-amber-700 dark:text-amber-500">
              {!user.is_active && 'Account is suspended. '}
              {openTickets >= 3 && `${openTickets} open support tickets. `}
              {cancelledBookings >= 3 && `${cancelledBookings} cancelled bookings.`}
            </p>
          </div>
        </div>
      )}

      {/* Profile Header Card */}
      <div className="card">
        <div className="flex flex-col md:flex-row items-start md:items-center gap-6">
          <div className="relative">
            <img
              src={avatarUrl}
              alt={name}
              className="w-24 h-24 rounded-full border-4 border-primary-700"
            />
            <div className={`absolute bottom-1 right-1 w-4 h-4 rounded-full border-2 border-white ${
              user.is_active ? 'bg-green-500' : 'bg-gray-400'
            }`} />
          </div>

          <div className="flex-1">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div>
                <div className="flex items-center gap-3">
                  <h2 className="text-2xl font-bold text-secondary-900 dark:text-white">{name}</h2>
                  <TierBadge tier={user.tier} />
                </div>
                <div className="flex items-center gap-4 mt-2 text-sm text-secondary-600 dark:text-gray-400 flex-wrap">
                  <div className="flex items-center gap-1">
                    <Mail size={14} /> {user.email}
                  </div>
                  {user.phone && (
                    <div className="flex items-center gap-1">
                      <Phone size={14} /> {user.phone}
                    </div>
                  )}
                  {user.role && (
                    <div className="flex items-center gap-1">
                      <Shield size={14} /> {formatRole(user.role)}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <span className={`badge ${status === 'active' ? 'badge-success' : 'badge-danger'}`}>
                  {status.charAt(0).toUpperCase() + status.slice(1)}
                </span>
                <button
                  onClick={() => setShowSuspendDialog(true)}
                  disabled={statusMutation.isPending}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                    user.is_active
                      ? 'bg-red-100 text-red-700 hover:bg-red-200 dark:bg-red-900/30 dark:text-red-400'
                      : 'bg-green-100 text-green-700 hover:bg-green-200 dark:bg-green-900/30 dark:text-green-400'
                  } disabled:opacity-50`}
                >
                  {statusMutation.isPending ? 'Updating...' : user.is_active ? 'Suspend' : 'Activate'}
                </button>
              </div>
            </div>

            {/* Quick Stats */}
            <div className="grid grid-cols-2 md:grid-cols-6 gap-4 mt-6">
              <div>
                <p className="text-xs text-secondary-500 dark:text-gray-400 uppercase font-semibold">Member Since</p>
                <p className="text-sm font-semibold text-secondary-900 dark:text-white mt-1">
                  {formatDate(user.created_at)}
                </p>
              </div>
              <div>
                <p className="text-xs text-secondary-500 dark:text-gray-400 uppercase font-semibold">Last Login</p>
                <p className="text-sm font-semibold text-secondary-900 dark:text-white mt-1">
                  {user.last_login ? timeAgo(user.last_login) : '-'}
                </p>
              </div>
              <div>
                <p className="text-xs text-secondary-500 dark:text-gray-400 uppercase font-semibold">Bookings</p>
                <p className="text-sm font-semibold text-primary-700 mt-1">{bookings.length}</p>
              </div>
              <div>
                <p className="text-xs text-secondary-500 dark:text-gray-400 uppercase font-semibold">Wallet</p>
                <p className="text-sm font-semibold text-secondary-900 dark:text-white mt-1">
                  KES {walletBalance.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-xs text-secondary-500 dark:text-gray-400 uppercase font-semibold">Lifetime Value</p>
                <p className="text-sm font-semibold text-green-600 mt-1">
                  KES {lifetimeValue.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-xs text-secondary-500 dark:text-gray-400 uppercase font-semibold">User ID</p>
                <p className="text-xs font-mono text-secondary-700 dark:text-gray-300 mt-1 truncate" title={user.id}>
                  {user.id}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200 dark:border-secondary-700 overflow-x-auto">
        <div className="flex gap-6 min-w-max">
          {tabs.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-1 py-4 font-medium text-sm transition-all border-b-2 whitespace-nowrap ${
                activeTab === tab
                  ? 'border-primary-700 text-primary-700'
                  : 'border-transparent text-secondary-600 dark:text-gray-400 hover:text-secondary-900 dark:hover:text-gray-300'
              }`}
            >
              {tab}
              {tab === 'Support' && openTickets > 0 && (
                <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-red-100 text-red-600 text-xs font-semibold">
                  {openTickets}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Tab: Overview */}
      {activeTab === 'Overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {/* Account Info */}
            <div className="card">
              <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">Account Information</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-secondary-500 dark:text-gray-400 font-semibold uppercase mb-1">Email</label>
                  <p className="text-sm text-secondary-900 dark:text-white">{user.email}</p>
                </div>
                <div>
                  <label className="block text-xs text-secondary-500 dark:text-gray-400 font-semibold uppercase mb-1">Phone</label>
                  <p className="text-sm text-secondary-900 dark:text-white">{user.phone || '-'}</p>
                </div>
                <div>
                  <label className="block text-xs text-secondary-500 dark:text-gray-400 font-semibold uppercase mb-1">First Name</label>
                  <p className="text-sm text-secondary-900 dark:text-white">{user.first_name || '-'}</p>
                </div>
                <div>
                  <label className="block text-xs text-secondary-500 dark:text-gray-400 font-semibold uppercase mb-1">Last Name</label>
                  <p className="text-sm text-secondary-900 dark:text-white">{user.last_name || '-'}</p>
                </div>
                <div>
                  <label className="block text-xs text-secondary-500 dark:text-gray-400 font-semibold uppercase mb-1">Role</label>
                  <p className="text-sm text-secondary-900 dark:text-white">{user.role ? formatRole(user.role) : '-'}</p>
                </div>
                <div>
                  <label className="block text-xs text-secondary-500 dark:text-gray-400 font-semibold uppercase mb-1">2FA Enabled</label>
                  <p className="text-sm text-secondary-900 dark:text-white flex items-center gap-1">
                    {user.two_factor_enabled ? (
                      <><CheckCircle size={14} className="text-green-500" /> Yes</>
                    ) : (
                      <><XCircle size={14} className="text-red-400" /> No</>
                    )}
                  </p>
                </div>
              </div>
            </div>

            {/* Wallet Overview */}
            <div className="card">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-secondary-900 dark:text-white">Wallet Overview</h3>
                <button
                  onClick={() => setActiveTab('Wallet')}
                  className="text-primary-700 text-sm font-medium flex items-center gap-1"
                >
                  View All <ChevronRight size={14} />
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                <div className="p-4 bg-primary-50 dark:bg-primary-900/20 rounded-xl">
                  <p className="text-xs text-primary-600 font-semibold uppercase">Balance</p>
                  <p className="text-2xl font-bold text-primary-700">KES {walletBalance.toLocaleString()}</p>
                </div>
                <div className="p-4 bg-green-50 dark:bg-green-900/20 rounded-xl">
                  <p className="text-xs text-green-600 font-semibold uppercase">Total Spent</p>
                  <p className="text-2xl font-bold text-green-700">KES {totalBookingValue.toLocaleString()}</p>
                </div>
                <div className="p-4 bg-purple-50 dark:bg-purple-900/20 rounded-xl">
                  <p className="text-xs text-purple-600 font-semibold uppercase">Lifetime Value</p>
                  <p className="text-2xl font-bold text-purple-700">KES {lifetimeValue.toLocaleString()}</p>
                </div>
              </div>
              {walletLoading ? (
                <div className="flex items-center gap-2 py-4">
                  <Loader2 size={18} className="animate-spin text-primary-700" />
                  <span className="text-sm text-secondary-500 dark:text-gray-400">Loading transactions...</span>
                </div>
              ) : walletTransactions.length === 0 ? (
                <p className="text-sm text-secondary-500 dark:text-gray-400">No recent transactions.</p>
              ) : (
                <div className="space-y-2">
                  {walletTransactions.slice(0, 5).map((tx: any, i: number) => (
                    <div key={tx.id || i} className="flex items-center justify-between py-2 border-b border-gray-100 dark:border-secondary-700 last:border-0">
                      <div className="flex items-center gap-2">
                        <div className={`w-6 h-6 rounded-full flex items-center justify-center ${
                          (tx.type === 'credit' || tx.amount > 0) ? 'bg-green-100 dark:bg-green-900/30' : 'bg-red-100 dark:bg-red-900/30'
                        }`}>
                          <DollarSign size={12} className={(tx.type === 'credit' || tx.amount > 0) ? 'text-green-600' : 'text-red-600'} />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-secondary-900 dark:text-white">{tx.description ?? tx.type ?? 'Transaction'}</p>
                          <p className="text-xs text-secondary-500 dark:text-gray-400">{formatDateTime(tx.created_at ?? tx.date)}</p>
                        </div>
                      </div>
                      <span className={`text-sm font-semibold ${
                        (tx.type === 'credit' || tx.amount > 0) ? 'text-green-600' : 'text-red-600'
                      }`}>
                        {(tx.type === 'credit' || tx.amount > 0) ? '+' : ''}KES {Math.abs(tx.amount ?? 0).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Savings Goals */}
            <div className="card">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-secondary-900 dark:text-white">Savings Goals</h3>
                <button onClick={() => setActiveTab('Savings')} className="text-primary-700 text-sm font-medium flex items-center gap-1">
                  View All <ChevronRight size={14} />
                </button>
              </div>
              {savingsLoading ? (
                <div className="flex items-center gap-2 py-4">
                  <Loader2 size={18} className="animate-spin text-primary-700" />
                  <span className="text-sm text-secondary-500 dark:text-gray-400">Loading savings...</span>
                </div>
              ) : savingsGoals.length === 0 ? (
                <p className="text-sm text-secondary-500 dark:text-gray-400">No savings goals found.</p>
              ) : (
                <div className="space-y-3">
                  {savingsGoals.slice(0, 3).map((goal: any, i: number) => {
                    const current = goal.current_amount ?? goal.amount ?? 0
                    const target = goal.target_amount ?? goal.goal ?? 1
                    const pct = Math.min(100, (current / target) * 100)
                    return (
                      <div key={goal.id || i} className="p-3 border border-gray-200 dark:border-secondary-700 rounded-lg">
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-2">
                            <Target size={14} className="text-primary-700" />
                            <span className="text-sm font-medium text-secondary-900 dark:text-white">{goal.name ?? goal.title ?? 'Savings Goal'}</span>
                          </div>
                          <span className="text-xs font-semibold text-primary-700">{pct.toFixed(0)}%</span>
                        </div>
                        <div className="w-full bg-gray-200 dark:bg-secondary-700 rounded-full h-2 mb-1">
                          <div className="bg-primary-700 h-2 rounded-full transition-all" style={{ width: `${pct}%` }} />
                        </div>
                        <div className="flex justify-between text-xs text-secondary-500 dark:text-gray-400">
                          <span>KES {current.toLocaleString()}</span>
                          <span>KES {target.toLocaleString()}</span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Recent Bookings */}
            <div className="card">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-secondary-900 dark:text-white">Booking History</h3>
                <button onClick={() => setActiveTab('Bookings')} className="text-primary-700 text-sm font-medium flex items-center gap-1">
                  View All <ChevronRight size={14} />
                </button>
              </div>
              {bookingsLoading ? (
                <div className="flex items-center gap-2 py-4">
                  <Loader2 size={18} className="animate-spin text-primary-700" />
                  <span className="text-sm text-secondary-500 dark:text-gray-400">Loading bookings...</span>
                </div>
              ) : bookings.length === 0 ? (
                <p className="text-sm text-secondary-500 dark:text-gray-400">No bookings found.</p>
              ) : (
                <div className="space-y-3">
                  {bookings.slice(0, 5).map((booking: any) => {
                    const bStatus = booking.status ?? 'unknown'
                    return (
                      <div
                        key={booking.id}
                        onClick={() => navigate(`/bookings/${booking.id}`)}
                        className="p-3 border border-gray-200 dark:border-secondary-700 rounded-lg hover:bg-gray-50 dark:hover:bg-secondary-700 cursor-pointer transition-all"
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-sm font-semibold text-secondary-900 dark:text-white">
                            {booking.destination_name ?? booking.destination ?? `Booking #${booking.id?.slice(0, 8)}`}
                          </span>
                          <span className={`badge text-xs ${
                            bStatus === 'confirmed' || bStatus === 'completed' ? 'badge-success'
                              : bStatus === 'cancelled' ? 'badge-danger' : 'badge-warning'
                          }`}>
                            {bStatus.charAt(0).toUpperCase() + bStatus.slice(1)}
                          </span>
                        </div>
                        <div className="flex items-center gap-4 text-xs text-secondary-500 dark:text-gray-400">
                          <span className="capitalize">{booking.booking_type ?? '-'}</span>
                          {booking.check_in_date && <span>{formatDate(booking.check_in_date)}</span>}
                          <span className="font-semibold text-secondary-900 dark:text-white">
                            KES {(booking.total_amount ?? 0).toLocaleString()}
                          </span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Support Ticket History */}
            <div className="card">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-secondary-900 dark:text-white">Support Tickets</h3>
                <button onClick={() => setActiveTab('Support')} className="text-primary-700 text-sm font-medium flex items-center gap-1">
                  View All <ChevronRight size={14} />
                </button>
              </div>
              {ticketsLoading ? (
                <div className="flex items-center gap-2 py-4">
                  <Loader2 size={16} className="animate-spin text-primary-700" />
                </div>
              ) : supportTickets.length === 0 ? (
                <p className="text-sm text-secondary-500 dark:text-gray-400">No tickets found.</p>
              ) : (
                <div className="space-y-2">
                  {supportTickets.slice(0, 5).map((ticket: any) => (
                    <div key={ticket.id} className="p-2 hover:bg-gray-50 dark:hover:bg-secondary-700 rounded-lg transition-all cursor-pointer"
                      onClick={() => navigate(`/support/tickets/${ticket.id}`)}>
                      <p className="text-sm font-medium text-secondary-900 dark:text-white truncate">
                        {ticket.subject ?? ticket.title ?? ticket.issue ?? `Ticket #${ticket.id}`}
                      </p>
                      <div className="flex items-center gap-2 mt-1">
                        <span className={`badge text-xs ${
                          ticket.status === 'open' ? 'badge-warning'
                            : ticket.status === 'resolved' || ticket.status === 'closed' ? 'badge-success'
                              : 'badge-info'
                        }`}>
                          {(ticket.status ?? 'open').charAt(0).toUpperCase() + (ticket.status ?? 'open').slice(1)}
                        </span>
                        <span className="text-xs text-secondary-500 dark:text-gray-400">{timeAgo(ticket.created_at)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Communication Log */}
            <div className="card">
              <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">Communication Log</h3>
              {commLog.length === 0 ? (
                <p className="text-sm text-secondary-500 dark:text-gray-400">No communication records.</p>
              ) : (
                <div className="space-y-2">
                  {commLog.slice(0, 5).map((log: any, i: number) => (
                    <div key={log.id || i} className="flex items-start gap-2 py-2 border-b border-gray-100 dark:border-secondary-700 last:border-0">
                      <div className="w-6 h-6 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center mt-0.5 flex-shrink-0">
                        {log.type === 'email' ? <Mail size={12} className="text-blue-600" /> : <Bell size={12} className="text-blue-600" />}
                      </div>
                      <div>
                        <p className="text-xs font-medium text-secondary-900 dark:text-white">{log.subject ?? log.type ?? 'Notification'}</p>
                        <p className="text-xs text-secondary-500 dark:text-gray-400">{formatDateTime(log.created_at ?? log.sent_at)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Admin Actions */}
            <div className="card">
              <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">Admin Actions</h3>
              <div className="space-y-2">
                <button
                  onClick={() => { setNewRole(user.role ?? 'user'); setShowRoleModal(true) }}
                  className="w-full flex items-center gap-2 px-4 py-2.5 rounded-lg border border-gray-300 dark:border-secondary-600 text-secondary-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-secondary-700 transition-colors text-sm font-medium"
                >
                  <Shield size={16} /> Change Role
                </button>
                <button
                  onClick={() => setShowSuspendDialog(true)}
                  disabled={statusMutation.isPending}
                  className={`w-full flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-all ${
                    user.is_active
                      ? 'border border-red-300 dark:border-red-700 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20'
                      : 'border border-green-300 dark:border-green-700 text-green-600 hover:bg-green-50 dark:hover:bg-green-900/20'
                  } disabled:opacity-50`}
                >
                  {user.is_active ? <Ban size={16} /> : <UserCheck size={16} />}
                  {statusMutation.isPending ? 'Updating...' : user.is_active ? 'Suspend Account' : 'Activate Account'}
                </button>
                <button className="w-full flex items-center gap-2 px-4 py-2.5 rounded-lg border border-gray-300 dark:border-secondary-600 text-secondary-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-secondary-700 transition-colors text-sm font-medium">
                  <Key size={16} /> Reset Password
                </button>
                <button
                  onClick={() => setShowNotifyModal(true)}
                  className="w-full flex items-center gap-2 px-4 py-2.5 rounded-lg border border-gray-300 dark:border-secondary-600 text-secondary-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-secondary-700 transition-colors text-sm font-medium"
                >
                  <Bell size={16} /> Send Notification
                </button>
                <div className="pt-2 border-t border-gray-200 dark:border-secondary-700 mt-2">
                  <button
                    onClick={() => setShowDeleteDialog(true)}
                    className="w-full flex items-center gap-2 px-4 py-2.5 rounded-lg border border-red-300 dark:border-red-700 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors text-sm font-medium"
                  >
                    <Trash2 size={16} /> Delete Account
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Bookings */}
      {activeTab === 'Bookings' && (
        <div className="card">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">All Bookings</h3>
          {bookingsLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 size={24} className="animate-spin text-primary-700" />
            </div>
          ) : bookings.length === 0 ? (
            <p className="text-secondary-500 dark:text-gray-400 py-4">No bookings found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 dark:bg-secondary-700 border-b border-gray-200 dark:border-secondary-600">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">Booking</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">Type</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">Date</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">Amount</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-secondary-700">
                  {bookings.map((booking: any) => (
                    <tr
                      key={booking.id}
                      className="hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all cursor-pointer"
                      onClick={() => navigate(`/bookings/${booking.id}`)}
                    >
                      <td className="px-6 py-4">
                        <p className="font-semibold text-secondary-900 dark:text-white text-sm">
                          {booking.destination_name ?? `#${booking.id?.slice(0, 8)}`}
                        </p>
                      </td>
                      <td className="px-6 py-4 text-sm text-secondary-600 dark:text-gray-400 capitalize">
                        {booking.booking_type ?? '-'}
                      </td>
                      <td className="px-6 py-4 text-sm text-secondary-600 dark:text-gray-400">
                        {formatDate(booking.check_in_date ?? booking.created_at)}
                      </td>
                      <td className="px-6 py-4 text-sm font-medium text-secondary-900 dark:text-white">
                        KES {(booking.total_amount ?? 0).toLocaleString()}
                      </td>
                      <td className="px-6 py-4">
                        <span className={`badge text-xs ${
                          (booking.status === 'confirmed' || booking.status === 'completed') ? 'badge-success'
                            : booking.status === 'cancelled' ? 'badge-danger' : 'badge-warning'
                        }`}>
                          {(booking.status ?? 'unknown').charAt(0).toUpperCase() + (booking.status ?? 'unknown').slice(1)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab: Wallet */}
      {activeTab === 'Wallet' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="card">
              <div className="flex items-center gap-2 mb-2">
                <Wallet size={18} className="text-primary-700" />
                <p className="text-sm text-secondary-500 dark:text-gray-400 font-medium">Current Balance</p>
              </div>
              <p className="text-3xl font-bold text-primary-700">KES {walletBalance.toLocaleString()}</p>
            </div>
            <div className="card">
              <div className="flex items-center gap-2 mb-2">
                <TrendingUp size={18} className="text-green-600" />
                <p className="text-sm text-secondary-500 dark:text-gray-400 font-medium">Total Top-ups</p>
              </div>
              <p className="text-3xl font-bold text-green-600">
                KES {walletTransactions.filter((t: any) => t.type === 'credit' || t.amount > 0).reduce((s: number, t: any) => s + Math.abs(t.amount ?? 0), 0).toLocaleString()}
              </p>
            </div>
            <div className="card">
              <div className="flex items-center gap-2 mb-2">
                <CreditCard size={18} className="text-amber-600" />
                <p className="text-sm text-secondary-500 dark:text-gray-400 font-medium">Total Spent</p>
              </div>
              <p className="text-3xl font-bold text-amber-600">
                KES {walletTransactions.filter((t: any) => t.type === 'debit' || t.amount < 0).reduce((s: number, t: any) => s + Math.abs(t.amount ?? 0), 0).toLocaleString()}
              </p>
            </div>
          </div>
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">Transaction History</h3>
            {walletLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 size={24} className="animate-spin text-primary-700" />
              </div>
            ) : walletTransactions.length === 0 ? (
              <p className="text-secondary-500 dark:text-gray-400 py-4">No transactions found.</p>
            ) : (
              <div className="space-y-2">
                {walletTransactions.map((tx: any, i: number) => (
                  <div key={tx.id || i} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-secondary-700 rounded-lg">
                    <div className="flex items-center gap-3">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                        (tx.type === 'credit' || tx.amount > 0) ? 'bg-green-100 dark:bg-green-900/30' : 'bg-red-100 dark:bg-red-900/30'
                      }`}>
                        <DollarSign size={14} className={(tx.type === 'credit' || tx.amount > 0) ? 'text-green-600' : 'text-red-600'} />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-secondary-900 dark:text-white">{tx.description ?? tx.type ?? 'Transaction'}</p>
                        <p className="text-xs text-secondary-500 dark:text-gray-400">{formatDateTime(tx.created_at ?? tx.date)}</p>
                      </div>
                    </div>
                    <span className={`text-sm font-semibold ${
                      (tx.type === 'credit' || tx.amount > 0) ? 'text-green-600' : 'text-red-600'
                    }`}>
                      {(tx.type === 'credit' || tx.amount > 0) ? '+' : ''}KES {Math.abs(tx.amount ?? 0).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab: Savings */}
      {activeTab === 'Savings' && (
        <div className="space-y-6">
          <div className="card">
            <div className="flex items-center gap-2 mb-2">
              <PiggyBank size={18} className="text-primary-700" />
              <p className="text-sm text-secondary-500 dark:text-gray-400 font-medium">Total Saved</p>
            </div>
            <p className="text-3xl font-bold text-primary-700">KES {totalSavings.toLocaleString()}</p>
          </div>
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">Savings Goals</h3>
            {savingsLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 size={24} className="animate-spin text-primary-700" />
              </div>
            ) : savingsGoals.length === 0 ? (
              <p className="text-secondary-500 dark:text-gray-400 py-4">No savings goals found.</p>
            ) : (
              <div className="space-y-4">
                {savingsGoals.map((goal: any, i: number) => {
                  const current = goal.current_amount ?? goal.amount ?? 0
                  const target = goal.target_amount ?? goal.goal ?? 1
                  const pct = Math.min(100, (current / target) * 100)
                  return (
                    <div key={goal.id || i} className="p-4 border border-gray-200 dark:border-secondary-700 rounded-lg">
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="font-semibold text-secondary-900 dark:text-white">{goal.name ?? goal.title ?? 'Savings Goal'}</h4>
                        <span className="text-sm font-semibold text-primary-700">{pct.toFixed(0)}%</span>
                      </div>
                      <div className="w-full bg-gray-200 dark:bg-secondary-700 rounded-full h-3 mb-2">
                        <div className="bg-primary-700 h-3 rounded-full transition-all" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="flex justify-between text-sm text-secondary-500 dark:text-gray-400">
                        <span>Saved: KES {current.toLocaleString()}</span>
                        <span>Target: KES {target.toLocaleString()}</span>
                      </div>
                      {goal.target_date && (
                        <p className="text-xs text-secondary-400 mt-1">Target date: {formatDate(goal.target_date)}</p>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab: Support */}
      {activeTab === 'Support' && (
        <div className="card">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">Support Ticket History</h3>
          {ticketsLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 size={24} className="animate-spin text-primary-700" />
            </div>
          ) : supportTickets.length === 0 ? (
            <p className="text-secondary-500 dark:text-gray-400 py-4">No support tickets found.</p>
          ) : (
            <div className="space-y-3">
              {supportTickets.map((ticket: any) => (
                <div
                  key={ticket.id}
                  onClick={() => navigate(`/support/tickets/${ticket.id}`)}
                  className="p-4 border border-gray-200 dark:border-secondary-700 rounded-lg hover:bg-gray-50 dark:hover:bg-secondary-700 cursor-pointer transition-all"
                >
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="font-semibold text-secondary-900 dark:text-white">
                      {ticket.subject ?? ticket.title ?? ticket.issue ?? `Ticket #${ticket.id}`}
                    </h4>
                    <div className="flex items-center gap-2">
                      <span className={`badge text-xs ${
                        (ticket.priority ?? 'low') === 'high' ? 'badge-danger'
                          : (ticket.priority ?? 'low') === 'medium' ? 'badge-warning' : 'badge-info'
                      }`}>
                        {(ticket.priority ?? 'low').charAt(0).toUpperCase() + (ticket.priority ?? 'low').slice(1)}
                      </span>
                      <span className={`badge text-xs ${
                        ticket.status === 'open' ? 'badge-warning'
                          : ticket.status === 'resolved' || ticket.status === 'closed' ? 'badge-success' : 'badge-info'
                      }`}>
                        {(ticket.status ?? 'open').charAt(0).toUpperCase() + (ticket.status ?? 'open').slice(1)}
                      </span>
                    </div>
                  </div>
                  <p className="text-sm text-secondary-500 dark:text-gray-400">{formatDateTime(ticket.created_at)}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab: Activity */}
      {activeTab === 'Activity' && (
        <div className="card">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">Activity Timeline</h3>
          {activityLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 size={24} className="animate-spin text-primary-700" />
            </div>
          ) : activityLog.length === 0 ? (
            <p className="text-secondary-500 dark:text-gray-400 py-4">No activity records found.</p>
          ) : (
            <div className="space-y-0">
              {activityLog.map((entry: any, i: number) => (
                <div key={entry.id || i} className="flex gap-3 py-3 border-b border-gray-100 dark:border-secondary-700 last:border-0">
                  <div className="flex flex-col items-center">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                      entry.type === 'login' ? 'bg-blue-100 dark:bg-blue-900/30'
                        : entry.type === 'booking' ? 'bg-green-100 dark:bg-green-900/30'
                          : entry.type === 'payment' ? 'bg-amber-100 dark:bg-amber-900/30'
                            : 'bg-gray-100 dark:bg-secondary-700'
                    }`}>
                      {entry.type === 'login' ? <Activity size={14} className="text-blue-600" />
                        : entry.type === 'booking' ? <Briefcase size={14} className="text-green-600" />
                          : entry.type === 'payment' ? <DollarSign size={14} className="text-amber-600" />
                            : <Clock size={14} className="text-gray-500" />}
                    </div>
                    {i < activityLog.length - 1 && (
                      <div className="w-px flex-1 bg-gray-200 dark:bg-secondary-700 mt-1" />
                    )}
                  </div>
                  <div className="pb-2">
                    <p className="text-sm font-medium text-secondary-900 dark:text-white">
                      {entry.description ?? entry.action ?? entry.type ?? 'Activity'}
                    </p>
                    <p className="text-xs text-secondary-500 mt-0.5">
                      {formatDateTime(entry.created_at ?? entry.timestamp)}
                    </p>
                    {entry.details && (
                      <p className="text-xs text-secondary-400 mt-1">{entry.details}</p>
                    )}
                    {entry.ip_address && (
                      <p className="text-xs text-secondary-400 mt-0.5 flex items-center gap-1">
                        <Globe size={10} /> {entry.ip_address}
                        {entry.device && <><Smartphone size={10} className="ml-2" /> {entry.device}</>}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Role Change Modal */}
      {showRoleModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-secondary-800 rounded-xl shadow-xl max-w-md w-full p-6">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">Change User Role</h3>
            <p className="text-sm text-secondary-600 dark:text-gray-400 mb-4">
              Current role: <strong>{user.role ? formatRole(user.role) : 'None'}</strong>
            </p>
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
              className="input-field mb-4"
            >
              {assignableRoles.map((r) => (
                <option key={r} value={r}>{formatRole(r)}</option>
              ))}
            </select>
            <div className="flex gap-2">
              <button onClick={() => setShowRoleModal(false)} className="btn-secondary flex-1">Cancel</button>
              <button
                onClick={() => roleMutation.mutate(newRole)}
                disabled={roleMutation.isPending || newRole === user.role}
                className="btn-primary flex-1 disabled:opacity-50"
              >
                {roleMutation.isPending ? 'Updating...' : 'Update Role'}
              </button>
            </div>
            {roleMutation.isError && (
              <p className="text-sm text-red-500 text-center mt-2">Failed to update role.</p>
            )}
          </div>
        </div>
      )}

      {/* Notification Modal */}
      {showNotifyModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-secondary-800 rounded-xl shadow-xl max-w-md w-full p-6">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">Send Notification</h3>
            <p className="text-sm text-secondary-600 dark:text-gray-400 mb-4">
              Send a notification to <strong>{name}</strong>
            </p>
            <textarea
              value={notifyMessage}
              onChange={(e) => setNotifyMessage(e.target.value)}
              className="input-field mb-4"
              rows={4}
              placeholder="Enter your message..."
            />
            <div className="flex gap-2">
              <button onClick={() => setShowNotifyModal(false)} className="btn-secondary flex-1">Cancel</button>
              <button
                onClick={() => notifyMutation.mutate(notifyMessage)}
                disabled={!notifyMessage.trim() || notifyMutation.isPending}
                className="btn-primary flex-1 flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {notifyMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                {notifyMutation.isPending ? 'Sending...' : 'Send'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Suspend/Activate Confirmation Dialog */}
      <ConfirmDialog
        open={showSuspendDialog}
        onOpenChange={setShowSuspendDialog}
        title={user.is_active ? 'Suspend Account' : 'Activate Account'}
        description={
          user.is_active
            ? `Are you sure you want to suspend ${name}'s account? They will not be able to log in or make bookings.`
            : `Are you sure you want to activate ${name}'s account? They will regain full access to the platform.`
        }
        onConfirm={() => statusMutation.mutate(!user.is_active)}
        isLoading={statusMutation.isPending}
        variant={user.is_active ? 'danger' : 'primary'}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={showDeleteDialog}
        onOpenChange={setShowDeleteDialog}
        title="Delete Account"
        description={`Are you sure you want to permanently delete ${name}'s account? This action cannot be undone and all associated data will be removed.`}
        onConfirm={() => deleteMutation.mutate()}
        isLoading={deleteMutation.isPending}
        variant="danger"
      />
    </div>
  )
}
