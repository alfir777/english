import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { Session } from '@/entities/session'
import { mutate } from '@/shared/api'
import { useUi } from '@/shared/i18n'

export function useAdminAction(session: Session) {
  const t = useUi()
  const query = useQueryClient()
  const [problem, setProblem] = useState('')
  const [message, setMessage] = useState('')

  async function run<T>(
    path: string,
    data: object,
    method = 'POST',
    invalidate = true,
  ): Promise<T | null> {
    setProblem('')
    setMessage('')
    try {
      const result = await mutate<T>(path, session.csrf, data, method)
      if (invalidate) {
        await query.invalidateQueries({ queryKey: ['admin'] })
        await query.invalidateQueries({ queryKey: ['teacher'] })
      }
      await query.invalidateQueries({ queryKey: ['session'] })
      setMessage(t('Сохранено'))
      return result
    } catch (cause) {
      setProblem((cause as Error).message)
      return null
    }
  }

  return { run, problem, message }
}
