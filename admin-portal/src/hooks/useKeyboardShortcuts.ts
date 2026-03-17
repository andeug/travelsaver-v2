import { useEffect, useCallback } from 'react'

interface KeyboardShortcutHandlers {
  onToggleSidebar?: () => void
  onOpenSearch?: () => void
  onCloseModal?: () => void
}

export function useKeyboardShortcuts({
  onToggleSidebar,
  onOpenSearch,
  onCloseModal,
}: KeyboardShortcutHandlers) {
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      const isMod = e.metaKey || e.ctrlKey

      // Cmd+K / Ctrl+K: Open global search
      if (isMod && e.key === 'k') {
        e.preventDefault()
        onOpenSearch?.()
        return
      }

      // Cmd+B / Ctrl+B: Toggle sidebar
      if (isMod && e.key === 'b') {
        e.preventDefault()
        onToggleSidebar?.()
        return
      }

      // Escape: Close any open modal
      if (e.key === 'Escape') {
        onCloseModal?.()
        return
      }
    },
    [onToggleSidebar, onOpenSearch, onCloseModal]
  )

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [handleKeyDown])
}
