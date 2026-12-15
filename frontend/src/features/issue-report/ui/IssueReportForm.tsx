import { useUi } from '@/shared/i18n'
import { useState, type FormEvent } from 'react'
import { mutate, type ApiMessage } from '@/shared/api'
import { Message, field, secondary } from '@/shared/ui'

export function IssueReportForm({ csrf }: { csrf: string }) {
  const t = useUi()
  const [error, setError] = useState('')
  const [sent, setSent] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    setError('')
    try {
      const result = await mutate<ApiMessage>('/reports', csrf, { message: String(new FormData(form).get('message') || '') })
      form.reset()
      setSent(result.message)
    } catch (cause) {
      setError((cause as Error).message)
    }
  }

  return <details className="mt-5 max-w-xl">
    <summary className="cursor-pointer font-semibold text-emerald-800 dark:text-emerald-300">{t("Сообщить о проблеме")}</summary>
    <form onSubmit={submit} className="mt-3 grid gap-2">
      <textarea className={field} name="message" rows={3} minLength={10} maxLength={2000} required placeholder={t("Что произошло?")}/>
      <button type="submit" className={secondary}>{t("Отправить сообщение")}</button>
      <Message error={error} success={sent}/>
    </form>
  </details>
}
