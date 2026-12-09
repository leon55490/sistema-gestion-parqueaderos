// src/services/endpoints.ts — Adaptadores HTTP puros hacia los endpoints reales del API Gateway (:3600)
// Regla estricta: CERO lógica de negocio, cálculos de costos o validaciones inventadas.

import { api } from '@/lib/api';
import type {
  AuthResponse,
  Espacio,
  EspacioTarifaUsdResponse,
  EstadoEspacio,
  EstadoReserva,
  PerfilResponse,
  ReciboUsdResponse,
  ReporteRecaudoDia,
  ReporteRecaudoRango,
  Reserva,
  RespuestaPaginada,
  RolUsuario,
  SaludDistribuidaResponse,
  Tarifa,
  TarifasUsdCatalogoResponse,
  TipoVehiculo,
  Usuario,
  Vehiculo,
} from '@/types/api';

// ==================== SALUD DISTRIBUIDA ====================
export async function consultarSaludGateway(): Promise<SaludDistribuidaResponse> {
  const { data } = await api.get<SaludDistribuidaResponse>('/salud', {
    validateStatus: (s) => s === 200 || s === 503,
  });
  return data;
}

// ==================== AUTENTICACIÓN ====================
export async function iniciarSesionApi(payload: {
  correo: string;
  password: string;
}): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>('/api/auth/login', payload);
  return data;
}

export async function registrarCuentaApi(payload: {
  nombre: string;
  correo: string;
  password: string;
}): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>('/api/auth/registro', payload);
  return data;
}

export async function obtenerPerfilApi(): Promise<Usuario> {
  const { data } = await api.get<PerfilResponse>('/api/auth/perfil');
  return data.usuario;
}

export async function cerrarSesionApi(): Promise<{ mensaje: string }> {
  const { data } = await api.post<{ mensaje: string }>('/api/auth/logout');
  return data;
}

// ==================== USUARIOS ====================
export async function listarUsuariosApi(): Promise<Usuario[]> {
  const { data } = await api.get<Usuario[]>('/api/usuarios');
  return data;
}

export async function obtenerUsuarioApi(id: number): Promise<Usuario> {
  const { data } = await api.get<Usuario>(`/api/usuarios/${id}`);
  return data;
}

export async function crearUsuarioApi(payload: {
  nombre: string;
  correo: string;
  password: string;
  rol?: RolUsuario;
}): Promise<Usuario> {
  const { data } = await api.post<Usuario>('/api/usuarios', payload);
  return data;
}

export async function actualizarUsuarioApi(
  id: number,
  payload: {
    nombre?: string;
    correo?: string;
    password?: string;
    rol?: RolUsuario;
  }
): Promise<Usuario> {
  const { data } = await api.put<Usuario>(`/api/usuarios/${id}`, payload);
  return data;
}

export async function eliminarUsuarioApi(id: number): Promise<void> {
  await api.delete(`/api/usuarios/${id}`);
}

// ==================== VEHÍCULOS ====================
export async function listarTodosVehiculosApi(params?: {
  usuarioId?: number;
  tipo?: TipoVehiculo;
  placa?: string;
  pagina?: number;
  porPagina?: number;
}): Promise<RespuestaPaginada<Vehiculo>> {
  const { data } = await api.get<RespuestaPaginada<Vehiculo>>('/api/vehiculos', { params });
  return data;
}

export async function listarMisVehiculosApi(params?: {
  tipo?: TipoVehiculo;
  placa?: string;
  pagina?: number;
  porPagina?: number;
}): Promise<RespuestaPaginada<Vehiculo>> {
  const { data } = await api.get<RespuestaPaginada<Vehiculo>>('/api/vehiculos/mios', { params });
  return data;
}

export async function obtenerVehiculoApi(id: number): Promise<Vehiculo> {
  const { data } = await api.get<Vehiculo>(`/api/vehiculos/${id}`);
  return data;
}

export async function crearVehiculoApi(payload: {
  placa: string;
  tipo: TipoVehiculo;
  marca?: string | null;
  modelo?: string | null;
  color?: string | null;
  usuarioId?: number;
}): Promise<Vehiculo> {
  const { data } = await api.post<Vehiculo>('/api/vehiculos', payload);
  return data;
}

export async function actualizarVehiculoApi(
  id: number,
  payload: {
    placa?: string;
    tipo?: TipoVehiculo;
    marca?: string | null;
    modelo?: string | null;
    color?: string | null;
    usuarioId?: number;
  }
): Promise<Vehiculo> {
  const { data } = await api.put<Vehiculo>(`/api/vehiculos/${id}`, payload);
  return data;
}

export async function eliminarVehiculoApi(id: number): Promise<void> {
  await api.delete(`/api/vehiculos/${id}`);
}

// ==================== ESPACIOS ====================
export async function listarEspaciosApi(params?: {
  estado?: EstadoEspacio;
  tipo?: TipoVehiculo;
}): Promise<Espacio[]> {
  const { data } = await api.get<Espacio[]>('/api/espacios', { params });
  return data;
}

export async function obtenerEspacioApi(id: number): Promise<Espacio> {
  const { data } = await api.get<Espacio>(`/api/espacios/${id}`);
  return data;
}

export async function listarTarifasUsdApi(): Promise<TarifasUsdCatalogoResponse> {
  const { data } = await api.get<TarifasUsdCatalogoResponse>('/api/espacios/tarifas-usd');
  return data;
}

export async function obtenerTarifaEspacioUsdApi(id: number): Promise<EspacioTarifaUsdResponse> {
  const { data } = await api.get<EspacioTarifaUsdResponse>(`/api/espacios/${id}/tarifa-usd`);
  return data;
}

