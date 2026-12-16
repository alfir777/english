export type Exercise = { id: number; position: number; kind: 'choice' | 'text'; prompt: string; options: string[]; answer?: string | null; explanation?: string | null }
export type Lesson = { id: number; level: string; position: number; title: string; objective: string; theory: string; adult_examples: string; child_examples: string; homework: string; published: boolean; archived?: boolean; exercises: Exercise[]; latest?: Record<string, { response: string; correct: boolean }> }
export type Progress = Record<string, { passed: number; total: number }>
