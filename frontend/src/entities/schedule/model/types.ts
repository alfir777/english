export type ScheduleEvent = {
  id: number;
  kind: 'lesson' | 'blocked';
  status: 'active' | 'cancelled';
  title: string;
  starts_at: string;
  ends_at: string;
  duration_minutes: number;
  time_zone: string;
  profile_id?: number | null;
  student_name?: string | null;
  teacher_name?: string | null;
  teacher_id?: number;
  notes?: string;
  is_recurring?: boolean;
};

export type ScheduleList = { events: ScheduleEvent[] };
