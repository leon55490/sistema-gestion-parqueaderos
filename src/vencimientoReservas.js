// src/vencimientoReservas.js — Tolerancia de llegada a las reservas.
// Cada minuto busca reservas 'activa' cuyo vehículo no ingresó dentro de TOLERANCIA_INGRESO_MIN minutos
// después de la hora de ingreso reservada, y las cancela para liberar el espacio a otra persona.
// La cancelación reutiliza cambiarEstado: libera celdas, avisa por Socket.IO e invalida la caché.
import { cancelarReservasSinIngreso, TOLERANCIA_INGRESO_MIN } from './services/reserva.service.js';

const INTERVALO_MS = 60 * 1000;
let enCurso = false; // evita dos pasadas simultáneas si una se demora más de un minuto

async function revisar() {
  if (enCurso) return;
  enCurso = true;
  try {
    const canceladas = await cancelarReservasSinIngreso();
    if (canceladas > 0) {
      console.log(`Tolerancia de llegada: ${canceladas} reserva(s) cancelada(s) por no ingresar a tiempo`);
    }
  } catch (err) {
    // Si PostgreSQL no responde, se reintenta en la siguiente pasada sin tumbar el proceso
    console.error('No se pudieron revisar las reservas vencidas:', err.message);
  } finally {
    enCurso = false;
  }
}

export function iniciarVencimientoReservas() {
  console.log(`Tolerancia de llegada a reservas: ${TOLERANCIA_INGRESO_MIN} min (revisión cada minuto)`);
  void revisar();
  return setInterval(revisar, INTERVALO_MS);
}
