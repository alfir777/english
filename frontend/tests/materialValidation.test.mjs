import assert from 'node:assert/strict';
import test from 'node:test';
import { apiIssuePath, validateMaterialDraft } from '../src/pages/library/model/materialValidation.ts';

const emptyDraft = () => ({
  title: '', level: 'A1', category: 'grammar', topic: '', duration_minutes: null,
  content_blocks: [{ type: 'explanation', heading: '', text: '' }],
});

test('unfinished draft can be saved while publication requires metadata and complete blocks', () => {
  const draft = emptyDraft();
  assert.deepEqual(validateMaterialDraft(draft, false), []);
  assert.deepEqual(validateMaterialDraft({ ...draft, level: 'A0' }, false), []);
  assert.ok(validateMaterialDraft({ ...draft, content_blocks: [] }, true).some((error) => error.path === 'content_blocks'));
  const errors = validateMaterialDraft(draft, true);
  assert.ok(errors.some((error) => error.path === 'title'));
  assert.ok(errors.some((error) => error.path === 'topic'));
  assert.ok(errors.some((error) => error.path === 'content_blocks.0.heading'));
  assert.ok(errors.some((error) => error.path === 'content_blocks.0.text'));
});

test('valid material passes publication checks and malformed answer is attached to the answer field', () => {
  const draft = {
    ...emptyDraft(),
    title: 'Present simple',
    topic: 'Verb to be',
    content_blocks: [{ type: 'choice', prompt: 'Choose', options: ['am', 'is'], answer: 'are' }],
  };
  assert.deepEqual(validateMaterialDraft(draft, false), []);
  assert.deepEqual(validateMaterialDraft(draft, true).map((error) => error.path), ['content_blocks.0.answer']);
  draft.content_blocks[0].answer = 'is';
  assert.deepEqual(validateMaterialDraft(draft, true), []);
});

test('FastAPI body locations map to field and nested block paths', () => {
  assert.equal(apiIssuePath(['body', 'title']), 'title');
  assert.equal(apiIssuePath(['body', 'content_blocks', 2, 'items', 0, 'translation']), 'content_blocks.2.items.0.translation');
});

test('file blocks need a selected file before publication', () => {
  const draft = { ...emptyDraft(), title: 'Listening', topic: 'Travel', content_blocks: [{ type: 'audio', file_id: null, transcript_visibility: 'after_completion' }] };
  assert.deepEqual(validateMaterialDraft(draft, false), []);
  assert.deepEqual(validateMaterialDraft(draft, true).map((error) => error.path), ['content_blocks.0.file_id']);
  draft.content_blocks[0].file_id = '6fdbeb7b-3331-4e63-9ed6-7fa526ca52ca';
  assert.deepEqual(validateMaterialDraft(draft, true), []);
  const image = { ...draft, content_blocks: [{ type: 'image', file_id: '6fdbeb7b-3331-4e63-9ed6-7fa526ca52ca', alt: '' }] };
  assert.deepEqual(validateMaterialDraft(image, true).map((error) => error.path), ['content_blocks.0.alt']);
});
