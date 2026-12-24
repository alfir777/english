import { ArrowLeft, BookOpen, BookText, Clock3, Copy, Eye, Folder, Headphones, Languages, Mic, PenLine, Pencil, Plus, Search } from 'lucide-react';
import type { LearningContentBlock } from '@/entities/lesson';
import { useUi } from '@/shared/i18n';
import { EmptyState, Loading, Message, Pill, primaryButton, quietButton, ActionMenu, Toast } from '@/shared/ui';

type Material = {
  id: number;
  material_uid: string;
  title: string;
  objective: string;
  level: string;
  category: string;
  topic: string;
  topic_position: number;
  material_position: number;
  position: number;
  duration_minutes: number | null;
  content_schema_version: number;
  content_blocks: LearningContentBlock[];
  published: boolean;
  archived: boolean;
  library_type: 'system' | 'personal';
  can_edit: boolean;
  exercises: { id: number }[];
};

type Props = {
  items: Material[];
  total: number;
  loading: boolean;
  libraryType: 'system' | 'personal';
  category: string;
  level: string;
  topic: string;
  search: string;
  page: number;
  onLibraryType: (value: 'system' | 'personal') => void;
  onCategory: (value: string) => void;
  onLevel: (value: string) => void;
  onTopic: (value: string) => void;
  onSearch: (value: string) => void;
  onPage: (value: number) => void;
  onCreate: () => void;
  onPreview: (item: Material) => void;
  onEdit: (item: Material) => void;
  onCopy: (item: Material) => void;
  error: string;
  toast: string;
  onDismissToast: () => void;
};

