// src/pages/admin/AdminVehiculosPage.tsx — Administración global de vehículos (/api/vehiculos)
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
  listarTodosVehiculosApi,
  listarUsuariosApi,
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

const adminVehiculoSchema = z.object({
  placa: z.string().trim().min(1, 'La placa es obligatoria').max(30),
  tipo: z.enum(['carro', 'moto', 'bicicleta']),
  marca: z.string().trim().max(60).optional(),
  modelo: z.string().trim().max(60).optional(),
  color: z.string().trim().max(40).optional(),
  usuarioId: z.string().optional(),
});

type AdminVehiculoValues = z.infer<typeof adminVehiculoSchema>;

export function AdminVehiculosPage() {
  const queryClient = useQueryClient();

  const [filtroPlaca, setFiltroPlaca] = useState('');
  const [filtroTipo, setFiltroTipo] = useState('');
  const [pagina, setPagina] = useState(1);
  const [modalAbierto, setModalAbierto] = useState(false);
  const [editando, setEditando] = useState<Vehiculo | null>(null);
  const [mensajeOk, setMensajeOk] = useState<string | null>(null);

  const vehiculosQuery = useQuery({
    queryKey: ['vehiculos', 'admin', { filtroPlaca, filtroTipo, pagina }],
    queryFn: () =>
      listarTodosVehiculosApi({
        placa: filtroPlaca.trim() || undefined,
        tipo: (filtroTipo || undefined) as TipoVehiculo | undefined,
        pagina,
        porPagina: 10,
      }),
  });

  const usuariosQuery = useQuery({
    queryKey: ['usuarios'],
    queryFn: listarUsuariosApi,
    enabled: modalAbierto,
  });

  const form = useForm<AdminVehiculoValues>({
    resolver: zodResolver(adminVehiculoSchema),
    defaultValues: { placa: '', tipo: 'carro', marca: '', modelo: '', color: '', usuarioId: '' },
  });

  const guardarMutation = useMutation({
    mutationFn: (values: AdminVehiculoValues) => {
      const payload = {
        placa: values.placa,
        tipo: values.tipo,
        marca: values.marca || null,
        modelo: values.modelo || null,
        color: values.color || null,
        ...(values.usuarioId ? { usuarioId: Number(values.usuarioId) } : {}),
      };
      return editando
        ? actualizarVehiculoApi(editando.id, payload)
        : crearVehiculoApi(payload);
    },
    onSuccess: () => {
      setModalAbierto(false);
      setMensajeOk(editando ? 'Vehículo actualizado.' : 'Vehículo registrado.');
      setEditando(null);
      void queryClient.invalidateQueries({ queryKey: ['vehiculos'] });
    },
  });

  const eliminarMutation = useMutation({
    mutationFn: eliminarVehiculoApi,
    onSuccess: () => {
      setMensajeOk('Vehículo eliminado.');
      void queryClient.invalidateQueries({ queryKey: ['vehiculos'] });
    },
  });

  const abrirCrear = () => {
    guardarMutation.reset();
    setEditando(null);
    form.reset({ placa: '', tipo: 'carro', marca: '', modelo: '', color: '', usuarioId: '' });
    setModalAbierto(true);
  };

  const abrirEditar = (v: Vehiculo) => {
    guardarMutation.reset();
    setEditando(v);
    form.reset({
      placa: textoLegible(v.placa),
      tipo: v.tipo,
      marca: textoLegible(v.marca),
      modelo: textoLegible(v.modelo),
      color: textoLegible(v.color),
      usuarioId: v.usuario_id ? String(v.usuario_id) : '',
    });
    setModalAbierto(true);
  };

  const pag = vehiculosQuery.data?.paginacion;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Gestión Global de Vehículos</h1>
          <p className="text-sm text-slate-500">
            Administración de vehículos registrados en el sistema (<code className="font-mono">/api/vehiculos</code>).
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
            <CardTitle>Vehículos ({pag?.total ?? 0})</CardTitle>
            <div className="flex flex-wrap gap-2">
              <Input
                placeholder="Filtrar placa..."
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
            <Skeleton className="h-48 w-full" />
          ) : (vehiculosQuery.data?.datos ?? []).length === 0 ? (
            <EmptyState
              icono={Car}
              titulo="No se encontraron vehículos"
              descripcion="Ajusta los filtros de búsqueda o registra un nuevo vehículo."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                    <th className="py-3 pr-4">Placa</th>
                    <th className="py-3 pr-4">Tipo</th>
                    <th className="py-3 pr-4">Marca / Modelo / Color</th>
                    <th className="py-3 pr-4">Propietario</th>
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
                      <td className="py-3 pr-4 text-slate-600">
                        {[textoLegible(v.marca), textoLegible(v.modelo), textoLegible(v.color)]
                          .filter(Boolean)
                          .join(' · ') || '—'}
                      </td>
                      <td className="py-3 pr-4">
                        {v.usuarios ? (
                          <div>
                            <p className="font-medium text-slate-800">
                              {textoLegible(v.usuarios.nombre)}
                            </p>
                            <p className="text-xs text-slate-500">{v.usuarios.correo}</p>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Sin asignar</span>
                        )}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => abrirEditar(v)}>
                            <Edit3 className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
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
        titulo={editando ? 'Editar Vehículo' : 'Registrar Vehículo'}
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
              <Label>Placa</Label>
              <Input placeholder="ABC-123" {...form.register('placa')} />
            </div>
            <div>
              <Label>Tipo</Label>
              <Select {...form.register('tipo')}>
                <option value="carro">Carro</option>
                <option value="moto">Moto</option>
                <option value="bicicleta">Bicicleta</option>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label>Marca</Label>
              <Input {...form.register('marca')} />
            </div>
            <div>
              <Label>Modelo</Label>
              <Input {...form.register('modelo')} />
            </div>
            <div>
              <Label>Color</Label>
              <Input {...form.register('color')} />
            </div>
          </div>
          <div>
            <Label>Propietario (usuarioId)</Label>
            <Select {...form.register('usuarioId')}>
              <option value="">Asignar al administrador actual</option>
              {(usuariosQuery.data ?? []).map((u) => (
                <option key={u.id} value={u.id}>
                  #{u.id} — {textoLegible(u.nombre)} ({u.correo})
                </option>
              ))}
            </Select>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalAbierto(false)}>
              Cancelar
            </Button>
            <Button type="submit" cargando={guardarMutation.isPending}>
              {editando ? 'Actualizar' : 'Guardar'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
