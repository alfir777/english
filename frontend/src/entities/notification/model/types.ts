export type NotificationItem = {
  id: number;
  event_type: string;
  data: Record<string, string>;
  title: string;
  body: string;
  href: string;
  related_type?: string | null;
  related_id?: number | null;
  created_at: string;
  read_at: string | null;
};

export type NotificationPage = {
  items: NotificationItem[];
  total: number;
  offset: number;
  limit: number;
  has_more: boolean;
  unread_count: number;
};
