// src/app.js
// Configura Express y los middlewares (sin arrancar el servidor)

import express from 'express';
import morgan from 'morgan';
import swaggerUi from 'swagger-ui-express';
import { prisma } from './db.js';
import { swaggerSpec } from './swagger.js';
import espaciosRouter from './routes/espacio.routes.js';
import tarifasRouter from './routes/tarifa.routes.js';
import authRouter from './routes/auth.routes.js';
import usuariosRouter from './routes/usuario.routes.js';
import vehiculosRouter from './routes/vehiculo.routes.js';
import reservasRouter from './routes/reserva.routes.js';
import reportesRouter from './routes/reporte.routes.js';
import { middlewareMantenimiento } from './middlewares/mantenimiento.js';
import { manejadorErrores } from './middlewares/errores.js';

const app = express();

// Soporte para serializar BigInt de PostgreSQL/Supabase en respuestas JSON
BigInt.prototype.toJSON = function () {
  return Number(this);
};

// CORS para permitir peticiones desde el frontend (Vite)
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-api-key');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

// Middlewares globales
app.use(morgan('dev')); // Logger
app.use(express.json()); // Parseo automático del body a JSON
// Semana 9: las fotos de las placas subidas al ingresar se sirven como archivos estáticos
app.use('/imagenes/placas', express.static('uploads/placas'));
// Semana 10: páginas de demostración de tiempo real (cliente.html, admin.html)
app.use(express.static('public'));

// Semana 11 (Reto 1): Health check del core verificando conexión real a PostgreSQL
// Va antes del middleware de mantenimiento para que el healthcheck de Docker siga respondiendo.
app.get('/salud', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ servicio: 'core', ok: true });
  } catch {
    res.status(503).json({ servicio: 'core', ok: false });
  }
});

// Documentación interactiva OpenAPI / Swagger UI (disponible en local, Gateway y producción)
app.get('/api-docs.json', (_req, res) => {
  res.json(swaggerSpec);
});
app.use(
  '/api-docs',
  swaggerUi.serve,
  swaggerUi.setup(swaggerSpec, {
    customSiteTitle: 'Swagger UI — Sistema de Gestión de Parqueaderos',
    swaggerOptions: {
      persistAuthorization: true,
    },
  })
);

// Reto 1: Middleware de mantenimiento (va antes de las rutas para bloquearlas si aplica)
app.use(middlewareMantenimiento);

// Rutas
app.get('/', (req, res) =>
  res.json({
    nombre: 'Sistema de Gestión de Parqueaderos API (Core)',
    version: '3.0 (Microservicios)',
    documentacion: '/api-docs',
  })
);
app.use('/api/auth', authRouter);
app.use('/api/usuarios', usuariosRouter);
app.use('/api/vehiculos', vehiculosRouter);
app.use('/api/espacios', espaciosRouter);
app.use('/api/tarifas', tarifasRouter);
app.use('/api/reservas', reservasRouter);
app.use('/api/reportes', reportesRouter);

// 404 por defecto
app.use((req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

// Middleware central de errores (siempre va de último)
app.use(manejadorErrores);

export default app;
