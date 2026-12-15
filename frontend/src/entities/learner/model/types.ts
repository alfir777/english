import type { User } from '@/entities/session'
import type { Progress, Lesson } from '@/entities/lesson'
import type { Assignment } from '@/entities/assignment'

export type Learner = User & { progress: Progress }
export type DashboardData = { lessons: Lesson[]; progress: Progress; assignments: Assignment[] }
