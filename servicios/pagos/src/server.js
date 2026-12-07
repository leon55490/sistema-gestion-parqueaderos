// servicios/pagos/src/server.js — pasarela de pagos SIMULADA para salida del parqueadero (puerto 3603)
import 'dotenv/config';
import express from 'express';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));

app.get('/salud', (_req, res) => res.json({ servicio: 'pagos', ok: true }));

// Solo el core puede ordenar cobros o reembolsos
app.use((req, res, next) => {
  if (!process.env.TOKEN_INTERNO || req.headers['x-servicio-token'] !== process.env.TOKEN_INTERNO) {
    return res.status(401).json({ error: 'Servicio no autorizado' });
  }
  next();
});

const transacciones = new Map();
const esperar = (ms) => new Promise((resolver) => setTimeout(resolver, ms));

app.post('/pagos/cobrar', async (req, res) => {
  const { monto, referencia } = req.body ?? {};
  if (!Number.isInteger(monto) || monto <= 0 || !referencia) {
    return res.status(400).json({ error: 'monto (entero positivo) y referencia son obligatorios' });
  }

  const tope = Number(process.env.TOPE_TALANQUERA ?? 150000);
  await esperar(Number(process.env.LATENCIA_MS ?? 300));

  if (monto > tope) {
    console.log(`💳 RECHAZADO EN TALANQUERA ${referencia}: $${monto}`);
    // 402 Payment Required: supera el tope de cobro rápido sin validación presencial
    return res.status(402).json({
      estado: 'RECHAZADO',
      referencia,
      motivo: `El cobro ($${monto.toLocaleString('es-CO')}) supera el tope automático de talanquera ($${tope.toLocaleString('es-CO')}); acérquese a caja principal`,
    });
  }

  const transaccionId = `tx-parq-${Date.now()}`;
  transacciones.set(transaccionId, { monto, referencia, estado: 'APROBADO' });
  console.log(`💳 APROBADO EN TALANQUERA ${referencia}: $${monto} → ${transaccionId}`);
  res.json({ estado: 'APROBADO', referencia, transaccionId });
});

// Compensación Saga: reversa el cobro si la transacción de cierre en PostgreSQL falla
app.post('/pagos/reembolsar', (req, res) => {
  const tx = transacciones.get(req.body?.transaccionId);
  if (!tx) return res.status(404).json({ error: 'Transacción no encontrada' });
  if (tx.estado === 'REEMBOLSADO') return res.status(409).json({ error: 'Ya estaba reembolsada' });

  tx.estado = 'REEMBOLSADO';
  console.log(`↩️ REEMBOLSADO ${req.body.transaccionId}: $${tx.monto}`);
  res.json({ estado: 'REEMBOLSADO', transaccionId: req.body.transaccionId });
});

const PUERTO = process.env.PORT ?? 3603;
app.listen(PUERTO, (error) => {
  if (error) throw error;
  console.log(`Pagos Talanquera (simulado) en http://localhost:${PUERTO}`);
});
