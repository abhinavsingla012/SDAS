import { request, setAccessToken } from './client.js';

export async function login(credentials) {
  const { data } = await request('/auth/login', { method: 'POST', body: credentials, auth: false });
  setAccessToken(data.accessToken);
  return data;
}

export async function logout() {
  try {
    await request('/auth/logout', { method: 'POST', auth: false });
  } finally {
    setAccessToken(null);
  }
}