export async function crearEspacioApi(payload: {
  numero: string;
  tipo: TipoVehiculo;
  ubicacion: string;
  estado?: EstadoEspacio;
}): Promise<Espacio> {
  const { data } = await api.post<Espacio>('/api/espacios', payload);
  return data;
}

export async function actualizarEspacioApi(
  id: number,
  payload: {
    numero?: string;
    tipo?: TipoVehiculo;
    ubicacion?: string;
    estado?: EstadoEspacio;
  }
): Promise<Espacio> {
  const { data } = await api.put<Espacio>(`/api/espacios/${id}`, payload);
  return data;
}

export async function eliminarEspacioApi(id: number): Promise<void> {
  await api.delete(`/api/espacios/${id}`);
}

// ==================== TARIFAS ====================
export async function listarTarifasApi(params?: { tipo?: TipoVehiculo }): Promise<Tarifa[]> {
  const { data } = await api.get<Tarifa[]>('/api/tarifas', { params });
  return data;
}

export async function obtenerTarifaApi(id: number): Promise<Tarifa> {
  const { data } = await api.get<Tarifa>(`/api/tarifas/${id}`);
  return data;
}

export async function crearTarifaApi(payload: {
  tipo_vehiculo: TipoVehiculo;
  precio_hora: number;
  precio_dia: number;
  fecha_inicio?: string;
  fecha_fin?: string | null;
}): Promise<Tarifa> {
  const { data } = await api.post<Tarifa>('/api/tarifas', payload);
  return data;
}

export async function actualizarTarifaApi(
  id: number,
  payload: {
    tipo_vehiculo?: TipoVehiculo;
    precio_hora?: number;
    precio_dia?: number;
    fecha_inicio?: string;
    fecha_fin?: string | null;
  }
): Promise<Tarifa> {
  const { data } = await api.put<Tarifa>(`/api/tarifas/${id}`, payload);
  return data;
}

export async function eliminarTarifaApi(id: number): Promise<void> {
  await api.delete(`/api/tarifas/${id}`);
}

// ==================== RESERVAS ====================
export async function listarTodasReservasApi(params?: {
  estado?: EstadoReserva;
  desde?: string;
  pagina?: number;
  porPagina?: number;
}): Promise<RespuestaPaginada<Reserva>> {
  const { data } = await api.get<RespuestaPaginada<Reserva>>('/api/reservas', { params });
  return data;
}

export async function listarMisReservasApi(params?: {
  estado?: EstadoReserva;
  desde?: string;
  pagina?: number;
  porPagina?: number;
}): Promise<RespuestaPaginada<Reserva>> {
  const { data } = await api.get<RespuestaPaginada<Reserva>>('/api/reservas/mias', { params });
  return data;
}

export async function obtenerReservaApi(id: number): Promise<Reserva> {
  const { data } = await api.get<Reserva>(`/api/reservas/${id}`);
  return data;
}

export async function obtenerReciboUsdReservaApi(id: number): Promise<ReciboUsdResponse> {
  const { data } = await api.get<ReciboUsdResponse>(`/api/reservas/${id}/recibo-usd`);
  return data;
}

export async function crearReservaApi(payload: {
  vehiculoId: number;
  fechaInicio: string; // hora de ingreso (obligatoria)
  fechaFin?: string; // hora de salida (opcional): si se envía, el precio se calcula con esa ventana; si no, 1 h y al salir el tiempo real
  items: Array<{ espacioId: number }>;
}): Promise<Reserva> {
  const { data } = await api.post<Reserva>('/api/reservas', payload);
  return data;
}

export async function actualizarReservaApi(
  id: number,
  payload: {
    vehiculoId?: number;
    fechaInicio?: string;
    fechaFin?: string | null; // null quita la hora de salida
    // Opcional: reemplaza los espacios (el backend libera los anteriores y reserva los nuevos en una transacción)
    items?: Array<{ espacioId: number }>;
  }
): Promise<Reserva> {
  const { data } = await api.put<Reserva>(`/api/reservas/${id}`, payload);
  return data;
}

export async function cancelarReservaApi(id: number): Promise<Reserva> {
  const { data } = await api.patch<Reserva>(`/api/reservas/${id}/cancelar`);
  return data;
}

export async function cambiarEstadoReservaApi(
  id: number,
  estado: 'en_curso' | 'completada' | 'cancelada'
): Promise<Reserva> {
  const { data } = await api.patch<Reserva>(`/api/reservas/${id}/estado`, { estado });
  return data;
}

export async function subirFotoPlacaIngresoApi(id: number, archivo: File): Promise<Reserva> {
  const formData = new FormData();
  formData.append('imagen', archivo);
  // Axios detecta FormData y deja que el navegador fije multipart/form-data con su boundary
  const { data } = await api.post<Reserva>(`/api/reservas/${id}/foto-placa`, formData);
  return data;
}

// Salida (operador o administrador): cobra el tiempo real entre el ingreso y la salida
export async function registrarSalidaReservaApi(id: number): Promise<Reserva> {
  const { data } = await api.post<Reserva>(`/api/reservas/${id}/salida`);
  return data;
}

export async function eliminarReservaApi(id: number): Promise<void> {
  await api.delete(`/api/reservas/${id}`);
}

// ==================== REPORTES ====================
export async function obtenerReporteRecaudoDiaApi(): Promise<ReporteRecaudoDia> {
  const { data } = await api.get<ReporteRecaudoDia>('/api/reportes/recaudo-dia');
  return data;
}

export async function obtenerReporteRangoApi(params: {
  desde?: string;
  hasta?: string;
}): Promise<ReporteRecaudoRango> {
  const { data } = await api.get<ReporteRecaudoRango>('/api/reportes/recaudo', { params });
  return data;
}
