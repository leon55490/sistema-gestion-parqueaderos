// src/controllers/auth.controller.js
// Capa de presentación para autenticación (registro, login, perfil, logout).
import * as usuarioService from '../services/usuario.service.js';

export async function registro(req, res, next) {
  try {
    // Regla de seguridad (Semana 8): el registro público SIEMPRE crea un usuario con rol 'cliente'
    // (se ignora cualquier campo 'rol' enviado en req.body para evitar escalación de privilegios).
    const resultado = await usuarioService.registrar({
      nombre: req.body.nombre,
      correo: req.body.correo,
      password: req.body.password,
      rol: 'cliente',
    });
    res.status(201).json({
      mensaje: 'Usuario registrado exitosamente',
      usuario: resultado.usuario,
      token: resultado.token,
    });
  } catch (error) {
    next(error);
  }
}

export async function login(req, res, next) {
  try {
    const resultado = await usuarioService.login(req.body);
    res.json({
      mensaje: 'Inicio de sesión exitoso',
      usuario: resultado.usuario,
      token: resultado.token,
    });
  } catch (error) {
    next(error);
  }
}

export async function perfil(req, res, next) {
  try {
    const usuario = await usuarioService.obtenerPorId(req.usuario.id);
    res.json({ usuario });
  } catch (error) {
    next(error);
  }
}

export function logout(req, res, next) {
  try {
    usuarioService.logout(req.token);
    res.json({ mensaje: 'Sesión cerrada correctamente' });
  } catch (error) {
    next(error);
  }
}
