import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { App } from '@/app/App'
import { LanguageProvider } from '@/shared/i18n'
import { Sentry } from '@/shared/monitoring'
import { ThemeProvider } from '@/shared/theme'
import { ErrorView } from '@/shared/ui'
import './style.css'

const client = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 15_000 } } })

const root = document.getElementById('root')
if (!root) throw new Error('Root element is missing')

ReactDOM.createRoot(root).render(
  <React.StrictMode><LanguageProvider><ThemeProvider><Sentry.ErrorBoundary fallback={<ErrorView />}><QueryClientProvider client={client}><BrowserRouter><App /></BrowserRouter></QueryClientProvider></Sentry.ErrorBoundary></ThemeProvider></LanguageProvider></React.StrictMode>,
)
