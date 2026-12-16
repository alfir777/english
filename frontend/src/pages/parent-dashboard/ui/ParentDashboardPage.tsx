import { useUi } from '@/shared/i18n'
import { useQuery } from '@tanstack/react-query'
import { GraduationCap, Plus } from 'lucide-react'
import { api } from '@/shared/api'
import { Head, Pill, Message, Label, Loading, ErrorView } from '@/shared/ui'
import { btn, card, field, secondary } from '@/shared/ui'
import type { Session } from '@/entities/session'
import type { Learner } from '@/entities/learner'
import { useParentProfiles } from '@/features/parent-profiles'

export function ParentDashboardPage({ session }: { session: Session }) {
  const t = useUi()
  const { data, error, isLoading } = useQuery({ queryKey: ['parent'], queryFn: () => api<{ children: Learner[] }>('/parent') })
  const { add, changePassword, problem, message } = useParentProfiles(session)

  if (isLoading) return <Loading/>
  if (error || !data) return <ErrorView message={(error as Error)?.message}/>
  return <div className="mx-auto max-w-7xl px-5 py-12 lg:px-8">
    <Head eyebrow={t("Кабинет родителя")} title={t("Здравствуйте, ${}", {value0: session.user?.name ?? ''})} text={t("Создайте профиль ребёнка и следите за его успехами.")}/>
    <Message error={problem} success={message}/>
    <div className="mt-9 grid gap-8 lg:grid-cols-[1.2fr_.8fr]">
      <section>
        <h2 className="mb-5 text-2xl font-bold text-emerald-950 dark:text-emerald-100">{t("Мои дети")}</h2>
        <div className="grid gap-4">
          {data.children.length ? data.children.map(child => {
            const done = Object.values(child.progress).reduce((sum, x) => sum + x.passed, 0)
            return <div className={card} key={child.id}>
              <div className="flex items-start justify-between"><div className="flex items-center gap-3"><span className="grid size-12 place-items-center rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300"><GraduationCap/></span><div><h3 className="font-bold">{child.name}</h3><p className="text-sm text-stone-500 dark:text-slate-400">{t("Логин:")} {child.username}</p></div></div><Pill>{child.level}</Pill></div>
              <p className="mt-5 border-t border-stone-100 dark:border-slate-800 pt-4 text-sm text-stone-600 dark:text-slate-300">{t("Верных ответов в упражнениях:")} <strong className="text-emerald-800 dark:text-emerald-300">{done}</strong></p>
              <form className="mt-4 flex flex-wrap items-end gap-2" onSubmit={e => changePassword(e, child)}>
                <Label title={t("Новый пароль ребёнка")}><input className={field} type="password" name="password" minLength={10} required/></Label>
                <button type="submit" className={secondary}>{t("Сменить пароль")}</button>
              </form>
            </div>
          }) : <div className={`${card} text-sm text-stone-600 dark:text-slate-300`}>{t("Профилей пока нет. Добавьте ребёнка справа.")}</div>}
        </div>
      </section>
      <section>
        <h2 className="mb-5 text-2xl font-bold text-emerald-950 dark:text-emerald-100">{t("Добавить ребёнка")}</h2>
        <form onSubmit={add} className={`${card} grid gap-4`}>
          <Label title={t("Имя")}><input className={field} name="name" required maxLength={120} placeholder={t("Как зовут ребёнка")}/></Label>
          <Label title={t("Логин латиницей")}><input className={field} name="username" required minLength={3} maxLength={30} pattern="[a-zA-Z0-9_.-]{3,30}" placeholder="student_name"/></Label>
          <Label title={t("Пароль, минимум 10 символов")}><input className={field} name="password" type="password" required minLength={10}/></Label>
          <label className="flex gap-3 text-xs leading-5 text-stone-600 dark:text-slate-300"><input type="checkbox" name="parent_confirmed" value="yes" required className="mt-1"/> {t("Я родитель или законный представитель, ребёнку не менее 7 лет, и я разрешаю создать его профиль.")}</label>
          <button type="submit" className={btn}><Plus size={16}/> {t("Создать профиль")}</button>
        </form>
      </section>
    </div>
  </div>
}
