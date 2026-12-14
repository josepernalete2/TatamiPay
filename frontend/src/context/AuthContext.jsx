import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api, { getStoredToken, setStoredToken } from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [cargandoAuth, setCargandoAuth] = useState(true);

  const verificarSesion = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUsuario(null);
      setCargandoAuth(false);
      return;
    }

    try {
      const res = await api.obtenerSesionActual();
      setUsuario(res.usuario);
    } catch {
      setStoredToken(null);
      setUsuario(null);
    } finally {
      setCargandoAuth(false);
    }
  }, []);

  useEffect(() => {
    verificarSesion();
  }, [verificarSesion]);

  const iniciarSesion = useCallback(async (email, password) => {
    const res = await api.login(email, password);
    setStoredToken(res.token);
    setUsuario(res.usuario);
    return res.usuario;
  }, []);

  const registrarDojo = useCallback(async (payload) => {
    const res = await api.registrarDojo(payload);
    setStoredToken(res.token);
    setUsuario(res.usuario);
    return res;
  }, []);

  const cerrarSesion = useCallback(() => {
    setStoredToken(null);
    setUsuario(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        usuario,
        autenticado: Boolean(usuario),
        cargandoAuth,
        iniciarSesion,
        registrarDojo,
        cerrarSesion,
        refrescarSesion: verificarSesion,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe utilizarse dentro de un AuthProvider');
  }
  return ctx;
}
