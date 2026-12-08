import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, tokenStore } from '../lib/api';
import { can, canAny } from '../lib/permissions';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!tokenStore.get());

  const refreshMe = useCallback(async () => {
    const d = await api('/auth/me');
    if (d.user.role !== 'admin') {
      tokenStore.set(null);
      setUser(null);
      return null;
    }
    setUser(d.user);
    return d.user;
  }, []);

  useEffect(() => {
    if (!tokenStore.get()) return;
    refreshMe()
      .catch(() => tokenStore.set(null))
      .finally(() => setReady(true));
  }, [refreshMe]);

  const value = useMemo(
    () => ({
      user,
      ready,
      refreshMe,
      can: (permission) => can(user, permission),
      canAny: (permissions) => canAny(user, permissions),
      login: async (email, password) => {
        const d = await api('/auth/admin/login', { method: 'POST', body: { email, password } });
        tokenStore.set(d.token);
        setUser(d.user);
      },
      logout: () => {
        tokenStore.set(null);
        setUser(null);
      },
    }),
    [user, ready, refreshMe]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
