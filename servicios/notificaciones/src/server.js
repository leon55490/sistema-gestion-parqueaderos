// servicios/notificaciones/src/server.js — microservicio de notificaciones del parqueadero (puerto 3602)
import 'dotenv/config';
import express from 'express';
import { enviarConfirmacionReserva, enviarReciboSalida } from './email.service.js';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));

// Health check público (antes del token interno): lo consulta el gateway en GET /salud
app.get('/salud', (_req, res) => res.json({ servicio: 'notificaciones', ok: true }));

// Seguridad entre servicios: solo el core autenticado con x-servicio-token puede ordenar correos
app.use((req, res, next) => {
  if (!process.env.TOKEN_INTERNO || req.headers['x-servicio-token'] !== process.env.TOKEN_INTERNO) {
    return res.status(401).json({ error: 'Servicio no autorizado' });
  }
  next();
});

// 202 Accepted: responde antes de enviar para que el core nunca espere al servidor SMTP
app.post('/notificaciones/recibo-salida', (req, res) => {
  const { destinatario, reserva } = req.body ?? {};
  if (!destinatario || !reserva?.id) {
    return res.status(400).json({ error: 'destinatario y reserva son obligatorios' });
  }
  res.status(202).json({ aceptado: true });
  enviarReciboSalida(destinatario, reserva).catch((err) => {
    console.error('No se pudo enviar el recibo de salida:', err.message || err.code);
  });
});

app.post('/notificaciones/confirmacion-reserva', (req, res) => {
  const { destinatario, reserva } = req.body ?? {};
  if (!destinatario || !reserva?.id) {
    return res.status(400).json({ error: 'destinatario y reserva son obligatorios' });
  }
  res.status(202).json({ aceptado: true });
  enviarConfirmacionReserva(destinatario, reserva).catch((err) => {
    console.error('No se pudo enviar la confirmación de reserva:', err.message || err.code);
  });
});

const PUERTO = process.env.PORT ?? 3602;
app.listen(PUERTO, (error) => {
  if (error) throw error; // Express 5: falla ruidosamente si el puerto está ocupado
  console.log(`Notificaciones (Parqueaderos) en http://localhost:${PUERTO}`);
});
