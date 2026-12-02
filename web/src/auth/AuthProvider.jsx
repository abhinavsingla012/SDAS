import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AuthContext } from './AuthContext.js';
import { login as loginRequest, logout as logoutRequest } from '../api/auth.js';
import { onSessionExpired, refreshSession } from '../api/client.js';

const ANONYMOUS = { status: 'anonymous', user: null };

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState({ status: 'loading', user: null });

  const endSession = useCallback(() => {
    queryClient.clear();
    setSession(ANONYMOUS);
  }, [queryClient]);

  useEffect(() => {
    let active = true;
    const unsubscribe = onSessionExpired(endSession);

    refreshSession().then(
      ({ user }) => active && setSession({ status: 'authenticated', user }),
      () => active && setSession(ANONYMOUS)
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [endSession]);

  const login = useCallback(async (credentials) => {
    const { user } = await loginRequest(credentials);
    setSession({ status: 'authenticated', user });
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutRequest();
    } finally {
      endSession();
    }
  }, [endSession]);

  const value = useMemo(() => ({ ...session, login, logout }), [session, login, logout]);

  return <AuthContext value={value}>{children}</AuthContext>;
}
