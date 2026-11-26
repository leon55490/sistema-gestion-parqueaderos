// src/controllers/espacio.controller.js
// Capa de presentación: traduce HTTP ↔ negocio.

import * as servicio from '../services/espacio.service.js';
import { consultarTasaUsdCop, convertirTarifaParqueadero } from '../services/tasas.service.js';

export async function listar(req, res, next) {
  try {
    const espacios = await servicio.obtenerTodos({
      estado: req.query.estado,
      tipo: req.query.tipo,
    });
    res.json(espacios);
  } catch (error) {
    next(error);
  }
}

export async function obtener(req, res, next) {
  try {
    const id = Number(req.params.id);
    const espacio = await servicio.obtenerPorId(id);
    if (!espacio) return res.status(404).json({ error: 'Espacio no encontrado' });

    res.json(espacio);
  } catch (error) {
    next(error);
  }
}

// Semana 9 (Plus API de terceros): consultar tarifa de un espacio en COP y USD para extranjeros
export async function tarifaUsd(req, res, next) {
  try {
    const id = Number(req.params.id);
    const espacio = await servicio.obtenerPorId(id);
    if (!espacio) return res.status(404).json({ error: 'Espacio no encontrado' });

    const tarifa = await servicio.obtenerTarifaPorTipo(espacio.tipo);
    const precioHora = tarifa ? tarifa.precio_hora : 3000;
    const precioDia = tarifa ? tarifa.precio_dia : 20000;

    // Nunca lanza 500: si la API externa falla o tarda > 3s, degrada con elegancia
    const conversion = await convertirTarifaParqueadero({ precioHora, precioDia });

    res.json({
      id: espacio.id,
      numero: espacio.numero,
      tipo: espacio.tipo,
      ubicacion: espacio.ubicacion,
      cop: conversion.precioHora.cop,
      usd: conversion.precioHora.usd,
      ...conversion,
    });
  } catch (error) {
    next(error);
  }
}

// Semana 9 (Plus API de terceros): catálogo completo de tarifas en COP y USD para extranjeros
export async function listarTarifasUsd(_req, res, next) {
  try {
    const tarifas = await servicio.obtenerTodasLasTarifas();
    let tasaCop = null;
    let fuente = 'open.er-api.com';

    try {
      tasaCop = await consultarTasaUsdCop();
    } catch (error) {
      console.error('API de tasas no disponible:', error.message);
      fuente = 'no-disponible';
    }

    const resultado = tarifas.map((t) => ({
      id: t.id,
      tipo_vehiculo: t.tipo_vehiculo,
      precioHora: {
        cop: t.precio_hora,
        usd: tasaCop ? Number((t.precio_hora / tasaCop).toFixed(2)) : null,
      },
      precioDia: {
        cop: t.precio_dia,
        usd: tasaCop ? Number((t.precio_dia / tasaCop).toFixed(2)) : null,
      },
    }));

    res.json({
      tasa: tasaCop,
      fuente,
      tarifas: resultado,
    });
  } catch (error) {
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
