// src/lib/api.ts — Cliente HTTP Axios centralizado apuntando EXCLUSIVAMENTE a la URL pública del API Gateway
import axios from 'axios';

export const GATEWAY_URL = (import.meta.env.VITE_API_URL || 'http://localhost:3600').replace(/\/+$/, '');
export const TOKEN_STORAGE_KEY = 'parqueaderos_jwt_token';

export function obtenerTokenGuardado(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function guardarToken(token: string): void {
  localStorage.setItem(TOKEN_STORAGE_KEY, token);
}

export function limpiarToken(): void {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
}

export function construirUrlArchivoGateway(rutaRelativa: string | null | undefined): string | null {
  if (!rutaRelativa) return null;
  if (rutaRelativa.startsWith('http://') || rutaRelativa.startsWith('https://')) {
    return rutaRelativa;
  }
  const limpia = rutaRelativa.startsWith('/') ? rutaRelativa : `/${rutaRelativa}`;
  return `${GATEWAY_URL}${limpia}`;
}

export const api = axios.create({
  baseURL: GATEWAY_URL,
  timeout: 15000,
  headers: {
    Accept: 'application/json',
  },
});

// Adjunta automáticamente Authorization: Bearer <token> en cada petición hacia el Gateway
api.interceptors.request.use((config) => {
  const token = obtenerTokenGuardado();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Notifica globalmente si un token expira (401 en rutas autenticadas distintas a /api/auth/login)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (
      axios.isAxiosError(error) &&
      error.response?.status === 401 &&
      !error.config?.url?.includes('/api/auth/login')
    ) {
      window.dispatchEvent(new CustomEvent('parqueaderos:sesion-expirada'));
    }
    return Promise.reject(error);
  }
);
