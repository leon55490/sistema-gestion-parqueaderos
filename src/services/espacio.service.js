// src/services/espacio.service.js
// Capa de negocio: reglas del dominio de espacios de parqueadero con Prisma.

import { prisma } from '../db.js';
import { conflicto, datosInvalidos } from '../errores.js';
import { notificarOperadores } from '../tiemporeal.js';
import { borrar, claveRecaudoHoy } from '../cache.js';

function invalidarCacheDia() {
  borrar(claveRecaudoHoy()).catch((err) => {
    console.error('No se pudo invalidar la caché de recaudo:', err.message);
  });
}

export const TIPOS_VALIDOS   = ['carro', 'moto', 'bicicleta'];
export const ESTADOS_VALIDOS = ['libre', 'ocupado', 'reservado', 'mantenimiento'];
// 'reservado' y 'ocupado' los maneja el flujo de reservas (crear, llegada, salida, cancelar);
// a mano el administrador solo alterna entre 'libre' y 'mantenimiento'.
const ESTADOS_MANUALES = ['libre', 'mantenimiento'];

function formatearEspacio(espacio) {
  if (!espacio) return null;
  return {
    ...espacio,
    id: Number(espacio.id),
  };
}

export async function obtenerTodos(filtros = {}) {
  const where = {};

  if (filtros.estado) {
    where.estado = filtros.estado;
  }
  if (filtros.tipo) {
    where.tipo = filtros.tipo;
  }

  const espacios = await prisma.espacios.findMany({
    where,
    orderBy: { id: 'asc' },
  });

  return espacios.map(formatearEspacio);
}

export async function obtenerPorId(id) {
  const espacio = await prisma.espacios.findUnique({
    where: { id: BigInt(id) },
  });

  return formatearEspacio(espacio);
}

export async function obtenerTarifaPorTipo(tipo) {
  const tarifa = await prisma.tarifas.findFirst({
    where: { tipo_vehiculo: tipo },
  });
  if (!tarifa) return null;
  return {
    ...tarifa,
    id: Number(tarifa.id),
    precio_hora: Number(tarifa.precio_hora),
    precio_dia: Number(tarifa.precio_dia),
  };
}

export async function obtenerTodasLasTarifas() {
  const tarifas = await prisma.tarifas.findMany({
    orderBy: { id: 'asc' },
  });
  return tarifas.map((t) => ({
    ...t,
    id: Number(t.id),
    precio_hora: Number(t.precio_hora),
    precio_dia: Number(t.precio_dia),
  }));
}

export async function crear(datos) {
  if (!datos.numero || datos.numero.trim() === '' || !datos.tipo || !datos.ubicacion || datos.ubicacion.trim() === '') {
    throw datosInvalidos('Faltan campos obligatorios o están vacíos');
  }
  if (!TIPOS_VALIDOS.includes(datos.tipo)) {
    throw datosInvalidos('El tipo especificado no es válido');
  }
  if (datos.estado && !ESTADOS_VALIDOS.includes(datos.estado)) {
    throw datosInvalidos('El estado especificado no es válido');
  }
  if (datos.estado && !ESTADOS_MANUALES.includes(datos.estado)) {
    throw datosInvalidos('Un espacio nuevo solo puede crearse libre o en mantenimiento');
  }

  const numeroLimpio = datos.numero.trim();
  const espacioExistente = await prisma.espacios.findUnique({
    where: { numero: numeroLimpio },
  });

  if (espacioExistente) {
    throw conflicto('El número de espacio ya existe');
  }

  const nuevo = await prisma.espacios.create({
    data: {
      numero: numeroLimpio,
      tipo: datos.tipo,
      estado: datos.estado || 'libre',
      ubicacion: datos.ubicacion.trim(),
    },
  });

  const formateado = formatearEspacio(nuevo);
  notificarOperadores('celda:estado', formateado);
  if (formateado.estado === 'libre') {
    notificarOperadores('celda:libre', formateado);
  }
  invalidarCacheDia();
  return formateado;
}

export async function actualizar(id, datos) {
  const espacio = await obtenerPorId(id);
  if (!espacio) return null;

  // Un espacio reservado u ocupado está atado a una reserva abierta: su tipo y su estado no se tocan a mano
  // (liberarlo a mano permitiría que otro cliente lo reserve encima de la reserva vigente).
  const enUso = !ESTADOS_MANUALES.includes(espacio.estado);

  if (datos.tipo !== undefined) {
    if (!TIPOS_VALIDOS.includes(datos.tipo)) throw datosInvalidos('Tipo inválido');
    if (enUso && datos.tipo !== espacio.tipo) {
      throw conflicto(`No se puede cambiar el tipo de un espacio ${espacio.estado}: tiene una reserva abierta`);
    }
  }

  if (datos.estado !== undefined && !ESTADOS_VALIDOS.includes(datos.estado)) {
    throw datosInvalidos('Estado inválido');
  }
  if (datos.estado !== undefined && datos.estado !== espacio.estado) {
    if (enUso) {
      throw conflicto(
        `El espacio está ${espacio.estado} por una reserva abierta; su estado cambia solo con la llegada, la salida o la cancelación de esa reserva`
      );
    }
    if (!ESTADOS_MANUALES.includes(datos.estado)) {
      throw datosInvalidos('A mano un espacio solo puede pasar a libre o a mantenimiento; reservado y ocupado los asigna el flujo de reservas');
    }
  }

  if (datos.numero !== undefined) {
    const numeroLimpio = datos.numero.trim();
    if (numeroLimpio === '') throw datosInvalidos('Datos inválidos');

    const duplicado = await prisma.espacios.findFirst({
      where: {
        numero: numeroLimpio,
        NOT: { id: BigInt(id) },
      },
    });

    if (duplicado) {
      throw conflicto('El número de espacio ya existe en otro registro');
    }
  }

  const data = {};
  if (datos.numero !== undefined)    data.numero    = datos.numero.trim();
  if (datos.tipo !== undefined)      data.tipo      = datos.tipo;
  if (datos.estado !== undefined)    data.estado    = datos.estado;
  if (datos.ubicacion !== undefined) data.ubicacion = datos.ubicacion.trim();

  const actualizado = await prisma.espacios.update({
    where: { id: BigInt(id) },
    data,
  });

  const formateado = formatearEspacio(actualizado);
  notificarOperadores('celda:estado', formateado);
  if (formateado.estado === 'libre') {
    notificarOperadores('celda:libre', formateado);
  }
  invalidarCacheDia();
  return formateado;
}

export async function eliminar(id) {
  const espacio = await obtenerPorId(id);
  if (!espacio) return false;

  if (espacio.estado === 'ocupado') {
    throw conflicto('No se puede eliminar un espacio ocupado');
  }
  if (espacio.estado === 'reservado') {
    throw conflicto('No se puede eliminar un espacio reservado');
  }
  // Con reservas en su historial (cobros, reportes) no se borra: se deja en mantenimiento para sacarlo de servicio
  const usosEnReservas = await prisma.reserva_espacio.count({ where: { espacio_id: BigInt(id) } });
  if (usosEnReservas > 0) {
    throw conflicto(
      'No se puede eliminar un espacio con historial de reservas; ponlo en mantenimiento para sacarlo de servicio'
    );
  }

  await prisma.espacios.delete({
    where: { id: BigInt(id) },
  });

  invalidarCacheDia();
  return true;
}
