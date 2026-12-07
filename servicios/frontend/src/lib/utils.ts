import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import axios from 'axios';
import type { ApiErrorPayload } from '@/types/api';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Formateo puramente visual de montos ya calculados por el backend
export function formatearCop(valor: number | null | undefined): string {
  if (valor == null) return '—';
  return `$${Number(valor).toLocaleString('es-CO')} COP`;
}

export function formatearUsd(valor: number | null | undefined): string {
  if (valor == null) return 'No disponible';
  return `US$${Number(valor).toFixed(2)}`;
}

export function formatearFechaHora(iso: string | null | undefined): string {
  if (!iso) return '—';
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return iso;
  return fecha.toLocaleString('es-CO', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

// Convierte un ISO del backend al formato de <input type="datetime-local"> en la zona horaria LOCAL del navegador.
// (toISOString().slice(0, 16) mostraría la hora UTC y desplazaría la fecha 5 h en Colombia.)
export function isoAInputLocal(iso: string | null | undefined): string {
  if (!iso) return '';
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${fecha.getFullYear()}-${p(fecha.getMonth() + 1)}-${p(fecha.getDate())}T${p(fecha.getHours())}:${p(fecha.getMinutes())}`;
}

// Convierte el valor local de <input type="datetime-local"> a ISO 8601 (UTC) tal como lo espera el backend.
export function inputLocalAIso(valor: string): string {
  return new Date(valor).toISOString();
}

// Decodifica entidades escapadas por express-validator (.escape()) para mostrarlas en nodos de texto seguros de React
export function textoLegible(valor: string | null | undefined): string {
  if (!valor) return '';
  return valor
    .replace(/&#x2F;/gi, '/')
    .replace(/&#x27;|&#39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&gt;/gi, '>')
    .replace(/&lt;/gi, '<')
    .replace(/&amp;/gi, '&');
}

export interface ErrorInterpretado {
  status: number | null;
  mensaje: string;
  detalles: Array<{ campo: string; mensaje: string }>;
}

export function extraerErrorApi(error: unknown): ErrorInterpretado {
  if (axios.isAxiosError<ApiErrorPayload>(error)) {
    const status = error.response?.status ?? null;
    const data = error.response?.data;
    const mensaje =
      data?.error ||
      (status === 429
        ? 'Demasiadas solicitudes. Espera unos minutos antes de volver a intentar.'
        : error.message || 'No se pudo completar la solicitud con el API Gateway.');
    return {
      status,
      mensaje,
      detalles: Array.isArray(data?.detalles) ? data.detalles : [],
    };
  }

  if (error instanceof Error) {
    return { status: null, mensaje: error.message, detalles: [] };
  }

  return { status: null, mensaje: 'Ocurrió un error inesperado.', detalles: [] };
}
