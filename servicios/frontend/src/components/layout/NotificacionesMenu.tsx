// src/components/layout/NotificacionesMenu.tsx — Campana de notificaciones del header.
// Muestra solo los eventos relevantes para la persona (mensajes, reservas, salidas, celdas liberadas)
// con un contador de no leídas que resalta; los eventos técnicos siguen en el monitor Socket.IO.
import { useEffect, useRef } from 'react';
import {
  Bell,
  CalendarCheck2,
  CalendarPlus,
  DoorOpen,
  MessageSquare,
  MessageSquareReply,
  ParkingSquare,
  Radio,
  X,
} from 'lucide-react';
import { useSocket } from '@/context/SocketContext';
import { cn } from '@/lib/utils';
import type { EventoTiempoRealItem } from '@/types/api';

// Título e icono legibles por tipo de evento; los mensajes de personas van resaltados en ámbar
interface Presentacion {
  titulo: string;
  icono: React.ElementType;
  mensaje?: boolean;
}

const PRESENTACION: Partial<Record<EventoTiempoRealItem['evento'], Presentacion>> = {
  'mensaje-cliente': { titulo: 'Mensaje de un conductor', icono: MessageSquare, mensaje: true },
  'mensaje-operador': { titulo: 'Respuesta de portería', icono: MessageSquareReply, mensaje: true },
  'reserva:nueva': { titulo: 'Nueva reserva', icono: CalendarPlus },
  'reserva:estado': { titulo: 'Cambio en una reserva', icono: CalendarCheck2 },
  'vehiculo:saliendo': { titulo: 'Vehículo saliendo', icono: DoorOpen },
  'celda:libre': { titulo: 'Celda liberada', icono: ParkingSquare },
};

export function presentacionNotificacion(evento: EventoTiempoRealItem['evento']): Presentacion {
  return PRESENTACION[evento] ?? { titulo: 'Actualización en tiempo real', icono: Radio };
}

interface Props {
  abierto: boolean;
  onAbrir: () => void;
  onCerrar: () => void;
}

export function NotificacionesMenu({ abierto, onAbrir, onCerrar }: Props) {
  const { notificaciones, noLeidas, marcarNotificacionesLeidas, limpiarNotificaciones } = useSocket();

  // Al abrir se muestran resaltadas las no leídas de ese momento; luego quedan marcadas como leídas
  const noLeidasAlAbrir = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!abierto) return;
    noLeidasAlAbrir.current = new Set(notificaciones.filter((n) => !n.leida).map((n) => n.uid));
    marcarNotificacionesLeidas();
  }, [abierto]); // solo al abrir: la foto de "nuevas" no debe recalcularse con cada notificación

  // Las que lleguen con el panel abierto se resaltan y también se dan por vistas
  useEffect(() => {
    if (abierto && noLeidas > 0) {
      notificaciones.filter((n) => !n.leida).forEach((n) => noLeidasAlAbrir.current.add(n.uid));
      marcarNotificacionesLeidas();
    }
  }, [abierto, noLeidas, notificaciones, marcarNotificacionesLeidas]);

  useEffect(() => {
    if (!abierto) return;
    const alPresionar = (e: KeyboardEvent) => e.key === 'Escape' && onCerrar();
    window.addEventListener('keydown', alPresionar);
    return () => window.removeEventListener('keydown', alPresionar);
  }, [abierto, onCerrar]);

  const hayNuevas = noLeidas > 0;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={abierto ? onCerrar : onAbrir}
        className={cn(
          'relative inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-sm font-medium transition-colors cursor-pointer',
          hayNuevas
            ? 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'
            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
        )}
        aria-label={hayNuevas ? `Notificaciones: ${noLeidas} sin leer` : 'Notificaciones'}
        aria-expanded={abierto}
        title="Notificaciones"
      >
        <Bell className={cn('h-4 w-4', hayNuevas && 'fill-blue-200')} />
        <span className="hidden md:inline">Notificaciones</span>
        {hayNuevas && (
          <span className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-60" />
            <span className="relative inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-bold leading-none text-white ring-2 ring-white">
              {noLeidas > 9 ? '9+' : noLeidas}
            </span>
          </span>
        )}
      </button>

      {abierto && (
        <>
          {/* Capa transparente para cerrar al hacer clic fuera */}
          <div className="fixed inset-0 z-40" onClick={onCerrar} />
          <div className="fixed left-4 right-4 top-17 z-50 flex max-h-[70vh] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl sm:absolute sm:left-auto sm:right-0 sm:top-12 sm:w-96">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-blue-600" />
                <h2 className="text-sm font-semibold text-slate-900">Notificaciones</h2>
              </div>
              <div className="flex items-center gap-1">
                {notificaciones.length > 0 && (
                  <button
                    type="button"
                    onClick={limpiarNotificaciones}
                    className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                  >
                    Limpiar
                  </button>
                )}
                <button
                  type="button"
                  onClick={onCerrar}
                  className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
                  aria-label="Cerrar notificaciones"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto">
              {notificaciones.length === 0 ? (
                <div className="px-6 py-10 text-center">
                  <Bell className="mx-auto h-8 w-8 text-slate-300" />
                  <p className="mt-2 text-sm font-medium text-slate-700">No tienes notificaciones</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Aquí aparecerán los mensajes y los cambios en reservas mientras la sesión esté abierta.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {notificaciones.map((n) => {
                    const { titulo, icono: Icono, mensaje } = presentacionNotificacion(n.evento);
                    const nueva = noLeidasAlAbrir.current.has(n.uid);
                    return (
                      <li
                        key={n.uid}
                        className={cn('flex gap-3 px-4 py-3', nueva && 'bg-blue-50/60')}
                      >
                        <span
                          className={cn(
                            'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
                            mensaje ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-700'
                          )}
                        >
                          <Icono className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-900">{titulo}</p>
                            <span className="shrink-0 text-[11px] text-slate-400">{n.timestamp}</span>
                          </div>
                          <p className="mt-0.5 wrap-break-word text-xs text-slate-600">{n.descripcion}</p>
                        </div>
                        {nueva && (
                          <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-blue-600" aria-label="Nueva" />
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
