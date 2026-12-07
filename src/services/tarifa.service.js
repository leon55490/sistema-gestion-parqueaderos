// src/services/tarifa.service.js
// Capa de negocio: gestión de tarifas por tipo de vehículo (en pesos enteros).
import { prisma } from '../db.js';
import { conflicto, datosInvalidos, noEncontrado } from '../errores.js';
import { TIPOS_VALIDOS } from './espacio.service.js';

function formatearTarifa(tarifa) {
  if (!tarifa) return null;
  return {
    ...tarifa,
    id: Number(tarifa.id),
    precio_hora: Number(tarifa.precio_hora),
    precio_dia: Number(tarifa.precio_dia),
  };
}

export async function listarTarifas({ tipo } = {}) {
  const where = {};
  if (tipo) {
    if (!TIPOS_VALIDOS.includes(tipo)) {
      throw datosInvalidos(`El tipo debe ser uno de: ${TIPOS_VALIDOS.join(', ')}`);
    }
    where.tipo_vehiculo = tipo;
  }

  const tarifas = await prisma.tarifas.findMany({
    where,
    orderBy: { id: 'asc' },
  });

  return tarifas.map(formatearTarifa);
}

export async function obtenerTarifa(id) {
  const tarifa = await prisma.tarifas.findUnique({
    where: { id: BigInt(id) },
  });
  if (!tarifa) throw noEncontrado('Tarifa no encontrada');
  return formatearTarifa(tarifa);
}

export async function crearTarifa({ tipo_vehiculo, precio_hora, precio_dia, fecha_inicio, fecha_fin }) {
  if (!tipo_vehiculo || !TIPOS_VALIDOS.includes(tipo_vehiculo)) {
    throw datosInvalidos(`tipo_vehiculo es obligatorio y debe ser uno de: ${TIPOS_VALIDOS.join(', ')}`);
  }

  const precioHora = Number(precio_hora);
  const precioDia = Number(precio_dia);

  if (!Number.isInteger(precioHora) || precioHora <= 0) {
    throw datosInvalidos('precio_hora debe ser un entero positivo');
  }
  if (!Number.isInteger(precioDia) || precioDia <= 0) {
    throw datosInvalidos('precio_dia debe ser un entero positivo');
  }

  const inicio = fecha_inicio ? new Date(fecha_inicio) : new Date();
  const fin = fecha_fin ? new Date(fecha_fin) : null;

  if (Number.isNaN(inicio.getTime())) {
    throw datosInvalidos('fecha_inicio no es una fecha válida');
  }
  if (fin && Number.isNaN(fin.getTime())) {
    throw datosInvalidos('fecha_fin no es una fecha válida');
  }
  if (fin && fin < inicio) {
    throw datosInvalidos('fecha_fin no puede ser anterior a fecha_inicio');
  }

  const existente = await prisma.tarifas.findUnique({
    where: { tipo_vehiculo },
  });
  if (existente) {
    throw conflicto(`Ya existe una tarifa registrada para el tipo "${tipo_vehiculo}"`);
  }

  const nueva = await prisma.tarifas.create({
    data: {
      tipo_vehiculo,
      precio_hora: precioHora,
      precio_dia: precioDia,
      fecha_inicio: inicio,
      fecha_fin: fin,
    },
  });

  return formatearTarifa(nueva);
}

export async function actualizarTarifa(id, datos) {
  const actual = await prisma.tarifas.findUnique({
    where: { id: BigInt(id) },
  });
  if (!actual) throw noEncontrado('Tarifa no encontrada');

  const data = {};

  if (datos.tipo_vehiculo !== undefined) {
    if (!TIPOS_VALIDOS.includes(datos.tipo_vehiculo)) {
      throw datosInvalidos(`tipo_vehiculo debe ser uno de: ${TIPOS_VALIDOS.join(', ')}`);
    }
    const duplicada = await prisma.tarifas.findFirst({
      where: {
        tipo_vehiculo: datos.tipo_vehiculo,
        NOT: { id: BigInt(id) },
      },
    });
    if (duplicada) {
      throw conflicto(`Ya existe otra tarifa registrada para el tipo "${datos.tipo_vehiculo}"`);
    }
    data.tipo_vehiculo = datos.tipo_vehiculo;
  }

  if (datos.precio_hora !== undefined) {
    const precioHora = Number(datos.precio_hora);
    if (!Number.isInteger(precioHora) || precioHora <= 0) {
      throw datosInvalidos('precio_hora debe ser un entero positivo');
    }
    data.precio_hora = precioHora;
  }

  if (datos.precio_dia !== undefined) {
    const precioDia = Number(datos.precio_dia);
    if (!Number.isInteger(precioDia) || precioDia <= 0) {
      throw datosInvalidos('precio_dia debe ser un entero positivo');
    }
    data.precio_dia = precioDia;
  }

  if (datos.fecha_inicio !== undefined) {
    const inicio = new Date(datos.fecha_inicio);
    if (Number.isNaN(inicio.getTime())) {
      throw datosInvalidos('fecha_inicio no es una fecha válida');
    }
    data.fecha_inicio = inicio;
  }

  if (datos.fecha_fin !== undefined) {
    if (datos.fecha_fin === null || datos.fecha_fin === '') {
      data.fecha_fin = null;
    } else {
      const fin = new Date(datos.fecha_fin);
      if (Number.isNaN(fin.getTime())) {
        throw datosInvalidos('fecha_fin no es una fecha válida');
      }
      data.fecha_fin = fin;
    }
  }

  const inicioFinal = data.fecha_inicio ?? actual.fecha_inicio;
  const finFinal = data.fecha_fin !== undefined ? data.fecha_fin : actual.fecha_fin;
  if (finFinal && finFinal < inicioFinal) {
    throw datosInvalidos('fecha_fin no puede ser anterior a fecha_inicio');
  }

  const actualizada = await prisma.tarifas.update({
    where: { id: BigInt(id) },
    data,
  });

  return formatearTarifa(actualizada);
}

export async function eliminarTarifa(id) {
  const actual = await prisma.tarifas.findUnique({
    where: { id: BigInt(id) },
  });
  if (!actual) throw noEncontrado('Tarifa no encontrada');

  const usosEnReservas = await prisma.reserva_espacio.count({
    where: { tarifa_id: BigInt(id) },
  });
  if (usosEnReservas > 0) {
    throw conflicto('No se puede eliminar una tarifa que tiene reservas asociadas');
  }

  await prisma.tarifas.delete({
    where: { id: BigInt(id) },
  });

  return true;
}
