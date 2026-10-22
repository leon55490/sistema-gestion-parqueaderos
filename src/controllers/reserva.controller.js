// src/controllers/reserva.controller.js — traduce HTTP ↔ negocio (mismo patrón de CampusEats)
import * as servicio from '../services/reserva.service.js';

export async function crear(req, res, next) {
  try {
    const reserva = await servicio.crearReserva({
      usuarioId: req.body.usuarioId,
      vehiculoId: req.body.vehiculoId,
      fechaInicio: req.body.fechaInicio,
      fechaFin: req.body.fechaFin,
      items: req.body.items,
    });
    res.status(201).json(reserva);
  } catch (error) {
    next(error);
  }
}

export async function listar(req, res, next) {
  try {
    const resultado = await servicio.listarReservas({
      estado: req.query.estado,
      pagina: Number(req.query.pagina) || 1, // los query params llegan como texto
      porPagina: Number(req.query.porPagina) || 10,
      desde: req.query.desde,
    });
    res.json(resultado);
  } catch (error) {
    next(error);
  }
}

export async function obtener(req, res, next) {
  try {
    const reserva = await servicio.obtenerReserva(Number(req.params.id));
    res.json(reserva);
  } catch (error) {
    next(error); // el 404 lo lanza el service
  }
}

export async function cambiarEstado(req, res, next) {
  try {
    const reserva = await servicio.cambiarEstado(Number(req.params.id), req.body.estado);
    res.json(reserva);
  } catch (error) {
    next(error);
  }
}
