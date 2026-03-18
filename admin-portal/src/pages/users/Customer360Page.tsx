/**
 * Customer 360 — Super User unified view
 *
 * Shows every dimension of a customer's relationship with TravelSaver in a
 * single dashboard: profile, bookings, wallet, savings, support, comms and
 * audit trail.  Only accessible when super-user mode is active.
 */

import { useState } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  User,
  Mail,
  Phone,
  Shield,
  Globe,
  Calendar,
  CreditCard,
  PiggyBank,
  Briefcase,
  MessageSquare,
  Activity,
  AlertTriangle,
  CheckCircle,
  XCircle,
  TrendingUp,
  DollarSign,
  Star,
  Send,
  Key,
  Ban,
  UserCheck,
  Loader2,
  Clock,
  Target,
  Zap,
  FileText,
  RefreshCw,
  Lock,
  Unlock,
  Trash2,
  Eye,
  BarChart3,
} from 'lucide-react'
import { format, formatDistanceToNow } from 'date-fns'
import { usersApi, bookingsApi, walletApi, savingsApi, supportApi, communicationsApi, notificationsApi } from '../../services/api'
import { useSuperUser } from '../../contexts/SuperUserContext'

/* ------------------------------------------------------------------ */
/*  Helpers                                                             */
/* ------------------------------------------------------------------ */

function fmt(d: string) {
  try { return format(new Date(d), 'MMM d, yyyy') } catch { return '-' }
}
function fmtDT(d: string) {
  try { return format(new Date(d), 'MMM d, yyyy h:mm a') } catch { return '-' }
}
function ago(d: string) {
  try { return formatDistanceToNow(new Date(d), { addSuffix: true }) } catch { return '-' }
}
function money(n?: number) {
  if (n == null) return 'KES 0'
  return `KES ${n.toLocaleString('en-KE', { minimumFractionDigits: 0 })}`
}

function extractArray(raw: any): any[] {
  if (Array.isArray(raw)) return raw
  if (raw?.items) return raw.items
  if (raw?.data && Array.isArray(raw.data)) return raw.data
  return []
}

/* ------------------------------------------------------------------ */
/*  Health Score                                                        */
/* ------------------------------------------------------------------ */

function computeHealthScore(user: any, bookings: any[], savings: any[], tickets: any[]) {
  let score = 50
  if (user?.is_active) score += 10
  if (user?.is_verified) score += 10
  if (bookings.length >= 3) score += 10
  if (bookings.length >= 10) score += 5
  if (savings.some((g: any) => (g.current_amount ?? 0) / Math.max(g.target_amount ?? 1, 1) > 0.5)) score += 5
  if (tickets.some((t: any) => t.status === 'open')) score -= 10
  if (!user?.is_active) score -= 20
  return Math.max(0, Math.min(100, score))
}

