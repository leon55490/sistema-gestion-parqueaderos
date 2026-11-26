// src/services/email.service.js — correos transaccionales del parqueadero (Nodemailer + Ethereal)
import 'dotenv/config';
import nodemailer from 'nodemailer';

// El transporte se configura exclusivamente por variables de entorno (.env):
// en desarrollo apunta a Ethereal; en producción apunta a un proveedor SMTP real.
function crearTransporte() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST, // smtp.ethereal.email
    port: Number(process.env.SMTP_PORT), // 587 (del .env todo llega como texto)
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

// 1. Recibo de salida con el valor cobrado (operación principal de cierre en Parqueaderos)
export async function enviarReciboSalida(destinatario, reserva) {
  const transporte = crearTransporte();

  const filasEspacios = (reserva.reserva_espacio || [])
    .map(
      (item) =>
        `<tr>
          <td>${item.espacios?.numero ?? '-'}</td>
          <td>${item.espacios?.ubicacion ?? '-'}</td>
          <td>${item.espacios?.tipo ?? '-'}</td>
          <td>$${Number(item.precio_aplicado ?? 0).toLocaleString('es-CO')}</td>
        </tr>`
    )
    .join('');

  const registroAcceso = reserva.entrada_salida?.[0] ?? null;
  const valorCobrado = Number(registroAcceso?.costo_total ?? reserva.total ?? 0);
  const placa = reserva.vehiculos?.placa ?? 'No registrada';
  const fechaEntrada = registroAcceso?.fecha_entrada
    ? new Date(registroAcceso.fecha_entrada).toLocaleString('es-CO')
    : new Date(reserva.fecha_inicio).toLocaleString('es-CO');
  const fechaSalida = registroAcceso?.fecha_salida
    ? new Date(registroAcceso.fecha_salida).toLocaleString('es-CO')
    : new Date().toLocaleString('es-CO');

  const info = await transporte.sendMail({
    from: '"Sistema de Parqueaderos" <recibos@parqueadero.co>',
    to: destinatario,
    subject: `Recibo de salida — Reserva #${reserva.id} ✔`,
    html: `
      <h2>Recibo de salida — Reserva #${reserva.id}</h2>
      <p>Hola <strong>${reserva.usuarios?.nombre ?? 'Cliente'}</strong>, gracias por utilizar nuestro parqueadero.</p>
      <ul>
        <li><strong>Vehículo (Placa):</strong> ${placa}</li>
        <li><strong>Ingreso:</strong> ${fechaEntrada}</li>
        <li><strong>Salida:</strong> ${fechaSalida}</li>
      </ul>
      <table border="1" cellpadding="6" cellspacing="0">
        <tr><th>Espacio</th><th>Ubicación</th><th>Tipo</th><th>Subtotal</th></tr>
        ${filasEspacios}
      </table>
      <p><strong>Valor total cobrado: $${valorCobrado.toLocaleString('es-CO')} COP</strong></p>
    `,
  });

  // En Ethereal, esta URL abre la vista previa del correo en el navegador
  console.log('Vista previa (recibo de salida):', nodemailer.getTestMessageUrl(info));
  return info;
}

// 2. Confirmación de reserva al reservar espacio(s)
export async function enviarConfirmacionReserva(destinatario, reserva) {
  const transporte = crearTransporte();

  const filasEspacios = (reserva.reserva_espacio || [])
    .map(
      (item) =>
        `<tr>
          <td>${item.espacios?.numero ?? '-'}</td>
          <td>${item.espacios?.ubicacion ?? '-'}</td>
          <td>$${Number(item.precio_aplicado ?? 0).toLocaleString('es-CO')}</td>
        </tr>`
    )
    .join('');

  const placa = reserva.vehiculos?.placa ?? 'Por registrar al ingreso';

  const info = await transporte.sendMail({
    from: '"Sistema de Parqueaderos" <reservas@parqueadero.co>',
    to: destinatario,
    subject: `Reserva #${reserva.id} confirmada ✔`,
    html: `
      <h2>¡Tu reserva #${reserva.id} está activa!</h2>
      <p>Hola <strong>${reserva.usuarios?.nombre ?? 'Cliente'}</strong>, reservamos tu espacio en el parqueadero.</p>
      <p><strong>Vehículo:</strong> ${placa}</p>
      <table border="1" cellpadding="6" cellspacing="0">
        <tr><th>Espacio</th><th>Ubicación</th><th>Valor reservado</th></tr>
        ${filasEspacios}
      </table>
      <p><strong>Total estimado: $${Number(reserva.total ?? 0).toLocaleString('es-CO')} COP</strong></p>
      <p>Al salir del parqueadero recibirás tu recibo con el valor cobrado.</p>
    `,
  });

  console.log('Vista previa (confirmación reserva):', nodemailer.getTestMessageUrl(info));
  return info;
}
