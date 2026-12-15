import { Moon, Sun } from 'lucide-react'
import { useLanguage, useUi } from '@/shared/i18n'
import { useTheme } from '@/shared/theme'

export function AppearanceControls() {
  const { language, setLanguage } = useLanguage()
  const { theme, setTheme } = useTheme()
  const t = useUi()

  return <div className="flex items-center gap-2">
    <div className="grid h-10 w-[88px] shrink-0 grid-cols-2 rounded-xl border border-stone-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
      {(['ru', 'en'] as const).map(value => <button
        key={value}
        type="button"
        aria-pressed={language === value}
        aria-label={value === 'ru' ? 'Русский' : 'English'}
        onClick={() => setLanguage(value)}
        className={`grid h-full min-w-0 place-items-center rounded-[9px] text-xs font-bold leading-none transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${language === value ? 'bg-emerald-800 text-white dark:bg-emerald-600' : 'text-stone-500 hover:text-emerald-800 dark:text-slate-400 dark:hover:text-emerald-300'}`}
      >{value.toUpperCase()}</button>)}
    </div>
    <button
      type="button"
      aria-label={t(theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему')}
      title={t(theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему')}
      onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
      className="grid size-10 place-items-center rounded-xl border border-stone-200 bg-white text-stone-700 transition hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
    >
      {theme === 'dark' ? <Sun size={18}/> : <Moon size={18}/>}
    </button>
  </div>
}
