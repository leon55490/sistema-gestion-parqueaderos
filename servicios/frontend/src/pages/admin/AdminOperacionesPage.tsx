// src/pages/admin/AdminOperacionesPage.tsx — Cabina de Operaciones: mapa de celdas, ingresos con foto (Multer), salidas con cobro y contingencias 402/503
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  DoorOpen,
  ExternalLink,
  LogIn,
  ParkingSquare,
} from 'lucide-react';
import {
  cambiarEstadoReservaApi,
  listarEspaciosApi,
  listarTodasReservasApi,
  registrarSalidaReservaApi,
  subirFotoPlacaIngresoApi,
} from '@/services/endpoints';
import { construirUrlArchivoGateway } from '@/lib/api';
import { PanelAvisosConductores } from '@/components/operaciones/PanelAvisosConductores';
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
  Modal,
  Skeleton,
} from '@/components/ui/primitives';
import { etiquetaEstadoReserva, extraerErrorApi, formatearCop, formatearFechaHora, textoLegible } from '@/lib/utils';
import type { EstadoEspacio, Reserva } from '@/types/api';

const ESTILOS_CELDA: Record<EstadoEspacio, string> = {
  libre: 'border-emerald-300 bg-emerald-50/50 text-emerald-900',
  reservado: 'border-amber-300 bg-amber-50/60 text-amber-900',
  ocupado: 'border-blue-300 bg-blue-50/60 text-blue-900',
  mantenimiento: 'border-red-300 bg-red-50/60 text-red-900',
};

