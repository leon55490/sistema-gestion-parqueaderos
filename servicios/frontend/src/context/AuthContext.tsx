// src/context/AuthContext.tsx — Gestión de sesión JWT validada siempre contra el backend (/api/auth/perfil)
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { guardarToken, limpiarToken, obtenerTokenGuardado } from '@/lib/api';
import { cerrarSesionApi, iniciarSesionApi, obtenerPerfilApi, registrarCuentaApi } from '@/services/endpoints';
import type { Usuario } from '@/types/api';

interface AuthContextValue {
  usuario: Usuario | null;
  token: string | null;
  inicializando: boolean;
  iniciarSesion: (correo: string, password: string) => Promise<Usuario>;
  registrarCuenta: (nombre: string, correo: string, password: string) => Promise<Usuario>;
  cerrarSesion: () => Promise<void>;
  refrescarPerfil: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [token, setToken] = useState<string | null>(() => obtenerTokenGuardado());
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [inicializando, setInicializando] = useState<boolean>(true);

  const limpiarEstadoSesion = useCallback(() => {
    limpiarToken();
    setToken(null);
    setUsuario(null);
    queryClient.clear();
  }, [queryClient]);

  const refrescarPerfil = useCallback(async () => {
    const tokenActual = obtenerTokenGuardado();
    if (!tokenActual) {
      setUsuario(null);
      setToken(null);
      setInicializando(false);
      return;
    }

    try {
      const perfil = await obtenerPerfilApi();
      setToken(tokenActual);
      setUsuario(perfil);
    } catch {
      limpiarEstadoSesion();
    } finally {
      setInicializando(false);
    }
  }, [limpiarEstadoSesion]);

  useEffect(() => {
    void refrescarPerfil();
  }, [refrescarPerfil]);

  useEffect(() => {
    const alExpirar = () => limpiarEstadoSesion();
    window.addEventListener('parqueaderos:sesion-expirada', alExpirar);
    return () => window.removeEventListener('parqueaderos:sesion-expirada', alExpirar);
  }, [limpiarEstadoSesion]);

  const iniciarSesion = useCallback(async (correo: string, password: string): Promise<Usuario> => {
    const res = await iniciarSesionApi({ correo, password });
    guardarToken(res.token);
    setToken(res.token);
    setUsuario(res.usuario);
    return res.usuario;
  }, []);

  const registrarCuenta = useCallback(
    async (nombre: string, correo: string, password: string): Promise<Usuario> => {
      const res = await registrarCuentaApi({ nombre, correo, password });
      guardarToken(res.token);
      setToken(res.token);
      setUsuario(res.usuario);
      return res.usuario;
    },
    []
  );

  const cerrarSesion = useCallback(async () => {
    try {
      if (obtenerTokenGuardado()) {
        await cerrarSesionApi();
      }
    } catch {
      // Aunque el token ya haya expirado en el servidor, se descarta localmente
    } finally {
      limpiarEstadoSesion();
    }
  }, [limpiarEstadoSesion]);

  const value = useMemo<AuthContextValue>(
    () => ({
      usuario,
      token,
      inicializando,
      iniciarSesion,
      registrarCuenta,
      cerrarSesion,
      refrescarPerfil,
    }),
    [usuario, token, inicializando, iniciarSesion, registrarCuenta, cerrarSesion, refrescarPerfil]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}