const levels = ['A0', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const categoryOptions = [
  { value: 'grammar', label: 'Grammar', description: 'Правила и структура языка', Icon: BookOpen, color: 'blue' },
  { value: 'vocabulary', label: 'Vocabulary', description: 'Новые слова и выражения', Icon: Languages, color: 'emerald' },
  { value: 'listening', label: 'Listening', description: 'Практика понимания речи', Icon: Headphones, color: 'violet' },
  { value: 'reading', label: 'Reading', description: 'Тексты для понимания смысла', Icon: BookText, color: 'amber' },
  { value: 'speaking', label: 'Speaking', description: 'Устная практика и диалоги', Icon: Mic, color: 'pink' },
  { value: 'writing', label: 'Writing', description: 'Письменная практика', Icon: PenLine, color: 'cyan' },
];

export function TeacherLibraryCatalog(props: Props) {
  const t = useUi();
  const selectedCategory = categoryOptions.find((item) => item.value === props.category) ?? categoryOptions[0];
  const topics = [...new Set(props.items.map((item) => item.topic).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const searching = Boolean(props.search.trim());
  const pageCount = Math.ceil(props.total / 100);

  return <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
    <header className="mb-5 flex flex-wrap items-center justify-between gap-4">
      <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-800 dark:text-emerald-300">{t('Преподаватель')}</p><h1 className="mt-1 text-2xl font-semibold tracking-tight">{t('Библиотека')}</h1></div>
      {props.libraryType === 'personal' && <button type="button" className={primaryButton} onClick={props.onCreate}><Plus size={16}/>{t('Новый материал')}</button>}
    </header>

    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div className="inline-flex rounded-xl border border-stone-200 bg-stone-100 p-1 dark:border-slate-800 dark:bg-slate-900" role="tablist" aria-label={t('Библиотека')}>
        {(['system', 'personal'] as const).map((value) => <button key={value} type="button" role="tab" aria-selected={props.libraryType === value} onClick={() => props.onLibraryType(value)} className={`rounded-lg px-4 py-2 text-sm font-medium transition ${props.libraryType === value ? 'bg-white text-stone-950 shadow-sm dark:bg-slate-800 dark:text-white' : 'text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-white'}`}>{t(value === 'system' ? 'Системная библиотека' : 'Мои материалы')}</button>)}
      </div>
      <label className="relative w-full sm:ml-auto sm:max-w-sm"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"/><input className="h-10 w-full rounded-xl border border-stone-200 bg-white pl-9 pr-3 text-sm outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 dark:border-slate-700 dark:bg-slate-900 dark:focus:ring-emerald-900/40" placeholder={t('Поиск по библиотеке')} aria-label={t('Поиск по библиотеке')} value={props.search} onChange={(event) => props.onSearch(event.target.value)}/></label>
    </div>
    <Message error={props.error}/>

    {!searching && <>
      <section aria-label={t('Категории')} className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {categoryOptions.map(({ value, label, description, Icon, color }) => {
          const active = props.category === value;
          const colors: Record<string, string> = {
            blue: active ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300' : 'text-blue-600 dark:text-blue-400',
            emerald: active ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300' : 'text-emerald-700 dark:text-emerald-400',
            violet: active ? 'border-violet-500 bg-violet-50 text-violet-800 dark:bg-violet-950/40 dark:text-violet-300' : 'text-violet-700 dark:text-violet-400',
            amber: active ? 'border-amber-500 bg-amber-50 text-amber-800 dark:bg-amber-950/30 dark:text-amber-300' : 'text-amber-700 dark:text-amber-400',
            pink: active ? 'border-pink-500 bg-pink-50 text-pink-800 dark:bg-pink-950/30 dark:text-pink-300' : 'text-pink-700 dark:text-pink-400',
            cyan: active ? 'border-cyan-500 bg-cyan-50 text-cyan-800 dark:bg-cyan-950/30 dark:text-cyan-300' : 'text-cyan-700 dark:text-cyan-400',
          };
          const iconColor: Record<string, string> = { blue: 'text-blue-600 dark:text-blue-400', emerald: 'text-emerald-700 dark:text-emerald-400', violet: 'text-violet-700 dark:text-violet-400', amber: 'text-amber-700 dark:text-amber-400', pink: 'text-pink-700 dark:text-pink-400', cyan: 'text-cyan-700 dark:text-cyan-400' };
          return <button key={value} type="button" aria-pressed={active} onClick={() => props.onCategory(value)} className={`min-h-24 rounded-xl border p-3 text-left transition hover:-translate-y-0.5 hover:border-stone-300 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:border-slate-800 dark:hover:border-slate-600 ${active ? colors[color] : 'border-stone-200 bg-white dark:bg-slate-900'}`}>
            <Icon size={19} className={iconColor[color]}/><span className="mt-2 block text-sm font-semibold">{label}</span><span className="mt-1 block text-xs text-stone-500 dark:text-slate-400">{t(description)}</span>
          </button>;
        })}
      </section>
      <section className="mb-5 border-b border-stone-200 pb-5 dark:border-slate-800" aria-label={t('Уровень')}>
        <div className="mb-2 flex items-center justify-between gap-3"><h2 className="font-semibold">{t(selectedCategory.label)}</h2><Pill>{props.level}</Pill></div>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">{levels.map((value) => <button key={value} type="button" aria-pressed={props.level === value} onClick={() => props.onLevel(value)} className={`h-10 rounded-lg text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${props.level === value ? 'bg-emerald-800 text-white shadow-sm' : 'bg-stone-100 text-stone-600 hover:bg-stone-200 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'}`}>{value}</button>)}</div>
      </section>
    </>}

    <section aria-live="polite">
      {props.topic && !searching && <div className="mb-4 flex items-center gap-2"><button type="button" className={`${quietButton} !px-2`} onClick={() => props.onTopic('')} aria-label={t('Назад к темам')}><ArrowLeft size={16}/></button><div className="min-w-0"><p className="text-xs text-stone-500 dark:text-slate-400">{t(selectedCategory.label)} · {props.level}</p><h2 className="truncate text-lg font-semibold">{props.topic}</h2></div></div>}
      {searching && <div className="mb-3 flex items-center justify-between gap-3"><h2 className="font-semibold">{t('Результаты поиска')}</h2><span className="text-sm text-stone-500 dark:text-slate-400">{t('Найдено материалов: ${}', { value0: props.total })}</span></div>}
      {!props.topic && !searching && <div className="mb-3 flex items-center gap-2"><Folder size={16} className="text-emerald-700 dark:text-emerald-400"/><h2 className="font-semibold">{t('Темы')}</h2></div>}
      {props.loading ? <Loading/> : props.topic || searching ? (
        props.items.length ? <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{props.items.map((item) => <MaterialCard key={item.id} item={item} onPreview={props.onPreview} onEdit={props.onEdit} onCopy={props.onCopy}/>)}</div> : <EmptyState title={t('Материалы не найдены')} text={t(searching ? 'Попробуйте изменить поисковый запрос.' : 'В этой теме пока нет материалов.')}/>
      ) : topics.length ? (
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{topics.map((name) => {
          const count = props.items.filter((item) => item.topic === name).length;
          return <button key={name} type="button" onClick={() => props.onTopic(name)} className="group flex min-h-16 items-center gap-3 rounded-xl border border-stone-200 bg-white px-4 py-3 text-left transition hover:border-emerald-400 hover:bg-emerald-50/60 focus-visible:outline-2 focus-visible:outline-emerald-600 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-emerald-800 dark:hover:bg-emerald-950/20"><span className="grid size-9 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"><Folder size={17}/></span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{name}</span><span className="mt-0.5 block text-xs text-stone-500 dark:text-slate-400">{t('${} материалов', { value0: count })}</span></span><span className="text-stone-400 transition group-hover:translate-x-0.5 group-hover:text-emerald-700">›</span></button>;
        })}</div>)
      : <EmptyState title={t('Материалы не найдены')} text={t('В выбранном разделе пока нет тем.')}/>}
      {pageCount > 1 && (props.topic || searching) && <div className="mt-4 flex items-center justify-end gap-3"><button type="button" className={quietButton} disabled={props.page === 0} onClick={() => props.onPage(props.page - 1)}>{t('Назад')}</button><span className="text-sm text-stone-500">{props.page + 1} / {pageCount}</span><button type="button" className={quietButton} disabled={props.page + 1 >= pageCount} onClick={() => props.onPage(props.page + 1)}>{t('Далее')}</button></div>}
    </section>
    <Toast message={props.toast} onDismiss={props.onDismissToast}/>
  </div>;
}

function MaterialCard({ item, onPreview, onEdit, onCopy }: { item: Material; onPreview: (item: Material) => void; onEdit: (item: Material) => void; onCopy: (item: Material) => void }) {
  const t = useUi();
  const exerciseCount = item.content_blocks.filter((block) => ['choice', 'multiple_choice', 'fill_gaps', 'matching', 'free_response', 'speaking'].includes(block.type)).length;
  return <article className="group relative rounded-xl border border-stone-200 bg-white p-4 transition hover:border-emerald-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-emerald-900">
    <button type="button" onClick={() => onPreview(item)} className="block w-full pr-8 text-left focus-visible:outline-2 focus-visible:outline-emerald-600"><span className="flex flex-wrap items-center gap-2"><span className="text-sm font-semibold leading-5 text-stone-900 group-hover:text-emerald-800 dark:text-slate-100 dark:group-hover:text-emerald-300">{item.title || t('Без названия')}</span>{item.library_type === 'personal' && <Pill tone={item.archived ? 'gray' : item.published ? 'green' : 'orange'}>{t(item.archived ? 'Архив' : item.published ? 'Опубликован' : 'Черновик')}</Pill>}</span><span className="mt-2 block line-clamp-2 min-h-10 text-sm leading-5 text-stone-600 dark:text-slate-300">{item.objective || t('Учебные материалы и упражнения')}</span><span className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500 dark:text-slate-400"><span>{item.level}</span><span>{t(item.category[0].toUpperCase() + item.category.slice(1))}</span>{item.duration_minutes && <span className="inline-flex items-center gap-1"><Clock3 size={13}/>{t('${} мин', { value0: item.duration_minutes })}</span>}{exerciseCount > 0 && <span>{t('${} упражнений', { value0: exerciseCount })}</span>}</span></button>
    <div className="absolute right-3 top-3"><ActionMenu><button type="button" onClick={() => onPreview(item)}><Eye size={15}/>{t('Предпросмотр')}</button>{item.can_edit && <button type="button" onClick={() => onEdit(item)}><Pencil size={15}/>{t('Редактировать')}</button>}{item.library_type === 'system' && <button type="button" onClick={() => onCopy(item)}><Copy size={15}/>{t('Копировать в мои материалы')}</button>}</ActionMenu></div>
  </article>;
}
