// src/pages/admin/AdminUsuariosPage.tsx — Listar, crear y eliminar usuarios (/api/usuarios).
// El administrador no edita cuentas ajenas: los datos personales los cambia cada usuario desde
// Mi Perfil y el rol queda fijo desde la creación (para otro rol se crea una cuenta nueva).
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Trash2, Users } from 'lucide-react';
import { crearUsuarioApi, eliminarUsuarioApi, listarUsuariosApi } from '@/services/endpoints';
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
import { formatearFechaHora, textoLegible } from '@/lib/utils';
import { BADGE_ROL } from '@/lib/roles';
import type { Usuario } from '@/types/api';

const usuarioFormSchema = z.object({
  nombre: z.string().trim().min(1, 'El nombre es obligatorio').max(80),
  correo: z.string().trim().email('Correo inválido'),
  password: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres'),
  rol: z.enum(['cliente', 'operador', 'administrador']),
});

type UsuarioFormValues = z.infer<typeof usuarioFormSchema>;

export function AdminUsuariosPage() {
  const queryClient = useQueryClient();

  const [modalAbierto, setModalAbierto] = useState(false);
  // Usuario pendiente de confirmar su eliminación (null = sin diálogo abierto)
  const [porEliminar, setPorEliminar] = useState<Usuario | null>(null);
  const [mensajeOk, setMensajeOk] = useState<string | null>(null);

  const usuariosQuery = useQuery({
    queryKey: ['usuarios'],
    queryFn: listarUsuariosApi,
  });

  const form = useForm<UsuarioFormValues>({
    resolver: zodResolver(usuarioFormSchema),
    defaultValues: { nombre: '', correo: '', password: '', rol: 'cliente' },
  });

  const guardarMutation = useMutation({
    mutationFn: (values: UsuarioFormValues) =>
      crearUsuarioApi({
        nombre: values.nombre,
        correo: values.correo,
        password: values.password,
        rol: values.rol,
      }),
    onSuccess: (nuevo) => {
      setModalAbierto(false);
      setMensajeOk(`Usuario #${nuevo.id} creado como ${nuevo.rol}.`);
      void queryClient.invalidateQueries({ queryKey: ['usuarios'] });
    },
  });

  const eliminarMutation = useMutation({
    mutationFn: eliminarUsuarioApi,
    onSuccess: (_resp, id) => {
      setMensajeOk(`Usuario #${id} eliminado correctamente.`);
      setPorEliminar(null);
      void queryClient.invalidateQueries({ queryKey: ['usuarios'] });
    },
  });

  const abrirCrear = () => {
    guardarMutation.reset();
    form.reset({ nombre: '', correo: '', password: '', rol: 'cliente' });
    setModalAbierto(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Gestión de Usuarios y Roles</h1>
          <p className="text-sm text-slate-500">
            Administración de cuentas <code className="font-mono">cliente</code>,{' '}
            <code className="font-mono">operador</code> (portería) y{' '}
            <code className="font-mono">administrador</code> sin exposición de hashes de contraseña.
            El rol se elige al crear la cuenta y no se puede cambiar: para otro rol se crea una
            cuenta nueva.
          </p>
        </div>
        <Button onClick={abrirCrear}>
          <Plus className="h-4 w-4" />
          Crear usuario
        </Button>
      </div>

      {mensajeOk && <Alert variant="success">{mensajeOk}</Alert>}
      <ApiErrorBanner error={usuariosQuery.error} />

      <Card>
        <CardHeader>
          <CardTitle>Usuarios Registrados ({usuariosQuery.data?.length ?? 0})</CardTitle>
        </CardHeader>
        <CardContent>
          {usuariosQuery.isLoading ? (
            <Skeleton className="h-44 w-full" />
          ) : (usuariosQuery.data ?? []).length === 0 ? (
            <EmptyState
              icono={Users}
              titulo="No hay usuarios registrados"
              descripcion="Usa el botón superior para crear usuarios."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                    <th className="py-3 pr-4">ID</th>
                    <th className="py-3 pr-4">Nombre</th>
                    <th className="py-3 pr-4">Correo</th>
                    <th className="py-3 pr-4">Rol</th>
                    <th className="py-3 pr-4">Creado</th>
                    <th className="py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(usuariosQuery.data ?? []).map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4 text-slate-500">#{u.id}</td>
                      <td className="py-3 pr-4 font-semibold text-slate-900">
                        {textoLegible(u.nombre)}
                      </td>
                      <td className="py-3 pr-4 text-slate-600">{u.correo}</td>
                      <td className="py-3 pr-4">
                        <Badge variant={BADGE_ROL[u.rol]}>
                          {u.rol}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-500">
                        {formatearFechaHora(u.created_at)}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          <Button
                            size="sm"
                            variant="destructive"
                            title="Eliminar la cuenta"
                            onClick={() => {
                              setMensajeOk(null);
                              eliminarMutation.reset();
                              setPorEliminar(u);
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
        titulo="Crear Nuevo Usuario"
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
            <Label>Nombre</Label>
            <Input {...form.register('nombre')} />
            {form.formState.errors.nombre && (
              <p className="mt-1 text-xs text-red-600">{form.formState.errors.nombre.message}</p>
            )}
          </div>
          <div>
            <Label>Correo electrónico</Label>
            <Input type="email" {...form.register('correo')} />
            {form.formState.errors.correo && (
              <p className="mt-1 text-xs text-red-600">{form.formState.errors.correo.message}</p>
            )}
          </div>
          <div>
            <Label>Contraseña (mín. 6 caracteres)</Label>
            <Input
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              {...form.register('password')}
            />
            {form.formState.errors.password && (
              <p className="mt-1 text-xs text-red-600">{form.formState.errors.password.message}</p>
            )}
          </div>
          <div>
            <Label>Rol en el sistema</Label>
            <Select {...form.register('rol')}>
              <option value="cliente">cliente</option>
              <option value="operador">operador (portería)</option>
              <option value="administrador">administrador</option>
            </Select>
            <p className="mt-1 text-xs text-slate-500">
              El rol no se puede cambiar después: elígelo con cuidado.
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalAbierto(false)}>
              Cancelar
            </Button>
            <Button type="submit" cargando={guardarMutation.isPending}>
              Crear usuario
            </Button>
          </div>
        </form>
      </Modal>

      {/* Confirmación antes de eliminar una cuenta (acción irreversible) */}
      <Modal
        abierto={porEliminar !== null}
        onCerrar={() => {
          if (!eliminarMutation.isPending) setPorEliminar(null);
        }}
        titulo="Eliminar usuario"
      >
        {porEliminar && (
          <div className="space-y-4">
            <ApiErrorBanner error={eliminarMutation.error} />
            <p className="text-sm text-slate-700">
              ¿Seguro que quieres eliminar esta cuenta? Esta acción{' '}
              <span className="font-semibold">no se puede deshacer</span>.
            </p>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
              <p className="font-semibold text-slate-900">
                #{porEliminar.id} · {textoLegible(porEliminar.nombre)}
              </p>
              <p className="text-slate-600">{porEliminar.correo}</p>
              <div className="mt-1.5">
                <Badge variant={BADGE_ROL[porEliminar.rol]}>{porEliminar.rol}</Badge>
              </div>
            </div>
            <p className="text-xs text-slate-500">
              No se puede eliminar una cuenta que tenga vehículos o reservas registradas.
            </p>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={eliminarMutation.isPending}
                onClick={() => setPorEliminar(null)}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="destructive"
                cargando={eliminarMutation.isPending}
                onClick={() => eliminarMutation.mutate(porEliminar.id)}
              >
                <Trash2 className="h-4 w-4" />
                Sí, eliminar
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
