// src/controllers/usuario.controller.js
// Capa de presentación para consulta y administración de usuarios.
import * as usuarioService from '../services/usuario.service.js';
import { prohibido } from '../errores.js';

export async function listar(req, res, next) {
  try {
    const usuarios = await usuarioService.obtenerTodos();
    res.json(usuarios);
  } catch (error) {
    next(error);
  }
}

export async function obtener(req, res, next) {
  try {
    const id = Number(req.params.id);

    // Un cliente solo puede ver su propio perfil; el administrador puede ver cualquier perfil
    if (req.usuario.rol !== 'administrador' && Number(req.usuario.id) !== id) {
      throw prohibido('No tienes permiso para consultar el perfil de otro usuario');
    }

    const usuario = await usuarioService.obtenerPorId(id);
    res.json(usuario);
  } catch (error) {
    next(error);
  }
}

export async function crear(req, res, next) {
  try {
    const usuario = await usuarioService.crearUsuario(req.body);
    res.status(201).json(usuario);
  } catch (error) {
    next(error);
  }
}

export async function actualizar(req, res, next) {
  try {
    const id = Number(req.params.id);
    const usuario = await usuarioService.actualizarUsuario(id, req.body, req.usuario);
    res.json(usuario);
  } catch (error) {
    next(error);
  }
}

export async function eliminar(req, res, next) {
  try {
    const id = Number(req.params.id);
    await usuarioService.eliminarUsuario(id, req.usuario);
    res.status(204).end();
  } catch (error) {
    next(error);
  }
}
