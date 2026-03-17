import { useState } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import {
  FileText,
  Download,
  Calendar,
  Loader2,
  BarChart3,
  Users,
  CreditCard,
  PiggyBank,
  Briefcase,
  Clock,
  FileSpreadsheet,
  Mail,
  Plus,
  Trash2,
} from 'lucide-react'
import { analyticsApi } from '../../services/api'

type ReportType = 'revenue' | 'bookings' | 'users' | 'savings' | 'payments'

interface ScheduledReport {
  id: string
  name: string
  type: ReportType
  frequency: 'daily' | 'weekly' | 'monthly'
  email: string
  lastSent: string
}

interface RecentReport {
  id: string
  name: string
  type: ReportType
  generatedAt: string
  size: string
}

const reportTypes: { id: ReportType; label: string; icon: typeof BarChart3; color: string }[] = [
  { id: 'revenue', label: 'Revenue', icon: BarChart3, color: 'text-green-600' },
  { id: 'bookings', label: 'Bookings', icon: Briefcase, color: 'text-blue-600' },
  { id: 'users', label: 'Users', icon: Users, color: 'text-purple-600' },
  { id: 'savings', label: 'Savings', icon: PiggyBank, color: 'text-yellow-600' },
  { id: 'payments', label: 'Payments', icon: CreditCard, color: 'text-orange-600' },
]

const mockScheduledReports: ScheduledReport[] = [
  { id: '1', name: 'Weekly Revenue Summary', type: 'revenue', frequency: 'weekly', email: 'admin@travelsaver.com', lastSent: '2026-03-10' },
  { id: '2', name: 'Monthly User Growth', type: 'users', frequency: 'monthly', email: 'admin@travelsaver.com', lastSent: '2026-03-01' },
  { id: '3', name: 'Daily Booking Report', type: 'bookings', frequency: 'daily', email: 'ops@travelsaver.com', lastSent: '2026-03-16' },
]

const mockRecentReports: RecentReport[] = [
  { id: '1', name: 'Revenue Report - March 2026', type: 'revenue', generatedAt: '2026-03-16T14:30:00', size: '245 KB' },
  { id: '2', name: 'User Growth Q1 2026', type: 'users', generatedAt: '2026-03-15T09:15:00', size: '128 KB' },
  { id: '3', name: 'Bookings Summary - Feb 2026', type: 'bookings', generatedAt: '2026-03-01T08:00:00', size: '312 KB' },
  { id: '4', name: 'Savings Performance - March', type: 'savings', generatedAt: '2026-03-14T11:45:00', size: '98 KB' },
  { id: '5', name: 'Payment Reconciliation', type: 'payments', generatedAt: '2026-03-13T16:20:00', size: '456 KB' },
]

function generateMockMetrics(type: ReportType): { label: string; value: string }[] {
  switch (type) {
    case 'revenue':
      return [
        { label: 'Total Revenue', value: '$142,580' },
        { label: 'Average Order Value', value: '$285' },
        { label: 'Refunds', value: '$3,420' },
        { label: 'Net Revenue', value: '$139,160' },
        { label: 'Growth Rate', value: '+12.5%' },
        { label: 'Transactions', value: '500' },
      ]
    case 'bookings':
      return [
        { label: 'Total Bookings', value: '1,245' },
        { label: 'Confirmed', value: '1,089' },
        { label: 'Pending', value: '98' },
        { label: 'Cancelled', value: '58' },
        { label: 'Completion Rate', value: '87.5%' },
        { label: 'Avg Duration', value: '4.2 nights' },
      ]
    case 'users':
      return [
        { label: 'Total Users', value: '15,892' },
        { label: 'New This Period', value: '1,234' },
        { label: 'Active Users', value: '8,456' },
        { label: 'Retention Rate', value: '72.3%' },
        { label: 'Avg Session', value: '12 min' },
        { label: 'Churn Rate', value: '4.2%' },
      ]
    case 'savings':
      return [
        { label: 'Total Saved', value: '$892,450' },
        { label: 'Active Goals', value: '3,456' },
        { label: 'Completed Goals', value: '890' },
        { label: 'Avg Savings', value: '$258' },
        { label: 'Group Savings', value: '$145,200' },
        { label: 'Monthly Deposits', value: '$67,800' },
      ]
    case 'payments':
      return [
        { label: 'Total Volume', value: '$456,789' },
        { label: 'M-Pesa', value: '$198,450' },
        { label: 'Card', value: '$178,920' },
        { label: 'Bank Transfer', value: '$79,419' },
        { label: 'Success Rate', value: '96.8%' },
        { label: 'Avg Processing', value: '2.3s' },
      ]
  }
}

