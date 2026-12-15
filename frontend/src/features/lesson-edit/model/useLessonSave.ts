import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { mutate, type ApiMessage } from '@/shared/api'
import type { Session } from '@/entities/session'

export function useLessonSave(session: Session) {
  const query = useQueryClient()
  const [problem, setProblem] = useState('')
  const [message, setMessage] = useState('')

  async function save(path: string, payload: object, method = 'PATCH') {
    setProblem('')
    setMessage('')
    try {
      const result = await mutate<ApiMessage>(path, session.csrf, payload, method)
      await query.invalidateQueries({ queryKey: ['teacher'] })
      setMessage(result.message)
    } catch (cause) { setProblem((cause as Error).message) }
  }

  return { save, problem, message }
}
