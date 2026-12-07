// src/routes/tarifa.routes.js
// Consultar tarifas es público; crear, actualizar y eliminar requiere rol 'administrador'.
import { Router } from 'express';
import { body, param, query } from 'express-validator';
import * as controlador from '../controllers/tarifa.controller.js';
import { autenticar, permitirRoles } from '../middlewares/auth.js';
import { validar } from '../middlewares/validar.js';
import { TIPOS_VALIDOS } from '../services/espacio.service.js';

const router = Router();

// Permite enviar tanto snake_case (tipo_vehiculo, precio_hora, precio_dia) como camelCase
function normalizarCuerpoTarifa(req, _res, next) {
  if (req.body && typeof req.body === 'object') {
    if (req.body.tipo_vehiculo === undefined && req.body.tipoVehiculo !== undefined) {
      req.body.tipo_vehiculo = req.body.tipoVehiculo;
    }
    if (req.body.precio_hora === undefined && req.body.precioHora !== undefined) {
      req.body.precio_hora = req.body.precioHora;
    }
    if (req.body.precio_dia === undefined && req.body.precioDia !== undefined) {
      req.body.precio_dia = req.body.precioDia;
    }
    if (req.body.fecha_inicio === undefined && req.body.fechaInicio !== undefined) {
      req.body.fecha_inicio = req.body.fechaInicio;
    }
    if (req.body.fecha_fin === undefined && req.body.fechaFin !== undefined) {
      req.body.fecha_fin = req.body.fechaFin;
    }
  }
  next();
}

// Consultar tarifas: Público
router.get(
  '/',
  query('tipo').optional().isIn(TIPOS_VALIDOS).withMessage(`tipo debe ser uno de: ${TIPOS_VALIDOS.join(', ')}`),
  query('tipo_vehiculo').optional().isIn(TIPOS_VALIDOS).withMessage(`tipo_vehiculo debe ser uno de: ${TIPOS_VALIDOS.join(', ')}`),
  validar,
  controlador.listar
);

router.get(
  '/:id',
  param('id').isInt({ min: 1 }).withMessage('El id debe ser un entero positivo'),
  validar,
  controlador.obtener
);

// Crear tarifa: Solo administrador
router.post(
  '/',
  autenticar,
  permitirRoles('administrador'),
  normalizarCuerpoTarifa,
  body('tipo_vehiculo')
    .trim()
    .notEmpty()
    .withMessage('tipo_vehiculo es obligatorio')
    .isIn(TIPOS_VALIDOS)
    .withMessage(`tipo_vehiculo debe ser uno de: ${TIPOS_VALIDOS.join(', ')}`),
  body('precio_hora').isInt({ min: 1 }).withMessage('precio_hora debe ser un entero positivo').toInt(),
  body('precio_dia').isInt({ min: 1 }).withMessage('precio_dia debe ser un entero positivo').toInt(),
  body('fecha_inicio').optional().isISO8601().withMessage('fecha_inicio debe ser una fecha ISO8601 válida'),
  body('fecha_fin').optional({ values: 'null' }).isISO8601().withMessage('fecha_fin debe ser una fecha ISO8601 válida'),
  validar,
  controlador.crear
);

// Actualizar tarifa: Solo administrador
router.put(
  '/:id',
  autenticar,
  permitirRoles('administrador'),
  normalizarCuerpoTarifa,
  param('id').isInt({ min: 1 }).withMessage('El id debe ser un entero positivo'),
  body('tipo_vehiculo')
    .optional()
    .trim()
    .isIn(TIPOS_VALIDOS)
    .withMessage(`tipo_vehiculo debe ser uno de: ${TIPOS_VALIDOS.join(', ')}`),
  body('precio_hora').optional().isInt({ min: 1 }).withMessage('precio_hora debe ser un entero positivo').toInt(),
  body('precio_dia').optional().isInt({ min: 1 }).withMessage('precio_dia debe ser un entero positivo').toInt(),
  body('fecha_inicio').optional().isISO8601().withMessage('fecha_inicio debe ser una fecha ISO8601 válida'),
  body('fecha_fin')
    .optional({ values: 'null' })
    .isISO8601()
    .withMessage('fecha_fin debe ser una fecha ISO8601 válida'),
  validar,
  controlador.actualizar
);

// Eliminar tarifa: Solo administrador
router.delete(
  '/:id',
  autenticar,
  permitirRoles('administrador'),
  param('id').isInt({ min: 1 }).withMessage('El id debe ser un entero positivo'),
  validar,
  controlador.eliminar
);

export default router;
