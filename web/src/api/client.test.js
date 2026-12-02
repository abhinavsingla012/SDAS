import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { onSessionExpired, request, setAccessToken, withQuery } from './client.js';

const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const isRefresh = (url) => url.endsWith('/auth/refresh');

let fetchMock;

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  setAccessToken('old');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test('sends the access token and includes cookies', async () => {
  fetchMock.mockResolvedValueOnce(json(200, { data: [] }));

  await request('/students');

  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe('/api/v1/students');
  expect(init.headers.Authorization).toBe('Bearer old');
  expect(init.credentials).toBe('include');
});

test('refreshes on 401 and retries with the new token', async () => {
  fetchMock
    .mockResolvedValueOnce(json(401, { error: 'Invalid token' }))
    .mockResolvedValueOnce(json(200, { data: { accessToken: 'new', user: {} } }))
    .mockResolvedValueOnce(json(200, { data: 'ok' }));

  await expect(request('/students')).resolves.toEqual({ data: 'ok' });

  const [refreshUrl, refreshInit] = fetchMock.mock.calls[1];
  expect(isRefresh(refreshUrl)).toBe(true);
  expect(refreshInit.headers.Authorization).toBeUndefined();
  expect(fetchMock.mock.calls[2][1].headers.Authorization).toBe('Bearer new');
});

test('parallel 401s share a single refresh', async () => {
  fetchMock.mockImplementation(async (url, init) => {
    if (isRefresh(url)) return json(200, { data: { accessToken: 'new', user: {} } });
    return init.headers.Authorization === 'Bearer new' ? json(200, { data: url }) : json(401, {});
  });

  await Promise.all(['/a', '/b', '/c', '/d'].map((path) => request(path)));

  expect(fetchMock.mock.calls.filter(([url]) => isRefresh(url))).toHaveLength(1);
});

test('a rejected refresh ends the session', async () => {
  const expired = vi.fn();
  const unsubscribe = onSessionExpired(expired);
  fetchMock
    .mockResolvedValueOnce(json(401, { error: 'Invalid token' }))
    .mockResolvedValueOnce(json(401, { error: 'Session expired. Please log in again.' }));

  await expect(request('/students')).rejects.toMatchObject({ status: 401 });
  expect(expired).toHaveBeenCalledOnce();
  unsubscribe();
});

test('unauthenticated requests surface the server error without refreshing', async () => {
  fetchMock.mockResolvedValueOnce(json(401, { error: 'Incorrect email or password' }));

  await expect(request('/auth/login', { method: 'POST', body: {}, auth: false })).rejects.toThrow(
    'Incorrect email or password'
  );
  expect(fetchMock).toHaveBeenCalledOnce();
});

test('withQuery drops empty values and encodes the rest', () => {
  expect(withQuery('/students', { search: 'a&b', riskLevel: '', area: undefined, page: 2 })).toBe(
    '/students?search=a%26b&page=2'
  );
  expect(withQuery('/students', {})).toBe('/students');
});
