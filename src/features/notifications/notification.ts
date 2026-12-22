export interface NotificationLike {
  id: string;
  message?: string;
  type?: string;
  read?: boolean;
  createdAt?: string;
  created_at?: string;
  [key: string]: unknown;
}
