import { queryOptions } from '@tanstack/react-query';
import { request, withQuery } from './client.js';

export const followUpKeys = { all: ['follow-ups'] };

export const followUpQueueQuery = (today) =>
  queryOptions({
    queryKey: [...followUpKeys.all, today],
    queryFn: async () => (await request(withQuery('/follow-ups', { today }))).data,
  });

export async function updateFollowUp({ id, ...body }) {
  return (await request(`/interventions/${id}/follow-up`, { method: 'PATCH', body })).data;
}
