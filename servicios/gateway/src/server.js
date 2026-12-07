// servicios/gateway/src/server.js — API Gateway (puerto 3600: única puerta pública)
// Recibe todas las peticiones externas (REST, Multer multipart, estáticos y WebSocket) y las reenvía al core (:3601).
// Notificaciones (:3602) y Pagos (:3603) NO se exponen aquí: desde afuera no existen.
import 'dotenv/config';
import express from 'express';
import morgan from 'morgan';
import { createProxyMiddleware } from 'http-proxy-middleware';

const CORE = process.env.CORE_URL ?? 'http://localhost:3601';
const NOTIFICACIONES = process.env.NOTIFICACIONES_URL ?? 'http://localhost:3602';
const PAGOS = process.env.PAGOS_URL ?? 'http://localhost:3603';

const app = express();
app.use(morgan('dev'));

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

const PUERTO = process.env.PORT ?? 3600;
const servidor = app.listen(PUERTO, (error) => {
  if (error) throw error;
  console.log(`Gateway Parqueaderos en http://localhost:${PUERTO} → core en ${CORE}`);
});

// Entregar el upgrade HTTP 101 Switching Protocols al proxy para que Socket.IO funcione por WebSocket real
servidor.on('upgrade', haciaCore.upgrade);
