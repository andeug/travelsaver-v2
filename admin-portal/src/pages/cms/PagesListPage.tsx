import React, { useState } from 'react'
import { FileText, Plus, Edit, Trash2, Eye } from 'lucide-react'

const mockPages = [
  {
    id: 1,
    title: 'Homepage',
    slug: 'home',
    status: 'published',
    views: 15420,
    lastModified: '2024-03-10',
  },
  {
    id: 2,
    title: 'About Us',
    slug: 'about',
    status: 'published',
    views: 3210,
    lastModified: '2024-02-28',
  },
  {
    id: 3,
    title: 'Travel Guides',
    slug: 'guides',
    status: 'published',
    views: 8950,
    lastModified: '2024-03-08',
  },
  {
    id: 4,
    title: 'Terms of Service',
    slug: 'terms',
    status: 'published',
    views: 1250,
    lastModified: '2024-01-15',
  },
  {
    id: 5,
    title: 'Privacy Policy',
    slug: 'privacy',
    status: 'published',
    views: 2180,
    lastModified: '2024-02-01',
  },
  {
    id: 6,
    title: 'Contact Us',
    slug: 'contact',
    status: 'draft',
    views: 0,
    lastModified: '2024-03-05',
  },
]

export default function PagesListPage() {
  const [filterStatus, setFilterStatus] = useState('all')

  const filteredPages = mockPages.filter(
    (page) => filterStatus === 'all' || page.status === filterStatus
  )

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
            {mockPages.length}
          </p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Published</p>
          <p className="text-3xl font-bold text-green-600">
            {mockPages.filter((p) => p.status === 'published').length}
          </p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Total Views</p>
          <p className="text-3xl font-bold text-primary-700">31,010</p>
        </div>
      </div>

      {/* Pages Table */}
      <div className="card overflow-hidden">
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
                  Views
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
              {filteredPages.map((page) => (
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
                    <span className="text-secondary-900 dark:text-white font-semibold">
                      {page.views.toLocaleString()}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="text-sm text-secondary-600 dark:text-gray-400">
                      {page.lastModified}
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
      </div>
    </div>
  )
}
