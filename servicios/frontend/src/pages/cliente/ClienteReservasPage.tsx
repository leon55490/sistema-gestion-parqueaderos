// src/pages/cliente/ClienteReservasPage.tsx — Consulta de reservas propias, comprobante USD, foto de placa, edición y cancelación
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarCheck2, DollarSign, Edit3, Eye, ExternalLink, XCircle } from 'lucide-react';
import {
  actualizarReservaApi,
  cancelarReservaApi,
  listarMisReservasApi,
  listarMisVehiculosApi,
  obtenerReciboUsdReservaApi,
  obtenerReservaApi,
} from '@/services/endpoints';
import { construirUrlArchivoGateway } from '@/lib/api';
import {
  Alert,
  ApiErrorBanner,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Label,
  Modal,
  Select,
  Skeleton,
} from '@/components/ui/primitives';
import {
  formatearCop,
  formatearFechaHora,
  formatearUsd,
  inputLocalAIso,
  isoAInputLocal,
  maximoIngresoInputLocal,
  etiquetaEstadoReserva,
  textoLegible,
} from '@/lib/utils';
import {
  EditorEspaciosReserva,
  itemsActualesDe,
  type ItemEspacio,
} from '@/components/reservas/EditorEspaciosReserva';
import type { EstadoReserva, Reserva } from '@/types/api';

const BADGE_RESERVA: Record<EstadoReserva, 'default' | 'warning' | 'success' | 'destructive'> = {
  activa: 'default',
  en_curso: 'warning',
  completada: 'success',
  cancelada: 'destructive',
};

const MS_HORA = 60 * 60 * 1000;

// Hora de ingreso registrada por el operador/administrador (registro de portería abierto) de una reserva en curso
function llegadaDe(r: Reserva): string | null {
  return (r.entrada_salida ?? []).find((es) => !es.fecha_salida)?.fecha_entrada ?? null;
}

// Lo que va a pagar si sale ahora. Solo informativo: el valor real lo calcula el backend cuando
// el operador registra la salida (mismo redondeo: hora siguiente, mínimo 1)
function estimarSalida(r: Reserva) {
  const llegada = llegadaDe(r);
  if (!llegada) return null;
  const horas = Math.max(1, Math.ceil((Date.now() - new Date(llegada).getTime()) / MS_HORA));
  const precioHora = (r.reserva_espacio ?? []).reduce((acc, re) => acc + Number(re.tarifas?.precio_hora ?? 0), 0);
  return { llegada, horas, valor: Math.max(1000, precioHora * horas) };
}

