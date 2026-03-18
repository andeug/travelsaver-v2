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

function exportToCSV(data: { headers: string[]; rows: string[][] }, type: string, dateFrom: string, dateTo: string) {
  if (data.rows.length === 0) return
  const csvContent = [
    data.headers.join(','),
    ...data.rows.map((row) => row.join(',')),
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
  const [dateFrom, setDateFrom] = useState(() => {
    const d = new Date()
    d.setDate(1)
    return d.toISOString().split('T')[0]
  })
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().split('T')[0])
  const [showPreview, setShowPreview] = useState(false)
  const [scheduledReports, setScheduledReports] = useState<ScheduledReport[]>([])
  const [showScheduleModal, setShowScheduleModal] = useState(false)
  const [newSchedule, setNewSchedule] = useState({
    name: '',
    type: 'revenue' as ReportType,
    frequency: 'weekly' as 'daily' | 'weekly' | 'monthly',
    email: '',
  })

  const reportQuery = useQuery({
    queryKey: ['analytics-reports', selectedType, dateFrom, dateTo],
    queryFn: () => analyticsApi.reports({ type: selectedType, from: dateFrom, to: dateTo }),
    enabled: showPreview,
  })

  const reportData = reportQuery.data?.data?.data ?? reportQuery.data?.data ?? {}
  const metrics: { label: string; value: string }[] = reportData.metrics ?? reportData.summary ?? []
  const tableData: { headers: string[]; rows: string[][] } = reportData.table ?? { headers: [], rows: [] }
  const recentReports: RecentReport[] = reportData.recent ?? []

  const generateMutation = useMutation({
    mutationFn: async (params: { type: ReportType; from: string; to: string }) => {
      const res = await analyticsApi.reports({ type: params.type, from: params.from, to: params.to })
      return res.data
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
          {reportQuery.isLoading || generateMutation.isPending ? (
            <div className="card flex items-center justify-center py-16">
              <Loader2 size={32} className="animate-spin text-primary-700" />
              <span className="ml-3 text-secondary-600 dark:text-gray-400">Generating report...</span>
            </div>
          ) : metrics.length === 0 && tableData.rows.length === 0 ? (
            <div className="card">
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <FileText size={40} className="text-secondary-300 dark:text-secondary-600 mb-3" />
                <p className="text-secondary-500 dark:text-gray-400 font-medium">No report data available</p>
                <p className="text-secondary-400 dark:text-gray-500 text-sm mt-1">
                  Select a date range and generate a report to see data here
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* Key Metrics */}
              {metrics.length > 0 && (
                <div className="card">
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="text-lg font-bold text-secondary-900 dark:text-white flex items-center gap-2">
                      {selectedTypeInfo && <selectedTypeInfo.icon size={20} className="text-primary-700" />}
                      {selectedTypeInfo?.label} Report - Key Metrics
                    </h3>
                    <div className="flex gap-2">
                      <button
                        onClick={() => exportToCSV(tableData, selectedType, dateFrom, dateTo)}
                        disabled={tableData.rows.length === 0}
                        className="btn-secondary flex items-center gap-2 text-sm disabled:opacity-50"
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
              )}

              {/* Data Table */}
              {tableData.headers.length > 0 && (
                <div className="card">
                  <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
                    Detailed Breakdown
                  </h3>
                  {tableData.rows.length === 0 ? (
                    <p className="text-secondary-500 dark:text-gray-400 text-sm text-center py-8">
                      No detailed data available for this period
                    </p>
                  ) : (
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
                  )}
                </div>
              )}
            </>
          )}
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
        {recentReports.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <FileText size={40} className="text-secondary-300 dark:text-secondary-600 mb-3" />
            <p className="text-secondary-500 dark:text-gray-400 font-medium">No recent reports</p>
            <p className="text-secondary-400 dark:text-gray-500 text-sm mt-1">Generate a report above to get started</p>
          </div>
        ) : (
          <div className="space-y-3">
            {recentReports.map((report) => (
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
                  onClick={() => exportToCSV(tableData, report.type, dateFrom, dateTo)}
                  className="btn-secondary flex items-center gap-2 text-sm"
                >
                  <Download size={16} />
                  Download
                </button>
              </div>
            ))}
          </div>
        )}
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
