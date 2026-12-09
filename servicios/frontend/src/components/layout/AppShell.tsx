// src/components/layout/AppShell.tsx — Layout SaaS profesional con Sidebar responsive, Header de usuario y Monitor Socket.IO
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Building2,
  CalendarCheck2,
  Car,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  ParkingSquare,
  Radio,
  ShieldCheck,
  UserCircle2,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import { Badge, Button } from '@/components/ui/primitives';
import { cn, textoLegible } from '@/lib/utils';
import { BADGE_ROL } from '@/lib/roles';
import { esPersonal } from '@/components/layout/ProtectedRoute';
import { NotificacionesMenu, presentacionNotificacion } from '@/components/layout/NotificacionesMenu';

interface ItemNavegacion {
  to: string;
  etiqueta: string;
  icono: React.ElementType;
  seccion: string;
}

const MENU_ADMIN: ItemNavegacion[] = [
  { seccion: 'Analítica', to: '/admin/dashboard', etiqueta: 'Dashboard', icono: LayoutDashboard },
  { seccion: 'Analítica', to: '/admin/reportes', etiqueta: 'Reportes del Día', icono: BarChart3 },
  { seccion: 'Operaciones', to: '/admin/operaciones', etiqueta: 'Portería e Ingresos/Salidas', icono: Activity },
  { seccion: 'Operaciones', to: '/admin/reservas', etiqueta: 'Gestión de Reservas', icono: CalendarCheck2 },
  { seccion: 'Administración', to: '/admin/espacios', etiqueta: 'Espacios', icono: ParkingSquare },
  { seccion: 'Administración', to: '/admin/tarifas', etiqueta: 'Tarifas y USD', icono: CreditCard },
  { seccion: 'Administración', to: '/admin/vehiculos', etiqueta: 'Vehículos', icono: Car },
  { seccion: 'Administración', to: '/admin/usuarios', etiqueta: 'Usuarios y Roles', icono: Users },
  { seccion: 'Cuenta', to: '/perfil', etiqueta: 'Mi Perfil', icono: UserCircle2 },
];

// Operador de portería: lo que el backend le permite (reservas, ingresos/salidas, cobros y reporte del día)
const MENU_OPERADOR: ItemNavegacion[] = [
  { seccion: 'Operaciones', to: '/admin/operaciones', etiqueta: 'Portería e Ingresos/Salidas', icono: Activity },
  { seccion: 'Operaciones', to: '/admin/reservas', etiqueta: 'Reservas', icono: CalendarCheck2 },
  { seccion: 'Analítica', to: '/admin/reportes', etiqueta: 'Reporte del Día', icono: BarChart3 },
  { seccion: 'Cuenta', to: '/perfil', etiqueta: 'Mi Perfil', icono: UserCircle2 },
];

const MENU_CLIENTE: ItemNavegacion[] = [
  { seccion: 'Parqueadero', to: '/cliente/espacios', etiqueta: 'Espacios y Tarifas', icono: ParkingSquare },
  { seccion: 'Parqueadero', to: '/cliente/reservas', etiqueta: 'Mis Reservas', icono: CalendarCheck2 },
  { seccion: 'Parqueadero', to: '/cliente/vehiculos', etiqueta: 'Mis Vehículos', icono: Car },
  { seccion: 'Comunicación', to: '/cliente/cabina', etiqueta: 'Aviso a Portería', icono: MessageSquare },
  { seccion: 'Cuenta', to: '/perfil', etiqueta: 'Mi Perfil', icono: UserCircle2 },
];

