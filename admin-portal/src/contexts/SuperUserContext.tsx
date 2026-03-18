import { createContext, useContext, useState, useCallback, ReactNode } from 'react'
import { useAuth } from './AuthContext'

interface SuperUserContextValue {
  superUserMode: boolean
  toggleSuperUserMode: () => void
  canEnableSuperUser: boolean
}

const SuperUserContext = createContext<SuperUserContextValue>({
  superUserMode: false,
  toggleSuperUserMode: () => {},
  canEnableSuperUser: false,
})

export function SuperUserProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const canEnableSuperUser = user?.role === 'super_admin' || user?.role === 'admin'
  const [superUserMode, setSuperUserMode] = useState(false)

  const toggleSuperUserMode = useCallback(() => {
    if (!canEnableSuperUser) return
    setSuperUserMode((prev) => !prev)
  }, [canEnableSuperUser])

  return (
    <SuperUserContext.Provider value={{ superUserMode, toggleSuperUserMode, canEnableSuperUser }}>
      {children}
    </SuperUserContext.Provider>
  )
}

export function useSuperUser() {
  return useContext(SuperUserContext)
}
