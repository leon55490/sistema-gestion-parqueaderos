// src/services/usuario.service.js
// Capa de negocio: gestión de usuarios y autenticación con Prisma.

import crypto from 'node:crypto';
import { prisma } from '../db.js';
import { conflicto, datosInvalidos, noAutorizado } from '../errores.js';

// Mapa de sesiones activas en memoria: token -> usuarioId
const sesiones = new Map();

export const ROLES_VALIDOS = ['cliente', 'administrador'];

// Campos públicos que salen en las lecturas: el password NUNCA se selecciona de la BD en consultas públicas
const camposPublicos = {
  id: true,
  created_at: true,
  nombre: true,
  correo: true,
  rol: true,
};

function formatearUsuario(usuario) {
  if (!usuario) return null;
  const { password, ...sinPassword } = usuario;
  return {
    ...sinPassword,
    id: Number(usuario.id),
  };
}

export async function registrar(datos) {
  if (
    !datos.nombre || datos.nombre.trim() === '' ||
    !datos.correo || datos.correo.trim() === '' ||
    !datos.password || datos.password.trim() === ''
  ) {
    throw datosInvalidos('Nombre, correo y password son obligatorios');
  }

  const correoLimpio = datos.correo.trim().toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(correoLimpio)) {
    throw datosInvalidos('El formato del correo electrónico no es válido');
  }

  if (datos.password.length < 6) {
    throw datosInvalidos('La contraseña debe tener al menos 6 caracteres');
  }

  const rol = datos.rol ? datos.rol.trim().toLowerCase() : 'cliente';
  if (!ROLES_VALIDOS.includes(rol)) {
    throw datosInvalidos('El rol debe ser cliente o administrador');
  }

  const usuarioExistente = await prisma.usuarios.findUnique({
    where: { correo: correoLimpio },
  });

  if (usuarioExistente) {
    throw conflicto('Ya existe un usuario registrado con este correo');
  }

  const nuevoUsuario = await prisma.usuarios.create({
    data: {
      nombre: datos.nombre.trim(),
      correo: correoLimpio,
      password: datos.password,
      rol,
    },
    select: camposPublicos,
  });

  // Generar token para inicio de sesión inmediato al registrarse
  const token = crypto.randomUUID();
  sesiones.set(token, Number(nuevoUsuario.id));

  return {
    usuario: formatearUsuario(nuevoUsuario),
    token,
  };
}

export async function login({ correo, password }) {
  if (!correo || correo.trim() === '' || !password || password.trim() === '') {
    throw datosInvalidos('Debe ingresar correo y contraseña');
  }

  const correoLimpio = correo.trim().toLowerCase();
  const usuario = await prisma.usuarios.findUnique({
    where: { correo: correoLimpio },
  });

  if (!usuario || usuario.password !== password) {
    throw noAutorizado('Correo o contraseña incorrectos');
  }

  const token = crypto.randomUUID();
  sesiones.set(token, Number(usuario.id));

  return {
    usuario: formatearUsuario(usuario),
    token,
  };
}

export function logout(token) {
  if (!token) return false;
  return sesiones.delete(token);
}

export async function obtenerPorToken(token) {
  if (!token || !sesiones.has(token)) return null;
  const usuarioId = sesiones.get(token);
  const usuario = await prisma.usuarios.findUnique({
    where: { id: BigInt(usuarioId) },
    select: camposPublicos,
  });
  return formatearUsuario(usuario);
}

export async function obtenerTodos() {
  const usuarios = await prisma.usuarios.findMany({
    select: camposPublicos,
    orderBy: { id: 'asc' },
  });
  return usuarios.map(formatearUsuario);
}

export async function obtenerPorId(id) {
  const usuario = await prisma.usuarios.findUnique({
    where: { id: BigInt(id) },
    select: camposPublicos,
  });
  return formatearUsuario(usuario);
}
