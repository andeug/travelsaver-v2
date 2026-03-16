import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { FileText, Plus, Edit, Trash2, Eye, Loader2 } from 'lucide-react'
import { cmsApi } from '../../services/api'

export default function PagesListPage() {
  const [filterStatus, setFilterStatus] = useState('all')

  const { data, isLoading, error } = useQuery({
    queryKey: ['cms-pages'],
    queryFn: () => cmsApi.pages(),
  })

  const pages = data?.data ?? []

  const filteredPages = pages.filter(
    (page: any) => filterStatus === 'all' || page.status === filterStatus
  )

  const publishedCount = pages.filter((p: any) => p.status === 'published').length
  const draftCount = pages.filter((p: any) => p.status === 'draft').length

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
        <p className="text-red-600 text-lg mb-2">Failed to load pages</p>
        <p className="text-secondary-500 dark:text-gray-400 text-sm">
          {(error as Error).message}
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">CMS Pages</h1>
          <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
            Manage website content and pages
          </p>
        </div>
        <button className="btn-primary flex items-center gap-2">
          <Plus size={18} />
          Create Page
        </button>
      </div>

      {/* Filters */}
      <div className="card">
        <div className="flex items-center gap-4">
          {['all', 'published', 'draft'].map((status) => (
            <button
              key={status}
              onClick={() => setFilterStatus(status)}
              className={`px-4 py-2 rounded-lg font-medium text-sm transition-all ${
                filterStatus === status
                  ? 'bg-primary-700 text-white'
                  : 'bg-gray-100 dark:bg-secondary-700 text-secondary-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-secondary-600'
              }`}
            >
              {status === 'all' ? 'All Pages' : status.charAt(0).toUpperCase() + status.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Total Pages</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">
            {pages.length}
          </p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Published</p>
          <p className="text-3xl font-bold text-green-600">
            {publishedCount}
          </p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Drafts</p>
          <p className="text-3xl font-bold text-primary-700">{draftCount}</p>
        </div>
      </div>

      {/* Pages Table */}
      <div className="card overflow-hidden">
        {filteredPages.length === 0 ? (
          <p className="text-secondary-500 dark:text-gray-400 text-center py-8">
            No pages found.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 dark:bg-secondary-700 border-b border-gray-200 dark:border-secondary-600">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                    Page
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                    Created
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                    Last Modified
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-secondary-700">
                {filteredPages.map((page: any) => (
                  <tr
                    key={page.id}
                    className="hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all"
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <FileText size={20} className="text-primary-700" />
                        <div>
                          <p className="font-semibold text-secondary-900 dark:text-white">
                            {page.title}
                          </p>
                          <p className="text-xs text-secondary-500 dark:text-gray-400">/{page.slug}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`badge text-xs ${
                          page.status === 'published' ? 'badge-success' : 'badge-warning'
                        }`}
                      >
                        {page.status.charAt(0).toUpperCase() + page.status.slice(1)}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-sm text-secondary-600 dark:text-gray-400">
                        {page.created_at
                          ? new Date(page.created_at).toLocaleDateString()
                          : '-'}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-sm text-secondary-600 dark:text-gray-400">
                        {page.updated_at
                          ? new Date(page.updated_at).toLocaleDateString()
                          : '-'}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button className="p-2 hover:bg-gray-100 dark:hover:bg-secondary-600 rounded transition-all">
                          <Eye size={16} className="text-secondary-500" />
                        </button>
                        <button className="p-2 hover:bg-gray-100 dark:hover:bg-secondary-600 rounded transition-all">
                          <Edit size={16} className="text-primary-700" />
                        </button>
                        <button className="p-2 hover:bg-gray-100 dark:hover:bg-secondary-600 rounded transition-all">
                          <Trash2 size={16} className="text-red-600" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
