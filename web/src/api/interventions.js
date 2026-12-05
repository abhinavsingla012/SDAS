import { queryOptions } from '@tanstack/react-query';
import { request, withQuery } from './client.js';

export const interventionKeys = {
  all: ['interventions'],
  list: (params) => ['interventions', 'list', params],
};

export const interventionListQuery = (params) =>
  queryOptions({
    queryKey: interventionKeys.list(params),
    queryFn: () => request(withQuery('/interventions', params)),
  });

export async function createIntervention(payload) {
  return (await request('/interventions', { method: 'POST', body: payload })).data;
}

export async function deleteIntervention(id) {
  await request(`/interventions/${id}`, { method: 'DELETE' });
}

export async function createInterventionsBulk(payload) {
  return (await request('/interventions/bulk', { method: 'POST', body: payload })).data;
}

export async function updateInterventionOutcome({ id, outcome }) {
  return (await request(`/interventions/${id}/outcome`, { method: 'PATCH', body: { outcome } })).data;
}
