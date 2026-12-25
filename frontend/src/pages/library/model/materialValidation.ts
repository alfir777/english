export type MaterialValidationIssue = { path: string; type: string };
type Draft = {
  title: string;
  level: string;
  category: string;
  topic: string;
  duration_minutes: number | null;
  content_blocks: (Record<string, unknown> & { type: string })[];
};

const levels = new Set(['A0', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
const categories = new Set(['grammar', 'vocabulary', 'listening', 'reading', 'speaking', 'writing']);
const blockTypes = new Set(['explanation', 'examples', 'table', 'vocabulary', 'reading', 'questions', 'choice', 'multiple_choice', 'fill_gaps', 'matching', 'free_response', 'speaking', 'media', 'audio', 'image', 'worksheet', 'attachment']);
const str = (value: unknown) => typeof value === 'string' ? value : '';
const list = (value: unknown): unknown[] => Array.isArray(value) ? value : [];

export function validateMaterialDraft(draft: Draft, publish: boolean): MaterialValidationIssue[] {
  const issues: MaterialValidationIssue[] = [];
  const add = (path: string, type = 'missing') => issues.push({ path, type });
  const required = (value: unknown, path: string) => { if (!str(value).trim()) add(path, 'missing'); };
  if (!levels.has(draft.level)) add('level', 'invalid_choice');
  if (!categories.has(draft.category)) add('category', 'invalid_choice');
  if (draft.title.length > 200) add('title', 'string_too_long');
  if (draft.topic.length > 160) add('topic', 'string_too_long');
  if (draft.duration_minutes !== null && (!Number.isInteger(draft.duration_minutes) || draft.duration_minutes < 1 || draft.duration_minutes > 600)) add('duration_minutes', 'greater_than_equal');
  if (publish) { required(draft.title, 'title'); required(draft.topic, 'topic'); }
  if (draft.content_blocks.length > 200) add('content_blocks', 'too_many_items');
  if (publish && draft.content_blocks.length === 0) add('content_blocks', 'too_few_items');

  draft.content_blocks.forEach((block, index) => {
    const base = `content_blocks.${index}`;
    if (!blockTypes.has(block.type)) { add(`${base}.type`, 'invalid_block_type'); return; }
    if (!publish) return;
    const req = (key: string) => required(block[key], `${base}.${key}`);
    const reqList = (key: string, minimum: number, itemFields?: string[]) => {
      const values = list(block[key]);
      if (values.length < minimum) add(`${base}.${key}`, 'too_few_items');
      values.forEach((item, itemIndex) => {
        if (itemFields) itemFields.forEach((field) => { required((item as Record<string, unknown> | null)?.[field], `${base}.${key}.${itemIndex}.${field}`); });
        else required(item, `${base}.${key}.${itemIndex}`);
      });
    };
    if (block.type === 'explanation') { req('heading'); req('text'); }
    if (block.type === 'examples') reqList('items', 1, ['input']);
    if (block.type === 'table') {
      reqList('columns', 1);
      const rows = list(block.rows);
      if (!rows.length) add(`${base}.rows`, 'too_few_items');
      rows.forEach((row, rowIndex) => { list(row).forEach((cell, cellIndex) => { required(cell, `${base}.rows.${rowIndex}.${cellIndex}`); }); });
    }
    if (block.type === 'vocabulary') reqList('items', 1, ['word', 'translation']);
    if (block.type === 'reading') { req('title'); req('text'); }
    if (block.type === 'questions') reqList('items', 1);
    if (block.type === 'choice' || block.type === 'multiple_choice') {
      req('prompt'); reqList('options', 2);
      if (block.type === 'choice') { req('answer'); if (!list(block.options).includes(block.answer)) add(`${base}.answer`, 'answer_not_in_options'); }
      else reqList('answers', 1);
    }
    if (block.type === 'fill_gaps') { req('prompt'); reqList('answers', 1); }
    if (block.type === 'matching') { req('prompt'); reqList('pairs', 2, ['left', 'right']); }
    if (block.type === 'free_response' || block.type === 'speaking') req('prompt');
    if (block.type === 'media') { req('title'); req('url'); if (!['audio', 'image', 'pdf', 'video', 'link'].includes(str(block.media_kind))) add(`${base}.media_kind`, 'invalid_choice'); }
    if (['audio', 'image', 'worksheet', 'attachment'].includes(block.type)) req('file_id');
    if (block.type === 'image') req('alt');
    if (block.type === 'audio' && !['immediate', 'after_completion'].includes(str(block.transcript_visibility))) add(`${base}.transcript_visibility`, 'invalid_choice');
  });
  return issues;
}

export function apiIssuePath(loc: (string | number)[]): string {
  return loc.filter((part) => part !== 'body' && part !== 'query' && part !== 'path' && part !== 'csrf').join('.');
}
