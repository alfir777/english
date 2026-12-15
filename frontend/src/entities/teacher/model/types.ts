import type { Learner } from '@/entities/learner'
import type { Lesson } from '@/entities/lesson'
import type { Assignment } from '@/entities/assignment'

export type TeacherData = { learners: Learner[]; lessons: Lesson[]; assignments: Assignment[]; signup_open: boolean; completed_lessons: number; registrations: number; reports: { id: number; user_name: string; message: string }[] }
