import { queryOptions } from '@tanstack/react-query';
import { request } from './client.js';

export const counselorsQuery = () =>
  queryOptions({
    queryKey: ['users', 'counselors'],
    queryFn: async () => (await request('/users/staff')).data,
    staleTime: 5 * 60_000,
  });

export async function assignCounselor({ studentId, counselorId }) {
  return (await request('/users/assign', { method: 'PATCH', body: { studentId, counselorId } })).data.student;
}
