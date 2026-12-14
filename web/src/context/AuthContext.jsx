import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, tokenStore } from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!tokenStore.get());

  useEffect(() => {
    if (!tokenStore.get()) return;
    api('/auth/me')
      .then((d) => setUser(d.user))
      .catch(() => tokenStore.set(null))
      .finally(() => setReady(true));
  }, []);

  const handleAuth = useCallback(({ user, token }) => {
    tokenStore.set(token);
    setUser(user);
    return user;
  }, []);

  const refresh = useCallback(() => {
    if (!tokenStore.get()) return Promise.resolve(null);
    return api('/auth/me').then((d) => {
      setUser(d.user);
      return d.user;
    });
  }, []);

  const value = useMemo(
    () => ({
      user,
      ready,
      refresh,
      login: (email, password) => api('/auth/login', { method: 'POST', body: { email, password } }).then(handleAuth),
      loginWithFirebase: (idToken) =>
        api('/auth/firebase', { method: 'POST', body: { idToken } }).then((d) => {
          if (d.token && d.user) {
            handleAuth(d);
            return { needsProfile: false, user: d.user };
          }
          return d;
        }),
      register: (data) => api('/auth/register', { method: 'POST', body: data }).then(handleAuth),
      updateProfile: (data) => api('/auth/me', { method: 'PATCH', body: data }).then((d) => setUser(d.user)),
      logout: () => {
        tokenStore.set(null);
        setUser(null);
      },
    }),
    [user, ready, handleAuth, refresh]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
