// src/pages/auth/AuthPage.tsx — Inicio de sesión y Registro de clientes contra /api/auth/login y /api/auth/registro
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Building2, Lock, Mail, User as UserIcon } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { rutaInicioPorRol } from '@/components/layout/ProtectedRoute';
import {
  ApiErrorBanner,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
} from '@/components/ui/primitives';

const loginSchema = z.object({
  correo: z.string().trim().min(1, 'Ingresa tu correo').email('Formato de correo inválido'),
  password: z.string().min(1, 'Ingresa tu contraseña'),
});

const registroSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(1, 'El nombre es obligatorio')
    .max(80, 'Máximo 80 caracteres'),
  correo: z.string().trim().min(1, 'El correo es obligatorio').email('Formato de correo inválido'),
  password: z
    .string()
    .min(6, 'Mínimo 6 caracteres')
    .max(128, 'Máximo 128 caracteres'),
});

type LoginFormValues = z.infer<typeof loginSchema>;
type RegistroFormValues = z.infer<typeof registroSchema>;

export function AuthPage() {
  const { usuario, iniciarSesion, registrarCuenta } = useAuth();
  const navigate = useNavigate();

  const [modo, setModo] = useState<'login' | 'registro'>('login');
  const [errorApi, setErrorApi] = useState<unknown>(null);

  const loginForm = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { correo: '', password: '' },
  });

  const registroForm = useForm<RegistroFormValues>({
    resolver: zodResolver(registroSchema),
    defaultValues: { nombre: '', correo: '', password: '' },
  });

  if (usuario) {
    return <Navigate to={rutaInicioPorRol(usuario.rol)} replace />;
  }

  const onSubmitLogin = async (values: LoginFormValues) => {
    setErrorApi(null);
    try {
      const u = await iniciarSesion(values.correo, values.password);
      navigate(rutaInicioPorRol(u.rol), { replace: true });
    } catch (err) {
      setErrorApi(err);
    }
  };

  const onSubmitRegistro = async (values: RegistroFormValues) => {
    setErrorApi(null);
    try {
      const u = await registrarCuenta(values.nombre, values.correo, values.password);
      navigate(rutaInicioPorRol(u.rol), { replace: true });
    } catch (err) {
      setErrorApi(err);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
            <Building2 className="h-6 w-6" />
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">ParkControl</h1>
          <p className="mt-1 text-sm text-slate-500">
            Sistema de Gestión y Reserva de Parqueaderos
          </p>
        </div>

        <Card>
          <CardHeader className="pb-4">
            <div className="grid grid-cols-2 rounded-lg bg-slate-100 p-1 mb-3">
              <button
                type="button"
                onClick={() => {
                  setModo('login');
                  setErrorApi(null);
                }}
                className={`rounded-md py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  modo === 'login'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                onClick={() => {
                  setModo('registro');
                  setErrorApi(null);
                }}
                className={`rounded-md py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  modo === 'registro'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Crear cuenta cliente
              </button>
            </div>

            <CardTitle>
              {modo === 'login' ? 'Accede a tu cuenta' : 'Registro de nuevo cliente'}
            </CardTitle>
            <CardDescription>
              {modo === 'login'
                ? 'Ingresa tus credenciales para acceder según tu rol asignado por el servidor.'
                : 'El registro público asigna automáticamente el rol cliente en el backend.'}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <ApiErrorBanner error={errorApi} />

            {modo === 'login' ? (
              <form onSubmit={loginForm.handleSubmit(onSubmitLogin)} className="space-y-4" noValidate>
                <div>
                  <Label htmlFor="login-correo">Correo electrónico</Label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <Input
                      id="login-correo"
                      type="email"
                      autoComplete="email"
                      placeholder="usuario@ejemplo.com"
                      className="pl-9"
                      {...loginForm.register('correo')}
                    />
                  </div>
                  {loginForm.formState.errors.correo && (
                    <p className="mt-1 text-xs text-red-600">
                      {loginForm.formState.errors.correo.message}
                    </p>
                  )}
                </div>

                <div>
                  <Label htmlFor="login-password">Contraseña</Label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <Input
                      id="login-password"
                      type="password"
                      autoComplete="current-password"
                      placeholder="••••••••"
                      className="pl-9"
                      {...loginForm.register('password')}
                    />
                  </div>
                  {loginForm.formState.errors.password && (
                    <p className="mt-1 text-xs text-red-600">
                      {loginForm.formState.errors.password.message}
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  className="w-full"
                  cargando={loginForm.formState.isSubmitting}
                >
                  Iniciar sesión
                </Button>
              </form>
            ) : (
              <form
                onSubmit={registroForm.handleSubmit(onSubmitRegistro)}
                className="space-y-4"
                noValidate
              >
                <div>
                  <Label htmlFor="reg-nombre">Nombre completo</Label>
                  <div className="relative">
                    <UserIcon className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <Input
                      id="reg-nombre"
                      type="text"
                      autoComplete="name"
                      placeholder="Ej. Laura Martínez"
                      className="pl-9"
                      {...registroForm.register('nombre')}
                    />
                  </div>
                  {registroForm.formState.errors.nombre && (
                    <p className="mt-1 text-xs text-red-600">
                      {registroForm.formState.errors.nombre.message}
                    </p>
                  )}
                </div>

                <div>
                  <Label htmlFor="reg-correo">Correo electrónico</Label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <Input
                      id="reg-correo"
                      type="email"
                      autoComplete="email"
                      placeholder="laura@cliente.com"
                      className="pl-9"
                      {...registroForm.register('correo')}
                    />
                  </div>
                  {registroForm.formState.errors.correo && (
                    <p className="mt-1 text-xs text-red-600">
                      {registroForm.formState.errors.correo.message}
                    </p>
                  )}
                </div>

                <div>
                  <Label htmlFor="reg-password">Contraseña</Label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <Input
                      id="reg-password"
                      type="password"
                      autoComplete="new-password"
                      placeholder="Mínimo 6 caracteres"
                      className="pl-9"
                      {...registroForm.register('password')}
                    />
                  </div>
                  {registroForm.formState.errors.password && (
                    <p className="mt-1 text-xs text-red-600">
                      {registroForm.formState.errors.password.message}
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  className="w-full"
                  cargando={registroForm.formState.isSubmitting}
                >
                  Registrarme e ingresar
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
