import {
  ArrowUpRight,
  BookOpenText,
  Presentation,
  UsersRound,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useUi } from '@/shared/i18n';

type Role = 'adult' | 'parent' | 'teacher';

const roles = [
  {
    role: 'adult',
    icon: BookOpenText,
    label: 'Ученик',
    description:
      'Учитесь в своём темпе: короткие уроки, практика и видимый прогресс.',
    accent:
      'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300',
    hover:
      'hover:border-emerald-400 hover:shadow-emerald-950/10 focus-visible:ring-emerald-500',
    arrow: 'text-emerald-800 dark:text-emerald-300',
  },
  {
    role: 'parent',
    icon: UsersRound,
    label: 'Родитель',
    description: 'Создайте профиль ребёнка и помогайте ему двигаться вперёд.',
    accent:
      'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300',
    hover:
      'hover:border-amber-400 hover:shadow-amber-950/10 focus-visible:ring-amber-500',
    arrow: 'text-amber-800 dark:text-amber-300',
  },
  {
    role: 'teacher',
    icon: Presentation,
    label: 'Преподаватель',
    description:
      'Работайте с учениками, назначайте уроки и давайте обратную связь.',
    accent: 'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-300',
    hover:
      'hover:border-sky-400 hover:shadow-sky-950/10 focus-visible:ring-sky-500',
    arrow: 'text-sky-800 dark:text-sky-300',
  },
] as const satisfies ReadonlyArray<{
  role: Role;
  icon: typeof BookOpenText;
  label: string;
  description: string;
  accent: string;
  hover: string;
  arrow: string;
}>;

export function RoleSelection({ invite }: { invite?: string | null }) {
  const t = useUi();

  return (
    <section className="relative isolate overflow-hidden px-5 py-16 sm:py-20 lg:px-8 lg:py-24">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-48 right-[-10rem] -z-10 size-120 rounded-full bg-emerald-100/60 blur-3xl dark:bg-emerald-950/40"
      />
      <div className="mx-auto max-w-7xl">
        <div className="max-w-3xl">
          <h1 className="text-4xl font-bold leading-tight tracking-tight text-emerald-950 dark:text-emerald-100 sm:text-5xl lg:text-6xl">
            {t('Как вы будете использовать English JaTu?')}
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-stone-600 dark:text-slate-300 sm:text-lg">
            {t('Выберите роль, чтобы мы подготовили подходящий кабинет.')}
          </p>
        </div>
        <div className="mt-12 grid gap-4 md:grid-cols-3 lg:gap-6">
          {roles.map(
            ({
              role,
              icon: Icon,
              label,
              description,
              accent,
              hover,
              arrow,
            }) => (
              <Link
                key={role}
                to={`/register?role=${role}${invite ? `&invite=${encodeURIComponent(invite)}` : ''}`}
                className={`group flex min-h-64 flex-col rounded-3xl border border-stone-200/90 bg-white p-6 shadow-sm outline-none transition-all duration-200 hover:-translate-y-1 hover:shadow-xl focus-visible:ring-4 active:translate-y-0 active:scale-[.99] dark:border-slate-700 dark:bg-slate-900 sm:p-8 md:min-h-84 ${hover}`}
              >
                <span
                  className={`grid size-16 place-items-center rounded-2xl ${accent}`}
                >
                  <Icon aria-hidden="true" size={32} strokeWidth={1.8} />
                </span>
                <span className="mt-9 block text-2xl font-bold tracking-tight text-emerald-950 dark:text-emerald-100">
                  {t(label)}
                </span>
                <span className="mt-3 block max-w-sm text-sm leading-6 text-stone-600 dark:text-slate-300 sm:text-base">
                  {t(description)}
                </span>
                <ArrowUpRight
                  aria-hidden="true"
                  className={`mt-auto self-end transition-transform duration-200 group-hover:translate-x-1 group-hover:-translate-y-1 ${arrow}`}
                  size={28}
                  strokeWidth={1.8}
                />
              </Link>
            ),
          )}
        </div>
        <p className="mt-9 text-sm text-stone-600 dark:text-slate-300">
          {t('Уже учитесь?')}{' '}
          <Link
            className="font-semibold text-emerald-800 underline-offset-4 hover:underline focus-visible:rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:text-emerald-300"
            to={
              invite ? `/login?invite=${encodeURIComponent(invite)}` : '/login'
            }
          >
            {t('Войти')}
          </Link>
        </p>
      </div>
    </section>
  );
}
