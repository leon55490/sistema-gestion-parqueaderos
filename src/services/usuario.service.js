// src/services/usuario.service.js
// Capa de negocio: gestión de usuarios y autenticación con Prisma, bcrypt y JWT.
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { prisma } from '../db.js';
import { conflicto, datosInvalidos, noAutorizado, noEncontrado, prohibido } from '../errores.js';
import { obtenerJwtSecret } from '../middlewares/auth.js';
import { revocarToken } from '../revocacion.js';

export const ROLES_VALIDOS = ['cliente', 'operador', 'administrador'];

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
    obtenerJwtSecret(),
    { expiresIn: process.env.JWT_EXPIRA ?? '4h' }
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
    throw datosInvalidos(`El rol debe ser uno de: ${ROLES_VALIDOS.join(', ')}`);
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

  // Verificación estricta con bcrypt.compare (nunca se aceptan contraseñas en texto plano)
  if (typeof usuario.password !== 'string' || !usuario.password.startsWith('$2')) {
    throw noAutorizado('Credenciales inválidas');
  }
  const coincide = await bcrypt.compare(password, usuario.password);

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

// Cierra la sesión en el servidor: el token queda en la lista de revocación hasta su expiración natural
export async function logout(token, expSegundos) {
  return revocarToken(token, expSegundos);
}

export async function obtenerPorToken(token) {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, obtenerJwtSecret());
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

export async function actualizarUsuario(id, datos, solicitante) {
  // Control de acceso antes de revelar si otro ID existe o no
  if (solicitante && solicitante.rol !== 'administrador' && Number(solicitante.id) !== Number(id)) {
    throw prohibido('No tienes permiso para modificar el perfil de otro usuario');
  }

  const actual = await prisma.usuarios.findUnique({
    where: { id: BigInt(id) },
    select: camposPublicos,
  });
  if (!actual) throw noEncontrado('Usuario no encontrado');

  if (
    datos.rol !== undefined &&
    solicitante &&
    solicitante.rol !== 'administrador' &&
    datos.rol.trim().toLowerCase() !== actual.rol
  ) {
    throw prohibido('Solo un administrador puede cambiar el rol de un usuario');
  }

  const data = {};

  if (datos.nombre !== undefined) {
    const nombreLimpio = String(datos.nombre).trim();
    if (!nombreLimpio) throw datosInvalidos('El nombre no puede estar vacío');
    data.nombre = nombreLimpio;
  }

  if (datos.correo !== undefined) {
    const correoLimpio = String(datos.correo).trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(correoLimpio)) {
      throw datosInvalidos('El formato del correo electrónico no es válido');
    }

    const duplicado = await prisma.usuarios.findFirst({
      where: {
        correo: correoLimpio,
        NOT: { id: BigInt(id) },
      },
      select: { id: true },
    });
    if (duplicado) {
      throw conflicto('Ya existe otro usuario registrado con este correo');
    }
    data.correo = correoLimpio;
  }

  if (datos.password !== undefined) {
    if (typeof datos.password !== 'string' || datos.password.length < 6) {
      throw datosInvalidos('La contraseña debe tener al menos 6 caracteres');
    }
    data.password = await bcrypt.hash(datos.password, 10);
  }

  if (datos.rol !== undefined && (!solicitante || solicitante.rol === 'administrador')) {
    const rolLimpio = String(datos.rol).trim().toLowerCase();
    if (!ROLES_VALIDOS.includes(rolLimpio)) {
      throw datosInvalidos(`El rol debe ser uno de: ${ROLES_VALIDOS.join(', ')}`);
    }
    data.rol = rolLimpio;
  }

  const actualizado = await prisma.usuarios.update({
    where: { id: BigInt(id) },
    data,
    select: camposPublicos,
  });

  return formatearUsuario(actualizado);
}

export async function eliminarUsuario(id, solicitante) {
  if (solicitante && Number(solicitante.id) === Number(id)) {
    throw conflicto('No puedes eliminar tu propia cuenta activa');
  }

  const actual = await prisma.usuarios.findUnique({
    where: { id: BigInt(id) },
    select: { id: true },
  });
  if (!actual) throw noEncontrado('Usuario no encontrado');

  const [vehiculosAsociados, reservasAsociadas] = await Promise.all([
    prisma.vehiculos.count({ where: { usuario_id: BigInt(id) } }),
    prisma.reservas.count({ where: { usuario_id: BigInt(id) } }),
  ]);

  if (vehiculosAsociados > 0 || reservasAsociadas > 0) {
    throw conflicto('No se puede eliminar un usuario que tiene vehículos o reservas asociadas');
  }

  await prisma.usuarios.delete({
    where: { id: BigInt(id) },
  });

  return true;
}
