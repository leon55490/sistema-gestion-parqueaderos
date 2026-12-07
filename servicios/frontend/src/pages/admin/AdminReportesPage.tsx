// src/pages/admin/AdminReportesPage.tsx — Reporte diario consolidado con indicador de caché Redis (GET /api/reportes/recaudo-dia)
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BarChart3, Database, RefreshCw } from 'lucide-react';
import { obtenerReporteRecaudoDiaApi } from '@/services/endpoints';
import {
  Alert,
  ApiErrorBanner,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Skeleton,
} from '@/components/ui/primitives';
import { formatearCop, textoLegible } from '@/lib/utils';
import { useAuth } from '@/context/AuthContext';
import { ReporteHistorico } from '@/components/reportes/ReporteHistorico';

export function AdminReportesPage() {
  const { usuario } = useAuth();
  const esAdmin = usuario?.rol === 'administrador';
  const reporteQuery = useQuery({
    queryKey: ['reportes', 'recaudo-dia'],
    queryFn: obtenerReporteRecaudoDiaApi,
  });

  const rep = reporteQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Reporte Operativo del Día</h1>
          <p className="text-sm text-slate-500">
            Consolidado diario servido por <code className="font-mono">GET /api/reportes/recaudo-dia</code> con caché Redis (TTL 60 s).
          </p>
        </div>
        <div className="flex items-center gap-2">
          {rep && (
            <Badge variant={rep.origen === 'cache' ? 'default' : 'warning'}>
              <Database className="h-3.5 w-3.5" />
              Origen: {rep.origen.toUpperCase()}
            </Badge>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => void reporteQuery.refetch()}
            cargando={reporteQuery.isFetching}
          >
            <RefreshCw className="h-4 w-4" />
            Consultar de nuevo
          </Button>
        </div>
      </div>

      <Alert variant="info" titulo="Fuentes del reporte">
        El corte del día (<code className="font-mono">recaudo-dia</code>) se sirve desde Redis y el Core lo invalida al
        cambiar reservas, salidas o espacios.
        {esAdmin
          ? ' Más abajo, el histórico por rango (recaudo) consulta PostgreSQL directamente.'
          : ' El histórico por rango de fechas está reservado al rol administrador.'}
      </Alert>

      <ApiErrorBanner error={reporteQuery.error} />

      {reporteQuery.isLoading ? (
        <Skeleton className="h-72 w-full" />
      ) : rep ? (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs font-semibold uppercase text-slate-500">Fecha del Corte</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{rep.fecha}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs font-semibold uppercase text-slate-500">Total Recaudado Hoy</p>
                <p className="mt-1 text-2xl font-bold text-blue-700">
                  {formatearCop(rep.totalRecaudado)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs font-semibold uppercase text-slate-500">Salidas Completadas</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{rep.salidasCompletadas}</p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Uso y Valor Reservado por Espacio Físico Hoy</CardTitle>
              <CardDescription>
                Datos agrupados en PostgreSQL sobre <code className="font-mono">reserva_espacio</code> (excluyendo canceladas)
              </CardDescription>
            </CardHeader>
            <CardContent>
              {rep.usoPorEspacio.length === 0 ? (
                <EmptyState
                  icono={BarChart3}
                  titulo="Sin reservas activas o completadas hoy"
                  descripcion="Cuando se registren reservas durante el día, aquí aparecerá el desglose y la gráfica por espacio."
                />
              ) : (
                <div className="space-y-6">
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={rep.usoPorEspacio.map((u) => ({
                          espacio: textoLegible(u.numero),
                          valorReservado: u.valorReservado,
                          reservas: u.reservas,
                        }))}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="espacio" tick={{ fontSize: 12 }} />
                        <YAxis tick={{ fontSize: 12 }} />
                        <Tooltip />
                        <Bar
                          dataKey="valorReservado"
                          name="Valor reservado (COP)"
                          fill="#2563eb"
                          radius={[6, 6, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                          <th className="py-2.5 pr-4">Espacio</th>
                          <th className="py-2.5 pr-4">Tipo</th>
                          <th className="py-2.5 pr-4">Cantidad de Reservas</th>
                          <th className="py-2.5">Valor Reservado</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {rep.usoPorEspacio.map((item) => (
                          <tr key={item.espacioId}>
                            <td className="py-2.5 pr-4 font-semibold">
                              {textoLegible(item.numero)}
                            </td>
                            <td className="py-2.5 pr-4 capitalize text-slate-600">
                              {item.tipo ?? '—'}
                            </td>
                            <td className="py-2.5 pr-4">{item.reservas}</td>
                            <td className="py-2.5 font-semibold text-slate-900">
                              {formatearCop(item.valorReservado)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}

      {esAdmin && <ReporteHistorico />}
    </div>
  );
}
