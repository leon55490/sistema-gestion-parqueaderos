// src/clientes/pagos.cliente.js — cliente HTTP del core hacia el microservicio de pagos (:3603).
// A diferencia de notificaciones, al salir del parqueadero SÍ se espera el resultado del cobro.
import 'dotenv/config';

export async function cobrar({ monto, referencia }) {
  const base = process.env.PAGOS_URL ?? 'http://localhost:3603';
  const respuesta = await fetch(`${base}/pagos/cobrar`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-servicio-token': process.env.TOKEN_INTERNO ?? '',
    },
    body: JSON.stringify({ monto, referencia }),
    signal: AbortSignal.timeout(5000), // máximo 5 s esperando a la pasarela
  });

  const datos = await respuesta.json();
  // 402 Payment Required: la pasarela funcionó pero el pago fue rechazado por regla de negocio
  if (respuesta.status === 402) {
    return { aprobado: false, motivo: datos.motivo };
  }
  if (!respuesta.ok) {
    throw new Error(`pagos respondió ${respuesta.status}`);
  }
  return { aprobado: true, transaccionId: datos.transaccionId };
}

// Compensación (Saga): devolver el dinero si la transacción de salida en BD falla después de cobrar
export async function reembolsar(transaccionId) {
  const base = process.env.PAGOS_URL ?? 'http://localhost:3603';
  const respuesta = await fetch(`${base}/pagos/reembolsar`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-servicio-token': process.env.TOKEN_INTERNO ?? '',
    },
    body: JSON.stringify({ transaccionId }),
    signal: AbortSignal.timeout(5000),
  });

  if (!respuesta.ok) {
    throw new Error(`pagos respondió ${respuesta.status}`);
  }
  return respuesta.json();
}
