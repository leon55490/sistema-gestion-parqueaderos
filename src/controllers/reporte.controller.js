// src/controllers/reporte.controller.js
import * as servicio from '../services/reporte.service.js';

export async function recaudoDia(_req, res, next) {
  try {
    res.json(await servicio.recaudoDelDiaConCache()); // Semana 12: primero Redis, si no PostgreSQL
  } catch (error) {
    next(error);
  }
}

// Reporte histórico por rango de fechas (consulta directa a PostgreSQL)
export async function recaudoRango(req, res, next) {
  try {
    res.json(await servicio.recaudoPorRango({ desde: req.query.desde, hasta: req.query.hasta }));
  } catch (error) {
    next(error);
  }
}
