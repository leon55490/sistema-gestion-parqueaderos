// servicios/notificaciones/src/email.service.js — envío de correos del parqueadero (Nodemailer + Ethereal)
import nodemailer from 'nodemailer';

let transportePromise = null;

function esPlaceholder(valor) {
  return !valor || valor.includes('tu-usuario') || valor.includes('tu-password');
}

async function obtenerTransporte() {
  if (!transportePromise) {
    transportePromise = (async () => {
      const host = process.env.SMTP_HOST;
      const user = process.env.SMTP_USER;
      const pass = process.env.SMTP_PASS;

      if (host && !esPlaceholder(user) && !esPlaceholder(pass)) {
        return nodemailer.createTransport({
          host,
          port: Number(process.env.SMTP_PORT || 587),
          auth: { user, pass },
        });
      }

      const cuenta = await nodemailer.createTestAccount();
      console.log(`[notificaciones] Cuenta Ethereal de prueba creada automáticamente: ${cuenta.user}`);
      return nodemailer.createTransport({
        host: cuenta.smtp.host,
        port: cuenta.smtp.port,
        secure: cuenta.smtp.secure,
        auth: {
          user: cuenta.user,
          pass: cuenta.pass,
        },
      });
    })().catch((err) => {
      transportePromise = null;
      throw err;
    });
  }

  return transportePromise;
}

export async function enviarReciboSalida(destinatario, reserva) {
  const transporte = await obtenerTransporte();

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
  const comprobante = reserva.pago_ref ?? registroAcceso?.pago_ref ?? 'Manual';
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
        <li><strong>Comprobante de pago:</strong> ${comprobante}</li>
      </ul>
      <table border="1" cellpadding="6" cellspacing="0">
        <tr><th>Espacio</th><th>Ubicación</th><th>Tipo</th><th>Subtotal</th></tr>
        ${filasEspacios}
      </table>
      <p><strong>Valor total cobrado: $${valorCobrado.toLocaleString('es-CO')} COP</strong></p>
    `,
  });

  console.log('Vista previa (recibo de salida):', nodemailer.getTestMessageUrl(info));
  return info;
}

export async function enviarConfirmacionReserva(destinatario, reserva) {
  const transporte = await obtenerTransporte();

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
