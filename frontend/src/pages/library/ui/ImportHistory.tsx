import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { api } from '@/shared/api';
import { useUi } from '@/shared/i18n';
import { DataTable, ErrorView, Loading, Pill, quietButton, td, th } from '@/shared/ui';

type Issue = { loc: (string | number)[]; type: string };
type Operation = {
  id: number; created_at: string; administrator_name: string; source_filename: string;
  format: 'json' | 'zip'; status: 'success' | 'failed'; created_count: number;
  updated_count: number; skipped_count: number; error_count: number;
  report: { preview?: { items?: { index: number; material_uid: string; status: string; errors: Issue[] }[] };
    result?: { created_ids: number[]; updated_ids: number[] }; errors?: Issue[]; failure?: string };
};

function Details({ operation, onClose }: { operation: Operation; onClose: () => void }) {
  const t = useUi();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} onClose={onClose} className="m-auto max-h-[90vh] w-[min(44rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-stone-200 bg-white p-5 text-stone-900 shadow-2xl backdrop:bg-black/60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
    <div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">{t('Импорт')} #{operation.id}</h2><p className="break-all text-sm text-stone-500 dark:text-slate-400">{operation.source_filename}</p></div><button className={quietButton} type="button" onClick={onClose} aria-label={t('Закрыть')}><X size={16}/></button></div>
    <dl className="mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4"><div><dt>{t('Создано')}</dt><dd>{operation.created_count}</dd></div><div><dt>{t('Обновлено')}</dt><dd>{operation.updated_count}</dd></div><div><dt>{t('Пропущено')}</dt><dd>{operation.skipped_count}</dd></div><div><dt>{t('Ошибки')}</dt><dd>{operation.error_count}</dd></div></dl>
    {operation.report.failure && <p className="mt-4 text-sm text-rose-700 dark:text-rose-300">{operation.report.failure}</p>}
    {!!operation.report.errors?.length && <ul className="mt-3 list-inside list-disc text-sm text-rose-700 dark:text-rose-300">{operation.report.errors.map((issue) => <li key={`${issue.loc.join('.')}-${issue.type}`}>{issue.loc.join('.')} · {issue.type}</li>)}</ul>}
    {!!operation.report.preview?.items?.length && <div className="mt-4 max-h-64 overflow-auto"><DataTable><thead><tr><th className={th}>{t('Материал')}</th><th className={th}>{t('Статус')}</th></tr></thead><tbody>{operation.report.preview.items.map((item) => <tr key={item.index}><td className={td}>{item.material_uid || `#${item.index + 1}`}{item.errors.map((issue) => <p key={`${issue.loc.join('.')}-${issue.type}`} className="text-xs text-rose-700 dark:text-rose-300">{issue.loc.join('.')} · {issue.type}</p>)}</td><td className={td}>{t(({ new: 'Готов к импорту', duplicate: 'Дубликат', conflict: 'Конфликт', error: 'Ошибка' } as Record<string, string>)[item.status] || item.status)}</td></tr>)}</tbody></DataTable></div>}
  </dialog>;
}

export function ImportHistory() {
  const t = useUi();
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Operation | null>(null);
  const history = useQuery({ queryKey: ['library', 'import-history', page], queryFn: () => api<{ items: Operation[]; total: number }>(`/admin/library/import/history?offset=${page * 20}&limit=20`) });
  return <section className="mt-8" aria-labelledby="import-history-title"><h2 id="import-history-title" className="mb-3 text-lg font-semibold">{t('История импортов')}</h2>
    {history.isLoading ? <Loading/> : history.error ? <ErrorView message={history.error.message}/> : !history.data?.items.length ? <p className="text-sm text-stone-500 dark:text-slate-400">{t('Импортов пока нет')}</p> : <><DataTable><thead><tr><th className={th}>{t('Дата')}</th><th className={th}>{t('Администратор')}</th><th className={th}>{t('Файл')}</th><th className={th}>{t('Формат')}</th><th className={th}>{t('Статус')}</th><th className={th}>{t('Итог')}</th></tr></thead><tbody>{history.data.items.map((item) => <tr key={item.id} className="border-b border-stone-100 dark:border-slate-800"><td className={td}>{new Date(item.created_at).toLocaleString()}</td><td className={td}>{item.administrator_name}</td><td className={`${td} max-w-36 truncate`} title={item.source_filename}><button type="button" className="text-left text-emerald-700 hover:underline dark:text-emerald-300" onClick={() => setSelected(item)}>{item.source_filename}</button></td><td className={td}>{item.format.toUpperCase()}</td><td className={td}><Pill tone={item.status === 'success' ? 'green' : 'orange'}>{t(item.status === 'success' ? 'Успешно' : 'Ошибка')}</Pill></td><td className={td}>{item.created_count} / {item.updated_count} / {item.skipped_count} / {item.error_count}</td></tr>)}</tbody></DataTable><p className="mt-1 text-xs text-stone-500 dark:text-slate-400">{t('Создано / обновлено / пропущено / ошибок')}</p><div className="mt-3 flex justify-end gap-2"><button type="button" className={quietButton} disabled={page === 0} onClick={() => setPage(page - 1)}>{t('Назад')}</button><button type="button" className={quietButton} disabled={(page + 1) * 20 >= history.data.total} onClick={() => setPage(page + 1)}>{t('Далее')}</button></div></>}
    {selected && <Details operation={selected} onClose={() => setSelected(null)}/>}</section>;
}