export function AppShell() {
  const { usuario, cerrarSesion } = useAuth();
  const { conectado, socketId, eventos, avisoReciente, descartarAviso, limpiarEventos, noLeidas } =
    useSocket();
  const navigate = useNavigate();

  const [sidebarMovilAbierto, setSidebarMovilAbierto] = useState(false);
  const [monitorSocketAbierto, setMonitorSocketAbierto] = useState(false);
  const [notificacionesAbiertas, setNotificacionesAbiertas] = useState(false);
  const [cerrandoSesion, setCerrandoSesion] = useState(false);

  const items =
    usuario?.rol === 'administrador'
      ? MENU_ADMIN
      : usuario?.rol === 'operador'
        ? MENU_OPERADOR
        : MENU_CLIENTE;
  const secciones = Array.from(new Set(items.map((i) => i.seccion)));

  // Contador de no leídas en el título de la pestaña, p. ej. "(2) ParkControl…", para notarlo desde otra pestaña
  useEffect(() => {
    const tituloBase = document.title.replace(/^\(\d+\+?\) /, '');
    document.title = noLeidas > 0 ? `(${noLeidas > 9 ? '9+' : noLeidas}) ${tituloBase}` : tituloBase;
  }, [noLeidas]);

  useEffect(
    () => () => {
      document.title = document.title.replace(/^\(\d+\+?\) /, '');
    },
    []
  );

  const manejarLogout = async () => {
    setCerrandoSesion(true);
    await cerrarSesion();
    setCerrandoSesion(false);
    navigate('/login', { replace: true });
  };

  const renderContenidoSidebar = () => (
    <div className="flex h-full flex-col justify-between bg-white">
      <div>
        <div className="flex h-16 items-center gap-3 border-b border-slate-200 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs">
            <Building2 className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <p className="text-sm font-bold tracking-tight text-slate-900">ParkControl</p>
            <p className="text-[11px] font-medium text-slate-500">Gestión de Parqueaderos</p>
          </div>
        </div>

        <nav className="space-y-5 p-4">
          {secciones.map((seccion) => (
            <div key={seccion}>
              <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {seccion}
              </p>
              <div className="space-y-1">
                {items
                  .filter((i) => i.seccion === seccion)
                  .map((item) => {
                    const Icono = item.icono;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        onClick={() => setSidebarMovilAbierto(false)}
                        className={({ isActive }) =>
                          cn(
                            'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                            isActive
                              ? 'bg-blue-50 text-blue-700'
                              : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                          )
                        }
                      >
                        <Icono className="h-4 w-4 shrink-0" />
                        <span>{item.etiqueta}</span>
                      </NavLink>
                    );
                  })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      <div className="border-t border-slate-200 p-4">
        <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
          <div className="flex items-center gap-2 font-semibold text-slate-800">
            <ShieldCheck className="h-4 w-4 text-blue-600" />
            <span>Rol verificado por JWT</span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            Sala Socket.IO:{' '}
            <code className="font-mono text-slate-700">
              {esPersonal(usuario?.rol)
                ? `usuario:${usuario?.id} + operadores`
                : `usuario:${usuario?.id}`}
            </code>
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Sidebar escritorio */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-slate-200 bg-white lg:block">
        {renderContenidoSidebar()}
      </aside>

      {/* Sidebar móvil / tablet */}
      {sidebarMovilAbierto && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setSidebarMovilAbierto(false)}
          />
          <aside className="relative z-50 flex w-72 max-w-[85vw] flex-col border-r border-slate-200 bg-white">
            <button
              type="button"
              onClick={() => setSidebarMovilAbierto(false)}
              className="absolute right-3 top-4 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              aria-label="Cerrar menú"
            >
              <X className="h-5 w-5" />
            </button>
            {renderContenidoSidebar()}
          </aside>
        </div>
      )}

      {/* Contenedor principal */}
      <div className="lg:pl-64 flex min-h-screen flex-col">
        {/* Header */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarMovilAbierto(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden cursor-pointer"
              aria-label="Abrir navegación"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setMonitorSocketAbierto(true)}
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              title={socketId ? `socket.id: ${socketId}` : 'Ver eventos Socket.IO'}
            >
              <span
                className={cn(
                  'h-2 w-2 rounded-full',
                  conectado ? 'bg-emerald-500' : 'bg-amber-500'
                )}
              />
              <span>{conectado ? 'Tiempo real conectado' : 'Socket desconectado'}</span>
              {eventos.length > 0 && (
                <span className="rounded-full bg-blue-100 px-1.5 py-0.2 text-[10px] font-semibold text-blue-700">
                  {eventos.length}
                </span>
              )}
            </button>
          </div>

          <div className="flex items-center gap-3">
            <NotificacionesMenu
              abierto={notificacionesAbiertas}
              onAbrir={() => setNotificacionesAbiertas(true)}
              onCerrar={() => setNotificacionesAbiertas(false)}
            />
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-slate-900 leading-tight">
                {textoLegible(usuario?.nombre)}
              </p>
              <p className="text-xs text-slate-500">{usuario?.correo}</p>
            </div>
            <Badge variant={BADGE_ROL[usuario?.rol ?? 'cliente']}>
              {usuario?.rol}
            </Badge>
            <Button
              variant="outline"
              size="sm"
              onClick={manejarLogout}
              cargando={cerrandoSesion}
              title="Cerrar sesión"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Salir</span>
            </Button>
          </div>
        </header>

        {/* Contenido de la ruta activa */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Drawer lateral de Monitor Socket.IO */}
      {monitorSocketAbierto && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-900/30"
            onClick={() => setMonitorSocketAbierto(false)}
          />
          <div className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 p-4">
              <div className="flex items-center gap-2">
                <Radio className="h-4 w-4 text-blue-600" />
                <h2 className="text-sm font-semibold text-slate-900">Eventos Socket.IO en Vivo</h2>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" onClick={limpiarEventos}>
                  Limpiar
                </Button>
                <button
                  type="button"
                  onClick={() => setMonitorSocketAbierto(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {eventos.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-500">
                  Aún no han llegado eventos en tiempo real en esta sesión.
                </p>
              ) : (
                eventos.map((ev) => (
                  <div
                    key={ev.uid}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <Badge variant="default" className="font-mono text-[10px]">
                        {ev.evento}
                      </Badge>
                      <span className="text-[11px] text-slate-400 font-mono">{ev.timestamp}</span>
                    </div>
                    <p className="text-slate-700 font-medium">{ev.descripcion}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Notificación flotante de evento Socket.IO */}
      {avisoReciente && (
        <div className="fixed bottom-5 right-5 z-40 max-w-sm rounded-xl border border-blue-200 bg-white p-4 shadow-lg">
          <div className="flex items-start justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                descartarAviso();
                setNotificacionesAbiertas(true);
              }}
              className="flex items-start gap-2.5 text-left cursor-pointer"
              title="Ver todas las notificaciones"
            >
              <Radio className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                  {presentacionNotificacion(avisoReciente.evento).titulo}
                </p>
                <p className="mt-0.5 text-xs text-slate-700">{avisoReciente.descripcion}</p>
                <p className="mt-1 text-[11px] font-medium text-blue-600">Ver notificaciones</p>
              </div>
            </button>
            <button
              type="button"
              onClick={descartarAviso}
              className="text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
