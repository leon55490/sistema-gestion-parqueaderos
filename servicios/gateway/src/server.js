// servicios/gateway/src/server.js — API Gateway (puerto 3600: única puerta pública)
// Recibe todas las peticiones externas (REST, Multer multipart, estáticos y WebSocket) y las reenvía al core (:3601).
// Notificaciones (:3602) y Pagos (:3603) NO se exponen aquí: desde afuera no existen.
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import morgan from 'morgan';
import { createProxyMiddleware } from 'http-proxy-middleware';

const CORE = process.env.CORE_URL ?? 'http://localhost:3601';
const NOTIFICACIONES = process.env.NOTIFICACIONES_URL ?? 'http://localhost:3602';
const PAGOS = process.env.PAGOS_URL ?? 'http://localhost:3603';

const app = express();

// Si el Gateway corre detrás del balanceador TLS de Render/Railway, permite 1 salto controlado
if (process.env.TRUST_PROXY === '1') {
  app.set('trust proxy', 1);
}

// Semana 14 — Hardening en la frontera pública (API Gateway):
// 1. CORS con lista blanca por variable de entorno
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

// 2. Helmet: cabeceras de seguridad HTTP (oculta X-Powered-By, evita MIME sniffing, HSTS, etc.)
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

app.use(morgan('dev'));

// 3. Rate limiting en el API Gateway (y NO en el Core, evitando spoofing de X-Forwarded-For):
const limitadorGlobal = rateLimit({
  windowMs: 60 * 1000, // ventana de 1 minuto
  max: 300, // máximo 300 peticiones por IP en la ventana
  standardHeaders: true, // headers RateLimit-* informativos
  legacyHeaders: false,
  message: { error: 'Demasiadas peticiones, intenta en un minuto' },
});
app.use(limitadorGlobal);

// 4. Rate limiting ESTRICTO para login: frena fuerza bruta de contraseñas (intentos 1-10 pasan, 11+ -> 429)
const limitadorLogin = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 10, // máximo 10 intentos de login por IP
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiados intentos de login, intenta en 15 minutos' },
});
app.use('/api/auth/login', limitadorLogin);

// OJO: NO usar express.json() en el gateway. Un proxy reenvía el stream tal cual llega
// (tanto JSON como multipart/form-data de la foto de la placa).
const haciaCore = createProxyMiddleware({
  target: CORE,
  changeOrigin: true,
  pathFilter: ['/api', '/api-docs', '/api-docs.json', '/socket.io', '/imagenes', '/cliente.html', '/admin.html'],
});
app.use(haciaCore);

// Salud distribuida del sistema (Promise.allSettled + timeout de 2 s)
async function consultarSalud(url) {
  const r = await fetch(`${url}/salud`, { signal: AbortSignal.timeout(2000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return 'ok';
}

app.get('/salud', async (_req, res) => {
  const [core, notificaciones, pagos] = await Promise.allSettled([
    consultarSalud(CORE),
    consultarSalud(NOTIFICACIONES),
    consultarSalud(PAGOS),
  ]);

  const servicios = {
    core: core.status === 'fulfilled' ? 'ok' : 'caido',
    notificaciones: notificaciones.status === 'fulfilled' ? 'ok' : 'caido',
    pagos: pagos.status === 'fulfilled' ? 'ok' : 'caido',
  };

  const todosOk = Object.values(servicios).every((s) => s === 'ok');
  res.status(todosOk ? 200 : 503).json({ gateway: 'ok', servicios });
});

app.get('/', (_req, res) =>
  res.json({
    gateway: 'Sistema de Gestión de Parqueaderos',
    reenvia_a: CORE,
    documentacion: '/api-docs',
  })
);
app.use((_req, res) => res.status(404).json({ error: 'Ruta no encontrada en el gateway' }));

if (process.env.NO_LISTEN !== 'true') {
  const PUERTO = process.env.PORT ?? 3600;
  const servidor = app.listen(PUERTO, (error) => {
    if (error) throw error;
    console.log(`Gateway Parqueaderos en http://localhost:${PUERTO} → core en ${CORE}`);
  });

  // Entregar el upgrade HTTP 101 Switching Protocols al proxy para que Socket.IO funcione por WebSocket real
  servidor.on('upgrade', haciaCore.upgrade);
}

export default app;
