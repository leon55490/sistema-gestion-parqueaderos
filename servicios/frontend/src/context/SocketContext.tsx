// src/context/SocketContext.tsx — Conexión Socket.IO autenticada con JWT hacia el API Gateway (:3600)
// Escucha ÚNICAMENTE los eventos reales implementados en src/tiemporeal.js e invalida TanStack Query.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';
import { GATEWAY_URL } from '@/lib/api';
import { etiquetaEstadoReserva, formatearCop, textoLegible } from '@/lib/utils';
import { useAuth } from '@/context/AuthContext';
import type {
  AckSocket,
  Espacio,
  EventoTiempoRealItem,
  NotificacionItem,
  SocketMensajeClientePayload,
  SocketMensajeOperadorPayload,
  SocketRespuestaOperadorPayload,
  SocketReservaEstadoPayload,
  SocketReservaNuevaPayload,
  SocketVehiculoSaliendoPayload,
} from '@/types/api';

interface SocketContextValue {
  conectado: boolean;
  socketId: string | null;
  errorConexion: string | null;
  eventos: EventoTiempoRealItem[];
  avisoReciente: EventoTiempoRealItem | null;
  descartarAviso: () => void;
  limpiarEventos: () => void;
  // Notificaciones para la persona (los eventos que también muestran aviso flotante)
  notificaciones: NotificacionItem[];
  noLeidas: number;
  marcarNotificacionesLeidas: () => void;
  limpiarNotificaciones: () => void;
  // Cliente -> cabina (evento ping-operador). Resuelve con el ack del servidor.
  enviarPingOperador: (mensaje: string) => Promise<AckSocket>;
  // Personal -> cliente (evento responder-cliente). El backend rechaza si el emisor no es personal.
  responderCliente: (para: number, mensaje: string) => Promise<AckSocket>;
}

