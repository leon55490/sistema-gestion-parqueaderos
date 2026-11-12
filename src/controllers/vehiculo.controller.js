// src/controllers/vehiculo.controller.js — traduce HTTP ↔ negocio para /api/vehiculos
import * as servicio from '../services/vehiculo.service.js';

export async function listar(req, res, next) {
  try {
    const resultado = await servicio.listarVehiculos({
      usuarioId: req.query.usuarioId ? Number(req.query.usuarioId) : undefined,
      tipo: req.query.tipo,
      placa: req.query.placa,
      pagina: Number(req.query.pagina) || 1,
      porPagina: Number(req.query.porPagina) || 10,
    });
    res.json(resultado);
  } catch (error) {
    next(error);
  }
}

export async function listarMios(req, res, next) {
  try {
    // Regla de oro: filtra exclusivamente por req.usuario.id extraído del JWT verificado
    const resultado = await servicio.listarVehiculos({
      usuarioId: req.usuario.id,
      tipo: req.query.tipo,
      placa: req.query.placa,
      pagina: Number(req.query.pagina) || 1,
      porPagina: Number(req.query.porPagina) || 10,
    });
    res.json(resultado);
  } catch (error) {
    next(error);
  }
}

export async function obtener(req, res, next) {
  try {
    const vehiculo = await servicio.obtenerVehiculo(Number(req.params.id), req.usuario);
    res.json(vehiculo);
  } catch (error) {
    next(error);
  }
}

export async function crear(req, res, next) {
  try {
    // Un cliente siempre registra el vehículo a su propio usuarioId del JWT.
    // Un administrador puede opcionalmente especificar usuarioId para asignarlo a otro usuario.
    const usuarioId =
      req.usuario.rol === 'administrador' && req.body.usuarioId
        ? req.body.usuarioId
        : req.usuario.id;

    const vehiculo = await servicio.crearVehiculo({
      usuarioId,
      placa: req.body.placa,
      marca: req.body.marca,
      modelo: req.body.modelo,
      color: req.body.color,
      tipo: req.body.tipo,
    });
    res.status(201).json(vehiculo);
  } catch (error) {
    next(error);
  }
}

export async function actualizar(req, res, next) {
  try {
    const vehiculo = await servicio.actualizarVehiculo(
      Number(req.params.id),
      {
        placa: req.body.placa,
        marca: req.body.marca,
        modelo: req.body.modelo,
        color: req.body.color,
        tipo: req.body.tipo,
        usuarioId: req.usuario.rol === 'administrador' ? req.body.usuarioId : undefined,
      },
      req.usuario
    );
    res.json(vehiculo);
  } catch (error) {
    next(error);
  }
}

export async function eliminar(req, res, next) {
  try {
    await servicio.eliminarVehiculo(Number(req.params.id), req.usuario);
    res.status(204).end();
  } catch (error) {
    next(error);
  }
}
