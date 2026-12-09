// src/pages/admin/AdminDashboardPage.tsx — Dashboard ejecutivo alimentado 100% por datos reales del backend
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowRight,
  CalendarCheck2,
  Car,
  Database,
  DollarSign,
  Server,
  Users,
} from 'lucide-react';
import {
  consultarSaludGateway,
  listarTodasReservasApi,
  listarTodosVehiculosApi,
  listarUsuariosApi,
  obtenerReporteRecaudoDiaApi,
} from '@/services/endpoints';
import {
  ApiErrorBanner,
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Skeleton,
} from '@/components/ui/primitives';
import { etiquetaEstadoReserva, formatearCop, formatearFechaHora, textoLegible } from '@/lib/utils';

const COLORES_OCUPACION: Record<string, string> = {
  libre: '#10b981',
  reservado: '#f59e0b',
  ocupado: '#2563eb',
  mantenimiento: '#ef4444',
};

const COLORES_RESERVAS: Record<string, string> = {
  activa: '#3b82f6',
  en_curso: '#f59e0b',
  completada: '#10b981',
  cancelada: '#ef4444',
};

export function AdminDashboardPage() {
  const reporteQuery = useQuery({
    queryKey: ['reportes', 'recaudo-dia'],
    queryFn: obtenerReporteRecaudoDiaApi,
  });

  const saludQuery = useQuery({
    queryKey: ['salud'],
    queryFn: consultarSaludGateway,
    refetchInterval: 30000,
  });

  const usuariosQuery = useQuery({
    queryKey: ['usuarios'],
    queryFn: listarUsuariosApi,
  });

  const vehiculosCountQuery = useQuery({
    queryKey: ['vehiculos', 'count'],
    queryFn: () => listarTodosVehiculosApi({ pagina: 1, porPagina: 1 }),
  });

  const reservasRecientesQuery = useQuery({
    queryKey: ['reservas', 'recientes'],
    queryFn: () => listarTodasReservasApi({ pagina: 1, porPagina: 5 }),
  });

  const rep = reporteQuery.data;

  const datosOcupacion = rep
    ? Object.entries(rep.ocupacionActual).map(([estado, cantidad]) => ({
        estado,
        cantidad,
        color: COLORES_OCUPACION[estado] ?? '#2563eb',
      }))
    : [];

  const datosReservasHoy = rep
    ? Object.entries(rep.reservasHoyPorEstado).map(([estado, cantidad]) => ({
        estado: etiquetaEstadoReserva(estado),
        clave: estado,
        cantidad,
        color: COLORES_RESERVAS[estado] ?? '#2563eb',
      }))
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Dashboard Administrativo</h1>
          <p className="text-sm text-slate-500">
            Métricas operativas en vivo servidas por el API Gateway y consolidadas en PostgreSQL / Redis.
          </p>
        </div>
        {rep && (
          <div className="flex items-center gap-2">
            <Badge variant={rep.origen === 'cache' ? 'default' : 'secondary'}>
              <Database className="h-3.5 w-3.5" />
              Fuente reporte: {rep.origen.toUpperCase()}
            </Badge>
            <span className="text-xs text-slate-500">Corte: {rep.fecha}</span>
          </div>
        )}
      </div>

      <ApiErrorBanner error={reporteQuery.error} />

      {/* Salud distribuida de los microservicios (GET /salud) */}
      <Card>
        <CardContent className="pt-4 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
              <Server className="h-4 w-4 text-blue-600" />
              <span>Estado de Microservicios (<code className="font-mono text-xs">GET /salud</code>)</span>
            </div>
            {saludQuery.isLoading ? (
              <Skeleton className="h-6 w-72" />
            ) : saludQuery.data ? (
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="success">gateway: {saludQuery.data.gateway}</Badge>
                {Object.entries(saludQuery.data.servicios).map(([nombre, est]) => (
                  <Badge key={nombre} variant={est === 'ok' ? 'success' : 'destructive'}>
                    {nombre}: {est}
                  </Badge>
                ))}
              </div>
            ) : (
              <Badge variant="warning">Sin respuesta de /salud</Badge>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Tarjetas KPI reales */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Recaudo del Día
              </p>
              <div className="rounded-lg bg-blue-50 p-2 text-blue-600">
                <DollarSign className="h-4 w-4" />
              </div>
            </div>
            {reporteQuery.isLoading ? (
              <Skeleton className="mt-2 h-8 w-32" />
            ) : (
              <>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {formatearCop(rep?.totalRecaudado ?? 0)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {rep?.salidasCompletadas ?? 0} salida(s) cobrada(s) hoy
                </p>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Celdas Libres Ahora
              </p>
              <div className="rounded-lg bg-emerald-50 p-2 text-emerald-600">
                <Activity className="h-4 w-4" />
              </div>
            </div>
            {reporteQuery.isLoading ? (
              <Skeleton className="mt-2 h-8 w-24" />
            ) : (
              <>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {rep?.ocupacionActual.libre ?? 0}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Ocupadas: {rep?.ocupacionActual.ocupado ?? 0} · Reservadas:{' '}
                  {rep?.ocupacionActual.reservado ?? 0}
                </p>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Reservas Históricas
              </p>
              <div className="rounded-lg bg-amber-50 p-2 text-amber-600">
                <CalendarCheck2 className="h-4 w-4" />
              </div>
            </div>
            {reservasRecientesQuery.isLoading ? (
              <Skeleton className="mt-2 h-8 w-20" />
            ) : (
              <>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {reservasRecientesQuery.data?.paginacion.total ?? 0}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Reservado hoy: {rep?.reservasHoyPorEstado.activa ?? 0} · Ocupado:{' '}
                  {rep?.reservasHoyPorEstado.en_curso ?? 0}
                </p>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Usuarios y Vehículos
              </p>
              <div className="rounded-lg bg-violet-50 p-2 text-violet-600">
                <Users className="h-4 w-4" />
              </div>
            </div>
            {usuariosQuery.isLoading || vehiculosCountQuery.isLoading ? (
              <Skeleton className="mt-2 h-8 w-24" />
            ) : (
              <>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {usuariosQuery.data?.length ?? 0} usuarios
                </p>
                <p className="mt-1 text-xs text-slate-500 flex items-center gap-1">
                  <Car className="h-3.5 w-3.5" />
                  {vehiculosCountQuery.data?.paginacion.total ?? 0} vehículos registrados
                </p>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Gráficas Recharts alimentadas por /api/reportes/recaudo-dia */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Ocupación Actual de Espacios</CardTitle>
            <CardDescription>Distribución en vivo por estado de celda</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {reporteQuery.isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={datosOcupacion}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="estado" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="cantidad" name="Celdas" radius={[6, 6, 0, 0]}>
                    {datosOcupacion.map((entry) => (
                      <Cell key={entry.estado} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Reservas Creadas Hoy por Estado</CardTitle>
            <CardDescription>Conteo diario consolidado por el backend</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {reporteQuery.isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={datosReservasHoy}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="estado" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="cantidad" name="Reservas hoy" radius={[6, 6, 0, 0]}>
                    {datosReservasHoy.map((entry) => (
                      <Cell key={entry.clave} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Últimas reservas registradas */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Últimas Reservas Registradas</CardTitle>
            <CardDescription>Actividad reciente en el parqueadero</CardDescription>
          </div>
          <Link
            to="/admin/operaciones"
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
          >
            Ir a Portería <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </CardHeader>
        <CardContent>
          {reservasRecientesQuery.isLoading ? (
            <Skeleton className="h-36 w-full" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                    <th className="py-2.5 pr-4">Reserva</th>
                    <th className="py-2.5 pr-4">Cliente</th>
                    <th className="py-2.5 pr-4">Placa</th>
                    <th className="py-2.5 pr-4">Estado</th>
                    <th className="py-2.5 pr-4">Total</th>
                    <th className="py-2.5">Fecha</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(reservasRecientesQuery.data?.datos ?? []).map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 pr-4 font-semibold">#{r.id}</td>
                      <td className="py-2.5 pr-4 text-slate-700">
                        {textoLegible(r.usuarios?.nombre) || `Usuario #${r.usuario_id}`}
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-xs">
                        {textoLegible(r.vehiculos?.placa) || '—'}
                      </td>
                      <td className="py-2.5 pr-4">
                        <Badge variant="secondary">{etiquetaEstadoReserva(r.estado)}</Badge>
                      </td>
                      <td className="py-2.5 pr-4 font-medium">{formatearCop(r.total)}</td>
                      <td className="py-2.5 text-xs text-slate-500">
                        {formatearFechaHora(r.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
