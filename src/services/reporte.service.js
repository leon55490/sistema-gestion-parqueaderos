// src/services/reporte.service.js — reporte operativo de recaudo y ocupación del día (Semana 12 · Paso 6)
import { prisma } from '../db.js';
import { leer, guardar, claveRecaudoHoy } from '../cache.js';

export async function recaudoDelDia() {
  const inicio = new Date();
  inicio.setHours(0, 0, 0, 0);

  const yyyy = inicio.getFullYear();
  const mm = String(inicio.getMonth() + 1).padStart(2, '0');
  const dd = String(inicio.getDate()).padStart(2, '0');
  const fecha = `${yyyy}-${mm}-${dd}`;

  const [recaudoSalidas, reservasPorEstado, celdasPorEstado, porEspacio] = await Promise.all([
    prisma.entrada_salida.aggregate({
      _sum: { costo_total: true },
      _count: true,
      where: {
        fecha_salida: { gte: inicio },
        costo_total: { not: null },
      },
    }),
    prisma.reservas.groupBy({
      by: ['estado'],
      _count: { _all: true },
      where: { created_at: { gte: inicio } },
    }),
    prisma.espacios.groupBy({
      by: ['estado'],
      _count: { _all: true },
    }),
    prisma.reserva_espacio.groupBy({
      by: ['espacio_id'],
      _sum: { precio_aplicado: true },
      _count: { _all: true },
      where: {
        reservas: {
          created_at: { gte: inicio },
          estado: { not: 'cancelada' },
        },
      },
    }),
  ]);

  const idsEspacios = porEspacio.map((item) => item.espacio_id);
  const espacios = idsEspacios.length
    ? await prisma.espacios.findMany({
        where: { id: { in: idsEspacios } },
        select: { id: true, numero: true, tipo: true },
      })
    : [];

  const infoEspacio = new Map(
    espacios.map((e) => [Number(e.id), { numero: e.numero, tipo: e.tipo }])
  );

  const reservasHoyPorEstado = { activa: 0, en_curso: 0, completada: 0, cancelada: 0 };
  for (const fila of reservasPorEstado) {
    reservasHoyPorEstado[fila.estado] = fila._count._all;
  }

  const ocupacionActual = { libre: 0, ocupado: 0, reservado: 0, mantenimiento: 0 };
  for (const fila of celdasPorEstado) {
    ocupacionActual[fila.estado] = fila._count._all;
  }

  const usoPorEspacio = porEspacio.map((item) => {
    const idNum = Number(item.espacio_id);
    const meta = infoEspacio.get(idNum) ?? { numero: 'Desconocido', tipo: null };
    return {
      espacioId: idNum,
      numero: meta.numero,
      tipo: meta.tipo,
      reservas: item._count._all,
      valorReservado: Number(item._sum.precio_aplicado ?? 0),
    };
  });

  return {
    fecha,
    totalRecaudado: Number(recaudoSalidas._sum.costo_total ?? 0),
    salidasCompletadas: recaudoSalidas._count,
    reservasHoyPorEstado,
    ocupacionActual,
    usoPorEspacio,
  };
}

// Semana 12: el reporte consolida 4 agregaciones/agrupaciones sobre PostgreSQL y lo consultan constantemente los operadores.
// Se cachea en Redis durante 60 segundos y se invalida al instante cuando cambia una reserva, salida o espacio.
export async function recaudoDelDiaConCache() {
  const clave = claveRecaudoHoy();
  const guardado = await leer(clave);
  if (guardado) return { ...JSON.parse(guardado), origen: 'cache' };

  const datos = await recaudoDelDia();
  await guardar(clave, JSON.stringify(datos), 60);
  return { ...datos, origen: 'postgres' };
}
