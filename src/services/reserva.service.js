// src/services/reserva.service.js
// Capa de negocio de reservas (equivalente a pedidos.service.js en CampusEats).
// NO conoce req, res ni códigos HTTP directos salvo ErrorHttp de dominio.
import { prisma } from '../db.js';
import { conflicto, datosInvalidos, ErrorHttp, noEncontrado } from '../errores.js';
// Semana 11: mismos nombres que en Semana 9, pero ahora viajan por HTTP al microservicio de notificaciones (:3602)
import { enviarConfirmacionReserva, enviarReciboSalida } from '../clientes/notificaciones.cliente.js';
// Semana 11: cobro síncrono de salida y reembolso por compensación (Saga) hacia el microservicio de pagos (:3603)
import { cobrar, reembolsar } from '../clientes/pagos.cliente.js';
import { notificarOperadores, notificarUsuario } from '../tiemporeal.js';
import { esPersonal } from '../middlewares/auth.js';
import { borrar, claveRecaudoHoy } from '../cache.js';

function invalidarCacheDia() {
  borrar(claveRecaudoHoy()).catch((err) => {
    console.error('No se pudo invalidar la caché de recaudo:', err.message);
  });
}

function extraerEspaciosReserva(reserva) {
  return (reserva.reserva_espacio || [])
    .filter((re) => re.espacios)
    .map((re) => ({
      id: Number(re.espacios.id),
      numero: re.espacios.numero,
      tipo: re.espacios.tipo,
      ubicacion: re.espacios.ubicacion,
      estado: re.espacios.estado,
    }));
}

// Qué relaciones acompañan a una reserva al leerla.
// El usuario va SIEMPRE con select: el password nunca sale en una respuesta.
const conDetalle = {
  usuarios: { select: { id: true, nombre: true, correo: true, rol: true } },
  vehiculos: { select: { id: true, usuario_id: true, placa: true, marca: true, modelo: true, color: true, tipo: true } },
  reserva_espacio: {
    include: {
      espacios: { select: { id: true, numero: true, tipo: true, estado: true, ubicacion: true } },
      tarifas: { select: { id: true, tipo_vehiculo: true, precio_hora: true, precio_dia: true } },
    },
  },
  entrada_salida: {
    orderBy: { id: 'desc' },
  },
};

function formatearReserva(reserva) {
  if (!reserva) return null;
  const totalReservado = (reserva.reserva_espacio || []).reduce(
    (acc, item) => acc + Number(item.precio_aplicado || 0),
    0
  );
  const ultimoAcceso = reserva.entrada_salida?.[0] ?? null;
  const total = ultimoAcceso?.costo_total != null ? Number(ultimoAcceso.costo_total) : totalReservado;

  return {
    ...reserva,
    id: Number(reserva.id),
    usuario_id: reserva.usuario_id ? Number(reserva.usuario_id) : null,
    vehiculo_id: reserva.vehiculo_id ? Number(reserva.vehiculo_id) : null,
    total,
  };
}

export async function obtenerReserva(id, usuario) {
  const reserva = await prisma.reservas.findUnique({
    where: { id: BigInt(id) },
    include: conDetalle,
  });
  if (!reserva) throw noEncontrado('Reserva no encontrada');

  if (usuario && !esPersonal(usuario.rol) && Number(reserva.usuario_id) !== Number(usuario.id)) {
    throw noEncontrado('Reserva no encontrada');
  }

  return formatearReserva(reserva);
}

export async function listarReservas({ usuarioId, estado, pagina = 1, porPagina = 10, desde } = {}) {
  const where = {
    usuario_id: usuarioId ? BigInt(usuarioId) : undefined,
    estado: estado || undefined,
    created_at: desde ? { gte: new Date(desde) } : undefined,
  };

  const [datos, total] = await Promise.all([
    prisma.reservas.findMany({
      where,
      orderBy: { created_at: 'desc' },
      skip: (pagina - 1) * porPagina,
      take: porPagina,
      include: conDetalle,
    }),
    prisma.reservas.count({ where }),
  ]);

  return {
    datos: datos.map(formatearReserva),
    paginacion: {
      pagina,
      porPagina,
      total,
      totalPaginas: Math.ceil(total / porPagina),
    },
  };
}

