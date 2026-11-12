// src/services/reserva.service.js
// Capa de negocio de reservas (equivalente a pedidos.service.js en CampusEats).
// NO conoce req, res ni códigos HTTP.
import { prisma } from '../db.js';
import { conflicto, noEncontrado } from '../errores.js';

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
};

function formatearReserva(reserva) {
  if (!reserva) return null;
  const total = (reserva.reserva_espacio || []).reduce(
    (acc, item) => acc + Number(item.precio_aplicado || 0),
    0
  );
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
  return prisma.$transaction(async (tx) => {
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
  }, { maxWait: 15000, timeout: 15000 });
}

// Regla de negocio: una reserva completada o cancelada ya no cambia de estado
const ESTADOS_FINALES = ['completada', 'cancelada'];

export async function cambiarEstado(id, estado) {
  return prisma.$transaction(async (tx) => {
    const reserva = await tx.reservas.findUnique({
      where: { id: BigInt(id) },
      include: { reserva_espacio: true },
    });
    if (!reserva) throw noEncontrado('Reserva no encontrada');

    if (ESTADOS_FINALES.includes(reserva.estado)) {
      throw conflicto(`Una reserva ${reserva.estado} ya no puede cambiar de estado`);
    }

    // Si la reserva se cancela o se completa, liberamos los espacios asociados
    if (ESTADOS_FINALES.includes(estado)) {
      const espacioIds = reserva.reserva_espacio
        .map((re) => re.espacio_id)
        .filter((espId) => espId !== null);

      if (espacioIds.length > 0) {
        await tx.espacios.updateMany({
          where: { id: { in: espacioIds } },
          data: { estado: 'libre' },
        });
      }
    }

    const actualizada = await tx.reservas.update({
      where: { id: BigInt(id) },
      data: { estado },
      include: conDetalle,
    });

    return formatearReserva(actualizada);
  });
}
