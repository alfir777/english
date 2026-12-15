import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

export type Theme = 'light' | 'dark'
const ThemeContext = createContext<{ theme: Theme; setTheme: (value: Theme) => void } | null>(null)

function initialTheme(): Theme {
  try {
    const stored = localStorage.getItem('english-theme')
    if (stored === 'light' || stored === 'dark') return stored
  } catch { /* Storage can be unavailable. */ }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(initialTheme)
  const value = useMemo(() => ({ theme, setTheme }), [theme])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#020617' : '#f7f8f3')
    try { localStorage.setItem('english-theme', theme) } catch { /* Storage can be unavailable. */ }
  }, [theme])

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  const context = useContext(ThemeContext)
  if (!context) throw new Error('ThemeProvider is missing')
  return context
}