// Reserva atómicamente cada espacio (libre -> reservado) y congela su precio con la tarifa vigente.
// Se usa al crear y al editar los espacios de una reserva, dentro de la misma transacción del llamador:
// si un espacio no está libre, se lanza 409 y PostgreSQL deshace todo.
// items llega como [{ espacioId: 1, horas: 2 }, ...]
async function reservarItems(tx, items) {
  const itemsParaCrear = [];

  for (const item of items) {
    const horas = Number(item.horas) || 1;
    const espacio = await tx.espacios.findUnique({ where: { id: BigInt(item.espacioId) } });
    if (!espacio) throw noEncontrado(`Espacio ${item.espacioId} no existe`);

    const { count } = await tx.espacios.updateMany({
      where: { id: espacio.id, estado: 'libre' },
      data: { estado: 'reservado' },
    });

    if (count === 0) {
      throw conflicto(`El espacio "${espacio.numero}" no está disponible para reservar`);
    }

    const tarifa = await tx.tarifas.findFirst({
      where: { tipo_vehiculo: espacio.tipo },
    });

    const precioUnitarioHora = tarifa ? Number(tarifa.precio_hora) : 3000;
    const precioAplicado = precioUnitarioHora * horas;

    itemsParaCrear.push({
      espacio_id: espacio.id,
      tarifa_id: tarifa ? tarifa.id : null,
      precio_aplicado: precioAplicado,
      fecha_reserva: new Date(),
    });
  }

  return itemsParaCrear;
}

// items llega como [{ espacioId: 1, horas: 2 }, ...]
export async function crearReserva({ usuarioId, vehiculoId, fechaInicio, fechaFin, items }) {
  const reserva = await prisma.$transaction(
    async (tx) => {
      const usuario = await tx.usuarios.findUnique({ where: { id: BigInt(usuarioId) } });
      if (!usuario) throw noEncontrado(`Usuario ${usuarioId} no existe`);

      if (vehiculoId) {
        const vehiculo = await tx.vehiculos.findUnique({ where: { id: BigInt(vehiculoId) } });
        if (!vehiculo) throw noEncontrado(`Vehículo ${vehiculoId} no existe`);
        if (
          usuario.rol !== 'administrador' &&
          vehiculo.usuario_id &&
          Number(vehiculo.usuario_id) !== Number(usuarioId)
        ) {
          throw noEncontrado(`Vehículo ${vehiculoId} no existe`);
        }
      }

      const itemsParaCrear = await reservarItems(tx, items);

      const inicio = fechaInicio ? new Date(fechaInicio) : new Date();
      const fin = fechaFin ? new Date(fechaFin) : new Date(inicio.getTime() + 60 * 60 * 1000);

      const nuevaReserva = await tx.reservas.create({
        data: {
          usuario_id: BigInt(usuarioId),
          vehiculo_id: vehiculoId ? BigInt(vehiculoId) : null,
          fecha_inicio: inicio,
          fecha_fin: fin,
          estado: 'activa',
          reserva_espacio: { create: itemsParaCrear },
        },
        include: conDetalle,
      });

      return formatearReserva(nuevaReserva);
    },
    { maxWait: 15000, timeout: 15000 }
  );

  // Semana 11: orden HTTP asíncrona al microservicio de notificaciones (:3602).
  // Si notificaciones está apagado (fetch failed), la reserva ya quedó creada (201).
  if (reserva.usuarios?.correo) {
    enviarConfirmacionReserva(reserva.usuarios.correo, reserva).catch((err) => {
      console.error('No se pudo enviar el correo de confirmación:', err.message || err.code);
    });
  }

  // Semana 10: avisos en tiempo real DESPUÉS del commit, dirigidos a salas (nunca io.emit global)
  const espaciosReservados = extraerEspaciosReserva(reserva);
  notificarOperadores('reserva:nueva', {
    id: reserva.id,
    usuarioId: reserva.usuario_id,
    cliente: reserva.usuarios?.nombre ?? null,
    placa: reserva.vehiculos?.placa ?? null,
    espacios: espaciosReservados,
    total: reserva.total,
  });
  for (const esp of espaciosReservados) {
    notificarOperadores('celda:estado', esp);
  }
  notificarUsuario(reserva.usuario_id, 'reserva:estado', {
    id: reserva.id,
    estado: reserva.estado,
    total: reserva.total,
    placa: reserva.vehiculos?.placa ?? null,
    espacios: espaciosReservados,
  });

  // Reto 2 (Semana 12): invalidar la caché del reporte después del commit
  invalidarCacheDia();

  return reserva;
}

const ESTADOS_FINALES = ['completada', 'cancelada'];

