// src/pages/admin/AdminEspaciosPage.tsx — CRUD administrativo completo de espacios (/api/espacios) + consulta USD
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { DollarSign, Edit3, ParkingSquare, Plus, Trash2 } from 'lucide-react';
import {
  actualizarEspacioApi,
  crearEspacioApi,
  eliminarEspacioApi,
  listarEspaciosApi,
  obtenerTarifaEspacioUsdApi,
} from '@/services/endpoints';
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
import { formatearCop, formatearUsd, textoLegible } from '@/lib/utils';
import type { Espacio, EstadoEspacio, TipoVehiculo } from '@/types/api';

const espacioSchema = z.object({
  numero: z.string().trim().min(1, 'El número es obligatorio').max(30),
  tipo: z.enum(['carro', 'moto', 'bicicleta']),
  ubicacion: z.string().trim().min(1, 'La ubicación es obligatoria').max(120),
  estado: z.enum(['libre', 'ocupado', 'reservado', 'mantenimiento']),
});

type EspacioFormValues = z.infer<typeof espacioSchema>;

const BADGE_ESTADO: Record<EstadoEspacio, 'success' | 'warning' | 'purple' | 'destructive'> = {
  libre: 'success',
  reservado: 'warning',
  ocupado: 'purple',
  mantenimiento: 'destructive',
};

