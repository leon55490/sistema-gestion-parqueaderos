// src/revocacion.js — Lista de revocación de JWT para que POST /api/auth/logout cierre la sesión en el servidor.
// Se guarda la HUELLA SHA-256 del token (nunca el token en claro) con TTL = vida restante del token:
// cuando el JWT habría expirado por sí solo, la entrada desaparece y la lista no crece sin límite.
// Doble almacenamiento: Redis (compartido y sobrevive a reinicios del core) + memoria del proceso
// (si Redis está caído, la revocación sigue funcionando en esta instancia).
import crypto from 'node:crypto';
import { leer, guardar } from './cache.js';

const PREFIJO = 'jwt:revocado:';
const enMemoria = new Map(); // huella -> instante de expiración (ms)

export function huellaToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function limpiarExpirados(ahora) {
  for (const [huella, expira] of enMemoria) {
    if (expira <= ahora) enMemoria.delete(huella);
  }
}

// expSegundos: claim "exp" del JWT (segundos desde epoch)
export async function revocarToken(token, expSegundos) {
  const ahora = Date.now();
  const expiraMs = expSegundos ? expSegundos * 1000 : ahora + 24 * 60 * 60 * 1000;
  const ttlSegundos = Math.max(1, Math.ceil((expiraMs - ahora) / 1000));
  const huella = huellaToken(token);

  enMemoria.set(huella, expiraMs);
  limpiarExpirados(ahora);

  try {
    await guardar(PREFIJO + huella, '1', ttlSegundos);
  } catch (err) {
    console.error('[revocacion] no se pudo guardar en Redis, queda solo en memoria:', err.message);
  }
  return huella;
}

export async function estaRevocado(token) {
  const huella = huellaToken(token);
  const expira = enMemoria.get(huella);
  if (expira && expira > Date.now()) return true;

  try {
    return (await leer(PREFIJO + huella)) !== null;
  } catch {
    return false; // Redis caído: se confía en la copia en memoria ya consultada
  }
}