function calcularCostoSalida(reserva, ahora) {
  const accesoAbierto = reserva.entrada_salida?.find((es) => !es.fecha_salida);
  const baseReservada = (reserva.reserva_espacio || []).reduce(
    (acc, item) => acc + Number(item.precio_aplicado || 0),
    0
  );
  const fechaIngreso = accesoAbierto?.fecha_entrada
    ? new Date(accesoAbierto.fecha_entrada)
    : new Date(reserva.fecha_inicio);
  const horasTranscurridas = Math.max(
    1,
    Math.ceil((ahora.getTime() - fechaIngreso.getTime()) / (1000 * 60 * 60))
  );
  const costoPorTiempoReal = (reserva.reserva_espacio || []).reduce((acc, item) => {
    const tarifaHora = item.tarifas
      ? Number(item.tarifas.precio_hora)
      : Number(item.precio_aplicado || 0);
    return acc + tarifaHora * horasTranscurridas;
  }, 0);

  return Math.max(1000, baseReservada, costoPorTiempoReal);
}

// Semana 11: Decisión de negocio del parqueadero en la salida:
// Sin pago aprobado NO se abre automáticamente la talanquera ni se libera la reserva.
// Si pagos está caído o lento -> 503 (se deriva a caja manual); si rechaza -> 402.
async function cobrarSalidaParqueadero(reservaId, monto) {
  let pago;
  try {
    pago = await cobrar({
      monto,
      referencia: `salida-res${reservaId}-${Date.now()}`,
    });
  } catch (err) {
    console.error('Pagos no disponible:', err.message);
    throw new ErrorHttp(
      503,
      'El servicio de pagos en talanquera no está disponible; acérquese a caja manual o intente en unos minutos'
    );
  }

  if (!pago.aprobado) {
    throw new ErrorHttp(402, `Pago rechazado en talanquera: ${pago.motivo}`);
  }

  return pago;
}

export async function registrarFotoPlacaIngreso(id, fotoPlacaUrl) {
  const reservaActualizada = await prisma.$transaction(async (tx) => {
    const reserva = await tx.reservas.findUnique({
      where: { id: BigInt(id) },
      include: {
        reserva_espacio: true,
        entrada_salida: { orderBy: { id: 'desc' } },
      },
    });
    if (!reserva) throw noEncontrado('Reserva no encontrada');

    if (ESTADOS_FINALES.includes(reserva.estado)) {
      throw conflicto(`No se puede registrar ingreso ni foto en una reserva ${reserva.estado}`);
    }

    const espacioIds = reserva.reserva_espacio
      .map((re) => re.espacio_id)
      .filter((espId) => espId !== null);

    if (espacioIds.length > 0) {
      await tx.espacios.updateMany({
        where: { id: { in: espacioIds } },
        data: { estado: 'ocupado' },
      });
    }

    const accesoAbierto = reserva.entrada_salida.find((es) => !es.fecha_salida);
    if (accesoAbierto) {
      await tx.entrada_salida.update({
        where: { id: accesoAbierto.id },
        data: { foto_placa_url: fotoPlacaUrl },
      });
    } else {
      await tx.entrada_salida.create({
        data: {
          reserva_id: reserva.id,
          fecha_entrada: new Date(),
          foto_placa_url: fotoPlacaUrl,
        },
      });
    }

    const actualizada = await tx.reservas.update({
      where: { id: BigInt(id) },
      data: {
        foto_placa_url: fotoPlacaUrl,
        estado: 'en_curso',
      },
      include: conDetalle,
    });

    return formatearReserva(actualizada);
  });

  const espaciosOcupados = extraerEspaciosReserva(reservaActualizada);
  notificarUsuario(reservaActualizada.usuario_id, 'reserva:estado', {
    id: reservaActualizada.id,
    estado: reservaActualizada.estado,
    total: reservaActualizada.total,
    placa: reservaActualizada.vehiculos?.placa ?? null,
    foto_placa_url: reservaActualizada.foto_placa_url,
    espacios: espaciosOcupados,
  });
  notificarOperadores('reserva:estado', {
    id: reservaActualizada.id,
    usuarioId: reservaActualizada.usuario_id,
    estado: reservaActualizada.estado,
    placa: reservaActualizada.vehiculos?.placa ?? null,
    foto_placa_url: reservaActualizada.foto_placa_url,
    total: reservaActualizada.total,
    espacios: espaciosOcupados,
  });
  for (const esp of espaciosOcupados) {
    notificarOperadores('celda:estado', esp);
  }

  invalidarCacheDia();

  return reservaActualizada;
}