function generateMockTableData(type: ReportType): { headers: string[]; rows: string[][] } {
  switch (type) {
    case 'revenue':
      return {
        headers: ['Date', 'Revenue', 'Orders', 'Avg Order', 'Refunds'],
        rows: [
          ['Mar 16', '$12,450', '42', '$296', '$120'],
          ['Mar 15', '$10,890', '38', '$286', '$0'],
          ['Mar 14', '$14,200', '48', '$295', '$280'],
          ['Mar 13', '$9,780', '34', '$287', '$50'],
          ['Mar 12', '$11,560', '40', '$289', '$0'],
        ],
      }
    case 'bookings':
      return {
        headers: ['Date', 'New', 'Confirmed', 'Cancelled', 'Revenue'],
        rows: [
          ['Mar 16', '45', '38', '2', '$10,830'],
          ['Mar 15', '52', '44', '3', '$12,540'],
          ['Mar 14', '38', '32', '1', '$9,120'],
          ['Mar 13', '41', '36', '2', '$10,260'],
          ['Mar 12', '48', '42', '1', '$11,970'],
        ],
      }
    case 'users':
      return {
        headers: ['Date', 'Signups', 'Active', 'Returning', 'Churn'],
        rows: [
          ['Mar 16', '89', '2,345', '1,890', '12'],
          ['Mar 15', '76', '2,290', '1,845', '8'],
          ['Mar 14', '92', '2,410', '1,920', '15'],
          ['Mar 13', '68', '2,180', '1,780', '10'],
          ['Mar 12', '81', '2,320', '1,870', '11'],
        ],
      }
    case 'savings':
      return {
        headers: ['Date', 'Deposits', 'Withdrawals', 'New Goals', 'Completed'],
        rows: [
          ['Mar 16', '$8,450', '$2,100', '34', '8'],
          ['Mar 15', '$7,890', '$1,890', '28', '5'],
          ['Mar 14', '$9,120', '$2,340', '41', '12'],
          ['Mar 13', '$6,780', '$1,560', '22', '3'],
          ['Mar 12', '$8,200', '$2,010', '36', '7'],
        ],
      }
    case 'payments':
      return {
        headers: ['Date', 'Volume', 'Transactions', 'Success Rate', 'Failures'],
        rows: [
          ['Mar 16', '$18,450', '156', '97.1%', '5'],
          ['Mar 15', '$16,890', '142', '96.5%', '5'],
          ['Mar 14', '$20,120', '168', '97.6%', '4'],
          ['Mar 13', '$14,780', '124', '95.9%', '5'],
          ['Mar 12', '$17,560', '148', '96.8%', '5'],
        ],
      }
  }
}

