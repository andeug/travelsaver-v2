import { useState, useEffect, useCallback } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  FileText,
  Plus,
  Edit,
  Trash2,
  Eye,
  Loader2,
  Save,
  X,
  Copy,
  Globe,
  FileEdit,
  ArrowLeft,
  ExternalLink,
  Image,
} from 'lucide-react'
import { downloadCSV } from '../../utils/csv'
import { cmsApi } from '../../services/api'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface CMSPage {
  id: string
  title: string
  slug: string
  content: string
  status: 'draft' | 'published'
  meta_description?: string
  featured_image?: string
  author?: string
  created_at?: string
  updated_at?: string
}

interface PageFormData {
  title: string
  slug: string
  content: string
  status: 'draft' | 'published'
  meta_description: string
  featured_image: string
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const generateSlug = (title: string): string =>
  title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')

const formatDate = (dateStr?: string) => {
  if (!dateStr) return '-'
  return new Date(dateStr).toLocaleDateString([], {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

const emptyForm: PageFormData = {
  title: '',
  slug: '',
  content: '',
  status: 'draft',
  meta_description: '',
  featured_image: '',
}

// ---------------------------------------------------------------------------
// Markdown preview (basic)
// ---------------------------------------------------------------------------

function renderMarkdownPreview(text: string): string {
  let html = text
    // Headings
    .replace(/^### (.+)$/gm, '<h3 class="text-lg font-bold mt-4 mb-2">$1</h3>')
    .replace(/^## (.+)$/gm, '<h2 class="text-xl font-bold mt-4 mb-2">$1</h2>')
    .replace(/^# (.+)$/gm, '<h1 class="text-2xl font-bold mt-4 mb-2">$1</h1>')
    // Bold & italic
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    // Links
    .replace(/\[(.+?)\]\((.+?)\)/g, '<a href="$2" class="text-primary-600 underline">$1</a>')
    // Line breaks
    .replace(/\n\n/g, '</p><p class="mb-2">')
    .replace(/\n/g, '<br/>')
  html = `<p class="mb-2">${html}</p>`
  return html
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function PagesListPage() {
  const queryClient = useQueryClient()

  // State
  const [filterStatus, setFilterStatus] = useState('all')
  const [editorMode, setEditorMode] = useState<'list' | 'create' | 'edit'>('list')
  const [editingPageId, setEditingPageId] = useState<string | null>(null)
  const [form, setForm] = useState<PageFormData>(emptyForm)
  const [autoSlug, setAutoSlug] = useState(true)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(null)
  const [showPreview, setShowPreview] = useState(true)

  // Data
  const { data, isLoading, error } = useQuery({
    queryKey: ['cms-pages'],
    queryFn: () => cmsApi.pages(),
  })

  const _rawPages = data?.data
  const pages: CMSPage[] = (Array.isArray(_rawPages) ? _rawPages : (_rawPages?.items ?? [])) as CMSPage[]

  const filteredPages = pages.filter(
    (page) => filterStatus === 'all' || page.status === filterStatus
  )

  const publishedCount = pages.filter((p) => p.status === 'published').length
  const draftCount = pages.filter((p) => p.status === 'draft').length

  // Mutations
  const createPageMutation = useMutation({
    mutationFn: (pageData: PageFormData) => cmsApi.createPage(pageData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cms-pages'] })
      setEditorMode('list')
      setForm(emptyForm)
    },
  })

  const updatePageMutation = useMutation({
    mutationFn: ({ id, data: pageData }: { id: string; data: PageFormData }) =>
      cmsApi.updatePage(id, pageData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cms-pages'] })
      setEditorMode('list')
      setEditingPageId(null)
      setForm(emptyForm)
    },
  })

  const deletePageMutation = useMutation({
    mutationFn: (id: string) => cmsApi.deletePage(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cms-pages'] })
      setShowDeleteConfirm(null)
    },
  })

  // Handlers
  const handleTitleChange = useCallback(
    (title: string) => {
      setForm((prev) => ({
        ...prev,
        title,
        slug: autoSlug ? generateSlug(title) : prev.slug,
      }))
    },
    [autoSlug]
  )

  const handleEditPage = useCallback(
    (page: CMSPage) => {
      setForm({
        title: page.title,
        slug: page.slug,
        content: page.content || '',
        status: page.status,
        meta_description: page.meta_description || '',
        featured_image: page.featured_image || '',
      })
      setEditingPageId(page.id)
      setAutoSlug(false)
      setEditorMode('edit')
    },
    []
  )

  const handleDuplicatePage = useCallback(
    (page: CMSPage) => {
      setForm({
        title: `${page.title} (Copy)`,
        slug: `${page.slug}-copy`,
        content: page.content || '',
        status: 'draft',
        meta_description: page.meta_description || '',
        featured_image: page.featured_image || '',
      })
      setAutoSlug(false)
      setEditorMode('create')
    },
    []
  )

  const handleSave = useCallback(() => {
    if (!form.title.trim() || !form.slug.trim()) return
    if (editorMode === 'edit' && editingPageId) {
      updatePageMutation.mutate({ id: editingPageId, data: form })
    } else {
      createPageMutation.mutate(form)
    }
  }, [form, editorMode, editingPageId, updatePageMutation, createPageMutation])

  const handleSaveAndPublish = useCallback(() => {
    if (!form.title.trim() || !form.slug.trim()) return
    const publishedForm = { ...form, status: 'published' as const }
    if (editorMode === 'edit' && editingPageId) {
      updatePageMutation.mutate({ id: editingPageId, data: publishedForm })
    } else {
      createPageMutation.mutate(publishedForm)
    }
  }, [form, editorMode, editingPageId, updatePageMutation, createPageMutation])

  const handlePreview = useCallback(() => {
    const slug = form.slug || 'preview'
    const legalSlugs = ['terms', 'privacy', 'cookies']
    const url = legalSlugs.includes(slug) ? `/legal/${slug}` : `/${slug}`
    window.open(`http://localhost:3011${url}`, '_blank')
  }, [form.slug])

  const handleCancel = useCallback(() => {
    setEditorMode('list')
    setEditingPageId(null)
    setForm(emptyForm)
    setAutoSlug(true)
  }, [])

  // Reset auto-slug on create mode
  useEffect(() => {
    if (editorMode === 'create') {
      setAutoSlug(true)
    }
  }, [editorMode])

  // ---------------------------------------------------------------------------
  // Editor View
  // ---------------------------------------------------------------------------

  if (editorMode === 'create' || editorMode === 'edit') {
    const isSaving = createPageMutation.isPending || updatePageMutation.isPending

    return (
      <div className="space-y-6">
        {/* Editor Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={handleCancel}
              className="p-2 hover:bg-gray-100 dark:hover:bg-secondary-700 rounded-lg transition-all"
            >
              <ArrowLeft size={20} className="text-secondary-600 dark:text-gray-400" />
            </button>
            <div>
              <h1 className="text-2xl font-bold text-secondary-900 dark:text-white">
                {editorMode === 'create' ? 'Create New Page' : 'Edit Page'}
              </h1>
              <p className="text-secondary-500 dark:text-gray-400 text-sm">
                {editorMode === 'create' ? 'Add a new page to your website' : `Editing: ${form.title || 'Untitled'}`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePreview}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-gray-300 dark:border-secondary-600 text-secondary-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-secondary-700 transition-colors flex items-center gap-2"
            >
              <ExternalLink size={16} />
              Preview
            </button>
            <button
              onClick={handleCancel}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-gray-300 dark:border-secondary-600 text-secondary-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-secondary-700 transition-colors flex items-center gap-2"
            >
              <X size={16} />
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={isSaving || !form.title.trim()}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-primary-700 text-primary-700 hover:bg-primary-50 dark:hover:bg-primary-900/20 transition-colors flex items-center gap-2 disabled:opacity-50"
            >
              {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
              Save Draft
            </button>
            <button
              onClick={handleSaveAndPublish}
              disabled={isSaving || !form.title.trim()}
              className="btn-primary flex items-center gap-2 px-4 py-2 text-sm disabled:opacity-50"
            >
              {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Globe size={16} />}
              Publish
            </button>
          </div>
        </div>

        {/* Editor Form */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Content */}
          <div className="lg:col-span-2 space-y-4">
            {/* Title */}
            <div className="card">
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                Page Title
              </label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder="Enter page title..."
                className="input-field w-full text-lg font-semibold"
              />
            </div>

            {/* Slug */}
            <div className="card">
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-medium text-secondary-700 dark:text-gray-300">
                  URL Slug
                </label>
                <label className="flex items-center gap-2 text-xs text-secondary-500 dark:text-gray-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoSlug}
                    onChange={(e) => setAutoSlug(e.target.checked)}
                    className="rounded border-gray-300"
                  />
                  Auto-generate
                </label>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm text-secondary-400 dark:text-gray-500">/</span>
                <input
                  type="text"
                  value={form.slug}
                  onChange={(e) => {
                    setAutoSlug(false)
                    setForm((prev) => ({ ...prev, slug: e.target.value }))
                  }}
                  placeholder="page-slug"
                  className="input-field flex-1 font-mono text-sm"
                />
              </div>
            </div>

            {/* Content Editor with Markdown Preview */}
            <div className="card">
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-medium text-secondary-700 dark:text-gray-300">
                  Content (Markdown)
                </label>
                <button
                  onClick={() => setShowPreview(!showPreview)}
                  className={`text-xs font-medium px-3 py-1 rounded-md transition-colors ${
                    showPreview
                      ? 'bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-400'
                      : 'bg-gray-100 dark:bg-secondary-700 text-secondary-600 dark:text-gray-400'
                  }`}
                >
                  {showPreview ? 'Hide Preview' : 'Show Preview'}
                </button>
              </div>
              <div className={`${showPreview ? 'grid grid-cols-2 gap-4' : ''}`}>
                <textarea
                  value={form.content}
                  onChange={(e) => setForm((prev) => ({ ...prev, content: e.target.value }))}
                  placeholder="Write your content using Markdown..."
                  rows={20}
                  className="input-field w-full font-mono text-sm resize-y"
                />
                {showPreview && (
                  <div className="border border-gray-200 dark:border-secondary-700 rounded-lg p-4 overflow-y-auto bg-white dark:bg-secondary-800 prose dark:prose-invert max-w-none text-sm">
                    {form.content ? (
                      <div
                        dangerouslySetInnerHTML={{
                          __html: renderMarkdownPreview(form.content),
                        }}
                      />
                    ) : (
                      <p className="text-secondary-400 dark:text-gray-500 italic">
                        Preview will appear here...
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Sidebar */}
          <div className="space-y-4">
            {/* Status */}
            <div className="card">
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                Status
              </label>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setForm((prev) => ({ ...prev, status: 'draft' }))}
                  className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
                    form.status === 'draft'
                      ? 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-400 border border-yellow-300 dark:border-yellow-700'
                      : 'bg-gray-100 dark:bg-secondary-700 text-secondary-600 dark:text-gray-400'
                  }`}
                >
                  <FileEdit size={14} />
                  Draft
                </button>
                <button
                  onClick={() => setForm((prev) => ({ ...prev, status: 'published' }))}
                  className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
                    form.status === 'published'
                      ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 border border-green-300 dark:border-green-700'
                      : 'bg-gray-100 dark:bg-secondary-700 text-secondary-600 dark:text-gray-400'
                  }`}
                >
                  <Globe size={14} />
                  Published
                </button>
              </div>
            </div>

            {/* SEO */}
            <div className="card">
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                Meta Description (SEO)
              </label>
              <textarea
                value={form.meta_description}
                onChange={(e) => setForm((prev) => ({ ...prev, meta_description: e.target.value }))}
                placeholder="Brief description for search engines..."
                rows={3}
                maxLength={160}
                className="input-field w-full text-sm resize-none"
              />
              <p className="text-xs text-secondary-400 dark:text-gray-500 mt-1 text-right">
                {form.meta_description.length}/160
              </p>
            </div>

            {/* Featured Image */}
            <div className="card">
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                Featured Image URL
              </label>
              <div className="flex items-center gap-2">
                <Image size={16} className="text-secondary-400 flex-shrink-0" />
                <input
                  type="text"
                  value={form.featured_image}
                  onChange={(e) => setForm((prev) => ({ ...prev, featured_image: e.target.value }))}
                  placeholder="https://example.com/image.jpg"
                  className="input-field flex-1 text-sm"
                />
              </div>
              {form.featured_image && (
                <div className="mt-3 rounded-lg overflow-hidden border border-gray-200 dark:border-secondary-700">
                  <img
                    src={form.featured_image}
                    alt="Featured"
                    className="w-full h-32 object-cover"
                    onError={(e) => {
                      ;(e.target as HTMLImageElement).style.display = 'none'
                    }}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    )
  }

  // ---------------------------------------------------------------------------
  // List View
  // ---------------------------------------------------------------------------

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
        <button
          onClick={() => {
            setForm(emptyForm)
            setAutoSlug(true)
            setEditorMode('create')
          }}
          className="btn-primary flex items-center gap-2"
        >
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
          <p className="text-secondary-500 dark:text-gray-400 text-sm mb-2">Total Pages</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">{pages.length}</p>
        </div>
        <div className="card">
          <p className="text-secondary-500 dark:text-gray-400 text-sm mb-2">Published</p>
          <p className="text-3xl font-bold text-green-600">{publishedCount}</p>
        </div>
        <div className="card">
          <p className="text-secondary-500 dark:text-gray-400 text-sm mb-2">Drafts</p>
          <p className="text-3xl font-bold text-primary-700">{draftCount}</p>
        </div>
      </div>

      {/* Pages Table */}
      <div className="card overflow-hidden">
        {filteredPages.length === 0 ? (
          <div className="text-center py-12">
            <FileText size={48} className="mx-auto mb-4 text-secondary-300 dark:text-secondary-600" />
            <p className="text-secondary-500 dark:text-gray-400 text-lg mb-4">No pages found.</p>
            <button
              onClick={() => {
                setForm(emptyForm)
                setAutoSlug(true)
                setEditorMode('create')
              }}
              className="btn-primary inline-flex items-center gap-2"
            >
              <Plus size={16} />
              Create your first page
            </button>
          </div>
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
                    Author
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
                        <FileText size={20} className="text-primary-700 flex-shrink-0" />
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
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          page.status === 'published'
                            ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400'
                            : 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-400'
                        }`}
                      >
                        {page.status === 'published' ? (
                          <Globe size={12} className="mr-1" />
                        ) : (
                          <FileEdit size={12} className="mr-1" />
                        )}
                        {page.status ? page.status.charAt(0).toUpperCase() + page.status.slice(1) : 'Unknown'}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-sm text-secondary-600 dark:text-gray-400">
                        {page.author || '-'}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-sm text-secondary-600 dark:text-gray-400">
                        {formatDate(page.updated_at)}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => {
                            const legalSlugs = ['terms', 'privacy', 'cookies']
                            const url = legalSlugs.includes(page.slug) ? `/legal/${page.slug}` : `/${page.slug}`
                            window.open(`http://localhost:3011${url}`, '_blank')
                          }}
                          className="p-2 hover:bg-gray-100 dark:hover:bg-secondary-600 rounded transition-all"
                          title="Preview"
                        >
                          <Eye size={16} className="text-secondary-500" />
                        </button>
                        <button
                          onClick={() => handleEditPage(page)}
                          className="p-2 hover:bg-gray-100 dark:hover:bg-secondary-600 rounded transition-all"
                          title="Edit"
                        >
                          <Edit size={16} className="text-primary-700" />
                        </button>
                        <button
                          onClick={() => handleDuplicatePage(page)}
                          className="p-2 hover:bg-gray-100 dark:hover:bg-secondary-600 rounded transition-all"
                          title="Duplicate"
                        >
                          <Copy size={16} className="text-blue-600" />
                        </button>
                        <button
                          onClick={() => setShowDeleteConfirm(page.id)}
                          className="p-2 hover:bg-gray-100 dark:hover:bg-secondary-600 rounded transition-all"
                          title="Delete"
                        >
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

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-secondary-800 rounded-xl shadow-xl p-6 max-w-md mx-4">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center">
                <Trash2 size={20} className="text-red-600" />
              </div>
              <div>
                <h3 className="font-semibold text-secondary-900 dark:text-white">Delete Page</h3>
                <p className="text-sm text-secondary-500 dark:text-gray-400">
                  This action cannot be undone.
                </p>
              </div>
            </div>
            <p className="text-sm text-secondary-600 dark:text-gray-400 mb-6">
              Are you sure you want to permanently delete this page? All content will be lost.
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                onClick={() => setShowDeleteConfirm(null)}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-gray-300 dark:border-secondary-600 text-secondary-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-secondary-700 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (showDeleteConfirm) deletePageMutation.mutate(showDeleteConfirm)
                }}
                disabled={deletePageMutation.isPending}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-red-600 hover:bg-red-700 text-white transition-colors flex items-center gap-2"
              >
                {deletePageMutation.isPending ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Trash2 size={14} />
                )}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
