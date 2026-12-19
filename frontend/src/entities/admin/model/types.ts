import type { Lesson } from '@/entities/lesson'

export type AdminUser = {
  id: number
  email: string | null
  username: string | null
  name: string
  role: 'adult' | 'parent' | 'child' | 'teacher'
  is_superuser: boolean
  is_blocked: boolean
  level: string
  parent_id: number | null
  created_at: string
  can_impersonate?: boolean
}

export type AdminAuditEvent = {
  id: number
  actor_id: number
  action: string
  target_type: string
  target_id: number
  details: Record<string, unknown>
  created_at: string
}

export type AdminLesson = Lesson & { archived: boolean }
