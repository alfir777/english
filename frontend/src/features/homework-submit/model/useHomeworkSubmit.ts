import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { mutate, type ApiMessage } from '@/shared/api'
import type { Session } from '@/entities/session'

export function useHomeworkSubmit(session: Session) {
  const query = useQueryClient()
  const [message, setMessage] = useState('')
  const [problem, setProblem] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>, assignmentId: number) {
    event.preventDefault()
    setProblem('')
    const text = String(new FormData(event.currentTarget).get('text') || '')
    try {
      const result = await mutate<ApiMessage>(`/assignments/${assignmentId}/homework`, session.csrf, { text })
      await query.invalidateQueries({ queryKey: ['dashboard'] })
      setMessage(result.message)
    } catch (cause) {
      setProblem((cause as Error).message)
    }
  }

  return { submit, message, problem }
}
