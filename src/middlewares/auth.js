// src/middlewares/auth.js
// Middlewares para verificar autenticación (JWT) y control de acceso basado en roles.
import 'dotenv/config';
import jwt from 'jsonwebtoken';
import { estaRevocado } from '../revocacion.js';

export function obtenerJwtSecret() {
  const secreto = process.env.JWT_SECRET;
  if (!secreto) {
    throw new Error('Falta JWT_SECRET en el archivo .env');
  }
  return secreto;
}

// Autenticación: ¿quién eres? Verifica el token JWT del header Authorization
export async function autenticar(req, res, next) {
  const headerAuth = req.headers.authorization;

  if (!headerAuth) {
    return res.status(401).json({
      error: 'Token de autenticación no proporcionado. Incluye el header: Authorization: Bearer <token>',
    });
  }

  // Permite tanto "Bearer <token>" como "<token>" directo
  const token = headerAuth.startsWith('Bearer ') ? headerAuth.slice(7).trim() : headerAuth.trim();

  if (!token) {
    return res.status(401).json({ error: 'Token requerido' });
  }

  let payload;
  try {
    payload = jwt.verify(token, obtenerJwtSecret());
  } catch {
    // Firma inválida o token expirado
    return res.status(401).json({ error: 'Token inválido o expirado' });
  }

  // Token cerrado con POST /api/auth/logout: deja de ser válido aunque su firma y "exp" sigan vigentes
  if (await estaRevocado(token)) {
    return res.status(401).json({ error: 'Token revocado: la sesión fue cerrada' });
  }

  // Dejamos la identidad verificada disponible para controllers y middlewares siguientes
  req.usuario = {
    id: Number(payload.sub),
    rol: payload.rol,
    nombre: payload.nombre,
    correo: payload.correo,
  };
  req.token = token;
  req.tokenExp = payload.exp;
  next();
}

// Personal del parqueadero: el operador atiende portería (ingresos, salidas, cobros) y el administrador además gestiona el sistema
export const ROLES_PERSONAL = ['administrador', 'operador'];
export function esPersonal(rol) {
  return ROLES_PERSONAL.includes(rol);
}

// Autorización: ¿tienes permiso? Se usa DESPUÉS de autenticar
export function permitirRoles(...rolesPermitidos) {
  return (req, res, next) => {
    if (!req.usuario) {
      return res.status(401).json({ error: 'Usuario no autenticado' });
    }

    if (!rolesPermitidos.includes(req.usuario.rol)) {
      // 403: sé quién eres, pero no tienes permisos para esta operación
      return res.status(403).json({
        error: `Acceso denegado: se requiere uno de los roles [${rolesPermitidos.join(', ')}]`,
      });
    }

    next();
  };
}

// Alias de compatibilidad para rutas existentes
export const autenticarUsuario = autenticar;
export const requiereRol = permitirRoles;
