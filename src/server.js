// server.js — Punto de entrada: arranca el servidor HTTP
// Separar app.js de server.js es una buena práctica:
// app.js define QUÉ hace el servidor, server.js define DÓNDE escucha.

import app from './app.js';

const PUERTO = process.env.PORT || 3000;

app.listen(PUERTO, () => {
  console.log('╔═══════════════════════════════════════════════════╗');
  console.log('║  Sistema de Gestión de Parqueaderos               ║');
  console.log('║  API REST con Express + Prisma + Supabase         ║');
  console.log(`║  Servidor escuchando en http://localhost:${PUERTO}      ║`);
  console.log('╚═══════════════════════════════════════════════════╝');
  console.log('');
  console.log('Endpoints disponibles:');
  console.log('  Autenticación:');
  console.log('    POST   /api/auth/registro         → registrarse');
  console.log('    POST   /api/auth/login            → iniciar sesión');
  console.log('    GET    /api/auth/perfil           → ver perfil propio (Bearer token)');
  console.log('    POST   /api/auth/logout           → cerrar sesión');
  console.log('  Usuarios:');
  console.log('    GET    /api/usuarios              → listar usuarios (solo admin)');
  console.log('    GET    /api/usuarios/:id          → ver usuario por ID');
  console.log('  Vehículos:');
  console.log('    GET    /api/vehiculos             → listar todos (solo admin)');
  console.log('    GET    /api/vehiculos/mios        → listar mis vehículos');
  console.log('    GET    /api/vehiculos/:id         → ver uno (dueño o admin)');
  console.log('    POST   /api/vehiculos             → registrar vehículo');
  console.log('    PUT    /api/vehiculos/:id         → actualizar (dueño o admin)');
  console.log('    DELETE /api/vehiculos/:id         → eliminar (dueño o admin)');
  console.log('  Espacios:');
  console.log('    GET    /api/espacios               → listar todos');
  console.log('    GET    /api/espacios/tarifas-usd   → tarifas en COP y USD (API externa)');
  console.log('    GET    /api/espacios/:id           → ver uno');
  console.log('    GET    /api/espacios/:id/tarifa-usd→ tarifa del espacio en USD (API externa)');
  console.log('    POST   /api/espacios               → crear (solo admin)');
  console.log('    PUT    /api/espacios/:id           → actualizar (solo admin)');
  console.log('    DELETE /api/espacios/:id           → eliminar (solo admin)');
  console.log('  Reservas:');
  console.log('    GET    /api/reservas               → listar con filtros y paginación');
  console.log('    GET    /api/reservas/mias          → listar mis reservas');
  console.log('    GET    /api/reservas/:id           → ver detalle con include/select');
  console.log('    GET    /api/reservas/:id/recibo-usd→ valor de reserva en USD (API externa)');
  console.log('    POST   /api/reservas               → crear con $transaction + correo Ethereal');
  console.log('    POST   /api/reservas/:id/foto-placa→ subir foto de placa al ingresar (Multer)');
  console.log('    POST   /api/reservas/:id/salida    → registrar salida + recibo por correo');
  console.log('    PATCH  /api/reservas/:id/estado    → cambiar estado de reserva');
  console.log('');
});
