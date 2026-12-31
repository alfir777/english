import { useEffect, useRef, useState, type DragEvent } from 'react';
import { FileJson, Upload, X } from 'lucide-react';
import { mutate, isApiError, ApiError } from '@/shared/api';
import { useUi } from '@/shared/i18n';
import { Message, Pill, primaryButton, quietButton } from '@/shared/ui';

type Issue = { loc: (string | number)[]; type: string };
type PreviewItem = { index: number; material_uid: string | null; title: string | null; level: string | null; status: 'new' | 'duplicate' | 'conflict' | 'error'; errors: Issue[] };
type Preview = { counts: Record<'new' | 'duplicate' | 'conflict' | 'error', number>; items: PreviewItem[]; archive_errors?: Issue[]; media?: { count: number; total_size: number; reused: number; duplicates: number; missing: string[]; unsupported: string[]; unused: string[] } };
type Result = { created_ids: number[]; updated_ids: number[]; skipped: number };

const fieldNames: Record<string, string> = {
  material_uid: 'ID материала', content_schema_version: 'Версия схемы', level: 'Уровень', category: 'Категория',
  topic: 'Тема', title: 'Название', content_blocks: 'Блоки', type: 'Тип блока', import_path: 'Путь к файлу',
  file_id: 'Файл', prompt: 'Вопрос', options: 'Варианты ответа', answer: 'Ответ', text: 'Текст', heading: 'Заголовок',
  items: 'Элементы', columns: 'Столбцы', rows: 'Строки', answers: 'Ответы', pairs: 'Пары', follow_up: 'Дополнительные вопросы',
  url: 'Ссылка', media_kind: 'Тип медиа', transcript: 'Транскрипция', transcript_visibility: 'Доступность транскрипции',
  alt: 'Альтернативный текст', teacher_notes: 'Заметки преподавателя', caption: 'Подпись', instruction: 'Инструкция',
  objective: 'Цель', duration_minutes: 'Длительность', topic_position: 'Порядок темы', material_position: 'Порядок материала',
};

