// src/pages/cliente/ClienteEspaciosPage.tsx — Consulta de espacios, tarifas COP/USD y creación de reservas (POST /api/reservas)
// Regla estricta: el frontend NO calcula costos ni decide disponibilidad; envía la solicitud al backend y muestra su respuesta.
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bike, Car, Check, DollarSign, Globe, MapPin, Plus, Trash2 } from 'lucide-react';
import {
  crearReservaApi,
  listarEspaciosApi,
  listarMisVehiculosApi,
  listarTarifasUsdApi,
  obtenerTarifaEspacioUsdApi,
} from '@/services/endpoints';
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
  Input,
  Label,
  Modal,
  Select,
  Skeleton,
} from '@/components/ui/primitives';
import { formatearCop, formatearUsd, inputLocalAIso, textoLegible } from '@/lib/utils';
import type { Espacio, EstadoEspacio, Reserva, TipoVehiculo } from '@/types/api';

const BADGE_ESTADO: Record<EstadoEspacio, 'success' | 'warning' | 'purple' | 'destructive'> = {
  libre: 'success',
  reservado: 'warning',
  ocupado: 'purple',
  mantenimiento: 'destructive',
};

export function ClienteEspaciosPage() {
  const queryClient = useQueryClient();

  const [filtroEstado, setFiltroEstado] = useState<string>('libre');
  const [filtroTipo, setFiltroTipo] = useState<string>('');
  const [espacioDetalleUsdId, setEspacioDetalleUsdId] = useState<number | null>(null);

  // Estado del formulario de reserva (items: [{ espacioId, horas }])
  const [itemsSeleccionados, setItemsSeleccionados] = useState<
    Array<{ espacio: Espacio; horas: number }>
  >([]);
  const [vehiculoId, setVehiculoId] = useState<string>('');
  const [fechaInicio, setFechaInicio] = useState<string>('');
  const [fechaFin, setFechaFin] = useState<string>('');
  const [reservaConfirmada, setReservaConfirmada] = useState<Reserva | null>(null);

  const espaciosQuery = useQuery({
    queryKey: ['espacios', { estado: filtroEstado || undefined, tipo: filtroTipo || undefined }],
    queryFn: () =>
      listarEspaciosApi({
        estado: (filtroEstado || undefined) as EstadoEspacio | undefined,
        tipo: (filtroTipo || undefined) as TipoVehiculo | undefined,
      }),
  });

  const tarifasUsdQuery = useQuery({
    queryKey: ['tarifas-usd'],
    queryFn: listarTarifasUsdApi,
  });

  const misVehiculosQuery = useQuery({
    queryKey: ['vehiculos', 'mios', { porPagina: 50 }],
    queryFn: () => listarMisVehiculosApi({ pagina: 1, porPagina: 50 }),
  });

  const espacioUsdQuery = useQuery({
    queryKey: ['espacios', 'tarifa-usd', espacioDetalleUsdId],
    queryFn: () => obtenerTarifaEspacioUsdApi(espacioDetalleUsdId!),
    enabled: espacioDetalleUsdId !== null,
  });

  const crearReservaMutation = useMutation({
    mutationFn: crearReservaApi,
    onSuccess: (nueva) => {
      setReservaConfirmada(nueva);
      setItemsSeleccionados([]);
      void queryClient.invalidateQueries({ queryKey: ['espacios'] });
      void queryClient.invalidateQueries({ queryKey: ['reservas'] });
    },
  });

  const alternarEspacio = (espacio: Espacio) => {
    setReservaConfirmada(null);
    crearReservaMutation.reset();
    setItemsSeleccionados((prev) => {
      const existe = prev.some((i) => i.espacio.id === espacio.id);
      if (existe) return prev.filter((i) => i.espacio.id !== espacio.id);
      return [...prev, { espacio, horas: 1 }];
    });
  };

  const cambiarHorasItem = (espacioId: number, horas: number) => {
    setItemsSeleccionados((prev) =>
      prev.map((item) =>
        item.espacio.id === espacioId ? { ...item, horas: Math.max(1, Math.floor(horas) || 1) } : item
      )
    );
  };

  const enviarReserva = (e: React.FormEvent) => {
    e.preventDefault();
    setReservaConfirmada(null);
    crearReservaMutation.mutate({
      ...(vehiculoId ? { vehiculoId: Number(vehiculoId) } : {}),
      ...(fechaInicio ? { fechaInicio: inputLocalAIso(fechaInicio) } : {}),
      ...(fechaFin ? { fechaFin: inputLocalAIso(fechaFin) } : {}),
      items: itemsSeleccionados.map((i) => ({
        espacioId: i.espacio.id,
        horas: i.horas,
      })),
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Espacios y Reserva en Línea</h1>
          <p className="text-sm text-slate-500">
            Consulta espacios y tarifas vigentes del parqueadero y envía tu solicitud de reserva.
          </p>
        </div>
      </div>

      {/* Catálogo de tarifas en COP y USD (GET /api/espacios/tarifas-usd) */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-blue-600" />
              <CardTitle className="text-sm">Tarifas Oficiales (COP y Equivalencia USD)</CardTitle>
            </div>
            {tarifasUsdQuery.data && (
              <span className="text-xs text-slate-500">
                Fuente externa: <strong className="text-slate-700">{tarifasUsdQuery.data.fuente}</strong>
                {tarifasUsdQuery.data.tasa
                  ? ` · TRM: $${tarifasUsdQuery.data.tasa.toLocaleString('es-CO')} COP/USD`
                  : ' · Conversión USD temporalmente no disponible'}
              </span>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {tarifasUsdQuery.isLoading ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <Skeleton className="h-20" />
              <Skeleton className="h-20" />
              <Skeleton className="h-20" />
            </div>
          ) : tarifasUsdQuery.error ? (
            <ApiErrorBanner error={tarifasUsdQuery.error} />
          ) : (
            <div className="grid gap-3 sm:grid-cols-3">
              {(tarifasUsdQuery.data?.tarifas ?? []).map((t) => (
                <div
                  key={t.id}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 flex items-center justify-between"
                >
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      {t.tipo_vehiculo}
                    </p>
                    <p className="mt-1 text-sm font-bold text-slate-900">
                      {formatearCop(t.precioHora.cop)} / hora
                    </p>
                    <p className="text-xs text-slate-500">
                      Día: {formatearCop(t.precioDia.cop)}
                    </p>
                  </div>
                  <div className="text-right">
                    <Badge variant="default">{formatearUsd(t.precioHora.usd)} / h</Badge>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Día: {formatearUsd(t.precioDia.usd)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {reservaConfirmada && (
        <Alert variant="success" titulo={`Reserva #${reservaConfirmada.id} creada en el servidor`}>
          <p>
            Estado asignado por el backend: <strong>{reservaConfirmada.estado}</strong> · Total
            registrado por el backend: <strong>{formatearCop(reservaConfirmada.total)}</strong>.
          </p>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-3 items-start">
        {/* Catálogo de Espacios */}
        <div className="lg:col-span-2 space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle>Espacios del Parqueadero</CardTitle>
                  <CardDescription>
                    Selecciona uno o varios espacios para incluirlos en tu solicitud de reserva.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Select
                    value={filtroEstado}
                    onChange={(e) => setFiltroEstado(e.target.value)}
                    className="w-36"
                  >
                    <option value="">Todos los estados</option>
                    <option value="libre">Libres</option>
                    <option value="reservado">Reservados</option>
                    <option value="ocupado">Ocupados</option>
                    <option value="mantenimiento">Mantenimiento</option>
                  </Select>
                  <Select
                    value={filtroTipo}
                    onChange={(e) => setFiltroTipo(e.target.value)}
                    className="w-36"
                  >
                    <option value="">Todos los tipos</option>
                    <option value="carro">Carro</option>
                    <option value="moto">Moto</option>
                    <option value="bicicleta">Bicicleta</option>
                  </Select>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <ApiErrorBanner error={espaciosQuery.error} />

              {espaciosQuery.isLoading ? (
                <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <Skeleton key={idx} className="h-32" />
                  ))}
                </div>
              ) : (espaciosQuery.data ?? []).length === 0 ? (
                <EmptyState
                  icono={Car}
                  titulo="No se encontraron espacios"
                  descripcion="Prueba cambiando los filtros de estado o tipo de vehículo."
                />
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                  {(espaciosQuery.data ?? []).map((esp) => {
                    const seleccionado = itemsSeleccionados.some((i) => i.espacio.id === esp.id);
                    return (
                      <div
                        key={esp.id}
                        className={`rounded-xl border p-4 transition-all ${
                          seleccionado
                            ? 'border-blue-600 bg-blue-50/40 ring-2 ring-blue-500/20'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-base font-bold text-slate-900">
                              {textoLegible(esp.numero)}
                            </p>
                            <p className="text-xs capitalize text-slate-500 flex items-center gap-1 mt-0.5">
                              {esp.tipo === 'bicicleta' ? (
                                <Bike className="h-3.5 w-3.5" />
                              ) : (
                                <Car className="h-3.5 w-3.5" />
                              )}
                              {esp.tipo}
                            </p>
                          </div>
                          <Badge variant={BADGE_ESTADO[esp.estado]}>{esp.estado}</Badge>
                        </div>

                        <p className="mt-2.5 flex items-center gap-1 text-xs text-slate-600">
                          <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{textoLegible(esp.ubicacion)}</span>
                        </p>

                        <div className="mt-3 flex items-center gap-2 pt-2 border-t border-slate-100">
                          <Button
                            type="button"
                            size="sm"
                            variant={seleccionado ? 'default' : 'outline'}
                            className="flex-1"
                            onClick={() => alternarEspacio(esp)}
                          >
                            {seleccionado ? (
                              <>
                                <Check className="h-3.5 w-3.5" />
                                Seleccionado
                              </>
                            ) : (
                              <>
                                <Plus className="h-3.5 w-3.5" />
                                Agregar
                              </>
                            )}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setEspacioDetalleUsdId(esp.id)}
                            title="Consultar tarifa USD en el servidor"
                          >
                            <DollarSign className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Formulario de Solicitud de Reserva */}
        <Card className="sticky top-20">
          <CardHeader>
            <CardTitle>Nueva Reserva</CardTitle>
            <CardDescription>
              El backend verifica disponibilidad de forma atómica y asigna el precio congelado.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={enviarReserva} className="space-y-4">
              <ApiErrorBanner error={crearReservaMutation.error} />

              <div>
                <Label htmlFor="res-vehiculo">Vehículo registrado (opcional)</Label>
                <Select
                  id="res-vehiculo"
                  value={vehiculoId}
                  onChange={(e) => setVehiculoId(e.target.value)}
                >
                  <option value="">Sin vehículo específico</option>
                  {(misVehiculosQuery.data?.datos ?? []).map((v) => (
                    <option key={v.id} value={v.id}>
                      {textoLegible(v.placa)} — {v.tipo}{' '}
                      {v.marca ? `(${textoLegible(v.marca)})` : ''}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="grid grid-cols-1 gap-3">
                <div>
                  <Label htmlFor="res-inicio">Fecha/hora inicio (opcional)</Label>
                  <Input
                    id="res-inicio"
                    type="datetime-local"
                    value={fechaInicio}
                    onChange={(e) => setFechaInicio(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="res-fin">Fecha/hora fin (opcional)</Label>
                  <Input
                    id="res-fin"
                    type="datetime-local"
                    value={fechaFin}
                    onChange={(e) => setFechaFin(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <Label>Espacios en la solicitud ({itemsSeleccionados.length})</Label>
                {itemsSeleccionados.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-3 text-xs text-slate-500">
                    Selecciona al menos un espacio del listado para enviarlo en{' '}
                    <code className="font-mono">items</code>.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {itemsSeleccionados.map(({ espacio, horas }) => (
                      <div
                        key={espacio.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                      >
                        <div>
                          <p className="text-xs font-semibold text-slate-900">
                            {textoLegible(espacio.numero)}{' '}
                            <span className="font-normal text-slate-500">({espacio.tipo})</span>
                          </p>
                          <p className="text-[11px] text-slate-500">Estado actual: {espacio.estado}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Input
                            type="number"
                            min={1}
                            value={horas}
                            onChange={(e) => cambiarHorasItem(espacio.id, Number(e.target.value))}
                            className="h-8 w-16 text-center"
                            aria-label="Horas"
                          />
                          <span className="text-xs text-slate-500">h</span>
                          <button
                            type="button"
                            onClick={() => alternarEspacio(espacio)}
                            className="text-slate-400 hover:text-red-600 cursor-pointer"
                            aria-label="Quitar espacio"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <Button
                type="submit"
                className="w-full"
                disabled={itemsSeleccionados.length === 0}
                cargando={crearReservaMutation.isPending}
              >
                Confirmar reserva en el servidor
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Modal GET /api/espacios/:id/tarifa-usd */}
      <Modal
        abierto={espacioDetalleUsdId !== null}
        onCerrar={() => setEspacioDetalleUsdId(null)}
        titulo="Tarifa del Espacio en COP y USD"
        descripcion="Consultada en tiempo real desde GET /api/espacios/:id/tarifa-usd"
      >
        {espacioUsdQuery.isLoading ? (
          <Skeleton className="h-28 w-full" />
        ) : espacioUsdQuery.error ? (
          <ApiErrorBanner error={espacioUsdQuery.error} />
        ) : espacioUsdQuery.data ? (
          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="text-slate-500">Espacio</span>
              <span className="font-semibold">
                {textoLegible(espacioUsdQuery.data.numero)} ({espacioUsdQuery.data.tipo}) —{' '}
                {textoLegible(espacioUsdQuery.data.ubicacion)}
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="text-slate-500">Tarifa por hora</span>
              <span className="font-semibold">
                {formatearCop(espacioUsdQuery.data.precioHora.cop)} (
                {formatearUsd(espacioUsdQuery.data.precioHora.usd)})
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="text-slate-500">Tarifa por día</span>
              <span className="font-semibold">
                {formatearCop(espacioUsdQuery.data.precioDia.cop)} (
                {formatearUsd(espacioUsdQuery.data.precioDia.usd)})
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Fuente cambiaria</span>
              <span>
                {espacioUsdQuery.data.fuente}{' '}
                {espacioUsdQuery.data.tasa
                  ? `(1 USD = $${espacioUsdQuery.data.tasa.toLocaleString('es-CO')} COP)`
                  : ''}
              </span>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
