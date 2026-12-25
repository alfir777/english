// biome-ignore-all lint/suspicious/noArrayIndexKey: editable rows and fields are ordered positional data in the shared content schema.
import { useEffect, useState, type DragEvent, type ReactNode } from 'react';
import { ArrowLeft, BookOpen, Check, ChevronDown, ChevronUp, Copy, Eye, GripVertical, Image, ListChecks, MessageSquareText, Mic, Plus, Quote, Save, Table2, Trash2, Volume2, X, type LucideIcon } from 'lucide-react';
import { ContentBlockView, type LearningContentBlock } from '@/entities/lesson';
import { FilePicker } from '@/features/learning-file';
import { useUi } from '@/shared/i18n';
import { field, Label, Message, Pill, primaryButton, quietButton, Select } from '@/shared/ui';
import { secondary } from '@/shared/ui';
import { ApiError } from '@/shared/api';
import { apiIssuePath, validateMaterialDraft } from '../model/materialValidation';

export type MaterialDraft = {
  id?: number; title: string; level: string; category: string; topic: string;
  objective: string; duration_minutes: number | null; content_blocks: LearningContentBlock[];
  published?: boolean; archived?: boolean; library_type?: 'system' | 'personal'; can_edit?: boolean;
};
type Block = LearningContentBlock;
type Props = { initial: MaterialDraft; isNew: boolean; isAdmin: boolean; csrf: string; topics: string[]; saving: boolean; error: string; initialPreview?: boolean; onSave: (value: MaterialDraft, publish: boolean) => Promise<void>; onClose: () => void };
type BlockDefinition = { type: string; label: string; Icon: LucideIcon; group: string; make: () => Block };

