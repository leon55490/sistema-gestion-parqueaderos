// src/clientes/notificaciones.cliente.js — el core ya no envía correos directamente:
// se lo pide por HTTP al microservicio de notificaciones (:3602) con timeout y token interno.
// Exporta exactamente las mismas firmas que tenía email.service.js en la Semana 9.
import 'dotenv/config';

async function pedir(ruta, cuerpo) {
  const base = process.env.NOTIFICACIONES_URL ?? 'http://localhost:3602';
  const respuesta = await fetch(`${base}${ruta}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-servicio-token': process.env.TOKEN_INTERNO ?? '',
    },
    body: JSON.stringify(cuerpo),
    signal: AbortSignal.timeout(3000), // 3 s máximo: ningún servicio externo cuelga al core
  });

  if (!respuesta.ok) {
    throw new Error(`notificaciones respondió ${respuesta.status}`);
  }
  return respuesta.json();
}

export function enviarReciboSalida(destinatario, reserva) {
  return pedir('/notificaciones/recibo-salida', { destinatario, reserva });
}

export function enviarConfirmacionReserva(destinatario, reserva) {
  return pedir('/notificaciones/confirmacion-reserva', { destinatario, reserva });
}
