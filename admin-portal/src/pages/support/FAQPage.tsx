import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, ChevronDown, Loader2, X, Trash2 } from 'lucide-react'
import { supportApi } from '../../services/api'

export default function FAQPage() {
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [showAddForm, setShowAddForm] = useState(false)
  const [newFaq, setNewFaq] = useState({ question: '', answer: '', category: '', order: 0 })
  const [editingFaq, setEditingFaq] = useState<{ id: string; question: string; answer: string; category: string; order: number } | null>(null)
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null)
  const queryClient = useQueryClient()

  const { data, isLoading, error } = useQuery({
    queryKey: ['faqs'],
    queryFn: () => supportApi.faqs(),
  })

  const createMutation = useMutation({
    mutationFn: (faqData: { question: string; answer: string; category: string; order: number }) =>
      supportApi.createFaq(faqData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['faqs'] })
      setShowAddForm(false)
      setNewFaq({ question: '', answer: '', category: '', order: 0 })
    },
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: { question: string; answer: string; category: string; order: number } }) =>
      supportApi.updateFaq(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['faqs'] })
      setEditingFaq(null)
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => supportApi.deleteFaq(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['faqs'] })
      setDeleteConfirmId(null)
      if (expandedId === deleteConfirmId) setExpandedId(null)
    },
  })

  const _rawFaqs = data?.data
  const faqs = Array.isArray(_rawFaqs) ? _rawFaqs : (_rawFaqs?.items ?? _rawFaqs?.data ?? [])

  const filteredFAQs = faqs.filter(
    (faq: any) =>
      faq.question.toLowerCase().includes(searchTerm.toLowerCase()) ||
      faq.answer.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const categories = Array.from(new Set(faqs.map((faq: any) => faq.category).filter(Boolean))) as string[]

  const handleSubmitFaq = (e: React.FormEvent) => {
    e.preventDefault()
    if (newFaq.question && newFaq.answer) {
      createMutation.mutate(newFaq)
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-96">
        <Loader2 className="animate-spin text-primary-700" size={48} />
      </div>
    )
  }

  if (error) {
    return (
      <div className="card dark:bg-gray-800 dark:border-gray-700 text-center py-12">
        <p className="text-red-600 dark:text-red-400 text-lg mb-2">Failed to load FAQs</p>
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
          <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">FAQ</h1>
          <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
            Manage frequently asked questions
          </p>
        </div>
        <button
          onClick={() => setShowAddForm(!showAddForm)}
          className="btn-primary flex items-center gap-2"
        >
          {showAddForm ? <X size={18} /> : <Plus size={18} />}
          {showAddForm ? 'Cancel' : 'Add FAQ'}
        </button>
      </div>

      {/* Add FAQ Form */}
      {showAddForm && (
        <div className="card">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
            Add New FAQ
          </h3>
          <form onSubmit={handleSubmitFaq} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                Question
              </label>
              <input
                type="text"
                value={newFaq.question}
                onChange={(e) => setNewFaq({ ...newFaq, question: e.target.value })}
                className="input-field w-full dark:bg-gray-700 dark:text-white dark:border-gray-600"
                placeholder="Enter the question..."
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                Answer
              </label>
              <textarea
                value={newFaq.answer}
                onChange={(e) => setNewFaq({ ...newFaq, answer: e.target.value })}
                className="input-field w-full dark:bg-gray-700 dark:text-white dark:border-gray-600"
                rows={4}
                placeholder="Enter the answer..."
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                  Category
                </label>
                <input
                  type="text"
                  value={newFaq.category}
                  onChange={(e) => setNewFaq({ ...newFaq, category: e.target.value })}
                  className="input-field w-full dark:bg-gray-700 dark:text-white dark:border-gray-600"
                  placeholder="e.g., Bookings, Payments"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                  Order
                </label>
                <input
                  type="number"
                  value={newFaq.order}
                  onChange={(e) => setNewFaq({ ...newFaq, order: parseInt(e.target.value) || 0 })}
                  className="input-field w-full dark:bg-gray-700 dark:text-white dark:border-gray-600"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={createMutation.isPending}
                className="btn-primary"
              >
                {createMutation.isPending ? 'Creating...' : 'Create FAQ'}
              </button>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="btn-secondary"
              >
                Cancel
              </button>
            </div>
            {createMutation.isError && (
              <p className="text-red-600 dark:text-red-400 text-sm">
                Failed to create FAQ: {(createMutation.error as Error).message}
              </p>
            )}
          </form>
        </div>
      )}

      {/* Search */}
      <div className="card">
        <input
          type="text"
          placeholder="Search FAQs..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="input-field w-full dark:bg-gray-700 dark:text-white dark:border-gray-600"
        />
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card dark:bg-gray-800 dark:border-gray-700">
          <p className="text-secondary-500 dark:text-gray-400 text-sm mb-2">Total FAQs</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">
            {faqs.length}
          </p>
        </div>
        <div className="card dark:bg-gray-800 dark:border-gray-700">
          <p className="text-secondary-500 dark:text-gray-400 text-sm mb-2">Categories</p>
          <p className="text-3xl font-bold text-primary-700">
            {categories.length}
          </p>
        </div>
        <div className="card dark:bg-gray-800 dark:border-gray-700">
          <p className="text-secondary-500 dark:text-gray-400 text-sm mb-2">Matching Search</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">
            {filteredFAQs.length}
          </p>
        </div>
      </div>

      {/* FAQs by Category */}
      <div className="space-y-6">
        {categories.length > 0 ? (
          categories.map((category) => {
            const categoryFAQs = filteredFAQs.filter((faq: any) => faq.category === category)

            if (categoryFAQs.length === 0) return null

            return (
              <div key={category} className="card">
                <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
                  {category}
                </h3>

                <div className="space-y-2">
                  {categoryFAQs.map((faq: any) => (
                    <div
                      key={faq.id}
                      className="border border-gray-200 dark:border-secondary-700 rounded-lg overflow-hidden"
                    >
                      <button
                        onClick={() => setExpandedId(expandedId === faq.id ? null : faq.id)}
                        className="w-full px-6 py-4 flex items-center justify-between hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all"
                      >
                        <div className="text-left flex-1">
                          <p className="font-semibold text-secondary-900 dark:text-white">
                            {faq.question}
                          </p>
                          <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
                            Order: {faq.order ?? '-'}
                          </p>
                        </div>
                        <ChevronDown
                          size={20}
                          className={`text-secondary-500 transition-transform ${
                            expandedId === faq.id ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {expandedId === faq.id && (
                        <div className="px-6 py-4 bg-gray-50 dark:bg-secondary-700/50 border-t border-gray-200 dark:border-secondary-700">
                          <p className="text-secondary-700 dark:text-gray-300 mb-4">{faq.answer}</p>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => setEditingFaq({ id: faq.id, question: faq.question, answer: faq.answer, category: faq.category ?? '', order: faq.order ?? 0 })}
                              className="text-sm text-primary-700 hover:text-primary-800 dark:text-primary-400 dark:hover:text-primary-300 font-medium"
                            >
                              Edit
                            </button>
                            <span className="text-gray-300 dark:text-gray-600">|</span>
                            <button
                              onClick={() => setDeleteConfirmId(faq.id)}
                              className="text-sm text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300 font-medium"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )
          })
        ) : (
          // If no categories, show all FAQs in a flat list
          filteredFAQs.length > 0 && (
            <div className="card">
              <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
                All FAQs
              </h3>
              <div className="space-y-2">
                {filteredFAQs.map((faq: any) => (
                  <div
                    key={faq.id}
                    className="border border-gray-200 dark:border-secondary-700 rounded-lg overflow-hidden"
                  >
                    <button
                      onClick={() => setExpandedId(expandedId === faq.id ? null : faq.id)}
                      className="w-full px-6 py-4 flex items-center justify-between hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all"
                    >
                      <div className="text-left flex-1">
                        <p className="font-semibold text-secondary-900 dark:text-white">
                          {faq.question}
                        </p>
                        <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
                          Order: {faq.order ?? '-'}
                        </p>
                      </div>
                      <ChevronDown
                        size={20}
                        className={`text-secondary-500 transition-transform ${
                          expandedId === faq.id ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {expandedId === faq.id && (
                      <div className="px-6 py-4 bg-gray-50 dark:bg-secondary-700/50 border-t border-gray-200 dark:border-secondary-700">
                        <p className="text-secondary-700 dark:text-gray-300 mb-4">{faq.answer}</p>
                        <div className="flex items-center gap-2">
                          <button className="text-sm text-primary-700 hover:text-primary-800 dark:text-primary-400 dark:hover:text-primary-300 font-medium">
                            Edit
                          </button>
                          <span className="text-gray-300 dark:text-gray-600">|</span>
                          <button className="text-sm text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300 font-medium">
                            Delete
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )
        )}
      </div>

      {/* Empty state when no FAQs match */}
      {filteredFAQs.length === 0 && (
        <div className="card text-center py-12">
          <p className="text-secondary-600 dark:text-gray-400 text-lg mb-2">
            No FAQs found
          </p>
          <p className="text-secondary-500 dark:text-gray-500 text-sm">
            {searchTerm ? 'Try adjusting your search.' : 'Click "Add FAQ" to create one.'}
          </p>
        </div>
      )}

      {/* Edit FAQ Modal */}
      {editingFaq && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-secondary-800 rounded-xl shadow-xl p-6 max-w-lg w-full mx-4">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Edit FAQ
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                  Question
                </label>
                <input
                  type="text"
                  value={editingFaq.question}
                  onChange={(e) => setEditingFaq({ ...editingFaq, question: e.target.value })}
                  className="input-field w-full dark:bg-gray-700 dark:text-white dark:border-gray-600"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                  Answer
                </label>
                <textarea
                  value={editingFaq.answer}
                  onChange={(e) => setEditingFaq({ ...editingFaq, answer: e.target.value })}
                  className="input-field w-full dark:bg-gray-700 dark:text-white dark:border-gray-600"
                  rows={4}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                    Category
                  </label>
                  <input
                    type="text"
                    value={editingFaq.category}
                    onChange={(e) => setEditingFaq({ ...editingFaq, category: e.target.value })}
                    className="input-field w-full dark:bg-gray-700 dark:text-white dark:border-gray-600"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                    Order
                  </label>
                  <input
                    type="number"
                    value={editingFaq.order}
                    onChange={(e) => setEditingFaq({ ...editingFaq, order: parseInt(e.target.value) || 0 })}
                    className="input-field w-full dark:bg-gray-700 dark:text-white dark:border-gray-600"
                  />
                </div>
              </div>
            </div>
            <div className="flex gap-2 mt-6">
              <button
                onClick={() => {
                  if (editingFaq.question && editingFaq.answer) {
                    updateMutation.mutate({
                      id: editingFaq.id,
                      data: { question: editingFaq.question, answer: editingFaq.answer, category: editingFaq.category, order: editingFaq.order },
                    })
                  }
                }}
                disabled={updateMutation.isPending}
                className="btn-primary"
              >
                {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
              </button>
              <button
                onClick={() => setEditingFaq(null)}
                className="btn-secondary"
              >
                Cancel
              </button>
            </div>
            {updateMutation.isError && (
              <p className="text-red-600 dark:text-red-400 text-sm mt-2">
                Failed to update FAQ.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Delete FAQ Confirmation */}
      {deleteConfirmId && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-secondary-800 rounded-xl shadow-xl p-6 max-w-md mx-4">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center">
                <Trash2 size={20} className="text-red-600" />
              </div>
              <div>
                <h3 className="font-semibold text-secondary-900 dark:text-white">Delete FAQ</h3>
                <p className="text-sm text-secondary-500 dark:text-gray-400">
                  This action cannot be undone.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-3">
              <button
                onClick={() => setDeleteConfirmId(null)}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (deleteConfirmId) deleteMutation.mutate(deleteConfirmId)
                }}
                disabled={deleteMutation.isPending}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-red-600 hover:bg-red-700 text-white transition-colors"
              >
                {deleteMutation.isPending ? 'Deleting...' : 'Delete'}
              </button>
            </div>
            {deleteMutation.isError && (
              <p className="text-red-600 dark:text-red-400 text-sm mt-2">Failed to delete FAQ.</p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
