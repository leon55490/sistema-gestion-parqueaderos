// src/server.js — Punto de entrada: comparte el mismo servidor HTTP entre Express y Socket.IO
// Semana 10: el servidor HTTP se crea con node:http para que Express atienda REST y Socket.IO atienda /socket.io/

import http from 'node:http';
import app from './app.js';
import { iniciarTiempoReal } from './tiemporeal.js';
import { iniciarVencimientoReservas } from './vencimientoReservas.js';

const servidor = http.createServer(app); // Express atiende las peticiones HTTP…
iniciarTiempoReal(servidor);             // …y Socket.IO atiende las conexiones /socket.io/ del MISMO servidor

const PUERTO = process.env.PORT || 3000;

servidor.listen(PUERTO, () => {
  console.log('╔═══════════════════════════════════════════════════╗');
  console.log('║  Sistema de Gestión de Parqueaderos               ║');
  console.log('║  API REST + Tiempo Real (Socket.IO) + Prisma      ║');
  console.log(`║  Servidor en http://localhost:${PUERTO}                ║`);
  console.log('╚═══════════════════════════════════════════════════╝');
  console.log('');
  console.log('Demostración Tiempo Real (Semana 10):');
  console.log(`  Swagger / OpenAPI:  http://localhost:${PUERTO}/api-docs`);
  console.log(`  Cliente en vivo:    http://localhost:${PUERTO}/cliente.html`);
  console.log(`  Panel operadores:   http://localhost:${PUERTO}/admin.html`);
  console.log('');
  console.log('Endpoints disponibles:');
  console.log('  Autenticación:');
  console.log('    POST   /api/auth/registro          → registrarse');
  console.log('    POST   /api/auth/login             → iniciar sesión');
  console.log('    GET    /api/auth/perfil            → ver perfil propio (Bearer token)');
  console.log('    POST   /api/auth/logout            → cerrar sesión (revoca el token)');
  console.log('  Usuarios:');
  console.log('    GET    /api/usuarios               → listar usuarios (solo admin)');
  console.log('    GET    /api/usuarios/:id           → ver usuario por ID');
  console.log('    POST   /api/usuarios               → crear usuario (solo admin)');
  console.log('    PUT    /api/usuarios/:id           → actualizar usuario (propio o admin)');
  console.log('    DELETE /api/usuarios/:id           → eliminar usuario (solo admin)');
  console.log('  Vehículos:');
  console.log('    GET    /api/vehiculos              → listar todos (solo admin)');
  console.log('    GET    /api/vehiculos/mios         → listar mis vehículos');
  console.log('    GET    /api/vehiculos/:id          → ver uno (dueño o admin)');
  console.log('    POST   /api/vehiculos              → registrar vehículo');
  console.log('    PUT    /api/vehiculos/:id          → actualizar (dueño o admin)');
  console.log('    DELETE /api/vehiculos/:id          → eliminar (dueño o admin)');
  console.log('  Espacios:');
  console.log('    GET    /api/espacios               → listar todos');
  console.log('    GET    /api/espacios/tarifas-usd   → tarifas en COP y USD (API externa)');
  console.log('    GET    /api/espacios/:id           → ver uno');
  console.log('    GET    /api/espacios/:id/tarifa-usd→ tarifa del espacio en USD (API externa)');
  console.log('    POST   /api/espacios               → crear (solo admin)');
  console.log('    PUT    /api/espacios/:id           → actualizar (solo admin)');
  console.log('    DELETE /api/espacios/:id           → eliminar (solo admin)');
  console.log('  Tarifas:');
  console.log('    GET    /api/tarifas                → listar tarifas');
  console.log('    GET    /api/tarifas/:id            → ver tarifa por ID');
  console.log('    POST   /api/tarifas                → crear tarifa (solo admin)');
  console.log('    PUT    /api/tarifas/:id            → actualizar tarifa (solo admin)');
  console.log('    DELETE /api/tarifas/:id            → eliminar tarifa (solo admin)');
  console.log('  Reservas:');
  console.log('    GET    /api/reservas               → listar con filtros y paginación');
  console.log('    GET    /api/reservas/mias          → listar mis reservas');
  console.log('    GET    /api/reservas/:id           → ver detalle con include/select');
  console.log('    GET    /api/reservas/:id/recibo-usd→ valor de reserva en USD (API externa)');
  console.log('    POST   /api/reservas               → crear con $transaction + correo + socket');
  console.log('    POST   /api/reservas/:id/foto-placa→ subir foto de placa al ingresar (Multer)');
  console.log('    POST   /api/reservas/:id/salida    → registrar salida + recibo + socket');
  console.log('    PATCH  /api/reservas/:id/estado    → cambiar estado de reserva (admin u operador)');
  console.log('    PATCH  /api/reservas/:id/cancelar  → cancelar reserva (dueño o admin)');
  console.log('    PUT    /api/reservas/:id           → actualizar reserva activa, incluso espacios (dueño o admin)');
  console.log('    DELETE /api/reservas/:id           → eliminar reserva cancelada (solo admin)');
  console.log('  Reportes (Redis caché):');
  console.log('    GET    /api/reportes/recaudo-dia   → recaudo y ocupación del día (admin u operador)');
  console.log('    GET    /api/reportes/recaudo       → histórico por rango ?desde&hasta (solo admin)');
  console.log('');

  // Cancela automáticamente las reservas cuyo vehículo no llegó dentro de la tolerancia
  iniciarVencimientoReservas();
});
