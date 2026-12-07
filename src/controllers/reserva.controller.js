// src/controllers/reserva.controller.js — traduce HTTP ↔ negocio (mismo patrón de CampusEats)
import fs from 'node:fs/promises';
import * as servicio from '../services/reserva.service.js';
import { precioEnDolares } from '../services/tasas.service.js';

export async function crear(req, res, next) {
  try {
    // Regla de oro (Semana 8): la identidad NUNCA se acepta del cliente (req.body.usuarioId);
    // se deriva siempre del token verificado (req.usuario.id).
    const reserva = await servicio.crearReserva({
      usuarioId: req.usuario.id,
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

export async function listarMias(req, res, next) {
  try {
    // Filtra exclusivamente por req.usuario.id extraído del JWT verificado
    const resultado = await servicio.listarReservas({
      usuarioId: req.usuario.id,
      estado: req.query.estado,
      pagina: Number(req.query.pagina) || 1,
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
    const reserva = await servicio.obtenerReserva(Number(req.params.id), req.usuario);
    res.json(reserva);
  } catch (error) {
    next(error); // el 404 lo lanza el service
  }
}

export async function subirFotoPlaca(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Adjunta un archivo en el campo "imagen"' });
    }
    // Guardamos la RUTA pública en la BD, nunca los bytes del archivo dentro de la BD
    const reserva = await servicio.registrarFotoPlacaIngreso(
      Number(req.params.id),
      `/imagenes/placas/${req.file.filename}`
    );
    res.json(reserva);
  } catch (error) {
    // Hardening: si la reserva no existe (404) o ya finalizó (409), eliminamos el archivo huérfano del disco
    if (req.file?.path) {
      await fs.unlink(req.file.path).catch(() => {});
    }
    next(error);
  }
}

export async function registrarSalida(req, res, next) {
  try {
    const reserva = await servicio.registrarSalida(Number(req.params.id));
    res.json(reserva);
  } catch (error) {
    next(error);
  }
}

export async function reciboUsd(req, res, next) {
  try {
    const reserva = await servicio.obtenerReserva(Number(req.params.id), req.usuario);
    const conversion = await precioEnDolares(reserva.total); // nunca lanza: degrada con elegancia
    res.json({
      reservaId: reserva.id,
      estado: reserva.estado,
      placa: reserva.vehiculos?.placa ?? null,
      ...conversion,
    });
  } catch (error) {
    next(error);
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

export async function cancelar(req, res, next) {
  try {
    const reserva = await servicio.cancelarReserva(Number(req.params.id), req.usuario);
    res.json(reserva);
  } catch (error) {
    next(error);
  }
}

export async function actualizar(req, res, next) {
  try {
    const reserva = await servicio.actualizarReserva(
      Number(req.params.id),
      {
        vehiculoId: req.body.vehiculoId,
        fechaInicio: req.body.fechaInicio,
        fechaFin: req.body.fechaFin,
        items: req.body.items, // opcional: [{ espacioId, horas }] reemplaza los espacios de la reserva
      },
      req.usuario
    );
    res.json(reserva);
  } catch (error) {
    next(error);
  }
}

export async function eliminar(req, res, next) {
  try {
    await servicio.eliminarReserva(Number(req.params.id));
    res.status(204).end();
  } catch (error) {
    next(error);
  }
}
