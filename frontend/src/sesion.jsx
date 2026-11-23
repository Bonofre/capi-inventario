import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, guardarToken, hayToken } from './api';

const SesionContext = createContext(null);

export function SesionProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [listo, setListo] = useState(!hayToken());

  useEffect(() => {
    if (!hayToken()) return;
    api('/auth/yo')
      .then(setUsuario)
      .catch(() => guardarToken(null))
      .finally(() => setListo(true));
  }, []);

  useEffect(() => {
    const alExpirar = () => setUsuario(null);
    window.addEventListener('capi:sesion-expirada', alExpirar);
    return () => window.removeEventListener('capi:sesion-expirada', alExpirar);
  }, []);

  const entrar = useCallback(async (email, password) => {
    const respuesta = await api('/auth/token', { metodo: 'POST', formulario: { username: email, password } });
    guardarToken(respuesta.access_token);
    setUsuario(respuesta.usuario);
  }, []);

  const salir = useCallback(() => {
    guardarToken(null);
    setUsuario(null);
  }, []);

  return <SesionContext.Provider value={{ usuario, listo, entrar, salir }}>{children}</SesionContext.Provider>;
}

export const useSesion = () => useContext(SesionContext);
