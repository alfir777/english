import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { App } from '@/app/App'
import { LanguageProvider } from '@/shared/i18n'
import { ThemeProvider } from '@/shared/theme'
import './style.css'

const client = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 15_000 } } })

const root = document.getElementById('root')
if (!root) throw new Error('Root element is missing')

ReactDOM.createRoot(root).render(
  <React.StrictMode><LanguageProvider><ThemeProvider><QueryClientProvider client={client}><BrowserRouter><App /></BrowserRouter></QueryClientProvider></ThemeProvider></LanguageProvider></React.StrictMode>,
)