export function MaterialImportDialog({ csrf, onClose, onImported, onOpenDraft }: {
  csrf: string; onClose: () => void; onImported: () => void; onOpenDraft: (id: number) => void;
}) {
  const t = useUi();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [data, setData] = useState<unknown>(null);
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [overwrite, setOverwrite] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { if (dialog.current && !dialog.current.open) dialog.current.showModal(); }, []);

  function issueText(issue: Issue) {
    const location = issue.loc.filter((part) => part !== 'materials');
    const block = location[0] === 'content_blocks' && typeof location[1] === 'number' ? `${t('Блок')} ${location[1] + 1} · ` : '';
    const key = location[0] === 'content_blocks' ? location.at(-1) : location[0];
    const name = typeof key === 'string' && key !== 'archive' ? t(fieldNames[key] || 'Поле') : '';
    const message: Record<string, string> = {
      missing: 'Обязательное поле не заполнено', string_too_short: 'Слишком короткое значение',
      string_too_long: 'Слишком длинное значение', literal_error: 'Недопустимое значение',
      extra_forbidden: 'Лишнее поле', int_type: 'Ожидается целое число', string_type: 'Ожидается текст',
      list_type: 'Ожидается список', model_type: 'Ожидается объект', invalid_choice: 'Недопустимое значение',
      union_tag_invalid: 'Неизвестный тип блока', media_import_unsupported: 'Загрузка медиафайлов пока недоступна',
      invalid_file: 'Файл недоступен', duplicate_uid_in_package: 'Повтор ID с другим содержимым в пакете',
      personal_uid_taken: 'ID уже занят личным материалом', material_has_activity: 'У материала есть учебная история',
      conflict_requires_confirmation: 'Подтвердите замену материала', invalid_package: 'Ожидается материал или пакет материалов',
      string_pattern_mismatch: 'Недопустимый формат ID', concurrent_import_conflict: 'Материал изменился после проверки. Повторите проверку.',
      missing_import_file: 'Файл отсутствует в архиве', unsupported_import_file: 'Формат или содержимое файла не поддерживается',
      invalid_archive: 'Архив повреждён или JSON некорректен', archive_too_large: 'Архив слишком большой',
      archive_limits_exceeded: 'Превышены лимиты архива', unsafe_archive_path: 'Небезопасный путь в архиве',
      duplicate_archive_path: 'Повтор пути в архиве', unsupported_archive_entry: 'Недопустимый элемент архива',
      missing_or_large_manifest: 'Файл materials.json отсутствует или слишком большой',
    };
    const path = 'path' in issue ? issue.path : location[0] === 'archive' ? location[1] : null;
    return `${block}${name ? `${name}: ` : ''}${t(message[issue.type] || 'Проверьте значение поля')}${path ? ` (${String(path)})` : ''}`;
  }

  function sendZip<T>(path: string, file: File, overwriteConflicts = false): Promise<T> {
    return new Promise((resolve, reject) => {
      const request = new XMLHttpRequest();
      const form = new FormData();
      form.append('file', file); form.append('csrf', csrf);
      form.append('overwrite_conflicts', String(overwriteConflicts));
      request.open('POST', `/api/v1${path}`);
      request.upload.onprogress = (event) => { if (event.lengthComputable) setProgress(Math.round(event.loaded / event.total * 100)); };
      request.onload = () => {
        let body: { detail?: string; errors?: Issue[] } = {};
        try { body = JSON.parse(request.responseText || '{}'); } catch { reject(new Error('Invalid response')); return; }
        if (request.status >= 200 && request.status < 300) resolve(body as T);
        else reject(new ApiError(body.detail || 'ZIP import failed', request.status, body.errors || []));
      };
      request.onerror = () => reject(new Error('Network error'));
      request.send(form);
    });
  }

  async function loadFile(file?: File) {
    if (!file) return;
    setFileName(file.name); setPreview(null); setResult(null); setData(null); setZipFile(null); setOverwrite(false); setError(''); setProgress(null);
    try {
      if (file.name.toLowerCase().endsWith('.zip')) {
        setBusy(true); setZipFile(file);
        setPreview(await sendZip<Preview>('/admin/library/import/zip/preview', file));
        return;
      }
      const parsed: unknown = JSON.parse(await file.text());
      setData(parsed);
      setBusy(true);
      const next = await mutate<Preview>('/admin/library/import/preview', csrf, { data: parsed });
      setPreview(next);
    } catch (cause) {
      setError(cause instanceof SyntaxError ? t('Файл содержит некорректный JSON.') : isApiError(cause) && cause.errors.length ? cause.errors.map((issue) => issueText(issue)).join('\n') : t('Не удалось проверить файл. Попробуйте ещё раз.'));
    } finally { setBusy(false); if (input.current) input.current.value = ''; }
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    void loadFile(event.dataTransfer.files[0]);
  }

  async function confirm() {
    if (!preview || (data === null && !zipFile)) return;
    setBusy(true); setError('');
    try {
      setProgress(null);
      const imported = zipFile ? await sendZip<Result>('/admin/library/import/zip', zipFile, overwrite) : await mutate<Result>('/admin/library/import', csrf, { data, overwrite_conflicts: overwrite, source_filename: fileName });
      setResult(imported);
      onImported();
    } catch (cause) {
      if (isApiError(cause) && cause.errors.length) {
        setError(cause.errors.map((issue) => {
          const index = issue.loc[0] === 'materials' && typeof issue.loc[1] === 'number' ? issue.loc[1] : null;
          return `${index === null ? '' : `${t('Материал')} ${index + 1}: `}${issueText({ ...issue, loc: index === null ? issue.loc : issue.loc.slice(2) })}`;
        }).join('\n'));
      } else setError(t('Импорт не выполнен. Обновите предварительную проверку и повторите попытку.'));
    } finally { setBusy(false); }
  }

  return <dialog ref={dialog} onClose={onClose} className="m-auto max-h-[90vh] w-[min(48rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-stone-200 bg-white p-0 text-stone-900 shadow-2xl backdrop:bg-black/60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100" aria-labelledby="material-import-title">
    <div className="grid gap-5 p-4 sm:p-6">
      <div className="flex items-center justify-between gap-3"><h2 id="material-import-title" className="text-lg font-semibold">{t('Импорт материалов')}</h2><button type="button" className="rounded-lg p-2 hover:bg-stone-100 dark:hover:bg-slate-800" onClick={onClose} aria-label={t('Закрыть')}><X size={18} /></button></div>
      {!result && <label onDrop={onDrop} onDragOver={(event) => event.preventDefault()} className="cursor-pointer rounded-xl border-2 border-dashed border-stone-300 p-5 text-center focus-within:outline-2 focus-within:outline-emerald-600 dark:border-slate-700">
        <Upload size={24} className="mx-auto mb-2 text-emerald-700 dark:text-emerald-400" />
        <p className="text-sm text-stone-600 dark:text-slate-300">{t('Перетащите JSON или ZIP сюда или выберите файл')}</p>
        <input ref={input} className="sr-only" type="file" accept=".json,.zip,application/json,application/zip" onChange={(event) => void loadFile(event.target.files?.[0])} />
        <span className={`${quietButton} mt-3`}>{t('Выбрать файл')}</span>
      </label>}
      {fileName && <div className="flex items-center gap-2 text-sm"><FileJson size={18} className="text-emerald-600" /><span className="break-all font-medium">{fileName}</span><span className="text-stone-500">{busy ? t('Проверка…') : result ? t('Импорт завершён') : preview ? t('Проверка завершена') : ''}</span></div>}
      {busy && <div className="text-sm" role="status">{progress === null ? t('Обработка файлов…') : progress === 100 ? t('Обработка материалов и файлов…') : `${t('Загрузка файлов')}: ${progress}%`}{progress !== null && <progress className="ml-2 w-32" value={progress < 100 ? progress : undefined} max={100} />}</div>}
      <div className="whitespace-pre-line"><Message error={error} /></div>
      {preview && !result && <>
        <p className="text-sm">{t('Материалов')}: {preview.items.length}{preview.media && ` · ${t('Медиафайлов')}: ${preview.media.count} · ${t('Общий размер')}: ${(preview.media.total_size / 1024 / 1024).toFixed(1)} MiB · ${t('Повторно используемых')}: ${preview.media.reused} · ${t('Совпадающих файлов')}: ${preview.media.duplicates}`}</p>
        {preview.media && (['missing', 'unsupported', 'unused'] as const).map((key) => preview.media && preview.media[key].length > 0 && <p key={key} className="text-sm text-rose-700">{t(({ missing: 'Отсутствуют', unsupported: 'Не поддерживаются', unused: 'Не используются' } as const)[key])}: {preview.media[key].join(', ')}</p>)}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{([['new', 'Новые'], ['duplicate', 'Дубликаты'], ['conflict', 'Конфликты'], ['error', 'Ошибки']] as const).map(([key, label]) => <div key={key} className="rounded-xl border border-stone-200 p-3 dark:border-slate-700"><p className="text-xs text-stone-500 dark:text-slate-400">{t(label)}</p><p className="mt-2 text-lg font-bold">{preview.counts[key] + (key === 'error' ? preview.archive_errors?.length || 0 : 0)}</p></div>)}</div>
        <div className="max-h-72 overflow-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-stone-200 text-xs text-stone-500 dark:border-slate-700"><th className="py-2">{t('Материал')}</th><th>{t('Уровень')}</th><th>{t('Результат проверки')}</th></tr></thead><tbody>{preview.items.map((item) => <tr key={item.index} className="border-b border-stone-100 align-top dark:border-slate-800"><td className="py-2"><p className="font-medium">{item.title || item.material_uid || `${t('Материал')} ${item.index + 1}`}</p>{item.errors.map((issue) => <p key={`${issue.loc.join('.')}-${issue.type}`} className="mt-1 text-xs text-rose-700 dark:text-rose-300">{issueText(issue)}</p>)}</td><td className="py-2">{item.level || '—'}</td><td className="py-2"><Pill tone={item.status === 'new' ? 'green' : item.status === 'duplicate' ? 'gray' : 'orange'}>{t(({ new: 'Готов к импорту', duplicate: 'Дубликат', conflict: 'Конфликт', error: 'Ошибка' } as const)[item.status])}</Pill></td></tr>)}</tbody></table></div>
        <p className="text-xs text-stone-600 dark:text-slate-400">{t('Новые материалы будут сохранены как черновики. Идентичные дубликаты пропускаются.')}</p>
        {preview.counts.conflict > 0 && <label className="flex gap-2 text-sm"><input type="checkbox" checked={overwrite} onChange={(event) => setOverwrite(event.target.checked)} />{t('Подтверждаю замену конфликтующих системных материалов черновиками')}</label>}
        <div className="flex justify-end gap-2"><button type="button" className={quietButton} onClick={onClose}>{t('Отмена')}</button><button type="button" className={primaryButton} disabled={busy || preview.counts.error > 0 || Boolean(preview.archive_errors?.length) || preview.items.some((item) => item.status === 'conflict' && item.errors.length > 0) || (preview.counts.conflict > 0 && !overwrite) || (preview.counts.new === 0 && preview.counts.conflict === 0)} onClick={() => void confirm()}>{t('Импортировать')} {preview.counts.new + (overwrite ? preview.counts.conflict : 0)}</button></div>
      </>}
      {result && <div className="grid gap-3 text-sm"><p>{t('Создано черновиков')}: {result.created_ids.length} · {t('Обновлено')}: {result.updated_ids.length} · {t('Пропущено дубликатов')}: {result.skipped}</p>{result.created_ids.length > 0 && <div><p className="font-medium">{t('Созданные черновики')}</p><div className="mt-2 flex flex-wrap gap-2">{result.created_ids.map((id) => <button type="button" key={id} className={quietButton} onClick={() => onOpenDraft(id)}>#{id}</button>)}</div></div>}<button type="button" className={primaryButton} onClick={onClose}>{t('Готово')}</button></div>}
    </div>
  </dialog>;
}
