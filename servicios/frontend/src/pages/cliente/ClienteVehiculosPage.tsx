// src/pages/cliente/ClienteVehiculosPage.tsx — CRUD completo de vehículos propios (/api/vehiculos/mios, POST, PUT, DELETE)
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Car, Edit3, Plus, Trash2 } from 'lucide-react';
import {
  actualizarVehiculoApi,
  crearVehiculoApi,
  eliminarVehiculoApi,
  listarMisVehiculosApi,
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
import { textoLegible } from '@/lib/utils';
import type { TipoVehiculo, Vehiculo } from '@/types/api';

const vehiculoSchema = z.object({
  placa: z.string().trim().min(1, 'La placa es obligatoria').max(30),
  tipo: z.enum(['carro', 'moto', 'bicicleta']),
  marca: z.string().trim().max(60).optional(),
  modelo: z.string().trim().max(60).optional(),
  color: z.string().trim().max(40).optional(),
});

type VehiculoFormValues = z.infer<typeof vehiculoSchema>;

export function ClienteVehiculosPage() {
  const queryClient = useQueryClient();

  const [filtroTipo, setFiltroTipo] = useState<string>('');
  const [filtroPlaca, setFiltroPlaca] = useState<string>('');
  const [pagina, setPagina] = useState<number>(1);
  const [modalAbierto, setModalAbierto] = useState<boolean>(false);
  const [vehiculoEditando, setVehiculoEditando] = useState<Vehiculo | null>(null);
  const [mensajeOk, setMensajeOk] = useState<string | null>(null);

  const vehiculosQuery = useQuery({
    queryKey: ['vehiculos', 'mios', { filtroTipo, filtroPlaca, pagina }],
    queryFn: () =>
      listarMisVehiculosApi({
        tipo: (filtroTipo || undefined) as TipoVehiculo | undefined,
        placa: filtroPlaca.trim() || undefined,
        pagina,
        porPagina: 10,
      }),
  });

  const form = useForm<VehiculoFormValues>({
    resolver: zodResolver(vehiculoSchema),
    defaultValues: { placa: '', tipo: 'carro', marca: '', modelo: '', color: '' },
  });

  const guardarMutation = useMutation({
    mutationFn: async (values: VehiculoFormValues) => {
      const payload = {
        placa: values.placa,
        tipo: values.tipo,
        marca: values.marca || null,
        modelo: values.modelo || null,
        color: values.color || null,
      };
      if (vehiculoEditando) {
        return actualizarVehiculoApi(vehiculoEditando.id, payload);
      }
      return crearVehiculoApi(payload);
    },
    onSuccess: () => {
      setModalAbierto(false);
      setMensajeOk(
        vehiculoEditando ? 'Vehículo actualizado correctamente.' : 'Vehículo registrado a tu cuenta.'
      );
      setVehiculoEditando(null);
      void queryClient.invalidateQueries({ queryKey: ['vehiculos'] });
    },
  });

  const eliminarMutation = useMutation({
    mutationFn: eliminarVehiculoApi,
    onSuccess: () => {
      setMensajeOk('Vehículo eliminado correctamente.');
      void queryClient.invalidateQueries({ queryKey: ['vehiculos'] });
    },
  });

  const abrirCrear = () => {
    guardarMutation.reset();
    setVehiculoEditando(null);
    form.reset({ placa: '', tipo: 'carro', marca: '', modelo: '', color: '' });
    setModalAbierto(true);
  };

  const abrirEditar = (v: Vehiculo) => {
    guardarMutation.reset();
    setVehiculoEditando(v);
    form.reset({
      placa: textoLegible(v.placa),
      tipo: v.tipo,
      marca: textoLegible(v.marca),
      modelo: textoLegible(v.modelo),
      color: textoLegible(v.color),
    });
    setModalAbierto(true);
  };

  const pag = vehiculosQuery.data?.paginacion;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Mis Vehículos</h1>
          <p className="text-sm text-slate-500">
            Vehículos asociados a tu identidad del token (<code className="font-mono">/api/vehiculos/mios</code>).
          </p>
        </div>
        <Button onClick={abrirCrear}>
          <Plus className="h-4 w-4" />
          Registrar vehículo
        </Button>
      </div>

      {mensajeOk && <Alert variant="success">{mensajeOk}</Alert>}
      <ApiErrorBanner error={vehiculosQuery.error || eliminarMutation.error} />

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle>Vehículos Registrados</CardTitle>
            <div className="flex flex-wrap gap-2">
              <Input
                placeholder="Buscar por placa..."
                value={filtroPlaca}
                onChange={(e) => {
                  setFiltroPlaca(e.target.value);
                  setPagina(1);
                }}
                className="w-44"
              />
              <Select
                value={filtroTipo}
                onChange={(e) => {
                  setFiltroTipo(e.target.value);
                  setPagina(1);
                }}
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
          {vehiculosQuery.isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : (vehiculosQuery.data?.datos ?? []).length === 0 ? (
            <EmptyState
              icono={Car}
              titulo="No tienes vehículos registrados"
              descripcion="Registra tu carro, moto o bicicleta para asociarlo a tus próximas reservas."
              accion={
                <Button size="sm" onClick={abrirCrear}>
                  <Plus className="h-4 w-4" />
                  Agregar vehículo
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                    <th className="py-3 pr-4">Placa</th>
                    <th className="py-3 pr-4">Tipo</th>
                    <th className="py-3 pr-4">Marca / Modelo</th>
                    <th className="py-3 pr-4">Color</th>
                    <th className="py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(vehiculosQuery.data?.datos ?? []).map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4 font-bold text-slate-900">
                        {textoLegible(v.placa)}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant="secondary" className="capitalize">
                          {v.tipo}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4 text-slate-700">
                        {[textoLegible(v.marca), textoLegible(v.modelo)].filter(Boolean).join(' ') ||
                          '—'}
                      </td>
                      <td className="py-3 pr-4 text-slate-600">{textoLegible(v.color) || '—'}</td>
                      <td className="py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => abrirEditar(v)}>
                            <Edit3 className="h-3.5 w-3.5" />
                            Editar
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            cargando={
                              eliminarMutation.isPending && eliminarMutation.variables === v.id
                            }
                            onClick={() => {
                              setMensajeOk(null);
                              eliminarMutation.mutate(v.id);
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

          {pag && pag.totalPaginas > 1 && (
            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
              <span>
                Página {pag.pagina} de {pag.totalPaginas}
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

      <Modal
        abierto={modalAbierto}
        onCerrar={() => setModalAbierto(false)}
        titulo={vehiculoEditando ? 'Editar Vehículo' : 'Registrar Nuevo Vehículo'}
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
              <Label htmlFor="veh-placa">Placa</Label>
              <Input id="veh-placa" placeholder="ABC-123" {...form.register('placa')} />
              {form.formState.errors.placa && (
                <p className="mt-1 text-xs text-red-600">{form.formState.errors.placa.message}</p>
              )}
            </div>
            <div>
              <Label htmlFor="veh-tipo">Tipo</Label>
              <Select id="veh-tipo" {...form.register('tipo')}>
                <option value="carro">Carro</option>
                <option value="moto">Moto</option>
                <option value="bicicleta">Bicicleta</option>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label htmlFor="veh-marca">Marca</Label>
              <Input id="veh-marca" placeholder="Mazda" {...form.register('marca')} />
            </div>
            <div>
              <Label htmlFor="veh-modelo">Modelo</Label>
              <Input id="veh-modelo" placeholder="3" {...form.register('modelo')} />
            </div>
            <div>
              <Label htmlFor="veh-color">Color</Label>
              <Input id="veh-color" placeholder="Rojo" {...form.register('color')} />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalAbierto(false)}>
              Cancelar
            </Button>
            <Button type="submit" cargando={guardarMutation.isPending}>
              {vehiculoEditando ? 'Guardar cambios' : 'Registrar'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
