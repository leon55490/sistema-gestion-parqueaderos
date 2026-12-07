// src/pages/admin/AdminUsuariosPage.tsx — CRUD completo de usuarios y roles (/api/usuarios)
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Edit3, Plus, Trash2, Users } from 'lucide-react';
import {
  actualizarUsuarioApi,
  crearUsuarioApi,
  eliminarUsuarioApi,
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
import { formatearFechaHora, textoLegible } from '@/lib/utils';
import { BADGE_ROL } from '@/lib/roles';
import type { Usuario } from '@/types/api';

const usuarioFormSchema = z.object({
  nombre: z.string().trim().min(1, 'El nombre es obligatorio').max(80),
  correo: z.string().trim().email('Correo inválido'),
  password: z.string().optional(),
  rol: z.enum(['cliente', 'operador', 'administrador']),
});

type UsuarioFormValues = z.infer<typeof usuarioFormSchema>;

export function AdminUsuariosPage() {
  const queryClient = useQueryClient();

  const [modalAbierto, setModalAbierto] = useState(false);
  const [editando, setEditando] = useState<Usuario | null>(null);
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
    mutationFn: async (values: UsuarioFormValues) => {
      if (editando) {
        return actualizarUsuarioApi(editando.id, {
          nombre: values.nombre,
          correo: values.correo,
          rol: values.rol,
          ...(values.password ? { password: values.password } : {}),
        });
      }
      return crearUsuarioApi({
        nombre: values.nombre,
        correo: values.correo,
        password: values.password ?? '',
        rol: values.rol,
      });
    },
    onSuccess: () => {
      setModalAbierto(false);
      setMensajeOk(editando ? 'Usuario actualizado.' : 'Usuario creado.');
      setEditando(null);
      void queryClient.invalidateQueries({ queryKey: ['usuarios'] });
    },
  });

  const eliminarMutation = useMutation({
    mutationFn: eliminarUsuarioApi,
    onSuccess: () => {
      setMensajeOk('Usuario eliminado correctamente.');
      void queryClient.invalidateQueries({ queryKey: ['usuarios'] });
    },
  });

  const abrirCrear = () => {
    guardarMutation.reset();
    setEditando(null);
    form.reset({ nombre: '', correo: '', password: '', rol: 'cliente' });
    setModalAbierto(true);
  };

  const abrirEditar = (u: Usuario) => {
    guardarMutation.reset();
    setEditando(u);
    form.reset({
      nombre: textoLegible(u.nombre),
      correo: u.correo,
      password: '',
      rol: u.rol,
    });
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
          </p>
        </div>
        <Button onClick={abrirCrear}>
          <Plus className="h-4 w-4" />
          Crear usuario
        </Button>
      </div>

      {mensajeOk && <Alert variant="success">{mensajeOk}</Alert>}
      <ApiErrorBanner error={usuariosQuery.error || eliminarMutation.error} />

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
                          <Button size="sm" variant="outline" onClick={() => abrirEditar(u)}>
                            <Edit3 className="h-3.5 w-3.5" />
                            Editar
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            cargando={
                              eliminarMutation.isPending && eliminarMutation.variables === u.id
                            }
                            onClick={() => {
                              setMensajeOk(null);
                              eliminarMutation.mutate(u.id);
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
        titulo={editando ? `Editar Usuario #${editando.id}` : 'Crear Nuevo Usuario'}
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
            <Label>
              {editando ? 'Nueva contraseña (opcional)' : 'Contraseña (mín. 6 caracteres)'}
            </Label>
            <Input
              type="password"
              autoComplete="new-password"
              placeholder={editando ? 'Sin cambios si se deja vacío' : '••••••••'}
              {...form.register('password')}
            />
          </div>
          <div>
            <Label>Rol en el sistema</Label>
            <Select {...form.register('rol')}>
              <option value="cliente">cliente</option>
              <option value="operador">operador (portería)</option>
              <option value="administrador">administrador</option>
            </Select>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalAbierto(false)}>
              Cancelar
            </Button>
            <Button type="submit" cargando={guardarMutation.isPending}>
              {editando ? 'Guardar cambios' : 'Crear usuario'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
