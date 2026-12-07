// src/components/reportes/ReporteHistorico.tsx — Reporte por rango (GET /api/reportes/recaudo?desde&hasta, solo administrador)
// Todas las cifras (totales, agrupación por día/estado/espacio) llegan calculadas por el backend; aquí solo se muestran.
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CalendarRange, History } from 'lucide-react';
import { obtenerReporteRangoApi } from '@/services/endpoints';
import {
  ApiErrorBanner,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Label,
  Skeleton,
} from '@/components/ui/primitives';
import { formatearCop, textoLegible } from '@/lib/utils';
import type { EstadoReserva } from '@/types/api';

const ESTADOS: Array<{ clave: EstadoReserva; etiqueta: string; badge: 'default' | 'warning' | 'success' | 'destructive' }> = [
  { clave: 'activa', etiqueta: 'Activas', badge: 'default' },
  { clave: 'en_curso', etiqueta: 'En curso', badge: 'warning' },
  { clave: 'completada', etiqueta: 'Completadas', badge: 'success' },
  { clave: 'cancelada', etiqueta: 'Canceladas', badge: 'destructive' },
];

// Fecha local AAAA-MM-DD para los <input type="date"> (valor inicial de los filtros, no un cálculo de negocio)
function fechaLocal(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function ultimosDias(n: number) {
  const hasta = new Date();
  const desde = new Date();
  desde.setDate(desde.getDate() - (n - 1));
  return { desde: fechaLocal(desde), hasta: fechaLocal(hasta) };
}

const fmtEje = (v: number) => (v >= 1000 ? `$${Math.round(v / 1000)}k` : `$${v}`);

export function ReporteHistorico() {
  const inicial = ultimosDias(7);
  const [borrador, setBorrador] = useState(inicial);
  const [rango, setRango] = useState(inicial);

  const reporteQuery = useQuery({
    queryKey: ['reportes', 'rango', rango],
    queryFn: () => obtenerReporteRangoApi(rango),
  });
  const rep = reporteQuery.data;

  const aplicarAtajo = (n: number) => {
    const r = ultimosDias(n);
    setBorrador(r);
    setRango(r);
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <History className="h-4 w-4 text-blue-600" />
              Histórico de Recaudo y Reservas
            </CardTitle>
            <CardDescription>
              <code className="font-mono">GET /api/reportes/recaudo?desde&amp;hasta</code> — días cortados en hora
              de Colombia, máximo 366 días.
            </CardDescription>
          </div>
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              setRango(borrador);
            }}
          >
            <div>
              <Label htmlFor="rep-desde">Desde</Label>
              <Input
                id="rep-desde"
                type="date"
                value={borrador.desde}
                max={borrador.hasta}
                onChange={(e) => setBorrador((b) => ({ ...b, desde: e.target.value }))}
                className="w-40"
              />
            </div>
            <div>
              <Label htmlFor="rep-hasta">Hasta</Label>
              <Input
                id="rep-hasta"
                type="date"
                value={borrador.hasta}
                onChange={(e) => setBorrador((b) => ({ ...b, hasta: e.target.value }))}
                className="w-40"
              />
            </div>
            <Button type="submit" size="sm" cargando={reporteQuery.isFetching}>
              <CalendarRange className="h-4 w-4" />
              Consultar
            </Button>
            {[7, 30, 90].map((n) => (
              <Button key={n} type="button" size="sm" variant="outline" onClick={() => aplicarAtajo(n)}>
                {n} días
              </Button>
            ))}
          </form>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        <ApiErrorBanner error={reporteQuery.error} />

        {reporteQuery.isLoading ? (
          <Skeleton className="h-72 w-full" />
        ) : rep ? (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-lg border border-slate-200 p-4">
                <p className="text-xs font-semibold uppercase text-slate-500">Recaudado en el rango</p>
                <p className="mt-1 text-2xl font-bold text-blue-700">{formatearCop(rep.totalRecaudado)}</p>
                <p className="text-xs text-slate-500">
                  {rep.desde} → {rep.hasta} ({rep.dias} días)
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-4">
                <p className="text-xs font-semibold uppercase text-slate-500">Salidas cobradas</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{rep.salidasCompletadas}</p>
              </div>
              <div className="rounded-lg border border-slate-200 p-4">
                <p className="text-xs font-semibold uppercase text-slate-500">Reservas creadas</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{rep.reservasCreadas}</p>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {ESTADOS.map((e) => (
                    <Badge key={e.clave} variant={e.badge}>
                      {e.etiqueta}: {rep.reservasPorEstado[e.clave]}
                    </Badge>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <p className="mb-2 text-sm font-semibold text-slate-800">Recaudo por día (COP)</p>
              {rep.totalRecaudado === 0 ? (
                <EmptyState
                  icono={History}
                  titulo="Sin cobros en este rango"
                  descripcion="No hay salidas con cobro registradas entre las fechas seleccionadas."
                />
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={rep.porDia} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis
                        dataKey="fecha"
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        tickFormatter={(f: string) => f.slice(5)}
                        axisLine={{ stroke: '#cbd5e1' }}
                        tickLine={false}
                        minTickGap={12}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        tickFormatter={fmtEje}
                        axisLine={false}
                        tickLine={false}
                        width={52}
                      />
                      <Tooltip
                        cursor={{ fill: '#eff6ff' }}
                        formatter={(v: number) => [formatearCop(v), 'Recaudado']}
                        labelFormatter={(f: string) => `Día ${f}`}
                      />
                      <Bar dataKey="recaudado" fill="#2563eb" radius={[4, 4, 0, 0]} maxBarSize={36} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div>
                <p className="mb-2 text-sm font-semibold text-slate-800">Detalle por día</p>
                <div className="max-h-72 overflow-auto rounded-lg border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-slate-50">
                      <tr className="text-[11px] font-semibold uppercase text-slate-500">
                        <th className="px-3 py-2">Fecha</th>
                        <th className="px-3 py-2">Recaudado</th>
                        <th className="px-3 py-2">Salidas</th>
                        <th className="px-3 py-2">Reservas</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {[...rep.porDia].reverse().map((d) => (
                        <tr key={d.fecha}>
                          <td className="px-3 py-1.5 font-mono">{d.fecha}</td>
                          <td className="px-3 py-1.5 font-semibold">{formatearCop(d.recaudado)}</td>
                          <td className="px-3 py-1.5">{d.salidasCompletadas}</td>
                          <td className="px-3 py-1.5">{d.reservasCreadas}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <div>
                <p className="mb-2 text-sm font-semibold text-slate-800">Uso por espacio (sin canceladas)</p>
                {rep.usoPorEspacio.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                    Sin reservas en el rango.
                  </p>
                ) : (
                  <div className="max-h-72 overflow-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 bg-slate-50">
                        <tr className="text-[11px] font-semibold uppercase text-slate-500">
                          <th className="px-3 py-2">Espacio</th>
                          <th className="px-3 py-2">Tipo</th>
                          <th className="px-3 py-2">Reservas</th>
                          <th className="px-3 py-2">Valor reservado</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {rep.usoPorEspacio.map((u) => (
                          <tr key={u.espacioId}>
                            <td className="px-3 py-1.5 font-semibold">{textoLegible(u.numero)}</td>
                            <td className="px-3 py-1.5 capitalize">{u.tipo ?? '—'}</td>
                            <td className="px-3 py-1.5">{u.reservas}</td>
                            <td className="px-3 py-1.5 font-semibold">{formatearCop(u.valorReservado)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
