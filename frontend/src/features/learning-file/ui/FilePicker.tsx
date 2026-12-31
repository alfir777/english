import { useEffect, useRef, useState, type DragEvent } from 'react';
import { api } from '@/shared/api';
import { currentLanguage, useUi } from '@/shared/i18n';
import { field, quietButton } from '@/shared/ui';
import { MediaAsset } from '@/entities/file';

type FileItem = { id: string; name: string; mime_type: string; size: number; details: Record<string, number> };
type Kind = 'audio' | 'image' | 'worksheet' | 'attachment';
const accepts: Record<Kind, string> = {
  audio: '.mp3,.wav,.ogg,.m4a', image: '.jpg,.jpeg,.png,.webp', worksheet: '.pdf', attachment: '.pdf,.docx,.pptx,.xlsx',
};
const matching = (item: FileItem, kind: Kind) => kind === 'audio' ? item.mime_type.startsWith('audio/') : kind === 'image' ? item.mime_type.startsWith('image/') : kind === 'worksheet' ? item.mime_type === 'application/pdf' : item.mime_type.startsWith('application/');

export function FilePicker({ kind, fileId, csrf, onSelect }: { kind: Kind; fileId?: string; csrf: string; onSelect: (item: FileItem | null) => void }) {
  const t = useUi();
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { void api<FileItem[]>('/files').then(setFiles).catch((cause: Error) => setError(cause.message)); }, []);
  const upload = (file?: File) => {
    if (!file) return;
    setError(''); setLoading(true); setProgress(0);
    const request = new XMLHttpRequest();
    request.open('POST', '/api/v1/files');
    request.withCredentials = true;
    request.setRequestHeader('Accept-Language', currentLanguage());
    request.upload.onprogress = (event) => { if (event.lengthComputable) setProgress(Math.round(event.loaded / event.total * 100)); };
    request.onload = () => {
      setLoading(false); setProgress(null);
      if (request.status >= 200 && request.status < 300) {
        try {
          const item = JSON.parse(request.responseText) as FileItem;
          if (!item.id) throw new Error('Missing file identity');
          setFiles((current) => [item, ...current]); onSelect(item);
        } catch { setError(t('Не удалось загрузить файл.')); }
      } else {
        try { setError(JSON.parse(request.responseText).detail || t('Не удалось загрузить файл.')); }
        catch { setError(t('Не удалось загрузить файл.')); }
      }
    };
    request.onerror = () => { setLoading(false); setProgress(null); setError(t('Не удалось загрузить файл.')); };
    const body = new FormData(); body.append('csrf', csrf); body.append('file', file); request.send(body);
  };
  const drop = (event: DragEvent) => { event.preventDefault(); event.stopPropagation(); upload(event.dataTransfer.files[0]); };
  const selected = files.find((item) => item.id === fileId);
  return <div className="grid gap-2">
    {/* biome-ignore lint/a11y/noStaticElementInteractions: drag and drop complements the accessible file input button. */}
    <div onDragOver={(event) => { event.preventDefault(); event.stopPropagation(); }} onDrop={drop} className="rounded-xl border border-dashed border-stone-300 p-3 text-center text-sm dark:border-slate-600">
      <p className="mb-2 text-stone-600 dark:text-slate-300">{t('Перетащите файл сюда или выберите на устройстве')}</p>
      <input ref={input} type="file" accept={accepts[kind]} className="sr-only" onChange={(event) => { upload(event.target.files?.[0]); event.target.value = ''; }}/>
      <button type="button" disabled={loading} className={quietButton} onClick={() => input.current?.click()}>{t(fileId ? 'Заменить файл' : 'Выбрать файл')}</button>
      {progress !== null && <div className="mt-2"><progress value={progress} max={100} className="w-full accent-emerald-700"/><p>{progress}%</p></div>}
    </div>
    <label className="text-sm">{t('Ранее загруженные файлы')}<select className={`${field} mt-1`} value={fileId || ''} onChange={(event) => onSelect(files.find((item) => item.id === event.target.value) || null)}><option value="">{t('Выберите файл')}</option>{files.filter((item) => matching(item, kind)).map((item) => <option key={item.id} value={item.id}>{item.name} ({(item.size / 1024 / 1024).toFixed(1)} MB)</option>)}</select></label>
    {fileId && <><p className="text-xs text-stone-500 dark:text-slate-400">{selected?.name || t('Прикреплённый файл')} {selected ? `· ${(selected.size / 1024 / 1024).toFixed(1)} MB` : ''}</p><button type="button" className="justify-self-start text-xs text-rose-700 underline dark:text-rose-300" onClick={() => onSelect(null)}>{t('Убрать из блока')}</button><MediaAsset id={fileId} kind={kind} title={selected?.name}/></>}
    {error && <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{error}</p>}
  </div>;
}
