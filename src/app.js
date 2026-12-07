// src/app.js
// Configura Express y los middlewares (sin arrancar el servidor)

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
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

// Semana 14 — Hardening de seguridad:
// 1. CORS con lista blanca estricta desde variable de entorno (nunca '*')
const origenesPermitidos = (
  process.env.ORIGENES_PERMITIDOS ?? 'http://localhost:3600,http://localhost:3601,http://localhost:5173'
)
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: origenesPermitidos,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// 2. Helmet: cabeceras HTTP de seguridad (oculta X-Powered-By, X-Content-Type-Options: nosniff, HSTS, etc.)
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'", 'ws:', 'wss:'],
      },
    },
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// Nota de arquitectura (Semana 14): express-rate-limit vive en el API Gateway (servicios/gateway)
// y NO se habilita "trust proxy" en el Core para impedir evasión falsificando X-Forwarded-For.

// Middlewares globales
app.use(morgan('dev')); // Logger
app.use(express.json({ limit: '100kb' })); // Parseo automático de JSON con límite contra abuso de memoria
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