export async function cambiarEstado(id, estado, { usuario = null, soloActivaParaCliente = false } = {}) {
  const ahora = new Date();
  let pago = null;
  let costoCalculadoPrevio = null;

  // Semana 11: Si es salida ('completada'), primero calculamos el cobro con tarifas de BD y cobramos en pagos (:3603)
  // ANTES de abrir la transacción que libera el espacio y abre la talanquera.
  if (estado === 'completada') {
    const previa = await prisma.reservas.findUnique({
      where: { id: BigInt(id) },
      include: {
        reserva_espacio: { include: { tarifas: true } },
        entrada_salida: { orderBy: { id: 'desc' } },
      },
    });
    if (!previa) throw noEncontrado('Reserva no encontrada');
    if (ESTADOS_FINALES.includes(previa.estado)) {
      throw conflicto(`Una reserva ${previa.estado} ya no puede cambiar de estado`);
    }

    costoCalculadoPrevio = calcularCostoSalida(previa, ahora);
    pago = await cobrarSalidaParqueadero(id, costoCalculadoPrevio);
  }

  const reservaActualizada = await prisma
    .$transaction(async (tx) => {
      const reserva = await tx.reservas.findUnique({
        where: { id: BigInt(id) },
        include: {
          reserva_espacio: { include: { tarifas: true } },
          entrada_salida: { orderBy: { id: 'desc' } },
        },
      });
      if (!reserva) throw noEncontrado('Reserva no encontrada');

      if (usuario && !esPersonal(usuario.rol) && Number(reserva.usuario_id) !== Number(usuario.id)) {
        throw noEncontrado('Reserva no encontrada');
      }

      if (soloActivaParaCliente && usuario && !esPersonal(usuario.rol) && reserva.estado !== 'activa') {
        throw conflicto('Solo puedes cancelar una reserva que esté en estado activa');
      }

      if (ESTADOS_FINALES.includes(reserva.estado)) {
        throw conflicto(`Una reserva ${reserva.estado} ya no puede cambiar de estado`);
      }

      const espacioIds = reserva.reserva_espacio
        .map((re) => re.espacio_id)
        .filter((espId) => espId !== null);

      const accesoAbierto = reserva.entrada_salida.find((es) => !es.fecha_salida);

      if (estado === 'en_curso') {
        if (espacioIds.length > 0) {
          await tx.espacios.updateMany({
            where: { id: { in: espacioIds } },
            data: { estado: 'ocupado' },
          });
        }
        if (!accesoAbierto) {
          await tx.entrada_salida.create({
            data: {
              reserva_id: reserva.id,
              fecha_entrada: ahora,
              foto_placa_url: reserva.foto_placa_url ?? null,
            },
          });
        }
      }

      if (ESTADOS_FINALES.includes(estado)) {
        if (espacioIds.length > 0) {
          await tx.espacios.updateMany({
            where: { id: { in: espacioIds } },
            data: { estado: 'libre' },
          });
        }
      }

      if (estado === 'completada') {
        const costoTotal = costoCalculadoPrevio ?? calcularCostoSalida(reserva, ahora);
        const fechaIngreso = accesoAbierto?.fecha_entrada
          ? new Date(accesoAbierto.fecha_entrada)
          : new Date(reserva.fecha_inicio);

        if (accesoAbierto) {
          await tx.entrada_salida.update({
            where: { id: accesoAbierto.id },
            data: {
              fecha_salida: ahora,
              costo_total: costoTotal,
              pago_ref: pago?.transaccionId ?? null,
            },
          });
        } else {
          await tx.entrada_salida.create({
            data: {
              reserva_id: reserva.id,
              fecha_entrada: fechaIngreso,
              fecha_salida: ahora,
              costo_total: costoTotal,
              pago_ref: pago?.transaccionId ?? null,
              foto_placa_url: reserva.foto_placa_url ?? null,
            },
          });
        }
      }

      const actualizada = await tx.reservas.update({
        where: { id: BigInt(id) },
        data: {
          estado,
          ...(estado === 'completada'
            ? { fecha_fin: ahora, pago_ref: pago?.transaccionId ?? null }
            : {}),
        },
        include: conDetalle,
      });

      return formatearReserva(actualizada);
    })
    .catch((err) => {
      // Semana 11 (Reto 2 - Compensación Saga): si ya habíamos cobrado y la transacción de BD falló,
      // solicitamos el reembolso al servicio de pagos sin bloquear y relanzamos el error.
      if (pago?.transaccionId) {
        reembolsar(pago.transaccionId).catch((errReembolso) => {
          console.error('No se pudo reembolsar el pago de salida:', errReembolso.message);
        });
      }
      throw err;
    });

  // Semana 11: Recibo de salida vía microservicio de notificaciones (:3602).
  // Si notificaciones cae, la salida y apertura de talanquera SÍ continúan (ya se cobró y confirmó en BD).
  if (estado === 'completada' && reservaActualizada.usuarios?.correo) {
    enviarReciboSalida(reservaActualizada.usuarios.correo, reservaActualizada).catch((err) => {
      console.error('No se pudo enviar el recibo de salida:', err.message || err.code);
    });
  }

  // Semana 10: Eventos de tiempo real dirigidos a salas después del commit
  const espaciosActualizados = extraerEspaciosReserva(reservaActualizada);
  const placa = reservaActualizada.vehiculos?.placa ?? null;
  const fechaSalida =
    reservaActualizada.entrada_salida?.[0]?.fecha_salida ?? reservaActualizada.fecha_fin ?? null;

  notificarUsuario(reservaActualizada.usuario_id, 'reserva:estado', {
    id: reservaActualizada.id,
    estado: reservaActualizada.estado,
    total: reservaActualizada.total,
    pago_ref: reservaActualizada.pago_ref ?? null,
    placa,
    espacios: espaciosActualizados,
  });

  notificarOperadores('reserva:estado', {
    id: reservaActualizada.id,
    usuarioId: reservaActualizada.usuario_id,
    estado: reservaActualizada.estado,
    total: reservaActualizada.total,
    pago_ref: reservaActualizada.pago_ref ?? null,
    placa,
    espacios: espaciosActualizados,
  });

  for (const esp of espaciosActualizados) {
    notificarOperadores('celda:estado', esp);
    if (esp.estado === 'libre') {
      notificarOperadores('celda:libre', esp);
    }
  }

  if (estado === 'completada') {
    const eventoSalida = {
      reservaId: reservaActualizada.id,
      placa,
      espacios: espaciosActualizados.map((e) => e.numero),
      costoTotal: reservaActualizada.total,
      pagoRef: reservaActualizada.pago_ref ?? null,
      fechaSalida,
    };
    notificarUsuario(reservaActualizada.usuario_id, 'vehiculo:saliendo', eventoSalida);
    notificarOperadores('vehiculo:saliendo', {
      ...eventoSalida,
      usuarioId: reservaActualizada.usuario_id,
    });
  }

  // Reto 2 (Semana 12): invalidar el reporte del día al ingresar, salir o cancelar
  invalidarCacheDia();

  return reservaActualizada;
}

