import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, BookOpen, Eye, Filter, Pencil, Plus, Copy, Send, Upload, Download } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { Session } from '@/entities/session';
import type { LearningContentBlock } from '@/entities/lesson';
import { api, mutate } from '@/shared/api';
import { useUi } from '@/shared/i18n';
import { MaterialEditor, type MaterialDraft } from './MaterialEditor';
import { TeacherLibraryCatalog } from './TeacherLibraryCatalog';
import { MaterialImportDialog } from './MaterialImportDialog';
import { ImportHistory } from './ImportHistory';
import {
  EmptyState,
  ErrorView,
  field,
  Loading,
  Message,
  Pill,
  primaryButton,
  quietButton,
  Select,
  Toast,
  WorkspaceHeading,
  ActionMenu,
  AnchoredPopover,
  DataTable,
  DataTableToolbar,
  td,
  th,
} from '@/shared/ui';

type Material = {
  id: number;
  material_uid: string;
  title: string;
  level: string;
  category: string;
  topic: string;
  topic_position: number;
  material_position: number;
  position: number;
  objective: string;
  duration_minutes: number | null;
  content_schema_version: number;
  content_blocks: LearningContentBlock[];
  published: boolean;
  archived: boolean;
  library_type: 'system' | 'personal';
  can_edit: boolean;
  exercises: { id: number }[];
};
type MaterialPage = { items: Material[]; total: number; limit: number; offset: number };
type Structure = { levels: string[]; categories: string[]; topics: { category: string; level: string; items: string[] }[] };

const categories = ['grammar', 'vocabulary', 'listening', 'reading', 'speaking', 'writing'];
const initialBlock = (): LearningContentBlock => ({ type: 'explanation', heading: '', text: '' });