const definitions: BlockDefinition[] = [
  { type: 'explanation', label: 'Объяснение', Icon: BookOpen, group: 'Учебный материал', make: () => ({ type: 'explanation', heading: '', text: '' }) },
  { type: 'examples', label: 'Пример', Icon: Quote, group: 'Учебный материал', make: () => ({ type: 'examples', items: [{ input: '', output: '' }] }) },
  { type: 'table', label: 'Таблица', Icon: Table2, group: 'Учебный материал', make: () => ({ type: 'table', columns: ['', ''], rows: [['', '']] }) },
  { type: 'vocabulary', label: 'Словарь', Icon: MessageSquareText, group: 'Учебный материал', make: () => ({ type: 'vocabulary', items: [{ word: '', translation: '', example: '' }] }) },
  { type: 'reading', label: 'Текст для чтения', Icon: BookOpen, group: 'Учебный материал', make: () => ({ type: 'reading', title: '', text: '' }) },
  { type: 'questions', label: 'Вопросы к тексту', Icon: ListChecks, group: 'Учебный материал', make: () => ({ type: 'questions', items: [''] }) },
  { type: 'media', label: 'Ссылка на ресурс', Icon: Image, group: 'Учебный материал', make: () => ({ type: 'media', title: '', url: '', media_kind: 'link' }) },
  { type: 'image', label: 'Изображение', Icon: Image, group: 'Учебный материал', make: () => ({ type: 'image', file_id: null, title: '', caption: '', instruction: '', alt: '' }) },
  { type: 'worksheet', label: 'PDF / рабочий лист', Icon: BookOpen, group: 'Учебный материал', make: () => ({ type: 'worksheet', file_id: null, title: '', caption: '', instruction: '' }) },
  { type: 'attachment', label: 'Прикреплённый файл', Icon: BookOpen, group: 'Учебный материал', make: () => ({ type: 'attachment', file_id: null, title: '', caption: '', instruction: '' }) },
  { type: 'choice', label: 'Выбор одного ответа', Icon: Check, group: 'Интерактивные упражнения', make: () => ({ type: 'choice', prompt: '', options: ['', ''], answer: '', explanation: '' }) },
  { type: 'multiple_choice', label: 'Выбор нескольких ответов', Icon: ListChecks, group: 'Интерактивные упражнения', make: () => ({ type: 'multiple_choice', prompt: '', options: ['', ''], answers: [] }) },
  { type: 'fill_gaps', label: 'Заполнить пропуски', Icon: MessageSquareText, group: 'Интерактивные упражнения', make: () => ({ type: 'fill_gaps', prompt: '', answers: [''] }) },
  { type: 'matching', label: 'Сопоставление', Icon: ChevronDown, group: 'Интерактивные упражнения', make: () => ({ type: 'matching', prompt: '', pairs: [{ left: '', right: '' }, { left: '', right: '' }] }) },
  { type: 'free_response', label: 'Письменный ответ', Icon: MessageSquareText, group: 'Интерактивные упражнения', make: () => ({ type: 'free_response', prompt: '', teacher_notes: '' }) },
  { type: 'speaking', label: 'Устное задание', Icon: Mic, group: 'Интерактивные упражнения', make: () => ({ type: 'speaking', prompt: '', follow_up: [] }) },
  { type: 'audio', label: 'Аудирование', Icon: Volume2, group: 'Интерактивные упражнения', make: () => ({ type: 'audio', file_id: null, title: '', caption: '', instruction: '', transcript: '', transcript_visibility: 'immediate', vocabulary: [], teacher_notes: '' }) },
];
const levelValues = ['A0', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const categoryValues = ['grammar', 'vocabulary', 'listening', 'reading', 'speaking', 'writing'];
const textValue = (v: unknown) => typeof v === 'string' ? v : '';
const comparableMaterial = (value: MaterialDraft) => ({
  title: value.title, level: value.level, category: value.category, topic: value.topic,
  objective: value.objective, duration_minutes: value.duration_minutes,
  content_blocks: value.content_blocks, published: value.published ?? false,
});

export function MaterialEditor({ initial, isNew, isAdmin, csrf, topics, saving, error, initialPreview = false, onSave, onClose }: Props) {
  const t = useUi();
  const [draft, setDraft] = useState<MaterialDraft>(() => structuredClone(initial));
  const [showPicker, setShowPicker] = useState(false);
  const [preview, setPreview] = useState(initialPreview || initial.can_edit === false);
  const [creatingTopic, setCreatingTopic] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [insertAt, setInsertAt] = useState(0);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const canEdit = initial.can_edit !== false;
  const original = JSON.stringify(comparableMaterial(initial));
  const dirty = JSON.stringify(comparableMaterial(draft)) !== original;
  const firstInvalid = Object.keys(fieldErrors)[0];
  const blocks = draft.content_blocks || [];
  const update = (changes: Partial<MaterialDraft>) => setDraft((current) => ({ ...current, ...changes }));
  const setBlock = (index: number, changes: Record<string, unknown>) => update({ content_blocks: blocks.map((block, i) => i === index ? { ...block, ...changes } : block) });
  const moveBlock = (from: number, to: number) => { if (to < 0 || to >= blocks.length) return; const next = [...blocks]; const [item] = next.splice(from, 1); next.splice(to, 0, item); update({ content_blocks: next }); };
  const addBlock = (definition: BlockDefinition, index = blocks.length) => { const next = [...blocks]; next.splice(index, 0, definition.make()); update({ content_blocks: next }); setShowPicker(false); };
  const close = () => { if (!dirty || window.confirm(t('Есть несохранённые изменения. Выйти без сохранения?'))) onClose(); };
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => { if (dirty) { event.preventDefault(); event.returnValue = ''; } };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [dirty]);
  useEffect(() => {
    if (!firstInvalid) return;
    const target = document.querySelector<HTMLElement>(`[data-validation-path="${CSS.escape(firstInvalid)}"]`);
    const focused = target || document.getElementById(`field-${firstInvalid.replaceAll('.', '-')}`);
    focused?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    focused?.focus({ preventScroll: true });
  }, [firstInvalid]);
  const validationText = (kind: string) => kind === 'answer_not_in_options'
    ? t('Выберите правильный ответ из вариантов.')
    : kind === 'too_few_items'
      ? t('Добавьте необходимое количество элементов.')
      : kind === 'string_too_long'
        ? t('Сократите текст до допустимой длины.')
        : kind === 'greater_than_equal' || kind === 'less_than_equal' || kind === 'int_type' || kind === 'int_parsing'
          ? t('Введите число в допустимом диапазоне.')
        : kind === 'invalid_choice' || kind === 'invalid_block_type' || kind === 'literal_error' || kind === 'union_tag_invalid'
          ? t('Выберите допустимое значение.')
          : t('Заполните это поле перед публикацией.');
  const submit = async (publish: boolean) => {
    const localIssues = validateMaterialDraft(draft, publish);
    if (localIssues.length) {
      setFieldErrors(Object.fromEntries(localIssues.map((issue) => [issue.path, validationText(issue.type)])));
      return;
    }
    setFieldErrors({});
    try { await onSave(draft, publish); }
    catch (cause) {
      if (cause instanceof ApiError && cause.errors.length) {
        setFieldErrors(Object.fromEntries(cause.errors.map((issue) => [apiIssuePath(issue.loc), validationText(issue.type)])));
      }
    }
  };
  const inputErrorClass = (path: string) => fieldErrors[path] ? '!border-rose-500 focus:!border-rose-500 focus:!ring-rose-100 dark:focus:!ring-rose-900/30' : '';
  const errorFor = (path: string) => fieldErrors[path] ? <p className="mt-1 text-xs font-normal text-rose-700 dark:text-rose-300" role="alert">{fieldErrors[path]}</p> : null;
  const blockName = (block: Block) => definitions.find((item) => item.type === block.type || (block.type === 'media' && item.type === 'audio_task' && block.media_kind === 'audio'))?.label ?? 'Материал';

  return <div className="fixed inset-0 z-40 flex min-h-0 flex-col bg-stone-50 text-stone-950 dark:bg-slate-950 dark:text-slate-100">
    <header className="z-10 flex min-h-16 shrink-0 items-center justify-between gap-3 border-b border-stone-200 bg-white/95 px-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 sm:px-7">
      <div className="flex min-w-0 items-center gap-3"><button className={`${quietButton} !px-2`} type="button" onClick={close} aria-label={t('Назад')}><ArrowLeft size={17}/></button><div className="min-w-0"><div className="flex items-center gap-2"><h1 className="truncate text-base font-semibold sm:text-lg">{draft.title || t(isNew ? 'Новый материал' : 'Редактор материала')}</h1><Pill tone={draft.published ? 'green' : 'orange'}>{t(draft.published ? 'Опубликован' : 'Черновик')}</Pill></div><p className="text-xs text-stone-500 dark:text-slate-400">{dirty ? t('Есть несохранённые изменения') : t('Все изменения сохранены')}</p></div></div>
      <div className="flex shrink-0 items-center gap-2">{canEdit && <button type="button" className={quietButton} onClick={() => setPreview((value) => !value)}><Eye size={15}/><span className="hidden sm:inline">{t(preview ? 'Редактор' : 'Предпросмотр')}</span></button>}{canEdit && !preview && <><button type="button" disabled={saving} className={secondary} onClick={() => void submit(false)}><Save size={15}/><span className="hidden sm:inline">{t('Сохранить черновик')}</span></button><button type="button" disabled={saving} className={primaryButton} onClick={() => void submit(true)}>{t(draft.published ? 'Сохранить и опубликовать' : 'Опубликовать')}</button></>}</div>
    </header>
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-5 sm:px-7 lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-8 lg:py-8">
        {preview ? <main className="mx-auto w-full max-w-3xl"><div className="mb-4"><p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">{t('Предпросмотр ученика')}</p><p className="mt-1 text-sm text-stone-500 dark:text-slate-400">{t('Предпросмотр не изменяет прогресс учеников.')}</p></div><section className="mb-4 rounded-2xl border border-stone-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"><Pill>{draft.level}</Pill><h2 className="mt-3 text-2xl font-semibold">{draft.title || t('Новый материал')}</h2>{draft.objective && <p className="mt-2 text-stone-600 dark:text-slate-300">{draft.objective}</p>}</section><div className="grid gap-3">{blocks.map((block, index) => <ContentBlockView key={`${index}-${block.type}`} block={block} level={draft.level} category={draft.category}/>)}</div></main> : <>
          <main className="min-w-0">
            <div className="mb-4 flex items-center gap-3"><h2 className="text-lg font-semibold">{t('Содержимое')}</h2><Pill tone={draft.published ? 'green' : 'orange'}>{t(draft.published ? 'Опубликован' : 'Черновик')}</Pill></div>
            <section className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-6"><div className="mb-4 flex items-center justify-between"><span className="text-sm text-stone-500 dark:text-slate-400">{t('${} блоков', { value0: blocks.length })} · {t('* обязательно для публикации')}</span></div>{errorFor('content_blocks')}
              <div className="grid gap-3">{blocks.map((block, index) => <article key={`${index}-${block.type}`} draggable onDragStart={() => setDragIndex(index)} onDragOver={(event: DragEvent) => event.preventDefault()} onDrop={() => { if (dragIndex != null) moveBlock(dragIndex, index); setDragIndex(null); }} onDragEnd={() => setDragIndex(null)} className={`rounded-xl border border-stone-200 bg-white p-3 transition dark:border-slate-700 dark:bg-slate-950 sm:p-4 ${dragIndex === index ? 'opacity-50' : ''}`}>
                <div className="mb-4 flex items-center gap-2 border-b border-stone-100 pb-3 dark:border-slate-800"><button type="button" className="cursor-grab rounded p-1 text-stone-400 hover:bg-stone-100 dark:hover:bg-slate-800" title={t('Перетащите, чтобы изменить порядок')} aria-label={t('Переместить блок')}><GripVertical size={17}/></button><span className="min-w-0 flex-1 truncate text-sm font-semibold">{index + 1}. {t(blockName(block))}</span><button type="button" className={`${quietButton} !px-2`} title={t('Переместить вверх')} disabled={!index} onClick={() => moveBlock(index, index - 1)}><ChevronUp size={15}/></button><button type="button" className={`${quietButton} !px-2`} title={t('Переместить вниз')} disabled={index === blocks.length - 1} onClick={() => moveBlock(index, index + 1)}><ChevronDown size={15}/></button><button type="button" className={`${quietButton} !px-2`} title={t('Дублировать блок')} onClick={() => { const next = [...blocks]; next.splice(index + 1, 0, structuredClone(block)); update({ content_blocks: next }); }}><Copy size={14}/></button><button type="button" className={`${quietButton} !px-2 text-rose-700`} title={t('Удалить блок')} onClick={() => update({ content_blocks: blocks.filter((_, i) => i !== index) })}><Trash2 size={14}/></button></div>
                <BlockFields block={block} blockIndex={index} csrf={csrf} errors={fieldErrors} inputErrorClass={inputErrorClass} errorFor={errorFor} onChange={(changes) => setBlock(index, changes)}/>
                {index < blocks.length - 1 && <button type="button" className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-emerald-800 hover:underline dark:text-emerald-300" onClick={() => { setShowPicker(true); setInsertAt(index + 1); }}><Plus size={13}/>{t('Добавить блок ниже')}</button>}
              </article>)}</div>
              <button type="button" data-validation-path="content_blocks" className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-emerald-700/50 px-4 py-3 text-sm font-medium text-emerald-800 transition hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/30" onClick={() => { setInsertAt(blocks.length); setShowPicker(true); }}><Plus size={16}/>{t('Добавить блок')}</button>
              {showPicker && <div className="mt-4 rounded-2xl border border-stone-200 bg-stone-50 p-4 dark:border-slate-700 dark:bg-slate-950"><div className="mb-4 flex items-center justify-between"><h3 className="font-semibold">{t('Добавить блок')}</h3><button type="button" onClick={() => setShowPicker(false)} aria-label={t('Закрыть')} className={`${quietButton} !px-2`}><X size={16}/></button></div>{['Учебный материал', 'Интерактивные упражнения'].map((group) => <section key={group} className="mb-4 last:mb-0"><h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-slate-400">{t(group)}</h4><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{definitions.filter((item) => item.group === group).map(({ type, label, Icon, make }) => <button key={type} type="button" className="flex min-h-20 flex-col items-center justify-center gap-2 rounded-xl border border-stone-200 bg-white p-3 text-center text-sm transition hover:border-emerald-500 hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-emerald-600 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-emerald-950/30" onClick={() => addBlock({ type, label, Icon, group, make }, insertAt)}><Icon size={18} className="text-emerald-700 dark:text-emerald-400"/>{t(label)}</button>)}</div></section>)}</div>}
            </section>
            <Message error={error}/>
          </main>
          <aside className="h-fit rounded-2xl border border-stone-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 lg:sticky lg:top-6"><h3 className="mb-4 font-semibold">{t('Основное')}</h3><div className="grid gap-4">
            <Label title={`${t('Название')} *`}><input id="material-field-title" data-validation-path="title" aria-invalid={Boolean(fieldErrors.title)} className={`${field} ${inputErrorClass('title')}`} value={draft.title} onChange={(event) => { update({ title: event.target.value }); setFieldErrors((current) => ({ ...current, title: '' })); }} maxLength={200}/>{errorFor('title')}</Label>
            <div className="grid grid-cols-2 gap-3"><Label title={`${t('Уровень CEFR')} *`}><Select inputId="field-level" ariaLabel={t('Уровень CEFR')} value={draft.level} onValueChange={(value) => update({ level: value })} className={inputErrorClass('level')} options={levelValues.map((value) => ({ value, label: value }))}/>{errorFor('level')}</Label><Label title={`${t('Категория')} *`}><Select inputId="field-category" ariaLabel={t('Категория')} value={draft.category} onValueChange={(value) => update({ category: value })} className={inputErrorClass('category')} options={categoryValues.map((value) => ({ value, label: t(value[0].toUpperCase() + value.slice(1)) }))}/>{errorFor('category')}</Label></div>
            <Label title={`${t('Тема')} *`}>{creatingTopic ? <div className="flex gap-2"><input id="field-topic" data-validation-path="topic" aria-invalid={Boolean(fieldErrors.topic)} className={`${field} ${inputErrorClass('topic')}`} value={draft.topic} onChange={(event) => update({ topic: event.target.value })} maxLength={160}/><button className={quietButton} type="button" onClick={() => setCreatingTopic(false)} aria-label={t('Закрыть')}><X size={15}/></button></div> : <div className="grid gap-2"><Select inputId="field-topic" ariaLabel={t('Тема')} value={draft.topic || ''} onValueChange={(value) => update({ topic: value })} options={[{ value: '', label: t('Выберите тему') }, ...topics.map((value) => ({ value, label: value }))]} searchable searchPlaceholder={t('Поиск темы')}/><button type="button" className="justify-self-start text-xs font-medium text-emerald-800 hover:underline dark:text-emerald-300" onClick={() => { setCreatingTopic(true); update({ topic: '' }); }}>{t('+ Создать тему')}</button></div>}{errorFor('topic')}</Label>
            <Label title={t('Цель обучения')}><textarea className={`${field} min-h-24 resize-y`} value={draft.objective} onChange={(event) => update({ objective: event.target.value })} maxLength={4000}/></Label>
            <Label title={t('Продолжительность, мин')}><input className={field} type="number" min="1" max="600" value={draft.duration_minutes ?? ''} onChange={(event) => update({ duration_minutes: event.target.value ? Number(event.target.value) : null })}/></Label>
            <p className="text-xs leading-5 text-stone-500 dark:text-slate-400">{t('Порядок материалов назначается автоматически.')}</p>
            {!isAdmin && draft.library_type === 'system' && <p className="text-xs text-stone-500">{t('Системный материал будет сохранён в вашей личной библиотеке.')}</p>}
          </div></aside>
        </>}
      </div>
    </div>
  </div>;
}

function BlockFields({ block, blockIndex, csrf, errors, inputErrorClass, errorFor, onChange }: { block: Block; blockIndex: number; csrf: string; errors: Record<string, string>; inputErrorClass: (path: string) => string; errorFor: (path: string) => ReactNode; onChange: (changes: Record<string, unknown>) => void }) {
  const t = useUi();
  const base = `content_blocks.${blockIndex}`;
  const input = (label: string, key: string, multiline = false, required = true) => (
    <Label title={`${t(label)}${required ? ' *' : ''}`}>
      {multiline ? (
        <textarea data-validation-path={`${base}.${key}`} aria-invalid={Boolean(errors[`${base}.${key}`])} className={`${field} min-h-24 resize-y ${inputErrorClass(`${base}.${key}`)}`} value={textValue(block[key])} onChange={(event) => onChange({ [key]: event.target.value })} />
      ) : (
        <input data-validation-path={`${base}.${key}`} aria-invalid={Boolean(errors[`${base}.${key}`])} className={`${field} ${inputErrorClass(`${base}.${key}`)}`} value={textValue(block[key])} onChange={(event) => onChange({ [key]: event.target.value })} />
      )}
      {errorFor(`${base}.${key}`)}
    </Label>
  );
  if (block.type === 'explanation') return <div className="grid gap-3">{input('Заголовок', 'heading')}{input('Объяснение', 'text', true)}</div>;
  if (block.type === 'reading') return <div className="grid gap-3">{input('Название текста', 'title')}{input('Текст для чтения', 'text', true)}</div>;
  if (block.type === 'choice') return <div className="grid gap-3">{input('Вопрос или задание', 'prompt', true)}<StringList basePath={`${base}.options`} errors={errors} inputErrorClass={inputErrorClass} errorFor={errorFor} label={t('Варианты ответа')} values={arrayOf(block.options)} onChange={(options) => onChange({ options, answer: options.includes(textValue(block.answer)) ? block.answer : '' })}/><Label title={`${t('Правильный ответ')} *`}><Select inputId={`field-${base.replaceAll('.', '-')}-answer`} ariaLabel={t('Правильный ответ')} value={textValue(block.answer)} onValueChange={(answer) => onChange({ answer })} className={inputErrorClass(`${base}.answer`)} options={[{ value: '', label: t('Выберите правильный ответ') }, ...arrayOf(block.options).filter(Boolean).map((value) => ({ value, label: value }))]}/>{errorFor(`${base}.answer`)}</Label>{input('Пояснение после проверки', 'explanation', true, false)}</div>;
  if (block.type === 'multiple_choice') return <div className="grid gap-3">{input('Вопрос или задание', 'prompt', true)}<StringList basePath={`${base}.options`} errors={errors} inputErrorClass={inputErrorClass} errorFor={errorFor} label={t('Варианты ответа')} values={arrayOf(block.options)} onChange={(options) => onChange({ options, answers: arrayOf(block.answers).filter((answer) => options.includes(answer)) })}/><p className="text-xs text-stone-500">{t('Отметьте правильные варианты флажками.')}</p>{arrayOf(block.options).map((option, index) => <label key={`${index}-${option}`} className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={!option} checked={arrayOf(block.answers).includes(option)} onChange={(event) => onChange({ answers: event.target.checked ? [...arrayOf(block.answers), option] : arrayOf(block.answers).filter((value) => value !== option) })}/>{option || t('Новый вариант')}</label>)}<p className="text-xs text-rose-700 dark:text-rose-300">{errors[`${base}.answers`] || ''}</p></div>;
  if (block.type === 'examples') return <div className="grid gap-3">{input('Заголовок', 'heading', false, false)}<ObjectList label={t('Примеры')} basePath={`${base}.items`} errors={errors} inputErrorClass={inputErrorClass} errorFor={errorFor} items={arrayObjects(block.items)} fields={[['input', 'Английский вариант'], ['output', 'Перевод', false]]} onChange={(items) => onChange({ items })}/></div>;
  if (block.type === 'vocabulary') return <ObjectList label={t('Слова')} basePath={`${base}.items`} errors={errors} inputErrorClass={inputErrorClass} errorFor={errorFor} items={arrayObjects(block.items)} fields={[['word', 'Слово'], ['translation', 'Перевод'], ['example', 'Пример', false]]} onChange={(items) => onChange({ items })}/>;
  if (block.type === 'table') return <TableEditor basePath={base} errors={errors} inputErrorClass={inputErrorClass} errorFor={errorFor} columns={arrayOf(block.columns)} rows={arrayRows(block.rows)} onChange={(columns, rows) => onChange({ columns, rows })}/>;
  if (block.type === 'questions' || block.type === 'fill_gaps' || block.type === 'speaking') return <div className="grid gap-3">{'prompt' in block && input('Формулировка задания', 'prompt', true)}<StringList basePath={`${base}.${block.type === 'questions' ? 'items' : block.type === 'fill_gaps' ? 'answers' : 'follow_up'}`} errors={errors} inputErrorClass={inputErrorClass} errorFor={errorFor} required={block.type !== 'speaking'} label={t(block.type === 'questions' ? 'Вопросы' : block.type === 'fill_gaps' ? 'Допустимые ответы' : 'Дополнительные вопросы')} values={arrayOf(block.items ?? block.answers ?? block.follow_up)} onChange={(items) => onChange({ [block.type === 'questions' ? 'items' : block.type === 'fill_gaps' ? 'answers' : 'follow_up']: items })}/>{block.type === 'fill_gaps' && input('Пояснение после проверки', 'explanation', true, false)}</div>;
  if (block.type === 'matching') return <div className="grid gap-3">{input('Формулировка задания', 'prompt', true)}<ObjectList label={t('Пары для сопоставления')} basePath={`${base}.pairs`} errors={errors} inputErrorClass={inputErrorClass} errorFor={errorFor} items={arrayObjects(block.pairs)} fields={[['left', 'Элемент слева'], ['right', 'Соответствие']]} onChange={(pairs) => onChange({ pairs })}/></div>;
  if (block.type === 'free_response') return <div className="grid gap-3">{input('Формулировка задания', 'prompt', true)}{input('Методические рекомендации (видны только преподавателю)', 'teacher_notes', true)}</div>;
  if (['audio', 'image', 'worksheet', 'attachment'].includes(block.type)) return <div className="grid gap-3">
    <FilePicker kind={block.type as 'audio' | 'image' | 'worksheet' | 'attachment'} fileId={textValue(block.file_id)} csrf={csrf} onSelect={(item) => onChange({ file_id: item?.id || null, title: textValue(block.title) || item?.name || '' })}/>
    {errorFor(`${base}.file_id`)}{input('Название ресурса', 'title', false, false)}{input('Подпись', 'caption', false, false)}{input('Инструкция', 'instruction', true, false)}
    {block.type === 'image' && input('Альтернативный текст', 'alt', false, false)}
    {block.type === 'audio' && <><Label title={t('Доступность транскрипции')}><Select ariaLabel={t('Доступность транскрипции')} value={textValue(block.transcript_visibility) || 'immediate'} onValueChange={(transcript_visibility) => onChange({ transcript_visibility })} options={[{ value: 'immediate', label: t('Сразу') }, { value: 'after_completion', label: t('После выполнения задания') }]}/></Label>{input('Транскрипция', 'transcript', true, false)}<ObjectList label={t('Словарь')} items={arrayObjects(block.vocabulary)} fields={[["word", "Слово"], ["translation", "Перевод"]]} onChange={(vocabulary) => onChange({ vocabulary })}/>{input('Методические рекомендации (видны только преподавателю)', 'teacher_notes', true, false)}</>}
  </div>;
  if (block.type === 'media') return <div className="grid gap-3 sm:grid-cols-2">{input('Название ресурса', 'title')}<Label title={t('Тип ресурса')}><Select inputId={`field-${base.replaceAll('.', '-')}-media_kind`} ariaLabel={t('Тип ресурса')} value={textValue(block.media_kind) || 'link'} onValueChange={(media_kind) => onChange({ media_kind })} options={['link','audio','image','pdf','video'].map((value) => ({ value, label: t(value === 'link' ? 'Ссылка' : value === 'audio' ? 'Аудио' : value === 'image' ? 'Изображение' : value === 'pdf' ? 'PDF' : 'Видео') }))}/></Label>{input('Ссылка на ресурс', 'url')}</div>;
  return null;
}

function arrayOf(value: unknown): string[] { return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []; }
function arrayRows(value: unknown): string[][] { return Array.isArray(value) ? value.map((row) => Array.isArray(row) ? row.map(String) : []) : [['', '']]; }
function arrayObjects(value: unknown): Record<string, string>[] { return Array.isArray(value) ? value.filter((item): item is Record<string, string> => Boolean(item) && typeof item === 'object').map((item) => Object.fromEntries(Object.entries(item).map(([key, entry]) => [key, String(entry)]))) : []; }

function StringList({ label, values, onChange, basePath = '', errors = {}, inputErrorClass = () => '', errorFor = () => null, required = true }: { label: string; values: string[]; onChange: (values: string[]) => void; basePath?: string; errors?: Record<string, string>; inputErrorClass?: (path: string) => string; errorFor?: (path: string) => ReactNode; required?: boolean }) {
  const t = useUi();
  return <div><div className="mb-2 flex items-center justify-between"><span className="text-sm font-medium">{label}{required ? ' *' : ''}</span><button type="button" className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 dark:text-emerald-300" onClick={() => onChange([...values, ''])}><Plus size={13}/>{t('Добавить')}</button></div><div className="grid gap-2">{values.map((value, index) => { const path = `${basePath}.${index}`; return <div key={index}><div className="flex gap-2"><input data-validation-path={path} aria-invalid={Boolean(errors[path])} className={`${field} ${inputErrorClass(path)}`} value={value} onChange={(event) => onChange(values.map((item, i) => i === index ? event.target.value : item))}/><button className={`${quietButton} !px-2`} type="button" aria-label={t('Удалить')} onClick={() => onChange(values.filter((_, i) => i !== index))}><X size={15}/></button></div>{errorFor(path)}</div>; })}</div>{errorFor(basePath)}</div>;
}
function ObjectList({ label, items, fields, onChange, basePath = '', errors = {}, inputErrorClass = () => '', errorFor = () => null }: { label: string; items: Record<string, string>[]; fields: [string, string, boolean?][]; onChange: (items: Record<string, string>[]) => void; basePath?: string; errors?: Record<string, string>; inputErrorClass?: (path: string) => string; errorFor?: (path: string) => ReactNode }) {
  const t = useUi();
  return <div><div className="mb-2 flex items-center justify-between"><span className="text-sm font-medium">{label}</span><button type="button" className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 dark:text-emerald-300" onClick={() => onChange([...items, Object.fromEntries(fields.map(([key]) => [key, '']))])}><Plus size={13}/>{t('Добавить')}</button></div><div className="grid gap-3">{items.map((item, index) => <div key={index} className="grid gap-2 rounded-lg bg-stone-50 p-3 dark:bg-slate-900 sm:grid-cols-[1fr_1fr_auto]">{fields.map(([key, title, required = true]) => { const path = `${basePath}.${index}.${key}`; return <Label key={key} title={`${t(title)}${required ? ' *' : ''}`}><input data-validation-path={path} aria-invalid={Boolean(errors[path])} className={`${field} ${inputErrorClass(path)}`} value={item[key] || ''} onChange={(event) => onChange(items.map((entry, i) => i === index ? { ...entry, [key]: event.target.value } : entry))}/>{errorFor(path)}</Label>; })}<button className={`${quietButton} self-end !px-2`} type="button" aria-label={t('Удалить')} onClick={() => onChange(items.filter((_, i) => i !== index))}><Trash2 size={15}/></button></div>)}</div>{errorFor(basePath)}</div>;
}

function TableEditor({ columns, rows, onChange, basePath, errors, inputErrorClass, errorFor }: { columns: string[]; rows: string[][]; onChange: (columns: string[], rows: string[][]) => void; basePath: string; errors: Record<string, string>; inputErrorClass: (path: string) => string; errorFor: (path: string) => ReactNode }) {
  const t = useUi();
  const setCell = (r: number, c: number, value: string) => onChange(columns, rows.map((row, ri) => row.map((cell, ci) => ri === r && ci === c ? value : cell)));
  return <div>
    <div className="mb-2 flex flex-wrap gap-2"><button className={quietButton} type="button" onClick={() => onChange([...columns, ''], rows.map((row) => [...row, '']))}><Plus size={14}/>{t('Столбец')}</button><button className={quietButton} type="button" onClick={() => onChange(columns, [...rows, columns.map(() => '')])}><Plus size={14}/>{t('Строка')}</button>{columns.length > 1 && <button className={quietButton} type="button" onClick={() => onChange(columns.slice(0, -1), rows.map((row) => row.slice(0, -1)))}><Trash2 size={14}/>{t('Удалить столбец')}</button>}</div>
    {errorFor(`${basePath}.columns`)}{errorFor(`${basePath}.rows`)}
    <div className="overflow-x-auto"><table className="w-full min-w-[420px] border-separate border-spacing-1"><thead><tr>{columns.map((column, index) => { const path = `${basePath}.columns.${index}`; return <th key={index}><input data-validation-path={path} aria-invalid={Boolean(errors[path])} className={`${field} font-semibold ${inputErrorClass(path)}`} aria-label={`${t('Заголовок столбца')} *`} value={column} onChange={(event) => onChange(columns.map((item, i) => i === index ? event.target.value : item), rows)}/>{errorFor(path)}</th>; })}</tr></thead><tbody>{rows.map((row, r) => <tr key={r}>{columns.map((_, c) => { const path = `${basePath}.rows.${r}.${c}`; return <td key={c}><input data-validation-path={path} aria-invalid={Boolean(errors[path])} className={`${field} ${inputErrorClass(path)}`} aria-label={`${t('Ячейка таблицы')} *`} value={row[c] || ''} onChange={(event) => setCell(r, c, event.target.value)}/>{errorFor(path)}</td>; })}{rows.length > 1 && <td><button className={`${quietButton} !px-2`} type="button" aria-label={t('Удалить строку')} onClick={() => onChange(columns, rows.filter((_, index) => index !== r))}><Trash2 size={14}/></button></td>}</tr>)}</tbody></table></div>
  </div>;
}