export function AdminEspaciosPage() {
  const queryClient = useQueryClient();

  const [filtroEstado, setFiltroEstado] = useState<string>('');
  const [filtroTipo, setFiltroTipo] = useState<string>('');
  const [modalAbierto, setModalAbierto] = useState<boolean>(false);
  const [editando, setEditando] = useState<Espacio | null>(null);
  const [espacioUsdId, setEspacioUsdId] = useState<number | null>(null);
  const [mensajeOk, setMensajeOk] = useState<string | null>(null);

  const espaciosQuery = useQuery({
    queryKey: ['espacios', 'admin', { filtroEstado, filtroTipo }],
    queryFn: () =>
      listarEspaciosApi({
        estado: (filtroEstado || undefined) as EstadoEspacio | undefined,
        tipo: (filtroTipo || undefined) as TipoVehiculo | undefined,
      }),
  });

  const espacioUsdQuery = useQuery({
    queryKey: ['espacios', 'tarifa-usd', espacioUsdId],
    queryFn: () => obtenerTarifaEspacioUsdApi(espacioUsdId!),
    enabled: espacioUsdId !== null,
  });

  const form = useForm<EspacioFormValues>({
    resolver: zodResolver(espacioSchema),
    defaultValues: { numero: '', tipo: 'carro', ubicacion: '', estado: 'libre' },
  });

  const guardarMutation = useMutation({
    mutationFn: (values: EspacioFormValues) =>
      editando ? actualizarEspacioApi(editando.id, values) : crearEspacioApi(values),
    onSuccess: () => {
      setModalAbierto(false);
      setMensajeOk(editando ? 'Espacio actualizado.' : 'Espacio creado.');
      setEditando(null);
      void queryClient.invalidateQueries({ queryKey: ['espacios'] });
      void queryClient.invalidateQueries({ queryKey: ['reportes'] });
    },
  });

  const eliminarMutation = useMutation({
    mutationFn: eliminarEspacioApi,
    onSuccess: () => {
      setMensajeOk('Espacio eliminado.');
      void queryClient.invalidateQueries({ queryKey: ['espacios'] });
      void queryClient.invalidateQueries({ queryKey: ['reportes'] });
    },
  });

  // El espacio que se edita está atado a una reserva abierta (no se cambia su estado ni su tipo a mano)
  const enUso = editando?.estado === 'reservado' || editando?.estado === 'ocupado';

  const abrirCrear = () => {
    guardarMutation.reset();
    setEditando(null);
    form.reset({ numero: '', tipo: 'carro', ubicacion: '', estado: 'libre' });
    setModalAbierto(true);
  };

  const abrirEditar = (e: Espacio) => {
    guardarMutation.reset();
    setEditando(e);
    form.reset({
      numero: textoLegible(e.numero),
      tipo: e.tipo,
      ubicacion: textoLegible(e.ubicacion),
      estado: e.estado,
    });
    setModalAbierto(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Gestión de Espacios</h1>
          <p className="text-sm text-slate-500">
            CRUD completo de celdas físicas (<code className="font-mono">/api/espacios</code>).
          </p>
        </div>
        <Button onClick={abrirCrear}>
          <Plus className="h-4 w-4" />
          Nuevo espacio
        </Button>
      </div>

      {mensajeOk && <Alert variant="success">{mensajeOk}</Alert>}
      <ApiErrorBanner error={espaciosQuery.error || eliminarMutation.error} />

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle>Catálogo de Celdas ({espaciosQuery.data?.length ?? 0})</CardTitle>
            <div className="flex flex-wrap gap-2">
              <Select
                value={filtroEstado}
                onChange={(e) => setFiltroEstado(e.target.value)}
                className="w-40"
              >
                <option value="">Todos los estados</option>
                <option value="libre">Libre</option>
                <option value="reservado">Reservado</option>
                <option value="ocupado">Ocupado</option>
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
          {espaciosQuery.isLoading ? (
            <Skeleton className="h-48 w-full" />
          ) : (espaciosQuery.data ?? []).length === 0 ? (
            <EmptyState
              icono={ParkingSquare}
              titulo="No hay espacios para mostrar"
              descripcion="Crea una nueva celda o limpia los filtros activos."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                    <th className="py-3 pr-4">ID</th>
                    <th className="py-3 pr-4">Número</th>
                    <th className="py-3 pr-4">Tipo</th>
                    <th className="py-3 pr-4">Ubicación</th>
                    <th className="py-3 pr-4">Estado</th>
                    <th className="py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(espaciosQuery.data ?? []).map((esp) => (
                    <tr key={esp.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4 text-slate-500">#{esp.id}</td>
                      <td className="py-3 pr-4 font-bold text-slate-900">
                        {textoLegible(esp.numero)}
                      </td>
                      <td className="py-3 pr-4 capitalize text-slate-700">{esp.tipo}</td>
                      <td className="py-3 pr-4 text-slate-600">{textoLegible(esp.ubicacion)}</td>
                      <td className="py-3 pr-4">
                        <Badge variant={BADGE_ESTADO[esp.estado]}>{esp.estado}</Badge>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setEspacioUsdId(esp.id)}
                            title="Ver tarifa en USD"
                          >
                            <DollarSign className="h-3.5 w-3.5" />
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => abrirEditar(esp)}>
                            <Edit3 className="h-3.5 w-3.5" />
                            Editar
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            cargando={
                              eliminarMutation.isPending && eliminarMutation.variables === esp.id
                            }
                            onClick={() => {
                              setMensajeOk(null);
                              eliminarMutation.mutate(esp.id);
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal
        abierto={modalAbierto}
        onCerrar={() => setModalAbierto(false)}
        titulo={editando ? `Editar Espacio ${textoLegible(editando.numero)}` : 'Crear Espacio'}
      >
        <form
          onSubmit={form.handleSubmit((vals) => {
            setMensajeOk(null);
            guardarMutation.mutate(vals);
          })}
          className="space-y-4"
        >
          <ApiErrorBanner error={guardarMutation.error} />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="esp-num">Número</Label>
              <Input id="esp-num" placeholder="A-04" {...form.register('numero')} />
              {form.formState.errors.numero && (
                <p className="mt-1 text-xs text-red-600">{form.formState.errors.numero.message}</p>
              )}
            </div>
            <div>
              <Label htmlFor="esp-tipo">Tipo</Label>
              {enUso && editando ? (
                // Sin <Select> deshabilitado: react-hook-form no envía campos disabled y el tipo se conserva del reset
                <p id="esp-tipo" className="py-2 text-sm capitalize text-slate-700">{editando.tipo}</p>
              ) : (
                <Select id="esp-tipo" {...form.register('tipo')}>
                  <option value="carro">Carro</option>
                  <option value="moto">Moto</option>
                  <option value="bicicleta">Bicicleta</option>
                </Select>
              )}
            </div>
          </div>
          <div>
            <Label htmlFor="esp-ubi">Ubicación</Label>
            <Input id="esp-ubi" placeholder="Piso 1 - Norte" {...form.register('ubicacion')} />
            {form.formState.errors.ubicacion && (
              <p className="mt-1 text-xs text-red-600">{form.formState.errors.ubicacion.message}</p>
            )}
          </div>
          <div>
            <Label htmlFor="esp-est">Estado</Label>
            {/* Reservado y ocupado los asigna el flujo de reservas; a mano solo libre ↔ mantenimiento */}
            {!enUso && (
              <Select id="esp-est" {...form.register('estado')}>
                <option value="libre">Libre</option>
                <option value="mantenimiento">Mantenimiento</option>
              </Select>
            )}
            {enUso && editando && (
              <p id="esp-est" className="mt-1 text-xs text-slate-500">
                <Badge variant={BADGE_ESTADO[editando.estado]}>{editando.estado}</Badge>{' '}
                Este espacio tiene una reserva abierta: su estado y su tipo cambian solo con la llegada,
                la salida o la cancelación de esa reserva.
              </p>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalAbierto(false)}>
              Cancelar
            </Button>
            <Button type="submit" cargando={guardarMutation.isPending}>
              {editando ? 'Actualizar' : 'Crear espacio'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        abierto={espacioUsdId !== null}
        onCerrar={() => setEspacioUsdId(null)}
        titulo="Conversión de Tarifa del Espacio (USD)"
      >
        {espacioUsdQuery.isLoading ? (
          <Skeleton className="h-24 w-full" />
        ) : espacioUsdQuery.error ? (
          <ApiErrorBanner error={espacioUsdQuery.error} />
        ) : espacioUsdQuery.data ? (
          <div className="space-y-2 text-sm">
            <p>
              <strong>Espacio:</strong> {textoLegible(espacioUsdQuery.data.numero)} (
              {espacioUsdQuery.data.tipo})
            </p>
            <p>
              <strong>Hora:</strong> {formatearCop(espacioUsdQuery.data.precioHora.cop)} ·{' '}
              {formatearUsd(espacioUsdQuery.data.precioHora.usd)}
            </p>
            <p className="text-xs text-slate-500">Se cobra por hora: horas × precio por hora.</p>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
