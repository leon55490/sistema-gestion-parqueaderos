// src/types/api.ts — Tipos estrictos alineados 1:1 con los contratos reales del backend y API Gateway (:3600)

export type RolUsuario = 'cliente' | 'operador' | 'administrador';
export type TipoVehiculo = 'carro' | 'moto' | 'bicicleta';
export type EstadoEspacio = 'libre' | 'ocupado' | 'reservado' | 'mantenimiento';
export type EstadoReserva = 'activa' | 'en_curso' | 'completada' | 'cancelada';

export interface ErrorDetalle {
  campo: string;
  mensaje: string;
}

export interface ApiErrorPayload {
  error: string;
  detalles?: ErrorDetalle[];
}

export interface Paginacion {
  pagina: number;
  porPagina: number;
  total: number;
  totalPaginas: number;
}

export interface RespuestaPaginada<T> {
  datos: T[];
  paginacion: Paginacion;
}

export interface Usuario {
  id: number;
  created_at?: string;
  nombre: string;
  correo: string;
  rol: RolUsuario;
}

export interface AuthResponse {
  mensaje: string;
  usuario: Usuario;
  token: string;
}

export interface PerfilResponse {
  usuario: Usuario;
}

export interface Vehiculo {
  id: number;
  created_at: string;
  usuario_id: number | null;
  placa: string;
  marca: string | null;
  modelo: string | null;
  color: string | null;
  tipo: TipoVehiculo;
  usuarios?: Usuario | null;
}

export interface Espacio {
  id: number;
  created_at: string;
  numero: string;
  tipo: TipoVehiculo;
  estado: EstadoEspacio;
  ubicacion: string;
}

export interface Tarifa {
  id: number;
  created_at: string;
  tipo_vehiculo: TipoVehiculo;
  precio_hora: number;
  precio_dia: number;
  fecha_inicio: string;
  fecha_fin: string | null;
}

export interface MontoConvertido {
  cop: number;
  usd: number | null;
}

export interface TarifaUsdItem {
  id: number;
  tipo_vehiculo: TipoVehiculo;
  precioHora: MontoConvertido;
  precioDia: MontoConvertido;
}

export interface TarifasUsdCatalogoResponse {
  tasa: number | null;
  fuente: string;
  tarifas: TarifaUsdItem[];
}

export interface EspacioTarifaUsdResponse {
  id: number;
  numero: string;
  tipo: TipoVehiculo;
  ubicacion: string;
  cop: number;
  usd: number | null;
  precioHora: MontoConvertido;
  precioDia: MontoConvertido;
  tasa: number | null;
  fuente: string;
}

export interface ReservaEspacioDetalle {
  id: number;
  created_at?: string;
  reserva_id: number;
  espacio_id: number;
  tarifa_id: number | null;
  precio_aplicado: number;
  fecha_reserva: string;
  espacios?: Espacio;
  tarifas?: {
    id: number;
    tipo_vehiculo: TipoVehiculo;
    precio_hora: number;
    precio_dia: number;
  } | null;
}

export interface EntradaSalida {
  id: number;
  created_at: string;
  reserva_id: number;
  fecha_entrada: string;
  fecha_salida: string | null;
  costo_total: number | null;
  pago_ref: string | null;
  foto_placa_url: string | null;
}

export interface Reserva {
  id: number;
  created_at: string;
  usuario_id: number | null;
  vehiculo_id: number | null;
  fecha_inicio: string;
  fecha_fin: string | null;
  estado: EstadoReserva;
  foto_placa_url: string | null;
  pago_ref: string | null;
  total: number;
  // Solo en reservas activa: hora máxima de llegada (fecha_inicio + tolerancia); después el backend la cancela
  limite_ingreso?: string | null;
  tolerancia_ingreso_min?: number;
  usuarios?: Usuario;
  vehiculos?: Vehiculo | null;
  reserva_espacio?: ReservaEspacioDetalle[];
  entrada_salida?: EntradaSalida[];
}

