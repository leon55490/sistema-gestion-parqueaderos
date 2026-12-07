// src/App.tsx — Árbol de rutas con protección según roles reales ('cliente' y 'administrador')
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { AppShell } from '@/components/layout/AppShell';
import { ProtectedRoute, rutaInicioPorRol } from '@/components/layout/ProtectedRoute';
import { AuthPage } from '@/pages/auth/AuthPage';
import { PerfilPage } from '@/pages/shared/PerfilPage';
import { ClienteEspaciosPage } from '@/pages/cliente/ClienteEspaciosPage';
import { ClienteReservasPage } from '@/pages/cliente/ClienteReservasPage';
import { ClienteVehiculosPage } from '@/pages/cliente/ClienteVehiculosPage';
import { ClienteCabinaPage } from '@/pages/cliente/ClienteCabinaPage';
import { AdminDashboardPage } from '@/pages/admin/AdminDashboardPage';
import { AdminReportesPage } from '@/pages/admin/AdminReportesPage';
import { AdminOperacionesPage } from '@/pages/admin/AdminOperacionesPage';
import { AdminReservasPage } from '@/pages/admin/AdminReservasPage';
import { AdminEspaciosPage } from '@/pages/admin/AdminEspaciosPage';
import { AdminTarifasPage } from '@/pages/admin/AdminTarifasPage';
import { AdminVehiculosPage } from '@/pages/admin/AdminVehiculosPage';
import { AdminUsuariosPage } from '@/pages/admin/AdminUsuariosPage';

function RedireccionRaiz() {
  const { usuario } = useAuth();
  if (!usuario) return <Navigate to="/login" replace />;
  return <Navigate to={rutaInicioPorRol(usuario.rol)} replace />;
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<AuthPage />} />

        <Route
          element={
            <ProtectedRoute>
              <AppShell />
            </ProtectedRoute>
          }
        >
          {/* Compartido */}
          <Route path="/perfil" element={<PerfilPage />} />

          {/* Portal Cliente */}
          <Route path="/cliente/espacios" element={<ClienteEspaciosPage />} />
          <Route path="/cliente/reservas" element={<ClienteReservasPage />} />
          <Route path="/cliente/vehiculos" element={<ClienteVehiculosPage />} />
          <Route path="/cliente/cabina" element={<ClienteCabinaPage />} />

          {/* Administración y Operaciones (rol administrador) */}
          <Route
            path="/admin/dashboard"
            element={
              <ProtectedRoute rolesPermitidos={['administrador']}>
                <AdminDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/reportes"
            element={
              <ProtectedRoute rolesPermitidos={['administrador', 'operador']}>
                <AdminReportesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/operaciones"
            element={
              <ProtectedRoute rolesPermitidos={['administrador', 'operador']}>
                <AdminOperacionesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/reservas"
            element={
              <ProtectedRoute rolesPermitidos={['administrador', 'operador']}>
                <AdminReservasPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/espacios"
            element={
              <ProtectedRoute rolesPermitidos={['administrador']}>
                <AdminEspaciosPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/tarifas"
            element={
              <ProtectedRoute rolesPermitidos={['administrador']}>
                <AdminTarifasPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/vehiculos"
            element={
              <ProtectedRoute rolesPermitidos={['administrador']}>
                <AdminVehiculosPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/usuarios"
            element={
              <ProtectedRoute rolesPermitidos={['administrador']}>
                <AdminUsuariosPage />
              </ProtectedRoute>
            }
          />
        </Route>

        <Route path="/" element={<RedireccionRaiz />} />
        <Route path="*" element={<RedireccionRaiz />} />
      </Routes>
    </BrowserRouter>
  );
}
