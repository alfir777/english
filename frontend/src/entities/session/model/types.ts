export type User = { id: number; name: string; role: 'adult' | 'parent' | 'child' | 'teacher'; level: string; username: string | null }
export type Session = { csrf: string; user: User | null; signup_open: boolean }