export function LibraryPage({ session }: { session: Session }) {
  const t = useUi();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const isAdmin = Boolean(session.user?.is_superuser);
  const root = isAdmin ? '/admin/library' : '/teacher/library';
  const readRoot = isAdmin ? root : '/library';
  const [search, setSearch] = useState(() => searchParams.get('q') ?? '');
  const [level, setLevel] = useState('all');
  const [category, setCategory] = useState('all');
  const [topic, setTopic] = useState('all');
  const [type, setType] = useState('all');
  const [status, setStatus] = useState('all');
  const [sort, setSort] = useState('position');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersRef = useRef<HTMLButtonElement>(null);
  const [previewRequested, setPreviewRequested] = useState(false);
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<Material | 'new' | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState('');
  const [problem, setProblem] = useState('');
  const [saving, setSaving] = useState(false);
  const teacherLibraryType = searchParams.get('library') === 'personal' ? 'personal' : 'system';
  const requestedCategory = searchParams.get('category') ?? categories[0];
  const requestedLevel = searchParams.get('level') ?? 'A1';
  const teacherCategory = categories.includes(requestedCategory) ? requestedCategory : categories[0];
  const teacherLevel = ['A0', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(requestedLevel) ? requestedLevel : 'A1';
  const teacherTopic = searchParams.get('topic') ?? '';
  const requestedEditId = Number(searchParams.get('edit'));
  const structure = useQuery({
    queryKey: ['library', 'structure', isAdmin],
    queryFn: () => api<Structure>(`${readRoot}/structure`),
  });
  const query = useMemo(() => {
    const params = new URLSearchParams({ offset: String(page * (isAdmin ? 50 : 100)), limit: isAdmin ? '50' : '100' });
    if (search.trim()) params.set('q', search.trim());
    if (isAdmin) {
      if (level !== 'all') params.set('level', level);
      if (category !== 'all') params.set('category', category);
      if (topic !== 'all') params.set('topic', topic);
      if (type !== 'all') params.set('type', type);
      if (status !== 'all') params.set('status', status);
      params.set('sort', sort);
    } else {
      params.set('type', teacherLibraryType);
      params.set('sort', 'title');
      if (teacherLibraryType === 'system') params.set('status', 'published');
      if (!search.trim()) {
        params.set('category', teacherCategory);
        params.set('level', teacherLevel);
        if (teacherTopic) params.set('topic', teacherTopic);
      }
    }
    return params.toString();
  }, [category, isAdmin, level, page, search, sort, status, teacherCategory, teacherLevel, teacherLibraryType, teacherTopic, topic, type]);
  const materials = useQuery({
    queryKey: ['library', 'materials', isAdmin, query],
    queryFn: () => api<MaterialPage>(`${readRoot}/materials?${query}`),
  });
  useEffect(() => {
    if (!Number.isInteger(requestedEditId) || requestedEditId < 1) return;
    api<Material>(`${readRoot}/materials/${requestedEditId}`).then((item) => {
      setEditing(item);
      setSearchParams((current) => { current.delete('edit'); return current; }, { replace: true });
    }).catch((error: Error) => setProblem(error.message));
  }, [readRoot, requestedEditId, setSearchParams]);
  useEffect(() => {
    setSearch(searchParams.get('q') ?? '');
  }, [searchParams]);
  const topics = structure.data?.topics
    .filter((item) => (category === 'all' || item.category === category) && (level === 'all' || item.level === level))
    .flatMap((item) => item.items) ?? [];
  const uniqueTopics = [...new Set(topics)].sort((a, b) => a.localeCompare(b));
  const visibleIds = materials.data?.items.map((item) => item.id) ?? [];

  async function saveMaterial(draft: MaterialDraft, publish: boolean) {
    if (!editing) return;
    setSaving(true);
    setProblem('');
    const payload = {
      level: draft.level, category: draft.category, topic: draft.topic.trim(),
      title: draft.title.trim(), objective: draft.objective,
      duration_minutes: draft.duration_minutes, content_blocks: draft.content_blocks,
    };
    try {
      let saved: Material;
      if (editing === 'new') {
        saved = await mutate<Material>(root.startsWith('/admin') ? '/admin/library/materials' : '/teacher/library/materials', session.csrf, payload, 'POST');
        setEditing(saved);
      } else {
        saved = await mutate<Material>(`${root}/materials/${editing.id}`, session.csrf, { ...payload, ...(publish ? { published: true } : {}) }, 'PATCH');
      }
      if (editing === 'new' && publish) saved = await mutate<Material>(`${root}/materials/${saved.id}`, session.csrf, { published: true }, 'PATCH');
      await queryClient.invalidateQueries({ queryKey: ['library'] });
      setEditing(null);
      setToast(t('Материал сохранён'));
    } catch (error) {
      setProblem((error as Error).message);
      throw error;
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(item: Material, changes: object) {
    setProblem('');
    try {
      await mutate(`${root}/materials/${item.id}`, session.csrf, changes, 'PATCH');
      await queryClient.invalidateQueries({ queryKey: ['library'] });
      setToast(t('Статус материала обновлён'));
    } catch (error) {
      setProblem((error as Error).message);
    }
  }

  async function copySystem(item: Material) {
    setProblem('');
    try {
      await mutate(`/teacher/library/materials/${item.id}/copy`, session.csrf, {}, 'POST');
      await queryClient.invalidateQueries({ queryKey: ['library'] });
      setToast(t('Материал скопирован в личную библиотеку'));
    } catch (error) {
      setProblem((error as Error).message);
    }
  }

  async function duplicateMaterial(item: Material) {
    if (item.library_type === 'system' && !isAdmin) return copySystem(item);
    setProblem('');
    try {
      await mutate<Material>(isAdmin ? '/admin/library/materials' : '/teacher/library/materials', session.csrf, {
        level: item.level, category: item.category, topic: item.topic,
        title: `${item.title} — ${t('копия')}`, objective: item.objective,
        duration_minutes: item.duration_minutes, content_blocks: item.content_blocks,
      }, 'POST');
      await queryClient.invalidateQueries({ queryKey: ['library'] });
      setToast(t('Материал скопирован'));
    } catch (error) { setProblem((error as Error).message); }
  }

  async function exportMaterials(ids: number[], format: 'json' | 'zip') {
    setExporting(true); setProblem('');
    try {
      const response = await fetch('/api/v1/admin/library/export', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csrf: session.csrf, material_ids: ids, format }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.detail || t('Не удалось экспортировать материалы'));
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url; link.download = `materials.${format}`; document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setToast(t('Экспорт готов'));
    } catch (error) { setProblem((error as Error).message); }
    finally { setExporting(false); }
  }

  function startCreate() {
    setEditing('new');
    setProblem('');
  }

  function startEdit(item: Material) {
    setEditing(item);
    setPreviewRequested(false);
    setProblem('');
  }

  function startPreview(item: Material) {
    setEditing(item);
    setPreviewRequested(true);
    setProblem('');
  }

  function updateTeacherNavigation(values: Record<string, string | null>) {
    setPage(0);
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      for (const [key, value] of Object.entries(values)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      return next;
    }, { replace: true });
  }

  const editor = editing === 'new'
    ? { title: '', level: teacherLevel, category: teacherCategory, topic: '', topic_position: 0, material_position: 0, objective: '', duration_minutes: null, content_blocks: [initialBlock()], published: false, archived: false, library_type: isAdmin ? 'system' as const : 'personal' as const, can_edit: true }
    : editing;

  if (editing && editor) return <MaterialEditor
    initial={editor}
    isNew={editing === 'new'}
    isAdmin={isAdmin}
    csrf={session.csrf}
    topics={uniqueTopics}
    initialPreview={previewRequested}
    saving={saving}
    error={problem || materials.error?.message || structure.error?.message || ''}
    onSave={saveMaterial}
    onClose={() => setEditing(null)}
  />;

  if (!isAdmin) return <TeacherLibraryCatalog
    items={materials.data?.items ?? []}
    total={materials.data?.total ?? 0}
    loading={materials.isLoading || structure.isLoading}
    libraryType={teacherLibraryType}
    category={teacherCategory}
    level={teacherLevel}
    topic={teacherTopic}
    search={search}
    page={page}
    onLibraryType={(value) => updateTeacherNavigation({ library: value, topic: null })}
    onCategory={(value) => updateTeacherNavigation({ category: value, topic: null })}
    onLevel={(value) => updateTeacherNavigation({ level: value, topic: null })}
    onTopic={(value) => updateTeacherNavigation({ topic: value || null })}
    onSearch={(value) => { setSearch(value); updateTeacherNavigation({ q: value || null }); }}
    onPage={setPage}
    onCreate={startCreate}
    onPreview={startPreview}
    onEdit={startEdit}
    onCopy={(item) => void copySystem(item)}
    error={problem}
    toast={toast}
    onDismissToast={() => setToast('')}
  />;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <WorkspaceHeading
        eyebrow={t(isAdmin ? 'Администрирование' : 'Преподаватель')}
        title={t('Библиотека материалов')}
        description={t('Системные материалы и личные материалы преподавателя.')}
        action={<div className="flex flex-wrap gap-2"><button type="button" className={quietButton} onClick={() => setImportOpen(true)}><Upload size={16} />{t('Импорт материалов')}</button><button type="button" className={primaryButton} onClick={startCreate}><Plus size={16} />{t('Новый материал')}</button></div>}
      />
      <Message error={problem} />
      {structure.error || materials.error ? <ErrorView message={structure.error?.message || materials.error?.message} /> : null}
      <DataTableToolbar resultCount={materials.data?.total} resultLabel={(count) => t('Найдено материалов: ${}', { value0: count })} className="items-center gap-2">
        {selectedIds.length > 0 && <div className="flex items-center gap-2"><span className="text-sm">{t('Выбрано')}: {selectedIds.length}</span><ActionMenu><button type="button" disabled={exporting} onClick={() => void exportMaterials(selectedIds, 'json')}><Download size={15}/>{t('Экспорт JSON')}</button><button type="button" disabled={exporting} onClick={() => void exportMaterials(selectedIds, 'zip')}><Download size={15}/>{t('Экспорт ZIP')}</button></ActionMenu><button type="button" className={quietButton} onClick={() => setSelectedIds([])}>{t('Сбросить выбор')}</button></div>}
        <input className={`${field} h-10 w-full md:w-[320px] md:shrink-0`} placeholder={t('Поиск материалов')} aria-label={t('Поиск материалов')} value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} />
        <Select ariaLabel={t('Уровень')} value={level} onValueChange={(value) => { setLevel(value); setPage(0); }} className="h-10 w-full md:w-[132px] md:shrink-0" options={[{ value: 'all', label: t('Все уровни') }, ...['A0','A1','A2','B1','B2','C1','C2'].map((value) => ({ value, label: value }))]} />
        <Select ariaLabel={t('Категория')} value={category} onValueChange={(value) => { setCategory(value); setTopic('all'); setPage(0); }} className="h-10 w-full md:w-[172px] md:shrink-0" options={[{ value: 'all', label: t('Все категории') }, ...categories.map((value) => ({ value, label: t(value[0].toUpperCase() + value.slice(1)) }))]} />
        <button ref={filtersRef} type="button" className={`${quietButton} h-10 w-full md:w-auto md:shrink-0`} aria-expanded={filtersOpen} onClick={() => setFiltersOpen((open) => !open)}><Filter size={15}/>{t('Фильтры')}{[topic, type, status, sort].filter((value) => value !== 'all' && value !== 'position').length > 0 && <span className="grid size-5 place-items-center rounded-full bg-emerald-100 text-xs text-emerald-800">{[topic, type, status, sort].filter((value) => value !== 'all' && value !== 'position').length}</span>}</button>
        <AnchoredPopover anchorRef={filtersRef} open={filtersOpen} onClose={() => setFiltersOpen(false)} width={300} height={390} label={t('Фильтры')} className="grid gap-3">
          <Select ariaLabel={t('Тема')} value={topic} onValueChange={(value) => { setTopic(value); setPage(0); }} className="h-10 w-full" options={[{ value: 'all', label: t('Все темы') }, ...uniqueTopics.map((value) => ({ value, label: value }))]} searchable searchPlaceholder={t('Поиск темы')} />
          {!isAdmin && <Select ariaLabel={t('Тип библиотеки')} value={type} onValueChange={(value) => { setType(value); setPage(0); }} className="h-10 w-full" options={[{ value: 'all', label: t('Все библиотеки') }, { value: 'system', label: t('Системная') }, { value: 'personal', label: t('Мои материалы') }]} />}
          <Select ariaLabel={t('Статус')} value={status} onValueChange={(value) => { setStatus(value); setPage(0); }} className="h-10 w-full" options={[{ value: 'all', label: t('Все статусы') }, { value: 'published', label: t('Опубликован') }, { value: 'draft', label: t('Черновик') }, { value: 'archived', label: t('Архив') }]} />
          <Select ariaLabel={t('Сортировка')} value={sort} onValueChange={setSort} className="h-10 w-full" options={[{ value: 'position', label: t('По порядку') }, { value: 'title', label: t('По названию') }]} />
        </AnchoredPopover>
      </DataTableToolbar>
      {materials.isLoading || structure.isLoading ? <Loading /> : materials.data?.items.length ? (
        <DataTable>
          <colgroup><col className="w-9"/><col className="w-[40%]"/><col className="w-[10%]"/><col className="w-[18%]"/><col className="w-[18%]"/><col className="w-[12%]"/></colgroup>
          <thead><tr><th className={th}><input type="checkbox" aria-label={t('Выбрать страницу')} checked={visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id))} onChange={(event) => setSelectedIds(event.target.checked ? [...new Set([...selectedIds, ...visibleIds])] : selectedIds.filter((id) => !visibleIds.includes(id)))} /></th><th className={`${th} w-[40%]`}>{t('Материал')}</th><th className={th}>{t('Уровень')}</th><th className={th}>{t('Категория')}</th><th className={th}>{t('Статус')}</th><th className={`${th} text-right`}>{t('Действия')}</th></tr></thead>
          <tbody>{materials.data.items.map((item) => <tr key={item.id} className="border-b border-stone-100 last:border-0 hover:bg-stone-50/60 dark:border-slate-800 dark:hover:bg-slate-800/40">
            <td className={td}><input type="checkbox" aria-label={`${t('Выбрать')} ${item.title}`} checked={selectedIds.includes(item.id)} onChange={(event) => setSelectedIds(event.target.checked ? [...selectedIds, item.id] : selectedIds.filter((id) => id !== item.id))}/></td>
            <td className={`${td} max-w-0`}><div className="flex min-w-0 items-center gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300"><BookOpen size={16}/></span><div className="min-w-0"><button type="button" className="block max-w-full truncate text-left font-medium text-stone-900 hover:text-emerald-800 hover:underline dark:text-slate-100 dark:hover:text-emerald-300" onClick={() => startEdit(item)}>{item.title || t('Без названия')}</button><p className="truncate text-xs text-stone-500 dark:text-slate-400">{item.topic || t('Тема не выбрана')}</p></div></div></td>
            <td className={td}><span className="rounded-full bg-stone-100 px-2 py-1 text-xs font-semibold dark:bg-slate-800">{item.level}</span></td><td className={`${td} truncate`}>{t(item.category[0].toUpperCase() + item.category.slice(1))}</td>
            <td className={td}><Pill tone={item.archived ? 'gray' : item.published ? 'green' : 'orange'}>{t(item.archived ? 'Архив' : item.published ? 'Опубликован' : 'Черновик')}</Pill></td>
            <td className={`${td} text-right`}><ActionMenu>
              {item.can_edit && <button type="button" onClick={() => startEdit(item)}><Pencil size={15}/>{t('Редактировать')}</button>}
              <button type="button" onClick={() => startPreview(item)}><Eye size={15}/>{t('Предпросмотр')}</button>
              <button type="button" disabled={exporting} onClick={() => void exportMaterials([item.id], 'json')}><Download size={15}/>{t('Экспорт JSON')}</button>
              <button type="button" disabled={exporting} onClick={() => void exportMaterials([item.id], 'zip')}><Download size={15}/>{t('Экспорт ZIP')}</button>
              {(item.can_edit || (item.library_type === 'system' && !isAdmin)) && <button type="button" onClick={() => void duplicateMaterial(item)}><Copy size={15}/>{t('Дублировать')}</button>}
              {item.can_edit && !item.published && !item.archived && <button type="button" onClick={() => void updateStatus(item, { published: true })}><Send size={15}/>{t('Опубликовать')}</button>}
              {item.can_edit && <button type="button" onClick={() => void updateStatus(item, item.archived ? { archived: false } : { archived: true })}><Archive size={15}/> {t(item.archived ? 'Восстановить' : 'Архивировать')}</button>}
            </ActionMenu></td>
          </tr>)}</tbody>
        </DataTable>
      ) : <EmptyState title={t('Материалы не найдены')} text={t('Измените фильтры или создайте новый материал.')} action={<button type="button" className={primaryButton} onClick={startCreate}><Plus size={16} />{t('Новый материал')}</button>} />}
      {materials.data && materials.data.total > 50 && <div className="mt-4 flex justify-end gap-2"><button type="button" className={quietButton} disabled={page === 0} onClick={() => setPage((value) => value - 1)}>{t('Назад')}</button><span className="px-2 py-2 text-sm">{page + 1}</span><button type="button" className={quietButton} disabled={(page + 1) * 50 >= materials.data.total} onClick={() => setPage((value) => value + 1)}>{t('Далее')}</button></div>}
      <Toast message={toast} onDismiss={() => setToast('')} />
      <ImportHistory />
      {importOpen && <MaterialImportDialog csrf={session.csrf} onClose={() => setImportOpen(false)} onImported={() => { void queryClient.invalidateQueries({ queryKey: ['library'] }); setStatus('draft'); setPage(0); }} onOpenDraft={(id) => { setImportOpen(false); setSearchParams((current) => { const next = new URLSearchParams(current); next.set('edit', String(id)); return next; }); }} />}
    </div>
  );
}
