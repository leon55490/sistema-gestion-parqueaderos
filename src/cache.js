// src/cache.js — Redis como caché: una base clave → valor que vive en memoria
// Una sola conexión para toda la app, como con Prisma. La caché es una AYUDA:
// si Redis no está, la app sigue funcionando y lee de PostgreSQL (la fuente de verdad).
import { createClient } from 'redis';

const cliente = createClient({ url: process.env.REDIS_URL ?? 'redis://localhost:6379' });

let avisado = false;
cliente.on('error', (err) => {
  if (!avisado) console.error('[redis] no disponible, se sigue sin caché:', err.message);
  avisado = true;
});
cliente.on('ready', () => {
  console.log('[redis] conectado');
  avisado = false;
});

cliente.connect().catch(() => {}); // sin await: el servidor no espera a Redis para arrancar

export async function leer(clave) {
  if (!cliente.isReady) return null; // sin Redis = "no está en caché"
  return cliente.get(clave);
}

export async function guardar(clave, valor, segundos) {
  if (!cliente.isReady) return;
  await cliente.set(clave, valor, { expiration: { type: 'EX', value: segundos } }); // caduca sola
}

// Reto 2 (Semana 12): invalidar la caché cuando una reserva, salida o celda modifica el estado del día
export async function borrar(clave) {
  if (!cliente.isReady) return;
  await cliente.del(clave);
}

export function claveRecaudoHoy() {
  const ahora = new Date();
  const yyyy = ahora.getFullYear();
  const mm = String(ahora.getMonth() + 1).padStart(2, '0');
  const dd = String(ahora.getDate()).padStart(2, '0');
  return `recaudo:${yyyy}-${mm}-${dd}`;
}
