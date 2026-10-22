// src/controllers/espacio.controller.js
// Capa de presentación: traduce HTTP ↔ negocio.

import * as servicio from '../services/espacio.service.js';

export async function listar(req, res, next) {
  try {
    const espacios = await servicio.obtenerTodos({
      estado: req.query.estado,
      tipo: req.query.tipo
    });
    res.json(espacios);
  } catch(error) {
    next(error);
  }
}

export async function obtener(req, res, next) {
  try {
    const id = Number(req.params.id);
    const espacio = await servicio.obtenerPorId(id);
    if (!espacio) return res.status(404).json({ error: 'Espacio no encontrado' });
    
    res.json(espacio);
  } catch(error) {
    next(error);
  }
}

export async function crear(req, res, next) {
  try {
    const nuevo = await servicio.crear(req.body);
    res.status(201).json(nuevo);
  } catch (error) {
    next(error);
  }
}

export async function actualizar(req, res, next) {
  try {
    const id = Number(req.params.id);
    const espacio = await servicio.actualizar(id, req.body);
    if (!espacio) return res.status(404).json({ error: 'Espacio no encontrado' });
    res.json(espacio);
  } catch (error) {
    next(error);
  }
}

export async function eliminar(req, res, next) {
  try {
    const id = Number(req.params.id);
    const eliminado = await servicio.eliminar(id);
    if (!eliminado) return res.status(404).json({ error: 'Espacio no encontrado' });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
}
