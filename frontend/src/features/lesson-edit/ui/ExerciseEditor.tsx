import { useUi } from '@/shared/i18n'
import { Pill, Label } from '@/shared/ui'
import { card, field, secondary } from '@/shared/ui'
import type { Exercise } from '@/entities/lesson'

export function ExerciseEditor({ exercise, save }: { exercise?: Exercise; save: (body: object) => void }) {
  const t = useUi()
  return <form className={`${card} grid gap-4`} onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); save({ kind: f.get('kind'), prompt: f.get('prompt'), options: String(f.get('options') || '').split('\n').filter(Boolean), answer: f.get('answer'), explanation: f.get('explanation') }); if (!exercise) e.currentTarget.reset() }}><Pill tone="gray">{exercise ? t("Задание ${}", {value0: exercise.position}) : t("Новое задание")}</Pill><Label title={t("Тип")}><select className={field} name="kind" defaultValue={exercise?.kind || 'choice'}><option value="choice">{t("Выбор ответа")}</option><option value="text">{t("Короткий ответ")}</option></select></Label><Label title={t("Вопрос")}><input className={field} name="prompt" defaultValue={exercise?.prompt} required/></Label><Label title={t("Варианты для выбора, по одному в строке")}><textarea className={field} name="options" defaultValue={exercise?.options.join('\n')} rows={3}/></Label><Label title={t("Правильный ответ")}><input className={field} name="answer" defaultValue={exercise?.answer || ''} required/></Label><Label title={t("Объяснение")}><textarea className={field} name="explanation" defaultValue={exercise?.explanation || ''} rows={2}/></Label><button type="submit" className={secondary}>{exercise ? t("Сохранить упражнение") : t("Добавить упражнение")}</button></form>
}
