// src/pages/admin/AdminTarifasPage.tsx — CRUD completo de tarifas (/api/tarifas) + catálogo USD (/api/espacios/tarifas-usd)
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CreditCard, Edit3, Plus, Trash2 } from 'lucide-react';
import {
  actualizarTarifaApi,
  crearTarifaApi,
  eliminarTarifaApi,
  listarTarifasApi,
  listarTarifasUsdApi,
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
import {
  formatearCop,
  formatearFechaHora,
  formatearUsd,
  inputLocalAIso,
  isoAInputLocal,
} from '@/lib/utils';
import type { Tarifa } from '@/types/api';

const tarifaSchema = z.object({
  tipo_vehiculo: z.enum(['carro', 'moto', 'bicicleta']),
  precio_hora: z.coerce.number().int('Debe ser entero').min(1, 'Mínimo $1 COP'),
  precio_dia: z.coerce.number().int('Debe ser entero').min(1, 'Mínimo $1 COP'),
  fecha_inicio: z.string().optional(),
  fecha_fin: z.string().optional(),
});

type TarifaFormValues = z.infer<typeof tarifaSchema>;

export function AdminTarifasPage() {
  const queryClient = useQueryClient();

  const [modalAbierto, setModalAbierto] = useState(false);
  const [editando, setEditando] = useState<Tarifa | null>(null);
  const [mensajeOk, setMensajeOk] = useState<string | null>(null);

  const tarifasQuery = useQuery({
    queryKey: ['tarifas'],
    queryFn: () => listarTarifasApi(),
  });

  const tarifasUsdQuery = useQuery({
    queryKey: ['tarifas-usd'],
    queryFn: listarTarifasUsdApi,
  });

  const form = useForm<TarifaFormValues>({
    resolver: zodResolver(tarifaSchema),
    defaultValues: {
      tipo_vehiculo: 'carro',
      precio_hora: 4000,
      precio_dia: 25000,
      fecha_inicio: '',
      fecha_fin: '',
    },
  });

  const refrescar = () => {
    void queryClient.invalidateQueries({ queryKey: ['tarifas'] });
    void queryClient.invalidateQueries({ queryKey: ['tarifas-usd'] });
  };

  const guardarMutation = useMutation({
    mutationFn: (values: TarifaFormValues) => {
      const payload = {
        tipo_vehiculo: values.tipo_vehiculo,
        precio_hora: values.precio_hora,
        precio_dia: values.precio_dia,
        ...(values.fecha_inicio ? { fecha_inicio: inputLocalAIso(values.fecha_inicio) } : {}),
        fecha_fin: values.fecha_fin ? inputLocalAIso(values.fecha_fin) : null,
      };
      return editando ? actualizarTarifaApi(editando.id, payload) : crearTarifaApi(payload);
    },
    onSuccess: () => {
      setModalAbierto(false);
      setMensajeOk(editando ? 'Tarifa actualizada en base de datos.' : 'Tarifa creada.');
      setEditando(null);
      refrescar();
    },
  });

  const eliminarMutation = useMutation({
    mutationFn: eliminarTarifaApi,
    onSuccess: () => {
      setMensajeOk('Tarifa eliminada.');
      refrescar();
    },
  });

  const abrirCrear = () => {
    guardarMutation.reset();
    setEditando(null);
    form.reset({
      tipo_vehiculo: 'carro',
      precio_hora: 4000,
      precio_dia: 25000,
      fecha_inicio: '',
      fecha_fin: '',
    });
    setModalAbierto(true);
  };

  const abrirEditar = (t: Tarifa) => {
    guardarMutation.reset();
    setEditando(t);
    form.reset({
      tipo_vehiculo: t.tipo_vehiculo,
      precio_hora: t.precio_hora,
      precio_dia: t.precio_dia,
      fecha_inicio: isoAInputLocal(t.fecha_inicio),
      fecha_fin: isoAInputLocal(t.fecha_fin),
    });
    setModalAbierto(true);
  };

  const mapaUsd = new Map(
    (tarifasUsdQuery.data?.tarifas ?? []).map((item) => [item.id, item])
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Gestión de Tarifas</h1>
          <p className="text-sm text-slate-500">
            Tarifas en pesos enteros (<code className="font-mono">/api/tarifas</code>) y conversión externa USD.
          </p>
        </div>
        <Button onClick={abrirCrear}>
          <Plus className="h-4 w-4" />
          Nueva tarifa
        </Button>
      </div>

      <Alert variant="info" titulo="Regla de dominio en el esquema Prisma">
        El campo <code className="font-mono">tipo_vehiculo</code> es único (<code className="font-mono">@unique</code> sobre{' '}
        <code className="font-mono">carro</code>, <code className="font-mono">moto</code> y <code className="font-mono">bicicleta</code>).
        Al modificar una tarifa vigente, las reservas anteriores conservan su <code className="font-mono">precio_aplicado</code> congelado.
      </Alert>

      {mensajeOk && <Alert variant="success">{mensajeOk}</Alert>}
      <ApiErrorBanner error={tarifasQuery.error || eliminarMutation.error} />

      <Card>
        <CardHeader>
          <CardTitle>Tarifas Vigentes</CardTitle>
          <CardDescription>
            {tarifasUsdQuery.data?.tasa
              ? `Tasa de referencia (${tarifasUsdQuery.data.fuente}): $${tarifasUsdQuery.data.tasa.toLocaleString('es-CO')} COP/USD`
              : 'Mostrando valores en pesos colombianos (COP)'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {tarifasQuery.isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : (tarifasQuery.data ?? []).length === 0 ? (
            <EmptyState
              icono={CreditCard}
              titulo="No hay tarifas configuradas"
              descripcion="Registra las tarifas por tipo de vehículo."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                    <th className="py-3 pr-4">Tipo de Vehículo</th>
                    <th className="py-3 pr-4">Precio / Hora</th>
                    <th className="py-3 pr-4">Precio / Día</th>
                    <th className="py-3 pr-4">Vigencia</th>
                    <th className="py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(tarifasQuery.data ?? []).map((t) => {
                    const usdInfo = mapaUsd.get(t.id);
                    return (
                      <tr key={t.id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 pr-4">
                          <Badge variant="default" className="capitalize">
                            {t.tipo_vehiculo}
                          </Badge>
                        </td>
                        <td className="py-3.5 pr-4">
                          <p className="font-bold text-slate-900">{formatearCop(t.precio_hora)}</p>
                          {usdInfo && (
                            <p className="text-xs text-slate-500">
                              {formatearUsd(usdInfo.precioHora.usd)}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 pr-4">
                          <p className="font-semibold text-slate-800">
                            {formatearCop(t.precio_dia)}
                          </p>
                          {usdInfo && (
                            <p className="text-xs text-slate-500">
                              {formatearUsd(usdInfo.precioDia.usd)}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 pr-4 text-xs text-slate-500">
                          Desde: {formatearFechaHora(t.fecha_inicio)}
                          {t.fecha_fin && <br />}
                          {t.fecha_fin && `Hasta: ${formatearFechaHora(t.fecha_fin)}`}
                        </td>
                        <td className="py-3.5 text-right">
                          <div className="inline-flex gap-1.5">
                            <Button size="sm" variant="outline" onClick={() => abrirEditar(t)}>
                              <Edit3 className="h-3.5 w-3.5" />
                              Editar
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              cargando={
                                eliminarMutation.isPending && eliminarMutation.variables === t.id
                              }
                              onClick={() => {
                                setMensajeOk(null);
                                eliminarMutation.mutate(t.id);
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal
        abierto={modalAbierto}
        onCerrar={() => setModalAbierto(false)}
        titulo={editando ? `Editar Tarifa (${editando.tipo_vehiculo})` : 'Crear Tarifa'}
      >
        <form
          onSubmit={form.handleSubmit((vals) => {
            setMensajeOk(null);
            guardarMutation.mutate(vals);
          })}
          className="space-y-4"
        >
          <ApiErrorBanner error={guardarMutation.error} />
          <div>
            <Label htmlFor="tar-tipo">Tipo de vehículo</Label>
            <Select id="tar-tipo" {...form.register('tipo_vehiculo')}>
              <option value="carro">Carro</option>
              <option value="moto">Moto</option>
              <option value="bicicleta">Bicicleta</option>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="tar-hora">Precio por hora (COP entero)</Label>
              <Input id="tar-hora" type="number" min={1} {...form.register('precio_hora')} />
              {form.formState.errors.precio_hora && (
                <p className="mt-1 text-xs text-red-600">
                  {form.formState.errors.precio_hora.message}
                </p>
              )}
            </div>
            <div>
              <Label htmlFor="tar-dia">Precio por día (COP entero)</Label>
              <Input id="tar-dia" type="number" min={1} {...form.register('precio_dia')} />
              {form.formState.errors.precio_dia && (
                <p className="mt-1 text-xs text-red-600">
                  {form.formState.errors.precio_dia.message}
                </p>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="tar-ini">Fecha inicio (opcional)</Label>
              <Input id="tar-ini" type="datetime-local" {...form.register('fecha_inicio')} />
            </div>
            <div>
              <Label htmlFor="tar-fin">Fecha fin (opcional)</Label>
              <Input id="tar-fin" type="datetime-local" {...form.register('fecha_fin')} />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalAbierto(false)}>
              Cancelar
            </Button>
            <Button type="submit" cargando={guardarMutation.isPending}>
              {editando ? 'Guardar cambios' : 'Crear tarifa'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
