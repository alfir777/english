import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { mutate } from '@/shared/api'
import type { Session } from '@/entities/session'

export function useLogout(session: Session, refresh: () => void) {
  const navigate = useNavigate()
  const query = useQueryClient()

  return async () => {
    await mutate('/logout', session.csrf, {})
    query.setQueryData<Session>(['session'], { ...session, user: null })
    navigate('/')
    refresh()
  }
}
