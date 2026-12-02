import { queryOptions } from '@tanstack/react-query';
import { request } from './client.js';

export const notificationKeys = { all: ['notifications'] };

export const notificationsQuery = () =>
  queryOptions({
    queryKey: notificationKeys.all,
    queryFn: () => request('/notifications'),
  });

export async function markNotificationRead(id) {
  await request(`/notifications/${id}/read`, { method: 'PATCH' });
}

export async function markAllNotificationsRead() {
  await request('/notifications/read-all', { method: 'PATCH' });
}
