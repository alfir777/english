import type { ReactNode } from 'react';
import heroImage from '@/shared/assets/learning-together.png';
import { useUi } from '@/shared/i18n';

export function AuthShell({
  title,
  description,
  children,
  back,
}: {
  title: string;
  description: string;
  children: ReactNode;
  back?: ReactNode;
}) {
  const t = useUi();
  return (
    <div className="mx-auto grid min-h-[min(720px,calc(100vh-4rem))] max-w-7xl lg:grid-cols-[.86fr_1.14fr]">
      <aside className="relative hidden overflow-hidden bg-emerald-950 text-white lg:flex lg:flex-col lg:justify-end">
        <img
          src={heroImage}
          alt=""
          className="absolute inset-0 h-full w-full object-cover opacity-45"
          loading="lazy"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-emerald-950 via-emerald-950/50 to-transparent" />
        <div className="relative p-12">
          <p className="text-sm font-semibold text-emerald-200">English JaTu</p>
          <p className="mt-4 max-w-sm text-3xl font-semibold leading-tight tracking-tight">
            {t('Учитесь самостоятельно и работайте вместе с преподавателем.')}
          </p>
          <p className="mt-4 max-w-sm text-sm leading-6 text-emerald-100/80">
            {t('У каждого участника обучения — своё удобное пространство.')}
          </p>
        </div>
      </aside>
      <div className="flex items-center justify-center px-5 py-10 sm:px-8 lg:py-14">
        <div className="w-full max-w-md">
          {back}
          <h1 className="text-3xl font-semibold tracking-tight text-emerald-950 dark:text-white">
            {title}
          </h1>
          <p className="mt-2 text-sm leading-6 text-stone-600 dark:text-slate-300">
            {description}
          </p>
          <div className="mt-8">{children}</div>
        </div>
      </div>
    </div>
  );
}
