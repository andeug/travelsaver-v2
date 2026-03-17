import React, { useState, useMemo, useCallback } from 'react'
import { ChevronUp, ChevronDown, ChevronsUpDown, MoreHorizontal, Download } from 'lucide-react'
import { clsx } from 'clsx'

type SortDirection = 'asc' | 'desc'

interface ColumnConfig<T> {
  key: string
  label: string
  sortable?: boolean
  render?: (row: T, index: number) => React.ReactNode
  className?: string
  minWidth?: number
  width?: number | string
}

interface BulkAction {
  label: string
  icon?: React.ReactNode
  onClick: (selectedIds: string[]) => void
  variant?: 'default' | 'danger'
}

interface DataTableProps<T> {
  data: T[]
  columns: ColumnConfig<T>[]
  keyExtractor: (row: T) => string
  loading?: boolean
  loadingRows?: number
  emptyTitle?: string
  emptyDescription?: string
  emptyIcon?: React.ReactNode
  selectable?: boolean
  bulkActions?: BulkAction[]
  onRowClick?: (row: T) => void
  className?: string
  exportFilename?: string
}

function SkeletonRow({ columns }: { columns: number }) {
  return (
    <tr className="border-b border-gray-100 dark:border-secondary-700">
      <td className="px-4 py-3">
        <div className="h-4 w-4 rounded bg-gray-200 dark:bg-secondary-600 animate-pulse" />
      </td>
      {Array.from({ length: columns }, (_, i) => (
        <td key={i} className="px-4 py-3">
          <div
            className="h-4 rounded bg-gray-200 dark:bg-secondary-600 animate-pulse"
            style={{ width: `${50 + Math.random() * 40}%` }}
          />
        </td>
      ))}
    </tr>
  )
}