export interface ReciboUsdResponse {
  reservaId: number;
  estado: EstadoReserva;
  placa: string | null;
  cop: number;
  usd: number | null;
  tasa: number | null;
  fuente: string;
}

export interface ReporteUsoEspacio {
  espacioId: number;
  numero: string;
  tipo: TipoVehiculo | null;
  reservas: number;
  valorReservado: number;
}

export interface ReporteRecaudoDia {
  fecha: string;
  origen: 'cache' | 'postgres';
  totalRecaudado: number;
  salidasCompletadas: number;
  reservasHoyPorEstado: Record<EstadoReserva, number>;
  ocupacionActual: Record<EstadoEspacio, number>;
  usoPorEspacio: ReporteUsoEspacio[];
}

export interface ReporteRangoDia {
  fecha: string;
  recaudado: number;
  salidasCompletadas: number;
  reservasCreadas: number;
  reservasPorEstado: Record<EstadoReserva, number>;
}

export interface ReporteRecaudoRango {
  desde: string;
  hasta: string;
  dias: number;
  totalRecaudado: number;
  salidasCompletadas: number;
  reservasCreadas: number;
  reservasPorEstado: Record<EstadoReserva, number>;
  porDia: ReporteRangoDia[];
  usoPorEspacio: ReporteUsoEspacio[];
}

export interface SaludDistribuidaResponse {
  gateway: string;
  servicios: {
    core: 'ok' | 'caido';
    notificaciones: 'ok' | 'caido';
    pagos: 'ok' | 'caido';
  };
}

// Eventos Socket.IO emitidos por src/tiemporeal.js y reserva.service.js / espacio.service.js
export interface SocketReservaEstadoPayload {
  id: number;
  usuarioId?: number;
  estado: EstadoReserva;
  total: number;
  pago_ref?: string | null;
  placa: string | null;
  foto_placa_url?: string | null;
  espacios: Espacio[];
  // Presente cuando el backend explica el cambio (p. ej. cancelación por no llegar a tiempo)
  motivo?: string;
}

export interface SocketVehiculoSaliendoPayload {
  reservaId: number;
  usuarioId?: number;
  placa: string | null;
  espacios: string[];
  costoTotal: number;
  pagoRef: string | null;
  fechaSalida: string | null;
  fechaEntrada?: string | null; // llegada marcada
  horas?: number | null; // horas cobradas (llegada → salida, redondeo hacia arriba)
}

export interface SocketReservaNuevaPayload {
  id: number;
  usuarioId: number | null;
  cliente: string | null;
  placa: string | null;
  espacios: Espacio[];
  total: number;
}

export interface SocketMensajeClientePayload {
  de: number;
  nombre?: string | null;
  mensaje: string;
  fecha?: string;
}

// mensaje-operador (sala usuario:<id>) — respuesta de cabina al cliente
export interface SocketMensajeOperadorPayload {
  de: number;
  nombre: string | null;
  rol: RolUsuario;
  mensaje: string;
  fecha: string;
}

// respuesta-operador (sala operadores) — copia para el resto del personal
export interface SocketRespuestaOperadorPayload extends SocketMensajeOperadorPayload {
  para: number;
}

export interface AckSocket {
  ok: boolean;
  error?: string;
}

export interface EventoTiempoRealItem {
  uid: string;
  timestamp: string;
  evento:
    | 'connect'
    | 'disconnect'
    | 'reserva:nueva'
    | 'reserva:estado'
    | 'vehiculo:saliendo'
    | 'celda:libre'
    | 'celda:estado'
    | 'mensaje-cliente'
    | 'mensaje-operador'
    | 'respuesta-operador'
    | 'ping-operador'
    | 'responder-cliente';
  descripcion: string;
  datos?: unknown;
}

// Notificación para la persona (subconjunto de eventos relevantes: mensajes, reservas, salidas, celdas liberadas)
export interface NotificacionItem extends EventoTiempoRealItem {
  leida: boolean;
}
