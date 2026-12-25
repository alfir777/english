// biome-ignore-all lint/suspicious/noArrayIndexKey: content tables and prompt lists are ordered positional data from the versioned block schema.
import { useUi } from '@/shared/i18n';
import { panel } from '@/shared/ui';
import { MediaAsset } from '@/entities/file';

export type LearningContentBlock = Record<string, unknown> & { type: string };

export function ContentBlockView({ block, level, category }: { block: LearningContentBlock; level?: string; category?: string }) {
  const t = useUi();
  const items = Array.isArray(block.items) ? block.items as (string | Record<string, string>)[] : [];
  const text = (value: unknown) => typeof value === 'string' ? value : '';
  if (block.type === 'audio' && block.file_id) return <MediaAsset
    id={text(block.file_id)} kind="audio" title={text(block.title)} caption={text(block.caption)}
    instruction={text(block.instruction)} transcript={text(block.transcript)} level={level} category={category}
    vocabulary={Array.isArray(block.vocabulary) ? block.vocabulary as { word: string; translation: string }[] : []}
  />;
  return <article className={`${panel} p-5 sm:p-6`}>
    {block.type === 'explanation' && <><h2 className="font-semibold">{text(block.heading)}</h2><p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-stone-700 dark:text-slate-200">{text(block.text)}</p></>}
    {block.type === 'examples' && <><h2 className="mb-3 font-semibold">{text(block.heading) || t('Примеры')}</h2><ul className="grid gap-2">{items.map((item) => { const values = typeof item === 'object' ? Object.values(item) : [item]; return <li key={typeof item === 'object' ? Object.values(item).join('|') : item} className={`grid gap-1 rounded-lg bg-stone-50 p-3 text-sm dark:bg-slate-800 ${values[1] ? 'sm:grid-cols-2' : ''}`}><span>{values[0]}</span>{values[1] && <span className="text-stone-600 dark:text-slate-300">{values[1]}</span>}</li>; })}</ul></>}
    {block.type === 'table' && <div className="overflow-x-auto"><table className="w-full border-collapse text-left text-sm"><thead><tr>{(Array.isArray(block.columns) ? block.columns as string[] : []).map((column) => <th key={column} className="border-b border-stone-200 px-3 py-2 dark:border-slate-700">{column}</th>)}</tr></thead><tbody>{(Array.isArray(block.rows) ? block.rows as string[][] : []).map((row, index) => <tr key={`${index}-${JSON.stringify(row)}`}>{row.map((cell, cellIndex) => <td key={`${index}:${cellIndex}`} className="border-b border-stone-100 px-3 py-2 dark:border-slate-800">{cell}</td>)}</tr>)}</tbody></table></div>}
    {block.type === 'vocabulary' && <ul className="grid gap-2 sm:grid-cols-2">{items.map((item) => <li key={typeof item === 'object' ? Object.values(item).join('|') : item} className="flex justify-between gap-3 rounded-lg bg-stone-50 px-3 py-2 text-sm dark:bg-slate-800"><span className="font-medium">{typeof item === 'object' ? item.word : item}</span><span className="text-stone-600 dark:text-slate-300">{typeof item === 'object' ? item.translation : ''}</span></li>)}</ul>}
    {block.type === 'reading' && <><h2 className="font-semibold">{text(block.title)}</h2><p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-stone-700 dark:text-slate-200">{text(block.text)}</p></>}
    {block.type === 'questions' && <><h2 className="mb-2 font-semibold">{t('Вопросы к тексту')}</h2><ol className="list-decimal space-y-2 pl-5 text-sm">{items.map((item, index) => <li key={`${index}-${typeof item === 'string' ? item : JSON.stringify(item)}`}>{typeof item === 'string' ? item : ''}</li>)}</ol></>}
    {(block.type === 'choice' || block.type === 'multiple_choice') && <><h2 className="font-semibold">{text(block.prompt)}</h2><ul className="mt-3 grid gap-2 text-sm">{(Array.isArray(block.options) ? block.options as string[] : []).map((option, index) => <li key={`${index}-${option}`} className="rounded-lg border border-stone-200 px-3 py-2 dark:border-slate-700">{option}</li>)}</ul></>}
    {block.type === 'fill_gaps' && <p className="font-medium">{text(block.prompt)}</p>}
    {block.type === 'matching' && <><h2 className="font-semibold">{text(block.prompt)}</h2><div className="mt-3 grid gap-2 sm:grid-cols-2">{(Array.isArray(block.pairs) ? block.pairs as {left: string; right: string}[] : []).map((pair, index) => <div key={`${index}-${pair.left}`} className="grid grid-cols-2 gap-2"><span className="rounded-lg border border-stone-200 p-2 dark:border-slate-700">{pair.left}</span><span className="rounded-lg border border-stone-200 p-2 dark:border-slate-700">{pair.right}</span></div>)}</div></>}
    {(block.type === 'free_response' || block.type === 'speaking') && <><h2 className="font-semibold">{text(block.prompt)}</h2>{block.type === 'speaking' && <ul className="mt-2 list-disc pl-5 text-sm">{(Array.isArray(block.follow_up) ? block.follow_up as string[] : []).map((item) => <li key={item}>{item}</li>)}</ul>}</>}
    {block.type === 'media' && <a className="font-medium text-emerald-800 underline dark:text-emerald-300" href={text(block.url)} target="_blank" rel="noreferrer">{text(block.title)}</a>}
    {['image', 'worksheet', 'attachment'].includes(block.type) && <>
      {block.instruction && <p className="mb-3 whitespace-pre-wrap text-sm">{text(block.instruction)}</p>}
      {block.file_id && <MediaAsset id={text(block.file_id)} kind={block.type as 'audio' | 'image' | 'worksheet' | 'attachment'} title={text(block.title)} caption={text(block.caption)} alt={text(block.alt)}/>}
    </>}
  </article>;
}
