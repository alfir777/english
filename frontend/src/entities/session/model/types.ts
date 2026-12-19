export type User = {
  id: number;
  name: string;
  role: 'adult' | 'parent' | 'child' | 'teacher';
  is_superuser: boolean;
  level: string;
  username: string | null;
  must_change_password: boolean;
};
export type AccessMode = {
  type: 'admin_impersonation' | 'teacher_preview';
  actor_id: number;
  actor_name: string;
  target_name: string;
  profile_id: number | null;
  expires_at: string;
};

export type Session = {
  csrf: string;
  user: User | null;
  signup_open: boolean;
  access_mode?: AccessMode | null;
};
