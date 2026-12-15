import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { IntlProvider, useTranslations, type TranslationValues } from 'use-intl'
import { translations } from './messages'

export type Language = 'ru' | 'en'

const sourceToId = new Map<string, string>(translations.map(([source], index) => [source, `m${index}`]))
const russianMessages = Object.fromEntries(translations.map(([source], index) => {
  let value = 0
  return [`m${index}`, source.replace(/\$\{\}/g, () => `{value${value++}}`)]
}))
const englishMessages = Object.fromEntries(translations.map(([, english], index) => [`m${index}`, english]))

const LanguageContext = createContext<{ language: Language; setLanguage: (value: Language) => void } | null>(null)

function initialLanguage(): Language {
  try { return localStorage.getItem('english-language') === 'en' ? 'en' : 'ru' }
  catch { return 'ru' }
}

let activeLanguage = initialLanguage()

export function currentLanguage(): Language {
  return activeLanguage
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(initialLanguage)
  const setLanguage = useCallback((value: Language) => {
    activeLanguage = value
    setLanguageState(value)
  }, [])
  const value = useMemo(() => ({ language, setLanguage }), [language, setLanguage])

  useEffect(() => {
    activeLanguage = language
    document.documentElement.lang = language
    document.title = language === 'ru' ? 'English JaTu — английский шаг за шагом' : 'English JaTu — English step by step'
    try { localStorage.setItem('english-language', language) } catch { /* Storage can be unavailable. */ }
  }, [language])

  return <LanguageContext.Provider value={value}>
    <IntlProvider locale={language} messages={language === 'ru' ? russianMessages : englishMessages}>
      {children}
    </IntlProvider>
  </LanguageContext.Provider>
}

export function useLanguage() {
  const context = useContext(LanguageContext)
  if (!context) throw new Error('LanguageProvider is missing')
  return context
}

export function useUi() {
  const translate = useTranslations()
  return (source: string, values?: TranslationValues) => {
    const id = sourceToId.get(source)
    return id ? translate(id, values) : source
  }
}
