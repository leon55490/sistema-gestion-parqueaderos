// src/services/usuario.service.js
// Capa de negocio: gestión de usuarios y autenticación con Prisma, bcrypt y JWT.
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { prisma } from '../db.js';
import { conflicto, datosInvalidos, noAutorizado, noEncontrado } from '../errores.js';

const JWT_SECRET = process.env.JWT_SECRET ?? 'parqueaderos_secreto_desarrollo_2026_cambiar_en_produccion';
const JWT_EXPIRA = process.env.JWT_EXPIRA ?? '4h';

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

function firmarToken(usuario) {
  return jwt.sign(
    {
      sub: Number(usuario.id),
      rol: usuario.rol,
      nombre: usuario.nombre,
      correo: usuario.correo,
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRA }
  );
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

  // En el registro público (/api/auth/registro), el rol es siempre 'cliente' por defecto
  // (o el rol válido si lo crea un administrador desde /api/usuarios)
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

  // Nunca se guarda una contraseña en texto plano: se hashea con bcrypt (factor de costo 10)
  const passwordHash = await bcrypt.hash(datos.password, 10);

  const nuevoUsuario = await prisma.usuarios.create({
    data: {
      nombre: datos.nombre.trim(),
      correo: correoLimpio,
      password: passwordHash,
      rol,
    },
    select: camposPublicos,
  });

  const usuarioFormateado = formatearUsuario(nuevoUsuario);
  const token = firmarToken(usuarioFormateado);

  return {
    usuario: usuarioFormateado,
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

  // Mismo mensaje si el correo no existe o la contraseña falla (no dar pistas a un atacante)
  if (!usuario) {
    throw noAutorizado('Credenciales inválidas');
  }

  // Verificación con bcrypt.compare (con soporte transparente si aún hubiera una fila previa sin hashear)
  const esHashBcrypt = typeof usuario.password === 'string' && usuario.password.startsWith('$2');
  const coincide = esHashBcrypt
    ? await bcrypt.compare(password, usuario.password)
    : usuario.password === password;

  if (!coincide) {
    throw noAutorizado('Credenciales inválidas');
  }

  const usuarioFormateado = formatearUsuario(usuario);
  const token = firmarToken(usuarioFormateado);

  return {
    usuario: usuarioFormateado,
    token,
  };
}

export function logout() {
  // Con JWT stateless la sesión se cierra descartando el token en el cliente
  return true;
}

export async function obtenerPorToken(token) {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const usuario = await prisma.usuarios.findUnique({
      where: { id: BigInt(payload.sub) },
      select: camposPublicos,
    });
    return formatearUsuario(usuario);
  } catch {
    return null;
  }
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
  if (!usuario) throw noEncontrado('Usuario no encontrado');
  return formatearUsuario(usuario);
}

export async function crearUsuario({ nombre, correo, password, rol = 'cliente' }) {
  const resultado = await registrar({ nombre, correo, password, rol });
  return resultado.usuario;
}
