import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import axios from 'axios';
import type { ApiErrorPayload, EstadoReserva } from '@/types/api';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Nombre que ven los usuarios para cada estado de la reserva (en la BD siguen siendo activa, en_curso,
// completada y cancelada). Flujo: Reservado → Ocupado → Finalizado; desde Reservado también Cancelado.
export const ETIQUETA_ESTADO_RESERVA: Record<EstadoReserva, string> = {
  activa: 'Reservado',
  en_curso: 'Ocupado',
  completada: 'Finalizado',
  cancelada: 'Cancelado',
};

export function etiquetaEstadoReserva(estado: string | null | undefined): string {
  return ETIQUETA_ESTADO_RESERVA[estado as EstadoReserva] ?? estado ?? '';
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

// Valor mínimo para <input type="datetime-local">: el minuto actual (no se puede reservar en el pasado)
export function ahoraInputLocal(): string {
  return isoAInputLocal(new Date().toISOString());
}

// Anticipación máxima para reservar (igual que MAX_ANTICIPACION_HORAS del backend, que es quien la valida)
export const MAX_ANTICIPACION_HORAS = 24;

// Valor máximo para la hora de ingreso: ahora + 24 horas
export function maximoIngresoInputLocal(): string {
  return isoAInputLocal(new Date(Date.now() + MAX_ANTICIPACION_HORAS * 60 * 60 * 1000).toISOString());
}

// true si el valor datetime-local de ingreso está a más de 24 horas desde ahora
export function ingresoDemasiadoLejano(valor: string): boolean {
  if (!valor) return false;
  return new Date(valor).getTime() > Date.now() + MAX_ANTICIPACION_HORAS * 60 * 60 * 1000;
}

// Solo para mostrar: horas entre dos valores datetime-local, redondeadas hacia arriba (mínimo 1).
// El backend hace el cálculo real al guardar; devuelve null si la ventana no es válida.
export function horasEntreInputs(inicio: string, fin: string): number | null {
  if (!inicio || !fin) return null;
  const ms = new Date(fin).getTime() - new Date(inicio).getTime();
  if (Number.isNaN(ms) || ms <= 0) return null;
  return Math.max(1, Math.ceil(ms / (60 * 60 * 1000)));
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
