// src/services/reserva.service.js
// Capa de negocio de reservas (equivalente a pedidos.service.js en CampusEats).
// NO conoce req, res ni códigos HTTP.
import { prisma } from '../db.js';
import { conflicto, noEncontrado } from '../errores.js';
import { enviarConfirmacionReserva, enviarReciboSalida } from './email.service.js';
import { notificarOperadores, notificarUsuario } from '../tiemporeal.js';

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
// reserva_espacio incluye espacios y tarifas en la misma consulta (evita el problema N+1).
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

  // Autorización de recurso: un cliente solo puede ver sus propias reservas.
  // Si intenta ver la de otro usuario, respondemos 404 para no revelar que ese ID existe.
  if (usuario && usuario.rol !== 'administrador' && Number(reserva.usuario_id) !== Number(usuario.id)) {
    throw noEncontrado('Reserva no encontrada');
  }

  return formatearReserva(reserva);
}

// GET /api/reservas?estado=activa&pagina=1&porPagina=10&desde=2026-10-01
// También usado por GET /api/reservas/mias pasando usuarioId = req.usuario.id
export async function listarReservas({ usuarioId, estado, pagina = 1, porPagina = 10, desde } = {}) {
  const where = {
    usuario_id: usuarioId ? BigInt(usuarioId) : undefined,
    estado: estado || undefined, // undefined = "sin filtro"
    created_at: desde ? { gte: new Date(desde) } : undefined,
  };

  // Dos consultas independientes → en paralelo: la página y el total
  const [datos, total] = await Promise.all([
    prisma.reservas.findMany({
      where,
      orderBy: { created_at: 'desc' },
      skip: (pagina - 1) * porPagina, // cuántos saltar
      take: porPagina, // cuántos traer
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

// items llega como [{ espacioId: 1, horas: 2 }, ...]
export async function crearReserva({ usuarioId, vehiculoId, fechaInicio, fechaFin, items }) {
  // $transaction con una función: todo lo que use "tx" se confirma junto o no se confirma (ROLLBACK)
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

      const itemsParaCrear = [];

      for (const item of items) {
        const horas = Number(item.horas) || 1;
        const espacio = await tx.espacios.findUnique({ where: { id: BigInt(item.espacioId) } });
        if (!espacio) throw noEncontrado(`Espacio ${item.espacioId} no existe`);

        // La condición (estado: 'libre') viaja DENTRO del UPDATE:
        // la base revisa y cambia el estado en un solo paso atómico, aunque lleguen 20 reservas a la vez
        const { count } = await tx.espacios.updateMany({
          where: { id: espacio.id, estado: 'libre' },
          data: { estado: 'reservado' },
        });

        if (count === 0) {
          // Este throw aborta la transacción completa: ROLLBACK automático de cualquier cambio previo
          throw conflicto(`El espacio "${espacio.numero}" no está disponible para reservar`);
        }

        // Buscar la tarifa vigente en la BD según el tipo de espacio (el precio sale de la base, nunca del request)
        const tarifa = await tx.tarifas.findFirst({
          where: { tipo_vehiculo: espacio.tipo },
        });

        const precioUnitarioHora = tarifa ? Number(tarifa.precio_hora) : 3000;
        const precioAplicado = precioUnitarioHora * horas;

        itemsParaCrear.push({
          espacio_id: espacio.id,
          tarifa_id: tarifa ? tarifa.id : null,
          precio_aplicado: precioAplicado, // se congela el precio calculado al momento de reservar
          fecha_reserva: new Date(),
        });
      }

      // La reserva y sus espacios asignados (tabla intermedia N-M) en una sola escritura anidada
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

  // Semana 9: el correo va DESPUÉS del commit (un correo enviado no tiene rollback).
  // "Dispara y no esperes": sin await, y con .catch() para que un fallo SMTP nunca tumbe la reserva.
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

  return reserva;
}

// Regla de negocio: una reserva completada o cancelada ya no cambia de estado
const ESTADOS_FINALES = ['completada', 'cancelada'];

// Semana 9: Registrar foto de la placa al ingresar el vehículo al parqueadero (Multer guarda en disco, BD guarda ruta)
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

    // Al ingresar físicamente el vehículo, los espacios reservados pasan a 'ocupado'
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

  // Semana 10: tras el commit del ingreso físico, solo el dueño (usuario:<id>) y operadores reciben los datos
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

  return reservaActualizada;
}

export async function cambiarEstado(id, estado) {
  const reservaActualizada = await prisma.$transaction(async (tx) => {
    const reserva = await tx.reservas.findUnique({
      where: { id: BigInt(id) },
      include: {
        reserva_espacio: { include: { tarifas: true } },
        entrada_salida: { orderBy: { id: 'desc' } },
      },
    });
    if (!reserva) throw noEncontrado('Reserva no encontrada');

    if (ESTADOS_FINALES.includes(reserva.estado)) {
      throw conflicto(`Una reserva ${reserva.estado} ya no puede cambiar de estado`);
    }

    const espacioIds = reserva.reserva_espacio
      .map((re) => re.espacio_id)
      .filter((espId) => espId !== null);

    const ahora = new Date();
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

    // Si la reserva se cancela o se completa (salida), liberamos los espacios asociados
    if (ESTADOS_FINALES.includes(estado)) {
      if (espacioIds.length > 0) {
        await tx.espacios.updateMany({
          where: { id: { in: espacioIds } },
          data: { estado: 'libre' },
        });
      }
    }

    // Si se completa (salida del vehículo), calculamos y congelamos el costo_total en entrada_salida
    if (estado === 'completada') {
      const baseReservada = reserva.reserva_espacio.reduce(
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
      const costoPorTiempoReal = reserva.reserva_espacio.reduce((acc, item) => {
        const tarifaHora = item.tarifas ? Number(item.tarifas.precio_hora) : Number(item.precio_aplicado || 0);
        return acc + tarifaHora * horasTranscurridas;
      }, 0);

      const costoTotal = Math.max(baseReservada, costoPorTiempoReal);

      if (accesoAbierto) {
        await tx.entrada_salida.update({
          where: { id: accesoAbierto.id },
          data: {
            fecha_salida: ahora,
            costo_total: costoTotal,
          },
        });
      } else {
        await tx.entrada_salida.create({
          data: {
            reserva_id: reserva.id,
            fecha_entrada: fechaIngreso,
            fecha_salida: ahora,
            costo_total: costoTotal,
            foto_placa_url: reserva.foto_placa_url ?? null,
          },
        });
      }
    }

    const actualizada = await tx.reservas.update({
      where: { id: BigInt(id) },
      data: {
        estado,
        ...(estado === 'completada' ? { fecha_fin: ahora } : {}),
      },
      include: conDetalle,
    });

    return formatearReserva(actualizada);
  });

  // Semana 9: Recibo de salida con el valor cobrado (DESPUÉS del commit, sin await y con .catch()).
  // Si el servidor de correo falla o tarda, la salida del vehículo ya quedó confirmada en la BD.
  if (estado === 'completada' && reservaActualizada.usuarios?.correo) {
    enviarReciboSalida(reservaActualizada.usuarios.correo, reservaActualizada).catch((err) => {
      console.error('No se pudo enviar el recibo de salida:', err.message || err.code);
    });
  }

  // Semana 10: Eventos de tiempo real del dominio Parqueaderos DESPUÉS del commit.
  // 1) usuario:<id> recibe el estado y salida de SU vehículo (placa, hora y cobro son datos personales).
  // 2) operadores recibe el estado operativo y el aviso "celda:libre" cuando se desocupa un espacio.
  const espaciosActualizados = extraerEspaciosReserva(reservaActualizada);
  const placa = reservaActualizada.vehiculos?.placa ?? null;
  const fechaSalida =
    reservaActualizada.entrada_salida?.[0]?.fecha_salida ?? reservaActualizada.fecha_fin ?? null;

  notificarUsuario(reservaActualizada.usuario_id, 'reserva:estado', {
    id: reservaActualizada.id,
    estado: reservaActualizada.estado,
    total: reservaActualizada.total,
    placa,
    espacios: espaciosActualizados,
  });

  notificarOperadores('reserva:estado', {
    id: reservaActualizada.id,
    usuarioId: reservaActualizada.usuario_id,
    estado: reservaActualizada.estado,
    total: reservaActualizada.total,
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
      fechaSalida,
    };
    notificarUsuario(reservaActualizada.usuario_id, 'vehiculo:saliendo', eventoSalida);
    notificarOperadores('vehiculo:saliendo', {
      ...eventoSalida,
      usuarioId: reservaActualizada.usuario_id,
    });
  }

  return reservaActualizada;
}

export async function registrarSalida(id) {
  return cambiarEstado(id, 'completada');
}
