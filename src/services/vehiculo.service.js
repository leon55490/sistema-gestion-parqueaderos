// src/services/vehiculo.service.js
// Capa de negocio: gestión de vehículos asociados a usuarios (1:N).
import { prisma } from '../db.js';
import { conflicto, datosInvalidos, noEncontrado } from '../errores.js';
import { TIPOS_VALIDOS } from './espacio.service.js';

const camposPropietario = {
  select: { id: true, nombre: true, correo: true, rol: true },
};

function formatearVehiculo(vehiculo) {
  if (!vehiculo) return null;
  return {
    ...vehiculo,
    id: Number(vehiculo.id),
    usuario_id: vehiculo.usuario_id ? Number(vehiculo.usuario_id) : null,
    ...(vehiculo.usuarios !== undefined && {
      usuarios: vehiculo.usuarios
        ? { ...vehiculo.usuarios, id: Number(vehiculo.usuarios.id) }
        : null,
    }),
  };
}

function normalizarOpcional(valor) {
  if (valor === undefined) return undefined;
  if (valor === null) return null;
  const limpio = String(valor).trim();
  return limpio === '' ? null : limpio;
}

// Autorización de recurso ("Mis Cosas"): un cliente solo accede a sus propios vehículos.
// Si pertenece a otro usuario, respondemos 404 para no revelar que ese ID existe.
function verificarAcceso(vehiculo, usuario) {
  if (!vehiculo) throw noEncontrado('Vehículo no encontrado');
  if (usuario && usuario.rol !== 'administrador' && Number(vehiculo.usuario_id) !== Number(usuario.id)) {
    throw noEncontrado('Vehículo no encontrado');
  }
}

export async function listarVehiculos({ usuarioId, tipo, placa, pagina = 1, porPagina = 10 } = {}) {
  const where = {
    usuario_id: usuarioId ? BigInt(usuarioId) : undefined,
    tipo: tipo || undefined,
    placa: placa ? { contains: placa.trim().toUpperCase(), mode: 'insensitive' } : undefined,
  };

  const [datos, total] = await Promise.all([
    prisma.vehiculos.findMany({
      where,
      orderBy: { created_at: 'desc' },
      skip: (pagina - 1) * porPagina,
      take: porPagina,
      include: { usuarios: camposPropietario },
    }),
    prisma.vehiculos.count({ where }),
  ]);

  return {
    datos: datos.map(formatearVehiculo),
    paginacion: {
      pagina,
      porPagina,
      total,
      totalPaginas: Math.ceil(total / porPagina),
    },
  };
}

export async function obtenerVehiculo(id, usuario) {
  const vehiculo = await prisma.vehiculos.findUnique({
    where: { id: BigInt(id) },
    include: { usuarios: camposPropietario },
  });

  verificarAcceso(vehiculo, usuario);
  return formatearVehiculo(vehiculo);
}

export async function crearVehiculo({ usuarioId, placa, marca, modelo, color, tipo }) {
  if (!placa || placa.trim() === '' || !tipo) {
    throw datosInvalidos('La placa y el tipo de vehículo son obligatorios');
  }
  if (!TIPOS_VALIDOS.includes(tipo)) {
    throw datosInvalidos(`El tipo debe ser uno de: ${TIPOS_VALIDOS.join(', ')}`);
  }

  const usuario = await prisma.usuarios.findUnique({
    where: { id: BigInt(usuarioId) },
    select: { id: true },
  });
  if (!usuario) throw noEncontrado(`Usuario ${usuarioId} no existe`);

  const placaLimpia = placa.trim().toUpperCase();
  const existente = await prisma.vehiculos.findUnique({
    where: { placa: placaLimpia },
  });
  if (existente) {
    throw conflicto(`Ya existe un vehículo registrado con la placa "${placaLimpia}"`);
  }

  const nuevo = await prisma.vehiculos.create({
    data: {
      usuario_id: BigInt(usuarioId),
      placa: placaLimpia,
      marca: normalizarOpcional(marca) ?? null,
      modelo: normalizarOpcional(modelo) ?? null,
      color: normalizarOpcional(color) ?? null,
      tipo,
    },
    include: { usuarios: camposPropietario },
  });

  return formatearVehiculo(nuevo);
}

export async function actualizarVehiculo(id, datos, usuario) {
  const vehiculo = await prisma.vehiculos.findUnique({
    where: { id: BigInt(id) },
  });
  verificarAcceso(vehiculo, usuario);

  const data = {};

  if (datos.placa !== undefined) {
    const placaLimpia = datos.placa.trim().toUpperCase();
    if (placaLimpia === '') throw datosInvalidos('La placa no puede estar vacía');

    const duplicado = await prisma.vehiculos.findFirst({
      where: {
        placa: placaLimpia,
        NOT: { id: BigInt(id) },
      },
    });
    if (duplicado) {
      throw conflicto(`Ya existe otro vehículo registrado con la placa "${placaLimpia}"`);
    }
    data.placa = placaLimpia;
  }

  if (datos.tipo !== undefined) {
    if (!TIPOS_VALIDOS.includes(datos.tipo)) {
      throw datosInvalidos(`El tipo debe ser uno de: ${TIPOS_VALIDOS.join(', ')}`);
    }
    data.tipo = datos.tipo;
  }

  if (datos.marca !== undefined) data.marca = normalizarOpcional(datos.marca);
  if (datos.modelo !== undefined) data.modelo = normalizarOpcional(datos.modelo);
  if (datos.color !== undefined) data.color = normalizarOpcional(datos.color);

  if (datos.usuarioId !== undefined && usuario?.rol === 'administrador') {
    const propietario = await prisma.usuarios.findUnique({
      where: { id: BigInt(datos.usuarioId) },
      select: { id: true },
    });
    if (!propietario) throw noEncontrado(`Usuario ${datos.usuarioId} no existe`);
    data.usuario_id = BigInt(datos.usuarioId);
  }

  const actualizado = await prisma.vehiculos.update({
    where: { id: BigInt(id) },
    data,
    include: { usuarios: camposPropietario },
  });

  return formatearVehiculo(actualizado);
}

export async function eliminarVehiculo(id, usuario) {
  const vehiculo = await prisma.vehiculos.findUnique({
    where: { id: BigInt(id) },
  });
  verificarAcceso(vehiculo, usuario);

  const reservasAsociadas = await prisma.reservas.count({
    where: { vehiculo_id: BigInt(id) },
  });
  if (reservasAsociadas > 0) {
    throw conflicto('No se puede eliminar un vehículo que tiene reservas asociadas');
  }

  await prisma.vehiculos.delete({
    where: { id: BigInt(id) },
  });

  return true;
}