function HealthBar({ score }: { score: number }) {
  const color = score >= 70 ? 'bg-emerald-500' : score >= 40 ? 'bg-amber-500' : 'bg-red-500'
  const label = score >= 70 ? 'Healthy' : score >= 40 ? 'At Risk' : 'Critical'
  return (
    <div className="flex items-center gap-3">
      <div className="flex-1 h-2 bg-gray-200 dark:bg-secondary-600 rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${score}%` }} />
      </div>
      <span className="text-xs font-semibold w-16 text-right" style={{ color: score >= 70 ? '#10b981' : score >= 40 ? '#f59e0b' : '#ef4444' }}>
        {score}/100 {label}
      </span>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Stat Card                                                           */
/* ------------------------------------------------------------------ */

function StatCard({ icon: Icon, label, value, sub, color = '#0F766E' }: {
  icon: any; label: string; value: string | number; sub?: string; color?: string
}) {
  return (
    <div className="card flex items-center gap-4 p-4">
      <div className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: `${color}18` }}>
        <Icon size={22} style={{ color }} />
      </div>
      <div className="min-w-0">
        <p className="text-xs text-secondary-500 dark:text-gray-400 font-medium uppercase tracking-wide">{label}</p>
        <p className="text-xl font-bold text-secondary-900 dark:text-white truncate">{value}</p>
        {sub && <p className="text-xs text-secondary-400 dark:text-gray-500 mt-0.5">{sub}</p>}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Timeline item                                                       */
/* ------------------------------------------------------------------ */

function TimelineItem({ icon: Icon, title, subtitle, time, color = '#6B7280' }: {
  icon: any; title: string; subtitle?: string; time: string; color?: string
}) {
  return (
    <div className="flex items-start gap-3 py-2.5 border-b border-gray-100 dark:border-secondary-700 last:border-0">
      <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5" style={{ backgroundColor: `${color}18` }}>
        <Icon size={14} style={{ color }} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-secondary-900 dark:text-white">{title}</p>
        {subtitle && <p className="text-xs text-secondary-500 dark:text-gray-400">{subtitle}</p>}
      </div>
      <span className="text-xs text-secondary-400 dark:text-gray-500 flex-shrink-0">{ago(time)}</span>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Tabs                                                                */
/* ------------------------------------------------------------------ */

const TABS = ['Summary', 'Bookings', 'Wallet', 'Savings', 'Support', 'Communications', 'Activity'] as const
type Tab360 = (typeof TABS)[number]

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */

export default function Customer360Page() {
  const { id } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { superUserMode } = useSuperUser()

  const [activeTab, setActiveTab] = useState<Tab360>('Summary')
  const [notifyMsg, setNotifyMsg] = useState('')
  const [showNotifyForm, setShowNotifyForm] = useState(false)
  const [adminNote, setAdminNote] = useState('')
  const [savedNotes, setSavedNotes] = useState<{ text: string; at: string }[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(`admin_notes_${id}`) || '[]')
    } catch { return [] }
  })

  /* ---- Queries ---- */
  const { data: userData, isLoading: userLoading } = useQuery({
    queryKey: ['user', id],
    queryFn: () => usersApi.get(id!),
    enabled: !!id,
  })
  const { data: bookingsData } = useQuery({
    queryKey: ['user-bookings', id],
    queryFn: () => bookingsApi.adminUserBookings(id!, { limit: 50 }),
    enabled: !!id,
  })
  const { data: walletData } = useQuery({
    queryKey: ['user-wallet', id],
    queryFn: () => walletApi.adminGetUserWallet(id!),
    enabled: !!id,
  })
  const { data: walletHistoryData } = useQuery({
    queryKey: ['user-wallet-history', id],
    queryFn: () => walletApi.adminUserHistory(id!, { limit: 50 }),
    enabled: !!id,
  })
  const { data: savingsData } = useQuery({
    queryKey: ['user-savings', id],
    queryFn: () => savingsApi.adminUserSavings(id!, { limit: 50 }),
    enabled: !!id,
  })
  const { data: ticketsData } = useQuery({
    queryKey: ['user-tickets', id],
    queryFn: () => supportApi.tickets({ user_id: id, limit: 50 }),
    enabled: !!id,
  })
  const { data: activityData } = useQuery({
    queryKey: ['user-activity', id],
    queryFn: () => usersApi.getActivity(id!, { limit: 50 }),
    enabled: !!id,
  })
  const { data: commData } = useQuery({
    queryKey: ['user-comms', id],
    queryFn: () => communicationsApi.adminLogs({ user_id: id, limit: 50 }),
    enabled: !!id,
  })

  /* ---- Mutations ---- */
  const statusMutation = useMutation({
    mutationFn: (is_active: boolean) => usersApi.changeStatus(id!, is_active),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['user', id] }),
  })
  const notifyMutation = useMutation({
    mutationFn: (msg: string) => notificationsApi.broadcast({ title: 'Admin Message', message: msg }),
    onSuccess: () => { setShowNotifyForm(false); setNotifyMsg('') },
  })
  const sendDirectMutation = useMutation({
    mutationFn: (msg: string) =>
      communicationsApi.adminSend({ user_id: id, message: msg, type: 'notification' }),
    onSuccess: () => {
      setShowNotifyForm(false)
      setNotifyMsg('')
      queryClient.invalidateQueries({ queryKey: ['user-comms', id] })
    },
  })
  const resetPasswordMutation = useMutation({
    mutationFn: () => communicationsApi.adminSend({ user_id: id, message: 'password_reset', type: 'password_reset' }),
  })

  /* ---- Data ---- */
  const user = userData?.data
  const bookings = extractArray(bookingsData?.data)
  const wallet = walletData?.data
  const walletTxns = extractArray(walletHistoryData?.data)
  const rawSavings = extractArray(savingsData?.data)
  const savingsGoals = rawSavings.map((g: any) => ({
    ...g,
    status: g.status ?? (g.is_completed ? 'completed' : 'active'),
    deadline: g.deadline ?? g.target_date ?? null,
  }))
  const tickets = extractArray(ticketsData?.data)
  const activity = extractArray(activityData?.data)
  const comms = extractArray(commData?.data)

  /* ---- Computed ---- */
  const healthScore = user ? computeHealthScore(user, bookings, savingsGoals, tickets) : 0
  const totalSpend = bookings.reduce((s: number, b: any) => s + (b.total_amount ?? 0), 0)
  const walletBalance = wallet?.balance ?? 0
  const activeGoals = savingsGoals.filter((g: any) => g.status === 'active').length
  const openTickets = tickets.filter((t: any) => t.status === 'open').length
  const name = user ? `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim() || user.email : '...'

  /* ---- Guards ---- */
  if (userLoading) {
    return (
      <div className="flex items-center justify-center py-32">
        <Loader2 size={40} className="animate-spin text-primary-700" />
        <span className="ml-3 text-secondary-600 dark:text-gray-400">Loading customer data…</span>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="space-y-6">
        <Link to="/users" className="inline-flex items-center gap-2 text-secondary-500 hover:text-secondary-900 dark:hover:text-white transition-colors">
          <ArrowLeft size={18} /> Back to Users
        </Link>
        <div className="card text-center py-12">
          <AlertTriangle size={48} className="text-amber-500 mx-auto mb-4" />
          <p className="text-red-500">Failed to load customer data.</p>
        </div>
      </div>
    )
  }

  /* ---- Save note ---- */
  const handleSaveNote = () => {
    if (!adminNote.trim()) return
    const updated = [{ text: adminNote.trim(), at: new Date().toISOString() }, ...savedNotes]
    setSavedNotes(updated)
    localStorage.setItem(`admin_notes_${id}`, JSON.stringify(updated))
    setAdminNote('')
  }

  return (
    <div className="space-y-6">
      {/* ── Header ── */}
      <div className="flex items-center gap-3 flex-wrap">
        <Link
          to={`/users/${id}`}
          className="p-2 hover:bg-gray-100 dark:hover:bg-secondary-700 rounded-lg transition-all"
        >
          <ArrowLeft size={20} />
        </Link>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-bold text-secondary-900 dark:text-white">{name}</h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-400 text-xs font-bold rounded-full border border-purple-300">
              <Zap size={11} /> 360 View
            </span>
            {superUserMode && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-xs font-bold rounded-full border border-amber-300">
                <Shield size={11} /> Super User
              </span>
            )}
          </div>
          <p className="text-sm text-secondary-500 dark:text-gray-400">{user.email} · {user.role}</p>
        </div>
        <div className="flex items-center gap-2">
          <Link to={`/users/${id}`} className="btn-secondary text-sm">Standard View</Link>
        </div>
      </div>

      {/* ── Profile Card ── */}
      <div className="card p-6">
        <div className="flex items-start gap-6 flex-wrap">
          <img
            src={user.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.email}`}
            alt={name}
            className="w-20 h-20 rounded-2xl border-2 border-gray-200 dark:border-secondary-600 object-cover flex-shrink-0"
          />
          <div className="flex-1 min-w-0 space-y-3">
            <div className="flex items-center gap-3 flex-wrap">
              <h2 className="text-xl font-bold text-secondary-900 dark:text-white">{name}</h2>
              {user.is_active ? (
                <span className="flex items-center gap-1 px-2.5 py-1 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 text-xs font-semibold rounded-full">
                  <CheckCircle size={12} /> Active
                </span>
              ) : (
                <span className="flex items-center gap-1 px-2.5 py-1 bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 text-xs font-semibold rounded-full">
                  <XCircle size={12} /> Suspended
                </span>
              )}
              {user.is_verified && (
                <span className="flex items-center gap-1 px-2.5 py-1 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 text-xs font-semibold rounded-full">
                  <Shield size={12} /> Verified
                </span>
              )}
              {user.loyalty_tier && (
                <span className="flex items-center gap-1 px-2.5 py-1 bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-xs font-semibold rounded-full">
                  <Star size={12} /> {user.loyalty_tier}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
              <div className="flex items-center gap-2 text-secondary-600 dark:text-gray-400">
                <Mail size={14} className="flex-shrink-0" /> <span className="truncate">{user.email}</span>
              </div>
              {user.phone && (
                <div className="flex items-center gap-2 text-secondary-600 dark:text-gray-400">
                  <Phone size={14} className="flex-shrink-0" /> {user.phone}
                </div>
              )}
              {user.country && (
                <div className="flex items-center gap-2 text-secondary-600 dark:text-gray-400">
                  <Globe size={14} className="flex-shrink-0" /> {user.country}
                </div>
              )}
              <div className="flex items-center gap-2 text-secondary-600 dark:text-gray-400">
                <Calendar size={14} className="flex-shrink-0" /> Joined {fmt(user.created_at)}
              </div>
            </div>
            <div className="pt-1">
              <p className="text-xs text-secondary-500 dark:text-gray-400 mb-1">Customer Health Score</p>
              <HealthBar score={healthScore} />
            </div>
          </div>

          {/* Quick actions */}
          {superUserMode && (
            <div className="flex flex-col gap-2 flex-shrink-0">
              <button
                onClick={() => statusMutation.mutate(!user.is_active)}
                disabled={statusMutation.isPending}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                  user.is_active
                    ? 'bg-red-100 text-red-700 hover:bg-red-200 dark:bg-red-900/30 dark:text-red-400 dark:hover:bg-red-900/50'
                    : 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400'
                }`}
              >
                {user.is_active ? <Ban size={14} /> : <UserCheck size={14} />}
                {user.is_active ? 'Suspend' : 'Reactivate'}
              </button>
              <button
                onClick={() => setShowNotifyForm(!showNotifyForm)}
                className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-blue-100 text-blue-700 hover:bg-blue-200 dark:bg-blue-900/30 dark:text-blue-400 transition-colors"
              >
                <Send size={14} /> Notify
              </button>
              <button
                onClick={() => resetPasswordMutation.mutate()}
                disabled={resetPasswordMutation.isPending}
                className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-amber-100 text-amber-700 hover:bg-amber-200 dark:bg-amber-900/30 dark:text-amber-400 transition-colors"
              >
                <Key size={14} /> Reset PW
              </button>
            </div>
          )}
        </div>

        {/* Notify form */}
        {showNotifyForm && (
          <div className="mt-4 pt-4 border-t border-gray-200 dark:border-secondary-600">
            <p className="text-sm font-medium mb-2">Send direct notification to {name}</p>
            <div className="flex gap-2">
              <input
                value={notifyMsg}
                onChange={(e) => setNotifyMsg(e.target.value)}
                placeholder="Type your message…"
                className="flex-1 rounded-lg border border-gray-300 dark:border-secondary-600 bg-white dark:bg-secondary-700 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
              <button
                onClick={() => sendDirectMutation.mutate(notifyMsg)}
                disabled={!notifyMsg.trim() || sendDirectMutation.isPending}
                className="btn-primary text-sm px-4"
              >
                {sendDirectMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : 'Send'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Stat Grid ── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard icon={Briefcase} label="Total Bookings" value={bookings.length} sub={`${money(totalSpend)} spend`} />
        <StatCard icon={DollarSign} label="Wallet Balance" value={money(walletBalance)} sub={`${walletTxns.length} transactions`} color="#7C3AED" />
        <StatCard icon={Target} label="Savings Goals" value={activeGoals} sub={`${savingsGoals.length} total`} color="#0891B2" />
        <StatCard icon={MessageSquare} label="Open Tickets" value={openTickets} sub={`${tickets.length} total`} color={openTickets > 0 ? '#DC2626' : '#059669'} />
      </div>

      {/* ── Tabs ── */}
      <div className="border-b border-gray-200 dark:border-secondary-700">
        <nav className="flex gap-1 overflow-x-auto">
          {TABS.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 -mb-px transition-colors ${
                activeTab === tab
                  ? 'border-primary-700 text-primary-700 dark:text-primary-400'
                  : 'border-transparent text-secondary-500 dark:text-gray-400 hover:text-secondary-900 dark:hover:text-white'
              }`}
            >
              {tab}
            </button>
          ))}
        </nav>
      </div>

      {/* ── Tab content ── */}

      {/* SUMMARY */}
      {activeTab === 'Summary' && (
        <div className="grid md:grid-cols-2 gap-6">
          {/* Recent Bookings */}
          <div className="card">
            <h3 className="text-base font-semibold text-secondary-900 dark:text-white mb-4 flex items-center gap-2">
              <Briefcase size={16} className="text-primary-700" /> Recent Bookings
            </h3>
            <div className="space-y-0">
              {bookings.slice(0, 5).map((b: any) => (
                <TimelineItem
                  key={b.id}
                  icon={Briefcase}
                  title={b.destination_name ?? `Booking #${b.id?.slice(0, 8)}`}
                  subtitle={`${b.status} · ${money(b.total_amount)}`}
                  time={b.created_at}
                  color={b.status === 'confirmed' ? '#059669' : b.status === 'cancelled' ? '#DC2626' : '#0F766E'}
                />
              ))}
              {bookings.length === 0 && <p className="text-sm text-secondary-400 text-center py-4">No bookings yet.</p>}
            </div>
          </div>

          {/* Savings Goals */}
          <div className="card">
            <h3 className="text-base font-semibold text-secondary-900 dark:text-white mb-4 flex items-center gap-2">
              <PiggyBank size={16} className="text-primary-700" /> Savings Goals
            </h3>
            <div className="space-y-3">
              {savingsGoals.slice(0, 4).map((g: any) => {
                const pct = Math.min(100, Math.round(((g.current_amount ?? 0) / Math.max(g.target_amount ?? 1, 1)) * 100))
                return (
                  <div key={g.id}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-medium text-secondary-700 dark:text-gray-300 truncate">{g.name ?? g.title ?? 'Goal'}</span>
                      <span className="text-secondary-500">{pct}%</span>
                    </div>
                    <div className="h-2 bg-gray-200 dark:bg-secondary-600 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full bg-primary-600"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-xs mt-1 text-secondary-400">
                      <span>{money(g.current_amount)}</span>
                      <span>{money(g.target_amount)}</span>
                    </div>
                  </div>
                )
              })}
              {savingsGoals.length === 0 && <p className="text-sm text-secondary-400 text-center py-4">No savings goals.</p>}
            </div>
          </div>

          {/* Admin Notes */}
          <div className="card">
            <h3 className="text-base font-semibold text-secondary-900 dark:text-white mb-4 flex items-center gap-2">
              <FileText size={16} className="text-primary-700" /> Admin Notes
              <span className="ml-auto text-xs text-secondary-400">Stored locally</span>
            </h3>
            <textarea
              value={adminNote}
              onChange={(e) => setAdminNote(e.target.value)}
              placeholder="Add an internal note about this user…"
              rows={3}
              className="w-full rounded-lg border border-gray-300 dark:border-secondary-600 bg-white dark:bg-secondary-700 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none mb-2"
            />
            <button onClick={handleSaveNote} disabled={!adminNote.trim()} className="btn-primary text-sm w-full">
              Save Note
            </button>
            <div className="mt-3 space-y-2 max-h-40 overflow-y-auto">
              {savedNotes.map((n, i) => (
                <div key={i} className="bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800 rounded-lg p-3">
                  <p className="text-sm text-secondary-700 dark:text-gray-300">{n.text}</p>
                  <p className="text-xs text-secondary-400 mt-1">{fmtDT(n.at)}</p>
                </div>
              ))}
              {savedNotes.length === 0 && <p className="text-xs text-secondary-400 text-center">No notes yet.</p>}
            </div>
          </div>

          {/* Risk Signals */}
          <div className="card">
            <h3 className="text-base font-semibold text-secondary-900 dark:text-white mb-4 flex items-center gap-2">
              <BarChart3 size={16} className="text-primary-700" /> Risk Signals
            </h3>
            <div className="space-y-3 text-sm">
              {[
                {
                  label: 'Account Status',
                  ok: user.is_active,
                  pass: 'Active',
                  fail: 'Suspended',
                },
                {
                  label: 'Email Verified',
                  ok: user.is_verified,
                  pass: 'Verified',
                  fail: 'Unverified',
                },
                {
                  label: 'Open Support Tickets',
                  ok: openTickets === 0,
                  pass: 'None',
                  fail: `${openTickets} open`,
                },
                {
                  label: 'Booking Activity',
                  ok: bookings.length >= 1,
                  pass: `${bookings.length} bookings`,
                  fail: 'No bookings',
                },
              ].map(({ label, ok, pass, fail }) => (
                <div key={label} className="flex items-center justify-between py-1 border-b border-gray-100 dark:border-secondary-700 last:border-0">
                  <span className="text-secondary-600 dark:text-gray-400">{label}</span>
                  <span className={`flex items-center gap-1 font-medium ${ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                    {ok ? <CheckCircle size={14} /> : <AlertTriangle size={14} />}
                    {ok ? pass : fail}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* BOOKINGS */}
      {activeTab === 'Bookings' && (
        <div className="card overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 dark:border-secondary-700 flex items-center justify-between">
            <h3 className="font-semibold text-secondary-900 dark:text-white">All Bookings ({bookings.length})</h3>
            <span className="text-sm text-secondary-500">Total spend: <strong>{money(totalSpend)}</strong></span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 dark:bg-secondary-700/50 text-left">
                  <th className="px-4 py-3 text-xs font-semibold text-secondary-500 uppercase">Destination</th>
                  <th className="px-4 py-3 text-xs font-semibold text-secondary-500 uppercase">Dates</th>
                  <th className="px-4 py-3 text-xs font-semibold text-secondary-500 uppercase">Status</th>
                  <th className="px-4 py-3 text-xs font-semibold text-secondary-500 uppercase text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-secondary-700">
                {bookings.map((b: any) => (
                  <tr key={b.id} className="hover:bg-gray-50 dark:hover:bg-secondary-700/30 transition-colors">
                    <td className="px-4 py-3 font-medium text-secondary-900 dark:text-white">
                      {b.destination_name ?? `Booking #${b.id?.slice(0, 8)}`}
                    </td>
                    <td className="px-4 py-3 text-secondary-500 dark:text-gray-400">
                      {b.start_date ? fmt(b.start_date) : '-'}
                      {b.end_date ? ` → ${fmt(b.end_date)}` : ''}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium capitalize ${
                        b.status === 'confirmed' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' :
                        b.status === 'cancelled' ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400' :
                        'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
                      }`}>
                        {b.status ?? 'pending'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-secondary-900 dark:text-white">
                      {money(b.total_amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {bookings.length === 0 && (
              <div className="text-center py-12 text-secondary-400">No bookings found.</div>
            )}
          </div>
        </div>
      )}

      {/* WALLET */}
      {activeTab === 'Wallet' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <StatCard icon={CreditCard} label="Current Balance" value={money(walletBalance)} color="#7C3AED" />
            <StatCard icon={TrendingUp} label="Total Credited" value={money(walletTxns.filter((t: any) => ['top_up','transfer_in','refund'].includes(t.transaction_type)).reduce((s: number, t: any) => s + (t.amount ?? 0), 0))} color="#059669" />
            <StatCard icon={DollarSign} label="Total Debited" value={money(walletTxns.filter((t: any) => !['top_up','transfer_in','refund'].includes(t.transaction_type)).reduce((s: number, t: any) => s + Math.abs(t.amount ?? 0), 0))} color="#DC2626" />
          </div>
          <div className="card overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-200 dark:border-secondary-700">
              <h3 className="font-semibold text-secondary-900 dark:text-white">Transaction History ({walletTxns.length})</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 dark:bg-secondary-700/50 text-left">
                    <th className="px-4 py-3 text-xs font-semibold text-secondary-500 uppercase">Type</th>
                    <th className="px-4 py-3 text-xs font-semibold text-secondary-500 uppercase">Description</th>
                    <th className="px-4 py-3 text-xs font-semibold text-secondary-500 uppercase">Date</th>
                    <th className="px-4 py-3 text-xs font-semibold text-secondary-500 uppercase text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-secondary-700">
                  {walletTxns.map((t: any) => {
                    const isCredit = ['top_up', 'transfer_in', 'refund'].includes(t.transaction_type)
                    return (
                      <tr key={t.id} className="hover:bg-gray-50 dark:hover:bg-secondary-700/30 transition-colors">
                        <td className="px-4 py-3">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-medium capitalize ${
                            isCredit ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
                          }`}>
                            {t.transaction_type?.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-secondary-600 dark:text-gray-400">{t.description ?? '-'}</td>
                        <td className="px-4 py-3 text-secondary-500 dark:text-gray-400">{t.created_at ? fmt(t.created_at) : '-'}</td>
                        <td className={`px-4 py-3 text-right font-semibold ${isCredit ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                          {isCredit ? '+' : '-'}{money(Math.abs(t.amount ?? 0))}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {walletTxns.length === 0 && <div className="text-center py-12 text-secondary-400">No transactions.</div>}
            </div>
          </div>
        </div>
      )}

      {/* SAVINGS */}
      {activeTab === 'Savings' && (
        <div className="space-y-4">
          {savingsGoals.map((g: any) => {
            const pct = Math.min(100, Math.round(((g.current_amount ?? 0) / Math.max(g.target_amount ?? 1, 1)) * 100))
            return (
              <div key={g.id} className="card p-5">
                <div className="flex items-start justify-between flex-wrap gap-3">
                  <div>
                    <h4 className="font-semibold text-secondary-900 dark:text-white">{g.name ?? g.title ?? 'Savings Goal'}</h4>
                    {g.destination_name && <p className="text-sm text-secondary-500 mt-0.5">{g.destination_name}</p>}
                    {g.deadline && <p className="text-xs text-secondary-400 mt-1">Target date: {fmt(g.deadline)}</p>}
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-xs font-semibold capitalize ${
                    g.status === 'completed' ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'
                  }`}>
                    {g.status}
                  </span>
                </div>
                <div className="mt-4">
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-secondary-500">{money(g.current_amount)} saved</span>
                    <span className="font-medium text-secondary-700 dark:text-gray-300">{pct}% of {money(g.target_amount)}</span>
                  </div>
                  <div className="h-3 bg-gray-200 dark:bg-secondary-600 rounded-full overflow-hidden">
                    <div className="h-full rounded-full bg-primary-600 transition-all" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              </div>
            )
          })}
          {savingsGoals.length === 0 && (
            <div className="card text-center py-12 text-secondary-400">No savings goals found.</div>
          )}
        </div>
      )}

      {/* SUPPORT */}
      {activeTab === 'Support' && (
        <div className="card overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 dark:border-secondary-700 flex items-center justify-between">
            <h3 className="font-semibold text-secondary-900 dark:text-white">Support Tickets ({tickets.length})</h3>
            {openTickets > 0 && (
              <span className="text-xs font-medium text-red-600 dark:text-red-400">{openTickets} open</span>
            )}
          </div>
          <div className="divide-y divide-gray-100 dark:divide-secondary-700">
            {tickets.map((t: any) => (
              <div key={t.id} className="px-6 py-4 flex items-start gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-medium text-secondary-900 dark:text-white">{t.subject ?? 'Support Ticket'}</p>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium capitalize ${
                      t.status === 'open' ? 'bg-amber-100 text-amber-700' :
                      t.status === 'resolved' ? 'bg-emerald-100 text-emerald-700' :
                      'bg-gray-100 text-gray-600'
                    }`}>{t.status}</span>
                    {t.priority === 'high' && (
                      <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700">High Priority</span>
                    )}
                  </div>
                  <p className="text-sm text-secondary-500 dark:text-gray-400 mt-1 line-clamp-2">{t.description ?? t.message ?? '-'}</p>
                </div>
                <div className="flex flex-col items-end gap-1 flex-shrink-0">
                  <span className="text-xs text-secondary-400">{t.created_at ? ago(t.created_at) : '-'}</span>
                  <Link to={`/support/tickets/${t.id}`} className="text-xs text-primary-700 hover:underline">View</Link>
                </div>
              </div>
            ))}
            {tickets.length === 0 && <div className="text-center py-12 text-secondary-400">No support tickets.</div>}
          </div>
        </div>
      )}

      {/* COMMUNICATIONS */}
      {activeTab === 'Communications' && (
        <div className="card overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 dark:border-secondary-700">
            <h3 className="font-semibold text-secondary-900 dark:text-white">Communications Log ({comms.length})</h3>
          </div>
          <div className="divide-y divide-gray-100 dark:divide-secondary-700">
            {comms.map((c: any, i: number) => (
              <div key={c.id ?? i} className="px-6 py-4 flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <MessageSquare size={14} className="text-blue-600 dark:text-blue-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-gray-100 dark:bg-secondary-700 text-secondary-600 dark:text-gray-400 capitalize">
                      {c.type ?? c.channel ?? 'notification'}
                    </span>
                    {c.subject && <p className="font-medium text-secondary-900 dark:text-white text-sm">{c.subject}</p>}
                  </div>
                  <p className="text-sm text-secondary-600 dark:text-gray-400 mt-1">{c.message ?? c.body ?? '-'}</p>
                </div>
                <span className="text-xs text-secondary-400 flex-shrink-0">{c.created_at ? ago(c.created_at) : '-'}</span>
              </div>
            ))}
            {comms.length === 0 && <div className="text-center py-12 text-secondary-400">No communications logged.</div>}
          </div>
        </div>
      )}

      {/* ACTIVITY */}
      {activeTab === 'Activity' && (
        <div className="card overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 dark:border-secondary-700">
            <h3 className="font-semibold text-secondary-900 dark:text-white">Activity Log ({activity.length})</h3>
          </div>
          <div className="divide-y divide-gray-100 dark:divide-secondary-700">
            {activity.map((a: any, i: number) => (
              <div key={a.id ?? i} className="px-6 py-3 flex items-start gap-3">
                <div className="w-2 h-2 rounded-full bg-primary-500 mt-2 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-secondary-900 dark:text-white font-medium">{a.action ?? a.event ?? a.type ?? 'Activity'}</p>
                  {a.details && <p className="text-xs text-secondary-400 mt-0.5">{typeof a.details === 'string' ? a.details : JSON.stringify(a.details)}</p>}
                </div>
                <span className="text-xs text-secondary-400 flex-shrink-0">{a.created_at ? ago(a.created_at) : '-'}</span>
              </div>
            ))}
            {activity.length === 0 && <div className="text-center py-12 text-secondary-400">No activity recorded.</div>}
          </div>
        </div>
      )}
    </div>
  )
}