export function AdminOperacionesPage() {
  const queryClient = useQueryClient();

  const [reservaFotoModal, setReservaFotoModal] = useState<Reserva | null>(null);
  const [archivoFoto, setArchivoFoto] = useState<File | null>(null);
  const [resultadoOperacion, setResultadoOperacion] = useState<{
    tipo: 'success' | 'warning' | 'error';
    titulo: string;
    detalle: string;
  } | null>(null);

  const espaciosQuery = useQuery({
    queryKey: ['espacios', 'operaciones'],
    queryFn: () => listarEspaciosApi(),
  });

  // El filtrado por estado lo resuelve el backend (GET /api/reservas?estado=...), no el navegador.
  // porPagina máximo permitido por la API: 50.
  const [paginaActivas, setPaginaActivas] = useState(1);
  const [paginaEnCurso, setPaginaEnCurso] = useState(1);

  const activasQuery = useQuery({
    queryKey: ['reservas', 'operativas', 'activa', paginaActivas],
    queryFn: () => listarTodasReservasApi({ estado: 'activa', pagina: paginaActivas, porPagina: 50 }),
  });

  const enCursoQuery = useQuery({
    queryKey: ['reservas', 'operativas', 'en_curso', paginaEnCurso],
    queryFn: () => listarTodasReservasApi({ estado: 'en_curso', pagina: paginaEnCurso, porPagina: 50 }),
  });

  const refrescarTodo = () => {
    void queryClient.invalidateQueries({ queryKey: ['espacios'] });
    void queryClient.invalidateQueries({ queryKey: ['reservas'] });
    void queryClient.invalidateQueries({ queryKey: ['reportes'] });
  };

  const ingresoSinFotoMutation = useMutation({
    mutationFn: (id: number) => cambiarEstadoReservaApi(id, 'en_curso'),
    onSuccess: (res) => {
      setResultadoOperacion({
        tipo: 'success',
        titulo: `Llegada registrada — Reserva #${res.id}`,
        detalle: `La reserva pasó a ${etiquetaEstadoReserva(res.estado)}; ya no se puede cancelar.`,
      });
      refrescarTodo();
    },
  });

  const subirFotoMutation = useMutation({
    mutationFn: ({ id, file }: { id: number; file: File }) => subirFotoPlacaIngresoApi(id, file),
    onSuccess: (res) => {
      setReservaFotoModal(null);
      setArchivoFoto(null);
      setResultadoOperacion({
        tipo: 'success',
        titulo: `Llegada con fotografía registrada — Reserva #${res.id}`,
        detalle: `Foto guardada en ${res.foto_placa_url ?? '/imagenes/placas'} y la reserva está ${etiquetaEstadoReserva(res.estado)}.`,
      });
      refrescarTodo();
    },
  });

  const salidaMutation = useMutation({
    mutationFn: registrarSalidaReservaApi,
    onSuccess: (res) => {
      setResultadoOperacion({
        tipo: 'success',
        titulo: `Reserva #${res.id} finalizada — salida registrada`,
        detalle: `Total a pagar: ${formatearCop(res.total)} · Comprobante de pago: ${res.pago_ref ?? 'N/A'}. El espacio quedó disponible.`,
      });
      refrescarTodo();
    },
    onError: (err) => {
      const info = extraerErrorApi(err);
      if (info.status === 402) {
        setResultadoOperacion({
          tipo: 'warning',
          titulo: 'Contingencia en Talanquera — HTTP 402 (Pago Rechazado)',
          detalle: `${info.mensaje}. La talanquera automática permanece cerrada; atienda el pago presencialmente en caja principal.`,
        });
      } else if (info.status === 503) {
        setResultadoOperacion({
          tipo: 'error',
          titulo: 'Contingencia Operativa — HTTP 503 (Servicio de Pagos No Disponible)',
          detalle: `${info.mensaje}. La reserva sigue Ocupado sin cargos huérfanos.`,
        });
      } else {
        setResultadoOperacion({
          tipo: 'error',
          titulo: `No se pudo procesar la salida (HTTP ${info.status ?? 'Error'})`,
          detalle: info.mensaje,
        });
      }
    },
  });

  const reservasEnPorteria: Reserva[] = [
    ...(enCursoQuery.data?.datos ?? []),
    ...(activasQuery.data?.datos ?? []),
  ];
  const pagActivas = activasQuery.data?.paginacion;
  const pagEnCurso = enCursoQuery.data?.paginacion;
  const cargandoReservas = activasQuery.isLoading || enCursoQuery.isLoading;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Cabina de Operaciones — Portería y Talanquera</h1>
        <p className="text-sm text-slate-500">
          Mapa físico en tiempo real, registro de ingresos con fotografía de placa y salidas con pasarela de pagos.
        </p>
      </div>

      {resultadoOperacion && (
        <Alert
          variant={resultadoOperacion.tipo}
          titulo={resultadoOperacion.titulo}
        >
          {resultadoOperacion.detalle}
        </Alert>
      )}

      <ApiErrorBanner
        error={
          espaciosQuery.error ||
          activasQuery.error ||
          enCursoQuery.error ||
          ingresoSinFotoMutation.error
        }
      />

      <div className="grid gap-6 lg:grid-cols-3 items-start">
        {/* Mapa visual de celdas */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ParkingSquare className="h-4 w-4 text-blue-600" />
              Mapa de Espacios y Estados Actuales
            </CardTitle>
            <CardDescription>
              Se actualiza automáticamente ante eventos Socket.IO (<code className="font-mono">celda:estado</code>, <code className="font-mono">celda:libre</code>)
            </CardDescription>
          </CardHeader>
          <CardContent>
            {espaciosQuery.isLoading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-24" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {(espaciosQuery.data ?? []).map((esp) => (
                  <div
                    key={esp.id}
                    className={`rounded-xl border p-3.5 transition-all ${ESTILOS_CELDA[esp.estado]}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-base font-bold">{textoLegible(esp.numero)}</span>
                      <span className="text-[11px] font-semibold uppercase">{esp.estado}</span>
                    </div>
                    <p className="mt-1 text-xs capitalize opacity-80">{esp.tipo}</p>
                    <p className="mt-0.5 text-[11px] opacity-75 truncate">
                      {textoLegible(esp.ubicacion)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Conversaciones cabina ⇄ conductores (mensaje-cliente / responder-cliente) */}
        <PanelAvisosConductores />
      </div>

      {/* Control de Ingresos y Salidas */}
      <Card>
        <CardHeader>
          <CardTitle>
            Reservas Activas y Vehículos en el Parqueadero
            {pagEnCurso && pagActivas && (
              <span className="ml-2 text-xs font-normal text-slate-500">
                ({pagEnCurso.total} ocupado · {pagActivas.total} reservado)
              </span>
            )}
          </CardTitle>
          <CardDescription>
            Reservado → registra la llegada (con o sin foto de placa). Ocupado → registra la salida: se calcula el tiempo y el
            valor a pagar.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {cargandoReservas ? (
            <Skeleton className="h-44 w-full" />
          ) : reservasEnPorteria.length === 0 ? (
            <EmptyState
              icono={CheckCircle2}
              titulo="No hay reservas pendientes de ingreso o salida"
              descripcion="Todas las reservas actuales ya fueron completadas o canceladas."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                    <th className="py-3 pr-4">Reserva</th>
                    <th className="py-3 pr-4">Conductor / Placa</th>
                    <th className="py-3 pr-4">Celda(s)</th>
                    <th className="py-3 pr-4">Estado</th>
                    <th className="py-3 pr-4">Foto Placa</th>
                    <th className="py-3 pr-4">Valor Base</th>
                    <th className="py-3 text-right">Operación en Portería</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reservasEnPorteria.map((r) => {
                    const celdas =
                      (r.reserva_espacio ?? [])
                        .map((re) => textoLegible(re.espacios?.numero))
                        .filter(Boolean)
                        .join(', ') || '—';
                    return (
                      <tr key={r.id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 pr-4">
                          <p className="font-bold text-slate-900">#{r.id}</p>
                          <p className="text-[11px] text-slate-500">
                            {formatearFechaHora(r.fecha_inicio)}
                          </p>
                        </td>
                        <td className="py-3.5 pr-4">
                          <p className="font-medium text-slate-900">
                            {textoLegible(r.usuarios?.nombre) || `Usuario #${r.usuario_id}`}
                          </p>
                          <p className="font-mono text-xs text-slate-500">
                            {textoLegible(r.vehiculos?.placa) || 'Sin placa asociada'}
                          </p>
                        </td>
                        <td className="py-3.5 pr-4 font-semibold">{celdas}</td>
                        <td className="py-3.5 pr-4">
                          <Badge variant={r.estado === 'activa' ? 'default' : 'warning'}>
                            {etiquetaEstadoReserva(r.estado)}
                          </Badge>
                        </td>
                        <td className="py-3.5 pr-4">
                          {r.foto_placa_url ? (
                            <a
                              href={construirUrlArchivoGateway(r.foto_placa_url) ?? '#'}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
                            >
                              Ver foto <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : (
                            <span className="text-xs text-slate-400">Sin foto</span>
                          )}
                        </td>
                        <td className="py-3.5 pr-4 font-semibold">{formatearCop(r.total)}</td>
                        <td className="py-3.5 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                subirFotoMutation.reset();
                                setArchivoFoto(null);
                                setReservaFotoModal(r);
                              }}
                            >
                              <Camera className="h-3.5 w-3.5" />
                              {r.estado === 'activa' ? 'Llegada + foto' : 'Actualizar foto'}
                            </Button>

                            {r.estado === 'activa' && (
                              <Button
                                size="sm"
                                variant="secondary"
                                cargando={
                                  ingresoSinFotoMutation.isPending &&
                                  ingresoSinFotoMutation.variables === r.id
                                }
                                onClick={() => ingresoSinFotoMutation.mutate(r.id)}
                              >
                                <LogIn className="h-3.5 w-3.5" />
                                Registrar llegada
                              </Button>
                            )}

                            {/* La salida solo aparece después de registrar el ingreso (reserva en curso) */}
                            {r.estado === 'en_curso' && (
                              <Button
                                size="sm"
                                variant="success"
                                cargando={
                                  salidaMutation.isPending && salidaMutation.variables === r.id
                                }
                                onClick={() => salidaMutation.mutate(r.id)}
                              >
                                <DoorOpen className="h-3.5 w-3.5" />
                                Registrar salida y cobrar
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

          {((pagEnCurso?.totalPaginas ?? 0) > 1 || (pagActivas?.totalPaginas ?? 0) > 1) && (
            <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500 sm:flex-row sm:justify-between">
              {[
                { etiqueta: 'Ocupado', pag: pagEnCurso, set: setPaginaEnCurso },
                { etiqueta: 'Reservado', pag: pagActivas, set: setPaginaActivas },
              ]
                .filter((g) => (g.pag?.totalPaginas ?? 0) > 1)
                .map((g) => (
                  <div key={g.etiqueta} className="flex items-center gap-2">
                    <span>
                      {g.etiqueta}: página {g.pag!.pagina} de {g.pag!.totalPaginas}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={g.pag!.pagina <= 1}
                      onClick={() => g.set((p) => p - 1)}
                    >
                      Anterior
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={g.pag!.pagina >= g.pag!.totalPaginas}
                      onClick={() => g.set((p) => p + 1)}
                    >
                      Siguiente
                    </Button>
                  </div>
                ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal subida Multer POST /api/reservas/:id/foto-placa */}
      <Modal
        abierto={reservaFotoModal !== null}
        onCerrar={() => setReservaFotoModal(null)}
        titulo={
          reservaFotoModal
            ? `Fotografía de Placa al Ingreso — Reserva #${reservaFotoModal.id}`
            : 'Subir foto'
        }
        descripcion="Envía multipart/form-data en el campo 'imagen' hacia POST /api/reservas/:id/foto-placa (JPG, PNG o WebP, máx. 2 MB)."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!reservaFotoModal || !archivoFoto) return;
            subirFotoMutation.mutate({ id: reservaFotoModal.id, file: archivoFoto });
          }}
          className="space-y-4"
        >
          <ApiErrorBanner error={subirFotoMutation.error} />

          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setArchivoFoto(e.target.files?.[0] ?? null)}
              className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-600 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-blue-700"
            />
            {archivoFoto && (
              <p className="mt-2 text-xs text-slate-600">
                Archivo seleccionado: <strong>{archivoFoto.name}</strong> (
                {(archivoFoto.size / 1024).toFixed(1)} KB)
              </p>
            )}
          </div>

          <div className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Si subes un archivo distinto a JPG/PNG/WebP o mayor a 2 MB, el servidor responderá
              con error HTTP 415 o 413 respectivamente.
            </span>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setReservaFotoModal(null)}>
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={!archivoFoto}
              cargando={subirFotoMutation.isPending}
            >
              Subir foto y registrar ingreso
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
