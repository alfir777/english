import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  GraduationCap,
  UsersRound,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Session } from '@/entities/session';
import heroImage from '@/shared/assets/learning-together.png';
import { useUi } from '@/shared/i18n';
import { btn, secondary } from '@/shared/ui';

const focus =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600';

export function HomePage({ session }: { session: Session }) {
  const t = useUi();
  const destination = session.user
    ? '/dashboard'
    : session.signup_open
      ? '/register'
      : '/login';
  const cta = session.user
    ? t('Открыть кабинет')
    : session.signup_open
      ? t('Создать аккаунт')
      : t('Войти в кабинет');
  const audiences = [
    {
      icon: BookOpen,
      title: 'Ученик',
      text: 'Проходите уроки и упражнения в своём темпе, следите за прогрессом и отвечайте на задания преподавателя.',
    },
    {
      icon: GraduationCap,
      title: 'Преподаватель',
      text: 'Работайте со своими учениками, назначайте существующие уроки и оставляйте отзыв по домашней работе.',
    },
    {
      icon: UsersRound,
      title: 'Родитель',
      text: 'Создавайте профили детей, управляйте доступом и наблюдайте за их обучением.',
    },
  ];
  const capabilities = [
    ['Уроки A1 и A2', 'Изучайте тему по объяснениям и примерам.'],
    ['Упражнения с проверкой', 'Получайте результат и пояснение после ответа.'],
    [
      'Задания и обратная связь',
      'Преподаватель может назначить урок и прокомментировать домашнюю работу.',
    ],
  ];

  return (
    <>
      <section className="bg-[#eaf0e8] dark:bg-slate-900">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-12 md:grid-cols-[.96fr_1.04fr] md:gap-8 md:py-16 lg:px-8">
          <div className="max-w-xl">
            <p className="text-sm font-semibold tracking-wide text-emerald-800 dark:text-emerald-300">
              English JaTu
            </p>
            <h1 className="mt-4 text-[clamp(2.35rem,4.4vw,4.5rem)] font-semibold leading-[1.06] tracking-[-.055em] text-emerald-950 dark:text-white">
              {t('Учитесь английскому. Помогайте учиться другим.')}
            </h1>
            <p className="mt-6 max-w-lg text-base leading-7 text-stone-700 dark:text-slate-300 sm:text-lg">
              {t(
                'Уроки и практика для самостоятельного обучения. Ученики и преподаватели работают вместе с заданиями и обратной связью.',
              )}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to={destination} className={`${btn} ${focus}`}>
                {cta}
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
              <a href="#audiences" className={`${secondary} ${focus}`}>
                {t('Узнать больше')}
              </a>
            </div>
          </div>
          <div className="overflow-hidden rounded-[1.75rem] bg-emerald-800 shadow-[0_25px_70px_rgba(18,69,49,.14)]">
            <img
              src={heroImage}
              alt={t(
                'Преподаватель занимается с учеником, родитель помогает ребёнку',
              )}
              className="aspect-[5/4] w-full object-cover md:aspect-[1.07] lg:aspect-[1.2]"
              fetchPriority="high"
            />
          </div>
        </div>
      </section>

      <section
        id="audiences"
        className="mx-auto max-w-7xl scroll-mt-24 px-5 py-16 sm:py-20 lg:px-8"
      >
        <div className="grid gap-8 lg:grid-cols-[.7fr_1.3fr] lg:gap-14">
          <div>
            <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
              {t('Для каждого участника обучения')}
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-emerald-950 dark:text-white sm:text-4xl">
              {t('Один процесс. Свой кабинет для каждой роли.')}
            </h2>
          </div>
          <div className="divide-y divide-stone-200 border-y border-stone-200 dark:divide-slate-800 dark:border-slate-800">
            {audiences.map(({ icon: Icon, title, text }) => (
              <div
                key={title}
                className="grid gap-4 py-6 sm:grid-cols-[3rem_9rem_1fr] sm:items-start sm:gap-5"
              >
                <span className="grid size-11 place-items-center rounded-xl bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
                  <Icon size={21} aria-hidden="true" />
                </span>
                <h3 className="text-lg font-semibold text-stone-900 dark:text-white">
                  {t(title)}
                </h3>
                <p className="max-w-xl text-sm leading-6 text-stone-600 dark:text-slate-300">
                  {t(text)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="teacher" className="scroll-mt-20 bg-emerald-950 text-white">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-16 lg:grid-cols-[.78fr_1.22fr] lg:items-center lg:gap-12 lg:px-8 lg:py-20">
          <div>
            <p className="text-sm font-semibold text-emerald-300">
              {t('Для преподавателя')}
            </p>
            <h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
              {t('Рабочее пространство для занятий с учениками')}
            </h2>
            <p className="mt-5 max-w-md text-base leading-7 text-emerald-50/80">
              {t(
                'Откройте ученика, подберите урок и назначьте задание. Ответ и обратная связь остаются рядом с учебными материалами.',
              )}
            </p>
            <Link
              to={destination}
              className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-white underline decoration-emerald-400 underline-offset-8 transition hover:text-emerald-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
            >
              {cta}
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
          <div
            className="overflow-hidden rounded-2xl border border-white/15 bg-[#f8f9f7] text-stone-900 shadow-2xl dark:bg-slate-900 dark:text-white"
            role="img"
            aria-label={t('Превью кабинета преподавателя')}
          >
            <div className="flex items-center gap-2 border-b border-stone-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
              <span className="grid size-7 place-items-center rounded-md bg-emerald-800 text-white">
                <BookOpen size={15} />
              </span>
              <strong className="text-sm">
                english
                <span className="text-emerald-600 dark:text-emerald-400">
                  .jatu
                </span>
              </strong>
              <span className="ml-auto text-xs text-stone-500 dark:text-slate-400">
                {t('Рабочий журнал')}
              </span>
            </div>
            <div className="grid min-h-64 grid-cols-[35%_65%] sm:grid-cols-[30%_70%]">
              <div className="border-r border-stone-200 p-4 dark:border-slate-700">
                <p className="text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-slate-400">
                  {t('Ученики')}
                </p>
                <div className="mt-4 rounded-lg border border-dashed border-stone-300 px-3 py-4 text-xs leading-5 text-stone-500 dark:border-slate-700 dark:text-slate-400">
                  {t('Ученики появятся после подтверждения связи.')}
                </div>
              </div>
              <div className="p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-sm">{t('Учебные материалы')}</strong>
                  <span className="text-xs text-stone-500 dark:text-slate-400">
                    A1 · A2
                  </span>
                </div>
                <div className="mt-4 divide-y divide-stone-200 border-y border-stone-200 dark:divide-slate-700 dark:border-slate-700">
                  {[
                    'Hello! Знакомство',
                    'I am, you are',
                    'Сравниваем вещи',
                  ].map((title, index) => (
                    <div key={title} className="flex items-center gap-3 py-3">
                      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300">
                        <BookOpen size={15} />
                      </span>
                      <span className="min-w-0 flex-1 truncate text-xs font-medium sm:text-sm">
                        {t(title)}
                      </span>
                      <span className="text-xs text-stone-500 dark:text-slate-400">
                        {index === 2 ? 'A2' : 'A1'}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="mt-4 text-xs text-stone-500 dark:text-slate-400">
                  {t(
                    'Пример интерфейса с темами из подготовленных материалов.',
                  )}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        id="learning"
        className="mx-auto grid max-w-7xl scroll-mt-24 gap-10 px-5 py-16 md:grid-cols-[.9fr_1.1fr] md:gap-16 sm:py-20 lg:px-8"
      >
        <div>
          <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
            {t('Обучение на практике')}
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-emerald-950 dark:text-white sm:text-4xl">
            {t('Понятный урок. Проверка. Следующий шаг.')}
          </h2>
          <p className="mt-5 max-w-md leading-7 text-stone-600 dark:text-slate-300">
            {t(
              'Подготовленные уроки A1 и A2 включают объяснения, примеры для взрослых и детей и упражнения. Доступные уроки появляются в кабинете после публикации.',
            )}
          </p>
        </div>
        <div className="divide-y divide-stone-200 border-t border-stone-200 dark:divide-slate-800 dark:border-slate-800">
          {capabilities.map(([title, description]) => (
            <div key={title} className="flex gap-4 py-5">
              <CheckCircle2
                size={20}
                className="mt-0.5 shrink-0 text-emerald-700 dark:text-emerald-400"
                aria-hidden="true"
              />
              <div>
                <h3 className="font-semibold text-stone-900 dark:text-white">
                  {t(title)}
                </h3>
                <p className="mt-1 text-sm leading-6 text-stone-600 dark:text-slate-300">
                  {t(description)}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-[#e8eee8] dark:bg-slate-900">
        <div className="mx-auto flex max-w-7xl flex-col gap-7 px-5 py-14 sm:flex-row sm:items-center sm:justify-between lg:px-8">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight text-emerald-950 dark:text-white">
              {t('Ваш следующий шаг — в English JaTu')}
            </h2>
            <p className="mt-2 text-sm text-stone-600 dark:text-slate-300">
              {t(
                'Для самостоятельной практики, занятий с учениками и поддержки ребёнка.',
              )}
            </p>
          </div>
          <Link to={destination} className={`${btn} ${focus} w-fit shrink-0`}>
            {cta}
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </section>
    </>
  );
}