export function ClienteReservasPage() {
  const queryClient = useQueryClient();

  const [estado, setEstado] = useState<string>('');
  const [desde, setDesde] = useState<string>('');
  const [pagina, setPagina] = useState<number>(1);
  const [detalleId, setDetalleId] = useState<number | null>(null);
  const [reservaEditar, setReservaEditar] = useState<Reserva | null>(null);
  const [editVehiculoId, setEditVehiculoId] = useState<string>('');
  const [editFechaInicio, setEditFechaInicio] = useState<string>('');
  const [editFechaFin, setEditFechaFin] = useState<string>('');
  const [cambiarEspacios, setCambiarEspacios] = useState<boolean>(false);
  const [editItems, setEditItems] = useState<ItemEspacio[]>([]);
  const [mensajeOk, setMensajeOk] = useState<string | null>(null);
  // Reloj de la página: refresca cada minuto el valor a pagar de las reservas en curso
  const [, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const intervalo = setInterval(() => setAhora(Date.now()), 60 * 1000);
    return () => clearInterval(intervalo);
  }, []);

  const reservasQuery = useQuery({
    queryKey: ['reservas', 'mias', { estado, desde, pagina }],
    queryFn: () =>
      listarMisReservasApi({
        estado: (estado || undefined) as EstadoReserva | undefined,
        desde: desde || undefined,
        pagina,
        porPagina: 8,
      }),
  });

  const misVehiculosQuery = useQuery({
    queryKey: ['vehiculos', 'mios', { porPagina: 50 }],
    queryFn: () => listarMisVehiculosApi({ pagina: 1, porPagina: 50 }),
  });

  const detalleQuery = useQuery({
    queryKey: ['reservas', 'detalle', detalleId],
    queryFn: () => obtenerReservaApi(detalleId!),
    enabled: detalleId !== null,
  });

  const reciboUsdQuery = useQuery({
    queryKey: ['reservas', 'recibo-usd', detalleId],
    queryFn: () => obtenerReciboUsdReservaApi(detalleId!),
    enabled: detalleId !== null,
  });

  const cancelarMutation = useMutation({
    mutationFn: cancelarReservaApi,
    onSuccess: (res) => {
      setMensajeOk(`Reserva #${res.id} cancelada y espacio(s) liberado(s) por el servidor.`);
      void queryClient.invalidateQueries({ queryKey: ['reservas'] });
      void queryClient.invalidateQueries({ queryKey: ['espacios'] });
    },
  });

  const editarMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: number;
      payload: {
        vehiculoId?: number;
        fechaInicio?: string;
        fechaFin?: string | null;
        items?: ItemEspacio[];
      };
    }) => actualizarReservaApi(id, payload),
    onSuccess: (res) => {
      setReservaEditar(null);
      setMensajeOk(
        `Reserva #${res.id} actualizada correctamente. Total según el servidor: ${formatearCop(res.total)}.`
      );
      void queryClient.invalidateQueries({ queryKey: ['reservas'] });
      void queryClient.invalidateQueries({ queryKey: ['espacios'] });
    },
  });

  const abrirModalEdicion = (r: Reserva) => {
    editarMutation.reset();
    setReservaEditar(r);
    setEditVehiculoId(r.vehiculo_id ? String(r.vehiculo_id) : '');
    setEditFechaInicio(isoAInputLocal(r.fecha_inicio));
    setEditFechaFin(isoAInputLocal(r.fecha_fin));
    setCambiarEspacios(false);
    setEditItems(itemsActualesDe(r));
  };

  const guardarEdicion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reservaEditar) return;
    editarMutation.mutate({
      id: reservaEditar.id,
      payload: {
        ...(editVehiculoId ? { vehiculoId: Number(editVehiculoId) } : {}),
        ...(editFechaInicio ? { fechaInicio: inputLocalAIso(editFechaInicio) } : {}),
        // Salida opcional: si se borra y la reserva tenía una, se envía null para quitarla
        ...(editFechaFin
          ? { fechaFin: inputLocalAIso(editFechaFin) }
          : reservaEditar.fecha_fin
            ? { fechaFin: null }
            : {}),
                ...(cambiarEspacios ? { items: editItems } : {}),
      },
    });
  };

  const pag = reservasQuery.data?.paginacion;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Mis Reservas</h1>
        <p className="text-sm text-slate-500">
          Historial personal sincronizado en tiempo real con <code className="font-mono">GET /api/reservas/mias</code>.
        </p>
      </div>

      {mensajeOk && <Alert variant="success">{mensajeOk}</Alert>}
      <ApiErrorBanner error={reservasQuery.error || cancelarMutation.error} />

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle>Listado de Reservas Propias</CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={estado}
                onChange={(e) => {
                  setEstado(e.target.value);
                  setPagina(1);
                }}
                className="w-40"
              >
                <option value="">Todos los estados</option>
                <option value="activa">Reservado</option>
                <option value="en_curso">Ocupado</option>
                <option value="completada">Finalizado</option>
                <option value="cancelada">Cancelado</option>
              </Select>
              <Input
                type="date"
                value={desde}
                onChange={(e) => {
                  setDesde(e.target.value);
                  setPagina(1);
                }}
                className="w-40"
                title="Filtrar desde fecha"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {reservasQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
            </div>
          ) : (reservasQuery.data?.datos ?? []).length === 0 ? (
            <EmptyState
              icono={CalendarCheck2}
              titulo="No tienes reservas para este filtro"
              descripcion="Ve a Espacios y Tarifas para crear tu primera reserva."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                    <th className="py-3 pr-4">ID</th>
                    <th className="py-3 pr-4">Espacio(s)</th>
                    <th className="py-3 pr-4">Vehículo</th>
                    <th className="py-3 pr-4">Inicio</th>
                    <th className="py-3 pr-4">Estado</th>
                    <th className="py-3 pr-4">Total (Servidor)</th>
                    <th className="py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(reservasQuery.data?.datos ?? []).map((r) => {
                    const celdas =
                      (r.reserva_espacio ?? [])
                        .map((re) => textoLegible(re.espacios?.numero))
                        .filter(Boolean)
                        .join(', ') || '—';
                    return (
                      <tr key={r.id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 pr-4 font-semibold text-slate-900">#{r.id}</td>
                        <td className="py-3.5 pr-4 font-medium text-slate-700">{celdas}</td>
                        <td className="py-3.5 pr-4 text-slate-600">
                          {r.vehiculos ? textoLegible(r.vehiculos.placa) : 'Sin vehículo'}
                        </td>
                        <td className="py-3.5 pr-4 text-xs text-slate-500">
                          {formatearFechaHora(r.fecha_inicio)}
                          {r.estado === 'activa' && r.limite_ingreso && (
                            <span className="mt-0.5 block font-medium text-amber-700">
                              Llegar antes de: {formatearFechaHora(r.limite_ingreso)}
                            </span>
                          )}
                          {r.estado === 'en_curso' && llegadaDe(r) && (
                            <span className="mt-0.5 block font-medium text-emerald-700">
                              Ingresaste: {formatearFechaHora(llegadaDe(r))}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 pr-4">
                          <Badge variant={BADGE_RESERVA[r.estado]}>{etiquetaEstadoReserva(r.estado)}</Badge>
                        </td>
                        <td className="py-3.5 pr-4 font-semibold text-slate-900">
                          {(() => {
                            // En curso: lo acumulado desde el ingreso; completada: lo cobrado; activa: estimado
                            const est = r.estado === 'en_curso' ? estimarSalida(r) : null;
                            return est ? (
                              <>
                                {formatearCop(est.valor)}
                                <span className="block text-[11px] font-medium text-amber-700">
                                  A pagar hasta ahora ({est.horas} h)
                                </span>
                              </>
                            ) : (
                              <>
                                {formatearCop(r.total)}
                                {r.estado === 'completada' && (
                                  <span className="block text-[11px] font-medium text-emerald-700">Pagado</span>
                                )}
                                {r.estado === 'activa' && (
                                  <span className="block text-[11px] font-normal text-slate-500">Estimado</span>
                                )}
                              </>
                            );
                          })()}
                        </td>
                        <td className="py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setDetalleId(r.id)}
                              title="Ver detalle y comprobante USD"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Detalle
                            </Button>
                            {r.estado === 'activa' && (
                              <>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => abrirModalEdicion(r)}
                                  title="Editar vehículo o fechas"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  cargando={
                                    cancelarMutation.isPending &&
                                    cancelarMutation.variables === r.id
                                  }
                                  onClick={() => {
                                    setMensajeOk(null);
                                    cancelarMutation.mutate(r.id);
                                  }}
                                  title="Cancelar la reserva (solo mientras está Reservado)"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  Cancelar
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {pag && pag.totalPaginas > 1 && (
            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
              <span>
                Página {pag.pagina} de {pag.totalPaginas} ({pag.total} reservas)
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pagina <= 1}
                  onClick={() => setPagina((p) => p - 1)}
                >
                  Anterior
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pagina >= pag.totalPaginas}
                  onClick={() => setPagina((p) => p + 1)}
                >
                  Siguiente
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal Detalle + Comprobante USD + Foto Placa */}
      <Modal
        abierto={detalleId !== null}
        onCerrar={() => setDetalleId(null)}
        titulo={detalleId ? `Detalle y Comprobante — Reserva #${detalleId}` : 'Detalle'}
        descripcion="Datos entregados por GET /api/reservas/:id y GET /api/reservas/:id/recibo-usd"
        ancho="max-w-xl"
      >
        {detalleQuery.isLoading ? (
          <Skeleton className="h-44 w-full" />
        ) : detalleQuery.error ? (
          <ApiErrorBanner error={detalleQuery.error} />
        ) : detalleQuery.data ? (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-3 border border-slate-200">
              <div>
                <p className="text-xs text-slate-500">Estado actual</p>
                <Badge variant={BADGE_RESERVA[detalleQuery.data.estado]} className="mt-1">
                  {etiquetaEstadoReserva(detalleQuery.data.estado)}
                </Badge>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500">Total oficial (COP / USD)</p>
                <p className="font-bold text-slate-900">
                  {formatearCop(detalleQuery.data.total)}{' '}
                  {reciboUsdQuery.data && (
                    <span className="text-blue-600 font-semibold">
                      ({formatearUsd(reciboUsdQuery.data.usd)})
                    </span>
                  )}
                </p>
                {reciboUsdQuery.data && (
                  <p className="text-[11px] text-slate-500 flex items-center justify-end gap-1">
                    <DollarSign className="h-3 w-3" />
                    Fuente: {reciboUsdQuery.data.fuente}
                  </p>
                )}
              </div>
            </div>

            {detalleQuery.data.pago_ref && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
                <strong>Referencia de pago en talanquera:</strong>{' '}
                <code className="font-mono">{detalleQuery.data.pago_ref}</code>
              </div>
            )}

            <div>
              <p className="text-xs font-semibold uppercase text-slate-500 mb-1.5">
                Espacios reservados y precio congelado
              </p>
              <div className="space-y-1.5">
                {(detalleQuery.data.reserva_espacio ?? []).map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  >
                    <span>
                      <strong>{textoLegible(item.espacios?.numero)}</strong> (
                      {item.espacios?.tipo}) — {textoLegible(item.espacios?.ubicacion)}
                    </span>
                    <span className="font-semibold">
                      {formatearCop(item.precio_aplicado)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {(detalleQuery.data.entrada_salida ?? []).length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase text-slate-500 mb-1.5">
                  Registros físicos de portería (entrada_salida)
                </p>
                <div className="space-y-1.5 text-xs">
                  {(detalleQuery.data.entrada_salida ?? []).map((es) => (
                    <div key={es.id} className="rounded-lg border border-slate-200 p-2.5 space-y-1">
                      <p>
                        <strong>Entrada:</strong> {formatearFechaHora(es.fecha_entrada)}
                      </p>
                      <p>
                        <strong>Salida:</strong> {formatearFechaHora(es.fecha_salida)}
                      </p>
                      {es.costo_total != null && (
                        <p>
                          <strong>Costo liquidado:</strong> {formatearCop(es.costo_total)}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {detalleQuery.data.foto_placa_url && (
              <div>
                <p className="text-xs font-semibold uppercase text-slate-500 mb-1.5">
                  Fotografía de ingreso registrada en portería
                </p>
                <a
                  href={construirUrlArchivoGateway(detalleQuery.data.foto_placa_url) ?? '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:underline mb-2"
                >
                  Abrir imagen original <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <img
                  src={construirUrlArchivoGateway(detalleQuery.data.foto_placa_url) ?? ''}
                  alt="Foto de placa al ingreso"
                  className="max-h-52 w-full rounded-lg border border-slate-200 object-cover"
                />
              </div>
            )}
          </div>
        ) : null}
      </Modal>

      {/* Modal Edición PUT /api/reservas/:id (solo reservas en estado activa) */}
      <Modal
        abierto={reservaEditar !== null}
        onCerrar={() => setReservaEditar(null)}
        titulo={reservaEditar ? `Editar Reserva #${reservaEditar.id}` : 'Editar Reserva'}
        descripcion="Mientras la reserva esté en Reservado puedes cambiar el vehículo, las fechas y los espacios."
      >
        <form onSubmit={guardarEdicion} className="space-y-4">
          <ApiErrorBanner error={editarMutation.error} />
          <div>
            <Label htmlFor="edit-res-vehiculo">Vehículo asociado</Label>
            <Select
              id="edit-res-vehiculo"
              required
              value={editVehiculoId}
              onChange={(e) => setEditVehiculoId(e.target.value)}
            >
              <option value="">Selecciona el vehículo…</option>
              {(misVehiculosQuery.data?.datos ?? []).map((v) => (
                <option key={v.id} value={v.id}>
                  {textoLegible(v.placa)} ({v.tipo})
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="edit-res-inicio">Fecha y hora de ingreso</Label>
            <Input
              id="edit-res-inicio"
              type="datetime-local"
              required
              max={maximoIngresoInputLocal()}
              value={editFechaInicio}
              onChange={(e) => setEditFechaInicio(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="edit-res-fin">
              Fecha y hora de salida <span className="font-normal text-slate-400">(opcional)</span>
            </Label>
            <Input
              id="edit-res-fin"
              type="datetime-local"
              value={editFechaFin}
              onChange={(e) => setEditFechaFin(e.target.value)}
            />
          </div>
          <div className="space-y-2 rounded-lg border border-slate-200 p-3">
            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-800">
              <input
                type="checkbox"
                checked={cambiarEspacios}
                onChange={(e) => setCambiarEspacios(e.target.checked)}
                className="h-4 w-4 accent-blue-600"
              />
              Cambiar los espacios de la reserva
            </label>
            {cambiarEspacios && reservaEditar && (
              <EditorEspaciosReserva reserva={reservaEditar} items={editItems} onChange={setEditItems} />
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setReservaEditar(null)}>
              Cancelar
            </Button>
            <Button
              type="submit"
              cargando={editarMutation.isPending}
              disabled={cambiarEspacios && editItems.length === 0}
            >
              Guardar cambios
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
