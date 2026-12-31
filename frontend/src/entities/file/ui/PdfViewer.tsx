import { useEffect, useRef, useState } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import { useUi } from '@/shared/i18n';

pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();

export function PdfViewer({ src, name, onRetry }: { src: string; name: string; onRetry?: () => void }) {
  const t = useUi();
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [scale, setScale] = useState(1);
  const [full, setFull] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(595);
  useEffect(() => {
    if (!container.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(200, Math.min(900, entry.contentRect.width - 16))));
    observer.observe(container.current);
    return () => observer.disconnect();
  }, []);
  return <div className={`${full ? 'fixed inset-0 z-50 overflow-auto bg-white p-4 dark:bg-slate-950' : ''}`}>
    <div className="mb-2 flex flex-wrap items-center gap-2 text-sm"><strong className="mr-auto truncate">{name}</strong><button type="button" onClick={() => setPage(Math.max(1, page - 1))} disabled={page <= 1} className="rounded-lg border px-2 py-1 disabled:opacity-40">{t('Назад')}</button><span>{page} / {pages || '…'}</span><button type="button" onClick={() => setPage(Math.min(pages, page + 1))} disabled={page >= pages} className="rounded-lg border px-2 py-1 disabled:opacity-40">{t('Далее')}</button><button type="button" onClick={() => setScale(Math.max(0.5, scale - 0.25))} className="rounded-lg border px-2 py-1" aria-label={t('Уменьшить')}>−</button><span>{Math.round(scale * 100)}%</span><button type="button" onClick={() => setScale(Math.min(3, scale + 0.25))} className="rounded-lg border px-2 py-1" aria-label={t('Увеличить')}>+</button><button type="button" onClick={() => setFull(!full)} className="rounded-lg border px-2 py-1">{t(full ? 'Свернуть' : 'На весь экран')}</button></div>
    <div ref={container} className="max-h-[70vh] overflow-auto rounded-lg bg-stone-100 p-2 dark:bg-slate-800"><Document file={src} onLoadSuccess={({ numPages }) => { setPages(numPages); setPage(1); }} loading={t('Загрузка документа…')} error={<p role="alert">{t('Не удалось открыть документ.')} {onRetry && <button type="button" className="underline" onClick={onRetry}>{t('Повторить')}</button>}</p>}><Page pageNumber={page} width={width} scale={scale} renderTextLayer={false} renderAnnotationLayer={false}/></Document></div>
  </div>;
}
