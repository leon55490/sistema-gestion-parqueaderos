// src/components/layout/ProtectedRoute.tsx — Protección de rutas en cliente y redirección según el rol real del backend
// Nota de seguridad: esta guarda mejora la UX, pero el API Gateway y el Core autorizan cada operación en el servidor.
import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import type { RolUsuario } from '@/types/api';

export function rutaInicioPorRol(rol: RolUsuario): string {
  if (rol === 'administrador') return '/admin/dashboard';
  if (rol === 'operador') return '/admin/operaciones';
  return '/cliente/espacios';
}

// Personal del parqueadero según el backend (sala Socket.IO "operadores")
export function esPersonal(rol: RolUsuario | null | undefined): boolean {
  return rol === 'administrador' || rol === 'operador';
}

export function ProtectedRoute({
  children,
  rolesPermitidos,
}: {
  children: React.ReactNode;
  rolesPermitidos?: RolUsuario[];
}) {
  const { usuario, inicializando } = useAuth();
  const location = useLocation();

  if (inicializando) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 text-slate-600">
        <Loader2 className="h-7 w-7 animate-spin text-blue-600" />
        <p className="text-sm font-medium">Verificando sesión con el API Gateway…</p>
      </div>
    );
  }

  if (!usuario) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (rolesPermitidos && !rolesPermitidos.includes(usuario.rol)) {
    return <Navigate to={rutaInicioPorRol(usuario.rol)} replace />;
  }

  return <>{children}</>;
}
