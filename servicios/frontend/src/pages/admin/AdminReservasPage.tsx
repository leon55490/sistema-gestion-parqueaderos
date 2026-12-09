// src/pages/admin/AdminReservasPage.tsx — Gestión administrativa integral de reservas (GET, POST, PUT, PATCH estado/cancelar, DELETE, recibo-usd)
import { useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarCheck2, Edit3, Eye, ExternalLink, LogIn, LogOut, Plus, Trash2, XCircle } from 'lucide-react';
import {
  actualizarReservaApi,
  cambiarEstadoReservaApi,
  cancelarReservaApi,
  crearReservaApi,
  eliminarReservaApi,
  listarEspaciosApi,
  listarTodasReservasApi,
  listarTodosVehiculosApi,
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
  ahoraInputLocal,
  maximoIngresoInputLocal,
  etiquetaEstadoReserva,
  formatearCop,
  formatearFechaHora,
  formatearUsd,
  inputLocalAIso,
  isoAInputLocal,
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

export function AdminReservasPage() {
  const queryClient = useQueryClient();
  const { usuario } = useAuth();
  // El backend reserva al administrador: crear a nombre propio, editar (PUT) y eliminar reservas.
  // El operador gestiona estados y cancelaciones. Ocultar botones es solo UX: el servidor responde 403/404 igualmente.
  const esAdmin = usuario?.rol === 'administrador';

  const [estado, setEstado] = useState<string>('');
  const [desde, setDesde] = useState<string>('');
  const [pagina, setPagina] = useState<number>(1);
  const [detalleId, setDetalleId] = useState<number | null>(null);
  const [modalCrear, setModalCrear] = useState<boolean>(false);
  const [nuevoEspacioId, setNuevoEspacioId] = useState<string>('');
  const [nuevoIngreso, setNuevoIngreso] = useState<string>('');
  const [nuevaSalida, setNuevaSalida] = useState<string>('');
  const [nuevoVehiculoId, setNuevoVehiculoId] = useState<string>('');
  const [mensajeOk, setMensajeOk] = useState<string | null>(null);
  const [reservaEditar, setReservaEditar] = useState<Reserva | null>(null);
  const [editVehiculoId, setEditVehiculoId] = useState<string>('');
  const [editFechaInicio, setEditFechaInicio] = useState<string>('');
  const [editFechaFin, setEditFechaFin] = useState<string>('');
  const [cambiarEspacios, setCambiarEspacios] = useState<boolean>(false);
  const [editItems, setEditItems] = useState<ItemEspacio[]>([]);

  const reservasQuery = useQuery({
    queryKey: ['reservas', 'admin', { estado, desde, pagina }],
    queryFn: () =>
      listarTodasReservasApi({
        estado: (estado || undefined) as EstadoReserva | undefined,
        desde: desde || undefined,
        pagina,
        porPagina: 10,
      }),
  });

  const espaciosLibresQuery = useQuery({
    queryKey: ['espacios', 'libres-modal'],
    queryFn: () => listarEspaciosApi({ estado: 'libre' }),
    enabled: modalCrear,
  });

  const vehiculosQuery = useQuery({
    queryKey: ['vehiculos', 'admin-modal'],
    queryFn: () => listarTodosVehiculosApi({ pagina: 1, porPagina: 50 }),
    enabled: modalCrear,
  });

  // Vehículos del dueño de la reserva (GET /api/vehiculos?usuarioId=...) para el formulario de edición
  const vehiculosDuenoQuery = useQuery({
    queryKey: ['vehiculos', 'admin-dueno', reservaEditar?.usuario_id],
    queryFn: () =>
      listarTodosVehiculosApi({ usuarioId: reservaEditar!.usuario_id!, pagina: 1, porPagina: 50 }),
    enabled: reservaEditar?.usuario_id != null,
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

  const refrescar = () => {
    void queryClient.invalidateQueries({ queryKey: ['reservas'] });
    void queryClient.invalidateQueries({ queryKey: ['espacios'] });
    void queryClient.invalidateQueries({ queryKey: ['reportes'] });
  };

  const crearMutation = useMutation({
    mutationFn: crearReservaApi,
    onSuccess: (res) => {
      setModalCrear(false);
      setMensajeOk(`Reserva #${res.id} creada exitosamente.`);
      refrescar();
    },
  });

  const estadoMutation = useMutation({
    mutationFn: ({ id, nuevoEstado }: { id: number; nuevoEstado: 'en_curso' | 'completada' | 'cancelada' }) =>
      cambiarEstadoReservaApi(id, nuevoEstado),
    onSuccess: (res) => {
      setMensajeOk(
        res.estado === 'completada'
          ? `Reserva #${res.id} finalizada. Total a pagar: ${formatearCop(res.total)}${res.pago_ref ? ` · Pago ${res.pago_ref}` : ''}.`
          : `Reserva #${res.id} ahora está ${etiquetaEstadoReserva(res.estado)}.`
      );
      refrescar();
    },
  });

  const cancelarMutation = useMutation({
    mutationFn: cancelarReservaApi,
    onSuccess: (res) => {
      setMensajeOk(`Reserva #${res.id} cancelada.`);
      refrescar();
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
      setMensajeOk(`Reserva #${res.id} actualizada (PUT /api/reservas/${res.id}).`);
      refrescar();
    },
  });

  const abrirEdicion = (r: Reserva) => {
    editarMutation.reset();
    setReservaEditar(r);
    setEditVehiculoId(r.vehiculo_id ? String(r.vehiculo_id) : '');
    setEditFechaInicio(isoAInputLocal(r.fecha_inicio));
    setEditFechaFin(isoAInputLocal(r.fecha_fin));
    setCambiarEspacios(false);
    setEditItems(itemsActualesDe(r));
  };

  const eliminarMutation = useMutation({
    mutationFn: eliminarReservaApi,
    onSuccess: () => {
      setMensajeOk('Reserva cancelada eliminada definitivamente.');
      refrescar();
    },
  });

  const pag = reservasQuery.data?.paginacion;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Gestión Global de Reservas</h1>
          <p className="text-sm text-slate-500">
            Consulta paginada, cambios de estado, cancelaciones y depuración de reservas canceladas.
          </p>
        </div>
        {esAdmin && (
          <Button
            onClick={() => {
              crearMutation.reset();
              setModalCrear(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Nueva reserva
          </Button>
        )}
      </div>

      {mensajeOk && <Alert variant="success">{mensajeOk}</Alert>}
      <ApiErrorBanner
        error={
          reservasQuery.error ||
          estadoMutation.error ||
          cancelarMutation.error ||
          eliminarMutation.error
        }
      />

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle>Todas las Reservas ({pag?.total ?? 0})</CardTitle>
            <div className="flex flex-wrap gap-2">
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
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {reservasQuery.isLoading ? (
            <Skeleton className="h-56 w-full" />
          ) : (reservasQuery.data?.datos ?? []).length === 0 ? (
            <EmptyState
              icono={CalendarCheck2}
              titulo="Sin reservas para los filtros actuales"
              descripcion="Cambia los filtros o crea una nueva reserva."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                    <th className="py-3 pr-3">ID</th>
                    <th className="py-3 pr-3">Usuario</th>
                    <th className="py-3 pr-3">Placa</th>
                    <th className="py-3 pr-3">Espacios</th>
                    <th className="py-3 pr-3">Estado</th>
                    <th className="py-3 pr-3">Total / Pago</th>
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
                    const finalizada = r.estado === 'completada' || r.estado === 'cancelada';

                    return (
                      <tr key={r.id} className="hover:bg-slate-50/70">
                        <td className="py-3 pr-3 font-bold">#{r.id}</td>
                        <td className="py-3 pr-3">
                          <p className="font-medium text-slate-900">
                            {textoLegible(r.usuarios?.nombre) || `ID ${r.usuario_id}`}
                          </p>
                          <p className="text-xs text-slate-500">{r.usuarios?.correo}</p>
                        </td>
                        <td className="py-3 pr-3 font-mono text-xs">
                          {textoLegible(r.vehiculos?.placa) || '—'}
                        </td>
                        <td className="py-3 pr-3 font-medium">{celdas}</td>
                        <td className="py-3 pr-3">
                          <Badge variant={BADGE_RESERVA[r.estado]}>{etiquetaEstadoReserva(r.estado)}</Badge>
                        </td>
                        <td className="py-3 pr-3">
                          <p className="font-semibold">{formatearCop(r.total)}</p>
                          {r.pago_ref && (
                            <p className="font-mono text-[11px] text-emerald-700">{r.pago_ref}</p>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setDetalleId(r.id)}
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </Button>

                            {esAdmin && r.estado === 'activa' && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => abrirEdicion(r)}
                                title="Editar vehículo o fechas (solo en Reservado)"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </Button>
                            )}

                            {!finalizada && (
                              <>
                                {/* Reservado: registrar llegada o cancelar */}
                                {r.estado === 'activa' && (
                                  <>
                                    <Button
                                      size="sm"
                                      variant="secondary"
                                      cargando={
                                        estadoMutation.isPending && estadoMutation.variables?.id === r.id
                                      }
                                      onClick={() =>
                                        estadoMutation.mutate({ id: r.id, nuevoEstado: 'en_curso' })
                                      }
                                      title="El cliente llegó: la reserva pasa a Ocupado"
                                    >
                                      <LogIn className="h-3.5 w-3.5" />
                                      Registrar llegada
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="destructive"
                                      onClick={() => cancelarMutation.mutate(r.id)}
                                      title="Cancelar la reserva (solo mientras está Reservado)"
                                    >
                                      <XCircle className="h-3.5 w-3.5" />
                                    </Button>
                                  </>
                                )}
                                {/* Ocupado: solo registrar la salida (calcula el tiempo y el cobro) */}
                                {r.estado === 'en_curso' && (
                                  <Button
                                    size="sm"
                                    variant="success"
                                    cargando={
                                      estadoMutation.isPending && estadoMutation.variables?.id === r.id
                                    }
                                    onClick={() =>
                                      estadoMutation.mutate({ id: r.id, nuevoEstado: 'completada' })
                                    }
                                    title="El cliente se retiró: se calcula el tiempo y el valor a pagar"
                                  >
                                    <LogOut className="h-3.5 w-3.5" />
                                    Registrar salida y cobrar
                                  </Button>
                                )}
                              </>
                            )}

                            {esAdmin && r.estado === 'cancelada' && (
                              <Button
                                size="sm"
                                variant="destructive"
                                onClick={() => eliminarMutation.mutate(r.id)}
                                title="Eliminar reserva cancelada"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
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
                Página {pag.pagina} de {pag.totalPaginas} ({pag.total} registros)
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

      {/* Modal Crear Reserva */}
      <Modal
        abierto={modalCrear}
        onCerrar={() => setModalCrear(false)}
        titulo="Crear Reserva"
        descripcion="Se registrará bajo la identidad del token activo (POST /api/reservas)."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!nuevoEspacioId || !nuevoIngreso) return;
            crearMutation.mutate({
              vehiculoId: Number(nuevoVehiculoId),
              fechaInicio: inputLocalAIso(nuevoIngreso),
              ...(nuevaSalida ? { fechaFin: inputLocalAIso(nuevaSalida) } : {}),
              items: [{ espacioId: Number(nuevoEspacioId) }],
            });
          }}
          className="space-y-4"
        >
          <ApiErrorBanner error={crearMutation.error} />
          <div>
            <Label>Espacio libre</Label>
            <Select
              value={nuevoEspacioId}
              onChange={(e) => setNuevoEspacioId(e.target.value)}
              required
            >
              <option value="">Selecciona un espacio...</option>
              {(espaciosLibresQuery.data ?? []).map((e) => (
                <option key={e.id} value={e.id}>
                  {textoLegible(e.numero)} ({e.tipo}) — {textoLegible(e.ubicacion)}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="adm-nueva-ingreso">Fecha y hora de ingreso</Label>
              <Input
                id="adm-nueva-ingreso"
                type="datetime-local"
                required
                min={ahoraInputLocal()}
                max={maximoIngresoInputLocal()}
                value={nuevoIngreso}
                onChange={(e) => setNuevoIngreso(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="adm-nueva-salida">
                Fecha y hora de salida <span className="font-normal text-slate-400">(opcional)</span>
              </Label>
              <Input
                id="adm-nueva-salida"
                type="datetime-local"
                min={nuevoIngreso || ahoraInputLocal()}
                value={nuevaSalida}
                onChange={(e) => setNuevaSalida(e.target.value)}
              />
            </div>
          </div>
          <div>
            <Label>Vehículo (del mismo tipo que el espacio)</Label>
            <Select
              required
              value={nuevoVehiculoId}
              onChange={(e) => setNuevoVehiculoId(e.target.value)}
            >
              <option value="">Selecciona el vehículo…</option>
              {(vehiculosQuery.data?.datos ?? []).map((v) => (
                <option key={v.id} value={v.id}>
                  {textoLegible(v.placa)} ({v.tipo})
                </option>
              ))}
            </Select>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalCrear(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!nuevoEspacioId || !nuevoVehiculoId || !nuevoIngreso} cargando={crearMutation.isPending}>
              Crear reserva
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Detalle Reserva */}
      <Modal
        abierto={detalleId !== null}
        onCerrar={() => setDetalleId(null)}
        titulo={detalleId ? `Detalle Completo — Reserva #${detalleId}` : 'Detalle'}
        ancho="max-w-xl"
      >
        {detalleQuery.isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : detalleQuery.error ? (
          <ApiErrorBanner error={detalleQuery.error} />
        ) : detalleQuery.data ? (
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 border border-slate-200 text-xs">
              <div>
                <p className="text-slate-500">Cliente</p>
                <p className="font-semibold text-slate-900">
                  {textoLegible(detalleQuery.data.usuarios?.nombre)} (
                  {detalleQuery.data.usuarios?.correo})
                </p>
              </div>
              <div>
                <p className="text-slate-500">Monto Oficial (COP / USD)</p>
                <p className="font-bold text-slate-900">
                  {formatearCop(detalleQuery.data.total)}{' '}
                  {reciboUsdQuery.data && `(${formatearUsd(reciboUsdQuery.data.usd)})`}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-slate-500">Estado</p>
                <Badge variant={BADGE_RESERVA[detalleQuery.data.estado]} className="mt-1">
                  {etiquetaEstadoReserva(detalleQuery.data.estado)}
                </Badge>
              </div>
              <div>
                <p className="text-slate-500">Vehículo</p>
                <p className="font-medium text-slate-900">
                  {detalleQuery.data.vehiculos
                    ? `${textoLegible(detalleQuery.data.vehiculos.placa)} (${detalleQuery.data.vehiculos.tipo})`
                    : 'Sin vehículo'}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Inicio</p>
                <p className="font-medium">{formatearFechaHora(detalleQuery.data.fecha_inicio)}</p>
                {detalleQuery.data.estado === 'activa' && detalleQuery.data.limite_ingreso && (
                  <p className="text-xs font-medium text-amber-700">
                    Llegar antes de: {formatearFechaHora(detalleQuery.data.limite_ingreso)}
                  </p>
                )}
              </div>
              <div>
                <p className="text-slate-500">Fin</p>
                <p className="font-medium">{formatearFechaHora(detalleQuery.data.fecha_fin)}</p>
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold uppercase text-slate-500">
                Espacios y precio congelado
              </p>
              <div className="space-y-1.5">
                {(detalleQuery.data.reserva_espacio ?? []).map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  >
                    <span>
                      <strong>{textoLegible(item.espacios?.numero)}</strong> ({item.espacios?.tipo}) —{' '}
                      {textoLegible(item.espacios?.ubicacion)}
                    </span>
                    <span className="font-semibold">{formatearCop(item.precio_aplicado)}</span>
                  </div>
                ))}
              </div>
            </div>

            {(detalleQuery.data.entrada_salida ?? []).length > 0 && (
              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase text-slate-500">
                  Registros de portería (entrada_salida)
                </p>
                <div className="space-y-1.5 text-xs">
                  {(detalleQuery.data.entrada_salida ?? []).map((es) => (
                    <div key={es.id} className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200 p-2.5">
                      <p>
                        <strong>Entrada:</strong> {formatearFechaHora(es.fecha_entrada)}
                      </p>
                      <p>
                        <strong>Salida:</strong> {formatearFechaHora(es.fecha_salida)}
                      </p>
                      {es.costo_total != null && (
                        <p>
                          <strong>Cobro:</strong> {formatearCop(es.costo_total)}
                        </p>
                      )}
                      {es.pago_ref && (
                        <p className="font-mono text-[11px] text-emerald-700">{es.pago_ref}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {detalleQuery.data.pago_ref && (
              <p className="text-xs">
                <strong>Referencia pago:</strong>{' '}
                <code className="font-mono">{detalleQuery.data.pago_ref}</code>
              </p>
            )}

            {detalleQuery.data.foto_placa_url && (
              <div>
                <a
                  href={construirUrlArchivoGateway(detalleQuery.data.foto_placa_url) ?? '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline mb-1.5"
                >
                  Abrir foto de placa <ExternalLink className="h-3 w-3" />
                </a>
                <img
                  src={construirUrlArchivoGateway(detalleQuery.data.foto_placa_url) ?? ''}
                  alt="Placa"
                  className="max-h-48 w-full rounded-lg border border-slate-200 object-cover"
                />
              </div>
            )}
          </div>
        ) : null}
      </Modal>

      {/* Modal Edición PUT /api/reservas/:id (el backend solo acepta reservas en estado activa) */}
      <Modal
        abierto={reservaEditar !== null}
        onCerrar={() => setReservaEditar(null)}
        titulo={reservaEditar ? `Editar Reserva #${reservaEditar.id}` : 'Editar Reserva'}
        descripcion="Solo reservas en Reservado: vehículo, fechas y espacios. El servidor valida propiedad del vehículo, coherencia de fechas y disponibilidad."
      >
        <form
          onSubmit={(e) => {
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
          }}
          className="space-y-4"
        >
          <ApiErrorBanner error={editarMutation.error || vehiculosDuenoQuery.error} />
          <p className="text-xs text-slate-500">
            Titular:{' '}
            <strong className="text-slate-800">
              {textoLegible(reservaEditar?.usuarios?.nombre) || `Usuario #${reservaEditar?.usuario_id}`}
            </strong>
          </p>
          <div>
            <Label htmlFor="adm-res-vehiculo">Vehículo del titular</Label>
            <Select
              id="adm-res-vehiculo"
              required
              value={editVehiculoId}
              onChange={(e) => setEditVehiculoId(e.target.value)}
            >
              <option value="">Selecciona el vehículo…</option>
              {(vehiculosDuenoQuery.data?.datos ?? []).map((v) => (
                <option key={v.id} value={v.id}>
                  {textoLegible(v.placa)} ({v.tipo})
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="adm-res-inicio">Fecha y hora de ingreso</Label>
            <Input
              id="adm-res-inicio"
              type="datetime-local"
              required
              max={maximoIngresoInputLocal()}
              value={editFechaInicio}
              onChange={(e) => setEditFechaInicio(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="adm-res-fin">
              Fecha y hora de salida <span className="font-normal text-slate-400">(opcional)</span>
            </Label>
            <Input
              id="adm-res-fin"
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
