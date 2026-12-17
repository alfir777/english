import type { Learner } from '@/entities/learner';

export type StudentStatus =
  'local' | 'invited' | 'pending_activation' | 'connected' | 'disconnected';
export type StudentProfile = {
  id: number;
  name: string;
  level: string;
  notes: string;
  account_id: number | null;
  account_username: string | null;
  status: StudentStatus;
  archived: boolean;
  created_at: string;
};
export type StudentInvitation = {
  id: number;
  token: string;
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
  expires_at: string;
  created_at: string;
};
export type StudentNote = { id: number; text: string; created_at: string };
export type StudentDetail = StudentProfile & {
  learner: Learner | null;
  timeline: StudentNote[];
  invitations: StudentInvitation[];
};
export type StudentList = { students: StudentProfile[] };
export type Connection = {
  profile_id: number;
  teacher_name: string;
  account_id: number;
  student_name: string;
};
