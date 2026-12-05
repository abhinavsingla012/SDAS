const BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/+$/, '');

let accessToken = null;
let pendingRefresh = null;
const expiryListeners = new Set();

export class ApiError extends Error {
  constructor(message, status, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

export function withQuery(path, params = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') query.set(key, value);
  }
  const search = query.toString();
  return search ? `${path}?${search}` : path;
}

export const getAccessToken = () => accessToken;

export function setAccessToken(token) {
  accessToken = token;
}

export function onSessionExpired(listener) {
  expiryListeners.add(listener);
  return () => expiryListeners.delete(listener);
}

function send(path, { method = 'GET', body, contentType = 'application/json', auth = true }) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = contentType;
  if (auth && accessToken) headers.Authorization = `Bearer ${accessToken}`;

  return fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    credentials: 'include',
    body: body === undefined ? undefined : contentType === 'application/json' ? JSON.stringify(body) : body,
  });
}

async function parse(response) {
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(payload?.error || `Request failed with status ${response.status}`, response.status, payload);
  }
  return payload;
}

export function refreshSession() {
  pendingRefresh ??= send('/auth/refresh', { method: 'POST', auth: false })
    .then(parse)
    .then(({ data }) => {
      accessToken = data.accessToken;
      return data;
    })
    .finally(() => {
      pendingRefresh = null;
    });
  return pendingRefresh;
}

export async function renewSession() {
  try {
    return await refreshSession();
  } catch (error) {
    if (error.status === 401) {
      accessToken = null;
      expiryListeners.forEach((listener) => listener());
    }
    throw error;
  }
}

export async function request(path, options = {}) {
  let response = await send(path, options);
  if (response.status === 401 && options.auth !== false) {
    await renewSession();
    response = await send(path, options);
  }

  return options.raw && response.ok ? response : parse(response);
}
