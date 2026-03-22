/**
 * Download data as CSV file.
 */
export function downloadCSV(data: any[], filename: string, columns?: { key: string; label: string }[]) {
  if (!data?.length) return

  const cols = columns || Object.keys(data[0]).map(k => ({ key: k, label: k.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) }))
  const headers = cols.map(c => c.label).join(',')
  const rows = data.map(row =>
    cols.map(c => {
      const val = row[c.key]
      if (val === null || val === undefined) return ''
      const str = String(val).replace(/"/g, '""')
      return `"${str}"`
    }).join(',')
  )
  const csv = [headers, ...rows].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
