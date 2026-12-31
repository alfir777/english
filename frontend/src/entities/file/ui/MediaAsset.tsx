import { lazy, Suspense, useEffect, useState } from 'react';
import { api } from '@/shared/api';
import { useUi } from '@/shared/i18n';
import { AudioPlayer } from './AudioPlayer';

const PdfViewer = lazy(() => import('./PdfViewer').then((module) => ({ default: module.PdfViewer })));

export function MediaAsset({ id, kind, title, caption, alt, level, category, instruction, transcript, vocabulary }: { id: string; kind: 'audio' | 'image' | 'worksheet' | 'attachment'; title?: string; caption?: string; alt?: string; level?: string; category?: string; instruction?: string; transcript?: string; vocabulary?: { word: string; translation: string }[] }) {
  const t = useUi();
  const [src, setSrc] = useState('');
  const [info, setInfo] = useState<{ name: string; mime_type: string; size: number } | null>(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [zoom, setZoom] = useState(false);
  const linkPath = `/files/${id}/link?retry=${revision}`;
  useEffect(() => {
    let active = true;
    setSrc(''); setError(''); setInfo(null);
    if (id) void api<{ url: string; name: string; mime_type: string; size: number }>(linkPath).then((result) => { if (active) { setSrc(result.url); setInfo(result); } }).catch((cause: Error) => { if (active) setError(cause.message); });
    return () => { active = false; };
  }, [id, linkPath]);
  const download = async () => {
    try { const result = await api<{ url: string }>(`/files/${id}/link?download=true`); window.location.href = result.url; }
    catch (cause) { setError((cause as Error).message); }
  };
  if (kind === 'audio') return src
    ? <AudioPlayer key={src} src={src} title={title || info?.name} caption={caption} level={level} category={category} instruction={instruction} transcript={transcript} vocabulary={vocabulary} onRetry={() => setRevision((value) => value + 1)}/>
    : <div className="rounded-2xl border border-stone-200 bg-white p-5 text-sm dark:border-slate-700 dark:bg-slate-900">{error ? <p role="alert" className="text-rose-700 dark:text-rose-300">{error} <button type="button" className="underline" onClick={() => setRevision((value) => value + 1)}>{t('Повторить')}</button></p> : t('Загрузка аудио…')}</div>;
  return <div className="min-w-0"><p className="mb-2 font-medium">{title || info?.name}</p>{info && kind === 'attachment' && <p className="mb-2 text-xs text-stone-500 dark:text-slate-400">{info.name} · {info.name.split('.').pop()?.toUpperCase()} · {(info.size / 1024 / 1024).toFixed(1)} MB</p>}{error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error} <button type="button" className="underline" onClick={() => setRevision((value) => value + 1)}>{t('Повторить')}</button></p>}{!src && !error && <p className="text-sm text-stone-500">{t('Загрузка файла…')}</p>}
    {src && kind === 'image' && <><button type="button" className="block max-w-full" onClick={() => setZoom(true)} aria-label={t('Увеличить изображение')}><img src={src} alt={alt || title || ''} onError={() => setError(t('Не удалось открыть файл.'))} className="h-auto max-h-[70vh] max-w-full rounded-xl object-contain"/></button>{zoom && <div className="fixed inset-0 z-50 grid place-items-center bg-black/90 p-4" role="dialog" aria-label={t('Изображение')}><button type="button" className="absolute right-4 top-4 rounded bg-white px-3 py-2 text-black" onClick={() => setZoom(false)}>{t('Закрыть')}</button><img src={src} alt={alt || title || ''} className="max-h-full max-w-full object-contain"/></div>}</>}
    {src && kind === 'worksheet' && <Suspense fallback={<p>{t('Загрузка документа…')}</p>}><PdfViewer src={src} name={title || t('Документ')} onRetry={() => setRevision((value) => value + 1)}/></Suspense>}
    {src && kind === 'attachment' && <button type="button" className="text-sm font-medium text-emerald-800 underline dark:text-emerald-300" onClick={() => void download()}>{t('Скачать файл')}</button>}
    {src && kind === 'worksheet' && <button type="button" className="mt-2 text-sm font-medium text-emerald-800 underline dark:text-emerald-300" onClick={() => void download()}>{t('Скачать файл')}</button>}
    {caption && <p className="mt-2 text-sm text-stone-600 dark:text-slate-300">{caption}</p>}
  </div>;
}
