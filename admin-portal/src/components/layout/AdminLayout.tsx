import { useState, useCallback } from 'react'
import { Outlet } from 'react-router-dom'
import Sidebar from './Sidebar'
import TopBar from './TopBar'
import Breadcrumbs from '../shared/Breadcrumbs'
import { useKeyboardShortcuts } from '../../hooks/useKeyboardShortcuts'

export default function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [searchFocusRequested, setSearchFocusRequested] = useState(0)

  const handleToggleSidebar = useCallback(() => {
    setSidebarOpen(prev => !prev)
  }, [])

  const handleOpenSearch = useCallback(() => {
    setSearchFocusRequested(prev => prev + 1)
  }, [])

  const handleCloseModal = useCallback(() => {
    // Close any open dropdowns by dispatching a custom event
    document.dispatchEvent(new CustomEvent('close-all-modals'))
  }, [])

  useKeyboardShortcuts({
    onToggleSidebar: handleToggleSidebar,
    onOpenSearch: handleOpenSearch,
    onCloseModal: handleCloseModal,
  })

  return (
    <div className="flex h-screen bg-gray-50 dark:bg-secondary-900">
      <Sidebar open={sidebarOpen} onToggle={() => setSidebarOpen(!sidebarOpen)} />

      <div className="flex-1 flex flex-col overflow-hidden">
        <TopBar onMenuClick={() => setSidebarOpen(!sidebarOpen)} searchFocusTrigger={searchFocusRequested} />

        <main className="flex-1 overflow-auto">
          <div className="p-8">
            <Breadcrumbs />
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
