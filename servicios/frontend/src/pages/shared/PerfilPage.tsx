// src/pages/shared/PerfilPage.tsx — Consulta GET /api/auth/perfil y actualización PUT /api/usuarios/:id
import { useEffect, useState } from 'react';
import { BADGE_ROL } from '@/lib/roles';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Shield, UserCheck } from 'lucide-react';
import { actualizarUsuarioApi, obtenerPerfilApi } from '@/services/endpoints';
import { useAuth } from '@/context/AuthContext';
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
  Input,
  Label,
  Skeleton,
} from '@/components/ui/primitives';
import { formatearFechaHora, textoLegible } from '@/lib/utils';

const perfilSchema = z.object({
  nombre: z.string().trim().min(1, 'El nombre no puede estar vacío').max(80),
  correo: z.string().trim().email('Correo inválido'),
  password: z
    .string()
    .optional()
    .refine((v) => !v || v.length >= 6, 'Si cambias la contraseña debe tener al menos 6 caracteres'),
});

type PerfilFormValues = z.infer<typeof perfilSchema>;

export function PerfilPage() {
  const { refrescarPerfil } = useAuth();
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);

  const perfilQuery = useQuery({
    queryKey: ['perfil'],
    queryFn: obtenerPerfilApi,
  });

  const form = useForm<PerfilFormValues>({
    resolver: zodResolver(perfilSchema),
    defaultValues: { nombre: '', correo: '', password: '' },
  });

  useEffect(() => {
    if (perfilQuery.data) {
      form.reset({
        nombre: textoLegible(perfilQuery.data.nombre),
        correo: perfilQuery.data.correo,
        password: '',
      });
    }
  }, [perfilQuery.data, form]);

  const actualizarMutation = useMutation({
    mutationFn: async (values: PerfilFormValues) => {
      if (!perfilQuery.data) throw new Error('Perfil no cargado');
      return actualizarUsuarioApi(perfilQuery.data.id, {
        nombre: values.nombre,
        correo: values.correo,
        ...(values.password ? { password: values.password } : {}),
      });
    },
    onSuccess: async () => {
      setMensajeExito('Perfil actualizado correctamente en el servidor.');
      form.setValue('password', '');
      await perfilQuery.refetch();
      await refrescarPerfil();
    },
  });

  if (perfilQuery.isLoading) {
    return <Skeleton className="h-72 w-full max-w-2xl" />;
  }

  const u = perfilQuery.data;

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Mi Perfil</h1>
        <p className="text-sm text-slate-500">
          Información de sesión consultada desde <code className="font-mono">/api/auth/perfil</code>.
        </p>
      </div>

      <ApiErrorBanner error={perfilQuery.error} />

      {u && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <UserCheck className="h-5 w-5 text-blue-600" />
                <CardTitle>{textoLegible(u.nombre)}</CardTitle>
              </div>
              <Badge variant={BADGE_ROL[u.rol]}>
                <Shield className="h-3.5 w-3.5" />
                {u.rol}
              </Badge>
            </div>
            <CardDescription>
              ID #{u.id} · Cuenta registrada: {formatearFechaHora(u.created_at)}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {mensajeExito && <Alert variant="success">{mensajeExito}</Alert>}
            <ApiErrorBanner error={actualizarMutation.error} />

            <form
              onSubmit={form.handleSubmit((vals) => {
                setMensajeExito(null);
                actualizarMutation.mutate(vals);
              })}
              className="space-y-4"
            >
              <div>
                <Label htmlFor="perfil-nombre">Nombre</Label>
                <Input id="perfil-nombre" {...form.register('nombre')} />
                {form.formState.errors.nombre && (
                  <p className="mt-1 text-xs text-red-600">{form.formState.errors.nombre.message}</p>
                )}
              </div>

              <div>
                <Label htmlFor="perfil-correo">Correo electrónico</Label>
                <Input id="perfil-correo" type="email" {...form.register('correo')} />
                {form.formState.errors.correo && (
                  <p className="mt-1 text-xs text-red-600">{form.formState.errors.correo.message}</p>
                )}
              </div>

              <div>
                <Label htmlFor="perfil-password">Nueva contraseña (opcional)</Label>
                <Input
                  id="perfil-password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Dejar en blanco para conservar la contraseña actual"
                  {...form.register('password')}
                />
                {form.formState.errors.password && (
                  <p className="mt-1 text-xs text-red-600">
                    {form.formState.errors.password.message}
                  </p>
                )}
              </div>

              <div className="flex justify-end">
                <Button type="submit" cargando={actualizarMutation.isPending}>
                  Guardar cambios
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