function exportToCSV(type: ReportType, dateFrom: string, dateTo: string) {
  const tableData = generateMockTableData(type)
  const csvContent = [
    tableData.headers.join(','),
    ...tableData.rows.map((row) => row.join(',')),
  ].join('\n')

  const blob = new Blob([csvContent], { type: 'text/csv' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${type}-report-${dateFrom}-to-${dateTo}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

export default function ReportsPage() {
  const [selectedType, setSelectedType] = useState<ReportType>('revenue')
  const [dateFrom, setDateFrom] = useState('2026-03-01')
  const [dateTo, setDateTo] = useState('2026-03-17')
  const [showPreview, setShowPreview] = useState(false)
  const [scheduledReports, setScheduledReports] = useState<ScheduledReport[]>(mockScheduledReports)
  const [showScheduleModal, setShowScheduleModal] = useState(false)
  const [newSchedule, setNewSchedule] = useState({
    name: '',
    type: 'revenue' as ReportType,
    frequency: 'weekly' as 'daily' | 'weekly' | 'monthly',
    email: '',
  })

  const { data: _analyticsData, isLoading: _analyticsLoading } = useQuery({
    queryKey: ['analytics-reports', selectedType, dateFrom, dateTo],
    queryFn: () => analyticsApi.reports({ type: selectedType, from: dateFrom, to: dateTo }),
    enabled: false,
  })

  const generateMutation = useMutation({
    mutationFn: async (_params: { type: ReportType; from: string; to: string }) => {
      // Simulate report generation
      await new Promise((resolve) => setTimeout(resolve, 1000))
      return { success: true }
    },
    onSuccess: () => {
      setShowPreview(true)
    },
  })

  const handleGenerate = () => {
    generateMutation.mutate({ type: selectedType, from: dateFrom, to: dateTo })
  }

  const handleAddSchedule = () => {
    if (!newSchedule.name || !newSchedule.email) return
    setScheduledReports([
      ...scheduledReports,
      {
        ...newSchedule,
        id: Date.now().toString(),
        lastSent: 'Never',
      },
    ])
    setShowScheduleModal(false)
    setNewSchedule({ name: '', type: 'revenue', frequency: 'weekly', email: '' })
  }

  const handleRemoveSchedule = (id: string) => {
    setScheduledReports(scheduledReports.filter((r) => r.id !== id))
  }

  const metrics = generateMockMetrics(selectedType)
  const tableData = generateMockTableData(selectedType)
  const selectedTypeInfo = reportTypes.find((t) => t.id === selectedType)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">Reports</h1>
        <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
          Generate, preview, and export platform reports
        </p>
      </div>

      {/* Report Type Selection */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {reportTypes.map((type) => {
          const Icon = type.icon
          const isSelected = selectedType === type.id
          return (
            <button
              key={type.id}
              onClick={() => {
                setSelectedType(type.id)
                setShowPreview(false)
              }}
              className={`card text-center py-4 transition-all cursor-pointer ${
                isSelected
                  ? 'ring-2 ring-primary-700 bg-primary-50 dark:bg-primary-900/20'
                  : 'hover:shadow-md'
              }`}
            >
              <Icon
                size={24}
                className={`mx-auto mb-2 ${isSelected ? 'text-primary-700' : type.color}`}
              />
              <p
                className={`text-sm font-medium ${
                  isSelected
                    ? 'text-primary-700'
                    : 'text-secondary-700 dark:text-gray-300'
                }`}
              >
                {type.label}
              </p>
            </button>
          )
        })}
      </div>

      {/* Date Range and Generate */}
      <div className="card">
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
              <Calendar size={14} className="inline mr-1" />
              From
            </label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
              <Calendar size={14} className="inline mr-1" />
              To
            </label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="input-field"
            />
          </div>
          <button
            onClick={handleGenerate}
            disabled={generateMutation.isPending}
            className="btn-primary flex items-center gap-2"
          >
            {generateMutation.isPending ? (
              <Loader2 size={18} className="animate-spin" />
            ) : (
              <FileText size={18} />
            )}
            {generateMutation.isPending ? 'Generating...' : 'Generate Report'}
          </button>
        </div>
      </div>

      {/* Report Preview */}
      {showPreview && (
        <>
          {/* Key Metrics */}
          <div className="card">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-bold text-secondary-900 dark:text-white flex items-center gap-2">
                {selectedTypeInfo && <selectedTypeInfo.icon size={20} className="text-primary-700" />}
                {selectedTypeInfo?.label} Report - Key Metrics
              </h3>
              <div className="flex gap-2">
                <button
                  onClick={() => exportToCSV(selectedType, dateFrom, dateTo)}
                  className="btn-secondary flex items-center gap-2 text-sm"
                >
                  <Download size={16} />
                  CSV
                </button>
                <button className="btn-secondary flex items-center gap-2 text-sm" title="Coming soon">
                  <FileText size={16} />
                  PDF
                </button>
                <button className="btn-secondary flex items-center gap-2 text-sm" title="Coming soon">
                  <FileSpreadsheet size={16} />
                  Excel
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
              {metrics.map((metric) => (
                <div
                  key={metric.label}
                  className="p-4 bg-gray-50 dark:bg-secondary-700 rounded-lg text-center"
                >
                  <p className="text-xs text-secondary-500 dark:text-gray-400 mb-1">
                    {metric.label}
                  </p>
                  <p className="text-lg font-bold text-secondary-900 dark:text-white">
                    {metric.value}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Data Table */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Detailed Breakdown
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 dark:border-secondary-700">
                    {tableData.headers.map((header) => (
                      <th
                        key={header}
                        className="text-left py-3 px-4 font-semibold text-secondary-700 dark:text-gray-300"
                      >
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tableData.rows.map((row, i) => (
                    <tr
                      key={i}
                      className="border-b border-gray-100 dark:border-secondary-700 hover:bg-gray-50 dark:hover:bg-secondary-700/50"
                    >
                      {row.map((cell, j) => (
                        <td
                          key={j}
                          className="py-3 px-4 text-secondary-900 dark:text-white"
                        >
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Scheduled Reports */}
      <div className="card">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white flex items-center gap-2">
            <Clock size={20} className="text-primary-700" />
            Scheduled Reports
          </h3>
          <button
            onClick={() => setShowScheduleModal(true)}
            className="btn-secondary flex items-center gap-2 text-sm"
          >
            <Plus size={16} />
            Add Schedule
          </button>
        </div>
        {scheduledReports.length === 0 ? (
          <p className="text-secondary-500 dark:text-gray-400 text-sm text-center py-4">
            No scheduled reports. Click &quot;Add Schedule&quot; to create one.
          </p>
        ) : (
          <div className="space-y-3">
            {scheduledReports.map((report) => (
              <div
                key={report.id}
                className="flex items-center justify-between p-4 border border-gray-200 dark:border-secondary-700 rounded-lg"
              >
                <div className="flex items-center gap-4">
                  <Mail size={18} className="text-secondary-500" />
                  <div>
                    <p className="font-medium text-secondary-900 dark:text-white">
                      {report.name}
                    </p>
                    <p className="text-xs text-secondary-500 dark:text-gray-400">
                      {report.frequency.charAt(0).toUpperCase() + report.frequency.slice(1)} &middot;{' '}
                      {report.email} &middot; Last sent: {report.lastSent}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                      report.type === 'revenue'
                        ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300'
                        : report.type === 'bookings'
                        ? 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300'
                        : report.type === 'users'
                        ? 'bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300'
                        : report.type === 'savings'
                        ? 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900 dark:text-yellow-300'
                        : 'bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-300'
                    }`}
                  >
                    {report.type}
                  </span>
                  <button
                    onClick={() => handleRemoveSchedule(report.id)}
                    className="p-1 hover:bg-red-50 dark:hover:bg-red-900/20 rounded text-red-500"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recent Reports */}
      <div className="card">
        <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6 flex items-center gap-2">
          <FileText size={20} className="text-primary-700" />
          Recent Reports
        </h3>
        <div className="space-y-3">
          {mockRecentReports.map((report) => (
            <div
              key={report.id}
              className="flex items-center justify-between p-4 border border-gray-200 dark:border-secondary-700 rounded-lg hover:bg-gray-50 dark:hover:bg-secondary-700/50 transition-all"
            >
              <div className="flex items-center gap-4">
                <FileText size={18} className="text-secondary-500" />
                <div>
                  <p className="font-medium text-secondary-900 dark:text-white">
                    {report.name}
                  </p>
                  <p className="text-xs text-secondary-500 dark:text-gray-400">
                    Generated: {new Date(report.generatedAt).toLocaleString()} &middot; {report.size}
                  </p>
                </div>
              </div>
              <button
                onClick={() => exportToCSV(report.type, dateFrom, dateTo)}
                className="btn-secondary flex items-center gap-2 text-sm"
              >
                <Download size={16} />
                Download
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Schedule Modal */}
      {showScheduleModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-secondary-800 rounded-xl p-6 max-w-md w-full mx-4 shadow-xl">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Schedule a Report
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                  Report Name
                </label>
                <input
                  type="text"
                  value={newSchedule.name}
                  onChange={(e) => setNewSchedule({ ...newSchedule, name: e.target.value })}
                  placeholder="e.g., Weekly Revenue Summary"
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                  Report Type
                </label>
                <select
                  value={newSchedule.type}
                  onChange={(e) =>
                    setNewSchedule({ ...newSchedule, type: e.target.value as ReportType })
                  }
                  className="input-field"
                >
                  {reportTypes.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                  Frequency
                </label>
                <select
                  value={newSchedule.frequency}
                  onChange={(e) =>
                    setNewSchedule({
                      ...newSchedule,
                      frequency: e.target.value as 'daily' | 'weekly' | 'monthly',
                    })
                  }
                  className="input-field"
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                  Email Recipient
                </label>
                <input
                  type="email"
                  value={newSchedule.email}
                  onChange={(e) => setNewSchedule({ ...newSchedule, email: e.target.value })}
                  placeholder="admin@travelsaver.com"
                  className="input-field"
                />
              </div>
            </div>
            <div className="flex gap-3 justify-end mt-6">
              <button
                onClick={() => setShowScheduleModal(false)}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button onClick={handleAddSchedule} className="btn-primary">
                Create Schedule
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