const SocketContext = createContext<SocketContextValue | undefined>(undefined);

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const { token, usuario } = useAuth();
  // Solo id y rol definen las salas del servidor: refrescar el perfil (nuevo objeto) no debe reconectar el socket
  const usuarioId = usuario?.id ?? null;
  const rol = usuario?.rol ?? null;
  const queryClient = useQueryClient();
  const socketRef = useRef<Socket | null>(null);

  const [conectado, setConectado] = useState(false);
  const [socketId, setSocketId] = useState<string | null>(null);
  const [errorConexion, setErrorConexion] = useState<string | null>(null);
  const [eventos, setEventos] = useState<EventoTiempoRealItem[]>([]);
  const [avisoReciente, setAvisoReciente] = useState<EventoTiempoRealItem | null>(null);
  const [notificaciones, setNotificaciones] = useState<NotificacionItem[]>([]);

  const registrarEvento = useCallback(
    (
      evento: EventoTiempoRealItem['evento'],
      descripcion: string,
      datos?: unknown,
      mostrarToast = false
    ) => {
      const item: EventoTiempoRealItem = {
        uid: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        timestamp: new Date().toLocaleTimeString('es-CO'),
        evento,
        descripcion,
        datos,
      };
      setEventos((prev) => [item, ...prev].slice(0, 60));
      if (mostrarToast) {
        setAvisoReciente(item);
        setNotificaciones((prev) => [{ ...item, leida: false }, ...prev].slice(0, 50));
      }
    },
    []
  );

  useEffect(() => {
    if (!token || usuarioId == null) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setConectado(false);
      setSocketId(null);
      setErrorConexion(null);
      setEventos([]);
      setNotificaciones([]);
      return;
    }

    // Handshake de src/tiemporeal.js: recibe el JWT en auth.token SIN el prefijo "Bearer"
    const socket = io(GATEWAY_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConectado(true);
      setSocketId(socket.id ?? null);
      setErrorConexion(null);
      registrarEvento(
        'connect',
        rol === 'administrador' || rol === 'operador'
          ? `Conectado a salas usuario:${usuarioId} y operadores`
          : `Conectado a sala privada usuario:${usuarioId}`
      );
      // Sincroniza fuente de verdad REST al conectar o reconectar
      void queryClient.invalidateQueries({ queryKey: ['espacios'] });
      void queryClient.invalidateQueries({ queryKey: ['reservas'] });
      void queryClient.invalidateQueries({ queryKey: ['reportes'] });
    });

    socket.on('connect_error', (err) => {
      setConectado(false);
      setSocketId(null);
      setErrorConexion(err.message);
    });

    socket.on('disconnect', (reason) => {
      setConectado(false);
      setSocketId(null);
      registrarEvento('disconnect', `Conexión cerrada (${reason})`);
    });

    // 1. reserva:estado (recibido en usuario:<id> y operadores)
    socket.on('reserva:estado', (d: SocketReservaEstadoPayload) => {
      registrarEvento(
        'reserva:estado',
        d.motivo
          ? `Reserva #${d.id} ${etiquetaEstadoReserva(d.estado)}: ${d.motivo}`
          : `Reserva #${d.id} → ${etiquetaEstadoReserva(d.estado)} (${formatearCop(d.total)})`,
        d,
        true
      );
      void queryClient.invalidateQueries({ queryKey: ['reservas'] });
      void queryClient.invalidateQueries({ queryKey: ['espacios'] });
      void queryClient.invalidateQueries({ queryKey: ['reportes'] });
    });

    // 2. vehiculo:saliendo (recibido en usuario:<id> y operadores)
    socket.on('vehiculo:saliendo', (d: SocketVehiculoSaliendoPayload) => {
      registrarEvento(
        'vehiculo:saliendo',
        `Reserva #${d.reservaId} finalizada (${textoLegible(d.placa) || 'Sin placa'})${d.horas ? ` · Tiempo: ${d.horas} h` : ''} · Total a pagar: ${formatearCop(d.costoTotal)}`,
        d,
        true
      );
      void queryClient.invalidateQueries({ queryKey: ['reservas'] });
      void queryClient.invalidateQueries({ queryKey: ['espacios'] });
      void queryClient.invalidateQueries({ queryKey: ['reportes'] });
    });

    // 3. reserva:nueva (exclusivo sala operadores)
    socket.on('reserva:nueva', (d: SocketReservaNuevaPayload) => {
      const celdas = (d.espacios || []).map((e) => textoLegible(e.numero)).join(', ');
      registrarEvento(
        'reserva:nueva',
        `Nueva reserva #${d.id} de ${textoLegible(d.cliente) || `Usuario #${d.usuarioId}`} · Celda(s): ${celdas}`,
        d,
        true
      );
      void queryClient.invalidateQueries({ queryKey: ['reservas'] });
      void queryClient.invalidateQueries({ queryKey: ['espacios'] });
      void queryClient.invalidateQueries({ queryKey: ['reportes'] });
    });

    // 4. celda:estado (exclusivo sala operadores)
    socket.on('celda:estado', (d: Espacio) => {
      registrarEvento(
        'celda:estado',
        `Celda ${textoLegible(d.numero)} (${d.tipo}) → ${d.estado}`,
        d
      );
      void queryClient.invalidateQueries({ queryKey: ['espacios'] });
      void queryClient.invalidateQueries({ queryKey: ['reportes'] });
    });

    // 5. celda:libre (exclusivo sala operadores)
    socket.on('celda:libre', (d: Espacio) => {
      registrarEvento(
        'celda:libre',
        `Celda liberada: ${textoLegible(d.numero)} disponible en ${textoLegible(d.ubicacion)}`,
        d,
        true
      );
      void queryClient.invalidateQueries({ queryKey: ['espacios'] });
      void queryClient.invalidateQueries({ queryKey: ['reportes'] });
    });

    // 6. mensaje-cliente (exclusivo sala operadores, disparado por ping-operador de un cliente)
    socket.on('mensaje-cliente', (d: SocketMensajeClientePayload) => {
      registrarEvento(
        'mensaje-cliente',
        `Aviso de ${textoLegible(d.nombre) || 'conductor'} (Usuario #${d.de}): "${textoLegible(d.mensaje)}"`,
        d,
        true
      );
    });

    // 7. mensaje-operador (sala privada usuario:<id>): respuesta de cabina al cliente
    socket.on('mensaje-operador', (d: SocketMensajeOperadorPayload) => {
      registrarEvento(
        'mensaje-operador',
        `Portería (${textoLegible(d.nombre) || d.rol}) responde: "${textoLegible(d.mensaje)}"`,
        d,
        true
      );
    });

    // 8. respuesta-operador (sala operadores): copia de las respuestas enviadas por el personal
    socket.on('respuesta-operador', (d: SocketRespuestaOperadorPayload) => {
      registrarEvento(
        'respuesta-operador',
        `${textoLegible(d.nombre) || 'Personal'} respondió a Usuario #${d.para}: "${textoLegible(d.mensaje)}"`,
        d
      );
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token, usuarioId, rol, queryClient, registrarEvento]);

  useEffect(() => {
    if (!avisoReciente) return;
    const t = setTimeout(() => setAvisoReciente(null), 5000);
    return () => clearTimeout(t);
  }, [avisoReciente]);

  // Emite un evento con acknowledgement; si el servidor no confirma en 5 s, se informa como fallo
  const emitirConAck = useCallback(
    async (evento: string, datos: unknown): Promise<AckSocket> => {
      const socket = socketRef.current;
      if (!socket || !socket.connected) return { ok: false, error: 'Socket desconectado' };
      try {
        return (await socket.timeout(5000).emitWithAck(evento, datos)) as AckSocket;
      } catch {
        return { ok: false, error: 'El servidor no confirmó el envío' };
      }
    },
    []
  );

  const enviarPingOperador = useCallback(
    async (mensaje: string): Promise<AckSocket> => {
      const ack = await emitirConAck('ping-operador', mensaje.trim());
      if (ack.ok) registrarEvento('ping-operador', `Aviso enviado a cabina: "${mensaje.trim()}"`, {
        mensaje: mensaje.trim(),
        fecha: new Date().toISOString(),
      });
      return ack;
    },
    [emitirConAck, registrarEvento]
  );

  const responderCliente = useCallback(
    (para: number, mensaje: string): Promise<AckSocket> =>
      emitirConAck('responder-cliente', { para, mensaje: mensaje.trim() }),
    [emitirConAck]
  );

  const limpiarEventos = useCallback(() => setEventos([]), []);
  const descartarAviso = useCallback(() => setAvisoReciente(null), []);
  const marcarNotificacionesLeidas = useCallback(
    () =>
      setNotificaciones((prev) =>
        prev.some((n) => !n.leida) ? prev.map((n) => (n.leida ? n : { ...n, leida: true })) : prev
      ),
    []
  );
  const limpiarNotificaciones = useCallback(() => setNotificaciones([]), []);
  const noLeidas = useMemo(() => notificaciones.filter((n) => !n.leida).length, [notificaciones]);

  const value = useMemo<SocketContextValue>(
    () => ({
      conectado,
      socketId,
      errorConexion,
      eventos,
      avisoReciente,
      descartarAviso,
      limpiarEventos,
      notificaciones,
      noLeidas,
      marcarNotificacionesLeidas,
      limpiarNotificaciones,
      enviarPingOperador,
      responderCliente,
    }),
    [
      conectado,
      socketId,
      errorConexion,
      eventos,
      avisoReciente,
      descartarAviso,
      limpiarEventos,
      notificaciones,
      noLeidas,
      marcarNotificacionesLeidas,
      limpiarNotificaciones,
      enviarPingOperador,
      responderCliente,
    ]
  );

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export function useSocket(): SocketContextValue {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error('useSocket debe usarse dentro de SocketProvider');
  return ctx;
}
