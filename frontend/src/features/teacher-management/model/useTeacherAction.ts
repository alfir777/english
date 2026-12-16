import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { mutate, type ApiMessage } from '@/shared/api'
import type { Session } from '@/entities/session'
import { useUi } from '@/shared/i18n'

export function useTeacherAction(session: Session) {
  const t = useUi()
  const query = useQueryClient()
  const [problem, setProblem] = useState('')
  const [message, setMessage] = useState('')

  async function run(path: string, data: object, method = 'POST') {
    setProblem('')
    setMessage('')
    try {
      const result = await mutate<ApiMessage>(path, session.csrf, data, method)
      await query.invalidateQueries({ queryKey: ['teacher'] })
      setMessage(result.message || t('Сохранено'))
    } catch (cause) { setProblem((cause as Error).message) }
  }

  return { run, problem, message }
}
