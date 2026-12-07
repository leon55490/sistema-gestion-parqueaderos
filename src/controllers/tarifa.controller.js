// src/controllers/tarifa.controller.js — traduce HTTP ↔ negocio para /api/tarifas
import * as servicio from '../services/tarifa.service.js';

export async function listar(req, res, next) {
  try {
    const tarifas = await servicio.listarTarifas({
      tipo: req.query.tipo ?? req.query.tipo_vehiculo,
    });
    res.json(tarifas);
  } catch (error) {
    next(error);
  }
}

export async function obtener(req, res, next) {
  try {
    const tarifa = await servicio.obtenerTarifa(Number(req.params.id));
    res.json(tarifa);
  } catch (error) {
    next(error);
  }
}

export async function crear(req, res, next) {
  try {
    const nueva = await servicio.crearTarifa({
      tipo_vehiculo: req.body.tipo_vehiculo,
      precio_hora: req.body.precio_hora,
      precio_dia: req.body.precio_dia,
      fecha_inicio: req.body.fecha_inicio,
      fecha_fin: req.body.fecha_fin,
    });
    res.status(201).json(nueva);
  } catch (error) {
    next(error);
  }
}

export async function actualizar(req, res, next) {
  try {
    const actualizada = await servicio.actualizarTarifa(Number(req.params.id), {
      tipo_vehiculo: req.body.tipo_vehiculo,
      precio_hora: req.body.precio_hora,
      precio_dia: req.body.precio_dia,
      fecha_inicio: req.body.fecha_inicio,
      fecha_fin: req.body.fecha_fin,
    });
    res.json(actualizada);
  } catch (error) {
    next(error);
  }
}

export async function eliminar(req, res, next) {
  try {
    await servicio.eliminarTarifa(Number(req.params.id));
    res.status(204).end();
  } catch (error) {
    next(error);
  }
}