export function DataTable<T>({
  data,
  columns,
  keyExtractor,
  loading = false,
  loadingRows = 5,
  emptyTitle = 'No data found',
  emptyDescription = 'There are no items to display.',
  emptyIcon,
  selectable = false,
  bulkActions = [],
  onRowClick,
  className,
  exportFilename,
}: DataTableProps<T>) {
  const [sortKey, setSortKey] = useState<string | null>(null)
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

  const handleSort = useCallback(
    (key: string) => {
      if (sortKey === key) {
        setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'))
      } else {
        setSortKey(key)
        setSortDirection('asc')
      }
    },
    [sortKey]
  )

  const sortedData = useMemo(() => {
    if (!sortKey) return data
    const col = columns.find((c) => c.key === sortKey)
    if (!col || !col.sortable) return data

    return [...data].sort((a, b) => {
      const aVal = (a as Record<string, unknown>)[sortKey]
      const bVal = (b as Record<string, unknown>)[sortKey]

      if (aVal == null && bVal == null) return 0
      if (aVal == null) return 1
      if (bVal == null) return -1

      let cmp = 0
      if (typeof aVal === 'string' && typeof bVal === 'string') {
        cmp = aVal.localeCompare(bVal)
      } else if (typeof aVal === 'number' && typeof bVal === 'number') {
        cmp = aVal - bVal
      } else {
        cmp = String(aVal).localeCompare(String(bVal))
      }

      return sortDirection === 'desc' ? -cmp : cmp
    })
  }, [data, sortKey, sortDirection, columns])

  const allSelected = data.length > 0 && selectedIds.size === data.length
  const someSelected = selectedIds.size > 0 && !allSelected

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(data.map(keyExtractor)))
    }
  }

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  const getCellValue = (row: T, col: ColumnConfig<T>, index: number): React.ReactNode => {
    if (col.render) {
      return col.render(row, index)
    }
    const val = (row as Record<string, unknown>)[col.key]
    if (val == null) return '-'
    return String(val)
  }

  const getRawCellValue = (row: T, col: ColumnConfig<T>): string => {
    const val = (row as Record<string, unknown>)[col.key]
    if (val == null) return ''
    return String(val)
  }

  const handleExportCsv = useCallback(() => {
    const escapeCsv = (val: string) =>
      val.includes(',') || val.includes('"') || val.includes('\n')
        ? `"${val.replace(/"/g, '""')}"`
        : val
    const headerRow = columns.map((c) => escapeCsv(c.label)).join(',')
    const dataRows = sortedData.map((row) =>
      columns.map((col) => escapeCsv(getRawCellValue(row, col))).join(',')
    )
    const csv = [headerRow, ...dataRows].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = exportFilename || `export-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }, [sortedData, columns, exportFilename])

  return (
    <div className={clsx('w-full', className)}>
      {/* Export Button */}
      {exportFilename && data.length > 0 && (
        <div className="flex justify-end mb-2">
          <button
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium bg-gray-100 dark:bg-secondary-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-secondary-600 transition-colors"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
        </div>
      )}

      {/* Bulk Action Bar */}
      {selectable && selectedIds.size > 0 && (
        <div className="flex items-center justify-between rounded-t-lg bg-teal-50 border border-teal-200 px-4 py-3">
          <span className="text-sm font-medium text-teal-800">
            {selectedIds.size} item{selectedIds.size !== 1 ? 's' : ''} selected
          </span>
          <div className="flex items-center gap-2">
            {bulkActions.map((action, i) => (
              <button
                key={i}
                onClick={() => action.onClick(Array.from(selectedIds))}
                className={clsx(
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                  action.variant === 'danger'
                    ? 'bg-red-100 text-red-700 hover:bg-red-200'
                    : 'bg-teal-100 text-teal-700 hover:bg-teal-200'
                )}
              >
                {action.icon}
                {action.label}
              </button>
            ))}
            <button
              onClick={() => setSelectedIds(new Set())}
              className="text-sm text-gray-500 hover:text-gray-700 ml-2"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-secondary-700">
        <table className="min-w-full divide-y divide-gray-200 dark:divide-secondary-700">
          <thead className="bg-gray-50 dark:bg-secondary-800/80 sticky top-0 z-10">
            <tr>
              {selectable && (
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = someSelected
                    }}
                    onChange={toggleSelectAll}
                    className="h-4 w-4 rounded border-gray-300 dark:border-secondary-600 text-teal-600 focus:ring-teal-500"
                  />
                </th>
              )}
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={clsx(
                    'px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider',
                    sortKey === col.key
                      ? 'text-secondary-900 dark:text-white bg-gray-100 dark:bg-secondary-700'
                      : 'text-gray-500 dark:text-gray-400',
                    col.sortable && 'cursor-pointer select-none hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-secondary-700 transition-colors',
                    col.className
                  )}
                  style={{
                    minWidth: col.minWidth ? `${col.minWidth}px` : undefined,
                    width: typeof col.width === 'number' ? `${col.width}px` : col.width,
                  }}
                  onClick={col.sortable ? () => handleSort(col.key) : undefined}
                >
                  <span className="inline-flex items-center gap-1">
                    {col.label}
                    {col.sortable && (
                      <span className={clsx(
                        sortKey === col.key ? 'text-primary-600 dark:text-primary-400' : 'text-gray-400 dark:text-gray-500'
                      )}>
                        {sortKey === col.key ? (
                          sortDirection === 'asc' ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )
                        ) : (
                          <ChevronsUpDown className="h-3.5 w-3.5" />
                        )}
                      </span>
                    )}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-secondary-700 bg-white dark:bg-secondary-800">
            {loading ? (
              Array.from({ length: loadingRows }, (_, i) => (
                <SkeletonRow key={i} columns={columns.length} />
              ))
            ) : sortedData.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length + (selectable ? 1 : 0)}
                  className="px-4 py-12 text-center"
                >
                  <div className="flex flex-col items-center">
                    {emptyIcon || <MoreHorizontal className="h-10 w-10 text-gray-300 dark:text-gray-600 mb-3" />}
                    <p className="text-sm font-medium text-gray-900 dark:text-gray-200">{emptyTitle}</p>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{emptyDescription}</p>
                  </div>
                </td>
              </tr>
            ) : (
              sortedData.map((row, index) => {
                const id = keyExtractor(row)
                const isSelected = selectedIds.has(id)
                return (
                  <tr
                    key={id}
                    className={clsx(
                      'transition-colors',
                      isSelected && 'bg-teal-50 dark:bg-teal-900/20',
                      onRowClick && 'cursor-pointer hover:bg-gray-50 dark:hover:bg-secondary-700',
                      !isSelected && !onRowClick && 'hover:bg-gray-50/50 dark:hover:bg-secondary-700/50'
                    )}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                  >
                    {selectable && (
                      <td className="w-10 px-4 py-3" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelect(id)}
                          className="h-4 w-4 rounded border-gray-300 dark:border-secondary-600 text-teal-600 focus:ring-teal-500"
                        />
                      </td>
                    )}
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className={clsx('px-4 py-3 text-sm text-gray-700 dark:text-gray-300', col.className)}
                      >
                        {getCellValue(row, col, index)}
                      </td>
                    ))}
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default DataTable
