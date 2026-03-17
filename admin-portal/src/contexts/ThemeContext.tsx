import React, { createContext, useContext, useState, useCallback, useEffect } from 'react'

export type Theme = 'light' | 'dark' | 'ocean' | 'sunset' | 'forest'

export interface ThemeContextType {
  theme: Theme
  setTheme: (theme: Theme) => void
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined)

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() => {
    const stored = localStorage.getItem('theme_preference')
    return (stored as Theme) || 'light'
  })

  useEffect(() => {
    const html = document.documentElement
    html.classList.remove('theme-light', 'theme-dark', 'theme-ocean', 'theme-sunset', 'theme-forest', 'dark')

    if (theme !== 'light') {
      html.classList.add(`theme-${theme}`)
    }

    // Add 'dark' class for Tailwind dark: prefix support on dark-background themes
    if (theme === 'dark') {
      html.classList.add('dark')
    }

    localStorage.setItem('theme_preference', theme)
  }, [theme])

  const setTheme = useCallback((newTheme: Theme) => {
    setThemeState(newTheme)
  }, [])

  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  const context = useContext(ThemeContext)
  if (!context) {
    throw new Error('useTheme must be used within ThemeProvider')
  }
  return context
}
