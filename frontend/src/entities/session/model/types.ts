export type User = {
  id: number;
  name: string;
  role: 'adult' | 'parent' | 'child' | 'teacher';
  is_superuser: boolean;
  level: string;
  username: string | null;
  must_change_password: boolean;
};
export type Session = { csrf: string; user: User | null; signup_open: boolean };