export async function registrarSalida(id) {
  return cambiarEstado(id, 'completada');
}

export async function cancelarReserva(id, usuario) {
  return cambiarEstado(id, 'cancelada', { usuario, soloActivaParaCliente: true });
}

export async function actualizarReserva(id, { vehiculoId, fechaInicio, fechaFin, items }, usuario) {
  let espaciosLiberados = [];

  const actualizada = await prisma.$transaction(async (tx) => {
    const reserva = await tx.reservas.findUnique({
      where: { id: BigInt(id) },
    });
    if (!reserva) throw noEncontrado('Reserva no encontrada');

    if (usuario && usuario.rol !== 'administrador' && Number(reserva.usuario_id) !== Number(usuario.id)) {
      throw noEncontrado('Reserva no encontrada');
    }

    if (reserva.estado !== 'activa') {
      throw conflicto('Solo se pueden modificar reservas en estado activa');
    }

    const data = {};

    if (vehiculoId !== undefined) {
      if (vehiculoId === null) {
        data.vehiculo_id = null;
      } else {
        const vehiculo = await tx.vehiculos.findUnique({
          where: { id: BigInt(vehiculoId) },
        });
        if (!vehiculo) throw noEncontrado(`Vehículo ${vehiculoId} no existe`);
        if (
          usuario &&
          usuario.rol !== 'administrador' &&
          vehiculo.usuario_id &&
          Number(vehiculo.usuario_id) !== Number(usuario.id)
        ) {
          throw noEncontrado(`Vehículo ${vehiculoId} no existe`);
        }
        data.vehiculo_id = BigInt(vehiculoId);
      }
    }

    if (fechaInicio !== undefined) {
      const inicio = new Date(fechaInicio);
      if (Number.isNaN(inicio.getTime())) {
        throw datosInvalidos('fechaInicio debe ser una fecha válida');
      }
      data.fecha_inicio = inicio;
    }

    if (fechaFin !== undefined) {
      if (fechaFin === null) {
        data.fecha_fin = null;
      } else {
        const fin = new Date(fechaFin);
        if (Number.isNaN(fin.getTime())) {
          throw datosInvalidos('fechaFin debe ser una fecha válida');
        }
        data.fecha_fin = fin;
      }
    }

    // Cambio de espacios: libera los actuales y reserva los nuevos en la MISMA transacción.
    // Si algún espacio nuevo no está libre (409), PostgreSQL deshace también la liberación.
    if (items !== undefined) {
      if (!Array.isArray(items) || items.length === 0) {
        throw datosInvalidos('items debe ser un arreglo con al menos un espacio');
      }
      const idsNuevos = items.map((i) => Number(i.espacioId));
      if (new Set(idsNuevos).size !== idsNuevos.length) {
        throw datosInvalidos('Un mismo espacio no puede aparecer dos veces en la reserva');
      }

      const actuales = await tx.reserva_espacio.findMany({
        where: { reserva_id: reserva.id },
        select: { espacio_id: true },
      });
      const idsActuales = actuales.map((a) => a.espacio_id);

      if (idsActuales.length > 0) {
        await tx.espacios.updateMany({
          where: { id: { in: idsActuales }, estado: 'reservado' },
          data: { estado: 'libre' },
        });
      }
      await tx.reserva_espacio.deleteMany({ where: { reserva_id: reserva.id } });

      const nuevos = await reservarItems(tx, items);
      await tx.reserva_espacio.createMany({
        data: nuevos.map((n) => ({ ...n, reserva_id: reserva.id })),
      });

      const idsNuevosSet = new Set(idsNuevos.map(String));
      espaciosLiberados = idsActuales.filter((espId) => !idsNuevosSet.has(String(espId)));
    }

    const inicioFinal = data.fecha_inicio ?? reserva.fecha_inicio;
    const finFinal = data.fecha_fin !== undefined ? data.fecha_fin : reserva.fecha_fin;
    if (finFinal && finFinal < inicioFinal) {
      throw datosInvalidos('fechaFin no puede ser anterior a fechaInicio');
    }

    const guardada = await tx.reservas.update({
      where: { id: BigInt(id) },
      data,
      include: conDetalle,
    });

    return formatearReserva(guardada);
  }, { maxWait: 15000, timeout: 15000 });

  // Tiempo real después del commit: los espacios liberados y los nuevos cambian de estado
  if (items !== undefined) {
    const espaciosReserva = extraerEspaciosReserva(actualizada);
    const liberados = espaciosLiberados.length
      ? await prisma.espacios.findMany({
          where: { id: { in: espaciosLiberados } },
          select: { id: true, numero: true, tipo: true, ubicacion: true, estado: true },
        })
      : [];

    for (const esp of liberados) {
      const formateado = { ...esp, id: Number(esp.id) };
      notificarOperadores('celda:estado', formateado);
      if (formateado.estado === 'libre') notificarOperadores('celda:libre', formateado);
    }
    for (const esp of espaciosReserva) {
      notificarOperadores('celda:estado', esp);
    }

    const evento = {
      id: actualizada.id,
      estado: actualizada.estado,
      total: actualizada.total,
      placa: actualizada.vehiculos?.placa ?? null,
      espacios: espaciosReserva,
    };
    notificarUsuario(actualizada.usuario_id, 'reserva:estado', evento);
    notificarOperadores('reserva:estado', { ...evento, usuarioId: actualizada.usuario_id });
  }

  invalidarCacheDia();
  return actualizada;
}

export async function eliminarReserva(id) {
  await prisma.$transaction(async (tx) => {
    const reserva = await tx.reservas.findUnique({
      where: { id: BigInt(id) },
      select: { id: true, estado: true },
    });
    if (!reserva) throw noEncontrado('Reserva no encontrada');

    if (reserva.estado !== 'cancelada') {
      throw conflicto('Solo se pueden eliminar reservas en estado cancelada');
    }

    await tx.entrada_salida.deleteMany({ where: { reserva_id: BigInt(id) } });
    await tx.reserva_espacio.deleteMany({ where: { reserva_id: BigInt(id) } });
    await tx.reservas.delete({ where: { id: BigInt(id) } });
  });

  invalidarCacheDia();
  return true;
}
