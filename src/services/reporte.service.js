// src/services/reporte.service.js — reporte operativo de recaudo y ocupación del día (Semana 12 · Paso 6)
import { prisma } from '../db.js';
import { datosInvalidos } from '../errores.js';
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

// ==================== REPORTE HISTÓRICO POR RANGO DE FECHAS ====================
// GET /api/reportes/recaudo?desde=AAAA-MM-DD&hasta=AAAA-MM-DD (solo administrador)
// Los días se cortan en la hora local del core (TZ=America/Bogota en Docker Compose), igual que recaudo-dia.

export const MAX_DIAS_RANGO = 366;

function fechaLocalTexto(fecha) {
  const yyyy = fecha.getFullYear();
  const mm = String(fecha.getMonth() + 1).padStart(2, '0');
  const dd = String(fecha.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

// 'AAAA-MM-DD' -> medianoche LOCAL de ese día (new Date('AAAA-MM-DD') sería medianoche UTC)
function inicioDelDia(texto) {
  const [y, m, d] = texto.split('-').map(Number);
  const fecha = new Date(y, m - 1, d);
  if (Number.isNaN(fecha.getTime()) || fechaLocalTexto(fecha) !== texto) {
    throw datosInvalidos(`Fecha inválida: ${texto} (formato AAAA-MM-DD)`);
  }
  return fecha;
}

function sumarDias(fecha, dias) {
  const copia = new Date(fecha);
  copia.setDate(copia.getDate() + dias);
  return copia;
}

export async function recaudoPorRango({ desde, hasta } = {}) {
  const hoy = fechaLocalTexto(new Date());
  const hastaTexto = hasta ?? hoy;
  const finIncluido = inicioDelDia(hastaTexto);
  const desdeTexto = desde ?? fechaLocalTexto(sumarDias(finIncluido, -6)); // por defecto: últimos 7 días
  const inicio = inicioDelDia(desdeTexto);

  if (inicio > finIncluido) {
    throw datosInvalidos('desde no puede ser posterior a hasta');
  }
  const finExclusivo = sumarDias(finIncluido, 1);
  const cantidadDias = Math.round((finExclusivo - inicio) / (24 * 60 * 60 * 1000));
  if (cantidadDias > MAX_DIAS_RANGO) {
    throw datosInvalidos(`El rango no puede superar ${MAX_DIAS_RANGO} días`);
  }

  const [salidas, reservas, porEspacio] = await Promise.all([
    prisma.entrada_salida.findMany({
      where: { fecha_salida: { gte: inicio, lt: finExclusivo }, costo_total: { not: null } },
      select: { fecha_salida: true, costo_total: true },
    }),
    prisma.reservas.findMany({
      where: { created_at: { gte: inicio, lt: finExclusivo } },
      select: { created_at: true, estado: true },
    }),
    prisma.reserva_espacio.groupBy({
      by: ['espacio_id'],
      _sum: { precio_aplicado: true },
      _count: { _all: true },
      where: {
        reservas: {
          created_at: { gte: inicio, lt: finExclusivo },
          estado: { not: 'cancelada' },
        },
      },
    }),
  ]);

  // Un registro por día del rango (también los días sin movimiento, con ceros)
  const dias = new Map();
  for (let i = 0; i < cantidadDias; i++) {
    const fecha = fechaLocalTexto(sumarDias(inicio, i));
    dias.set(fecha, {
      fecha,
      recaudado: 0,
      salidasCompletadas: 0,
      reservasCreadas: 0,
      reservasPorEstado: { activa: 0, en_curso: 0, completada: 0, cancelada: 0 },
    });
  }

  for (const s of salidas) {
    const dia = dias.get(fechaLocalTexto(s.fecha_salida));
    if (!dia) continue;
    dia.recaudado += Number(s.costo_total ?? 0);
    dia.salidasCompletadas += 1;
  }

  const reservasPorEstado = { activa: 0, en_curso: 0, completada: 0, cancelada: 0 };
  for (const r of reservas) {
    reservasPorEstado[r.estado] += 1;
    const dia = dias.get(fechaLocalTexto(r.created_at));
    if (!dia) continue;
    dia.reservasCreadas += 1;
    dia.reservasPorEstado[r.estado] += 1;
  }

  const idsEspacios = porEspacio.map((item) => item.espacio_id);
  const espacios = idsEspacios.length
    ? await prisma.espacios.findMany({
        where: { id: { in: idsEspacios } },
        select: { id: true, numero: true, tipo: true },
      })
    : [];
  const infoEspacio = new Map(espacios.map((e) => [Number(e.id), { numero: e.numero, tipo: e.tipo }]));

  const usoPorEspacio = porEspacio
    .map((item) => {
      const idNum = Number(item.espacio_id);
      const meta = infoEspacio.get(idNum) ?? { numero: 'Desconocido', tipo: null };
      return {
        espacioId: idNum,
        numero: meta.numero,
        tipo: meta.tipo,
        reservas: item._count._all,
        valorReservado: Number(item._sum.precio_aplicado ?? 0),
      };
    })
    .sort((a, b) => b.valorReservado - a.valorReservado);

  const listaDias = [...dias.values()];

  return {
    desde: desdeTexto,
    hasta: hastaTexto,
    dias: cantidadDias,
    totalRecaudado: listaDias.reduce((acc, d) => acc + d.recaudado, 0),
    salidasCompletadas: salidas.length,
    reservasCreadas: reservas.length,
    reservasPorEstado,
    porDia: listaDias,
    usoPorEspacio,
  };
}
