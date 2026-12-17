export type Assignment = {
  id: number;
  learner_id?: number;
  lesson_id?: number;
  lesson_title: string;
  learner_name?: string;
  homework?: string;
  submission: string | null;
  feedback: string;
};
