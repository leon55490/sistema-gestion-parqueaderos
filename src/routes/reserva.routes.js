// src/routes/reserva.routes.js — validación de formato en la frontera (mismo patrón de CampusEats)
import { Router } from 'express';
import { body, param, query } from 'express-validator';
import * as controlador from '../controllers/reserva.controller.js';
import { validar } from '../middlewares/validar.js';

const router = Router();

const ESTADOS = ['activa', 'en_curso', 'completada', 'cancelada'];

router.get(
  '/',
  query('estado').optional().isIn(ESTADOS).withMessage(`estado debe ser uno de: ${ESTADOS.join(', ')}`),
  query('pagina').optional().isInt({ min: 1 }).withMessage('pagina debe ser ≥ 1'),
  query('porPagina').optional().isInt({ min: 1, max: 50 }).withMessage('porPagina va de 1 a 50'),
  query('desde').optional().isISO8601().withMessage('desde debe ser una fecha AAAA-MM-DD'),
  validar,
  controlador.listar
);

router.get(
  '/:id',
  param('id').isInt({ min: 1 }).withMessage('El id debe ser un entero positivo'),
  validar,
  controlador.obtener
);

router.post(
  '/',
  body('usuarioId').isInt({ min: 1 }).withMessage('usuarioId debe ser un entero positivo').toInt(),
  body('vehiculoId').optional().isInt({ min: 1 }).withMessage('vehiculoId debe ser un entero positivo').toInt(),
  body('fechaInicio').optional().isISO8601().withMessage('fechaInicio debe ser una fecha ISO8601 válida'),
  body('fechaFin').optional().isISO8601().withMessage('fechaFin debe ser una fecha ISO8601 válida'),
  body('items').isArray({ min: 1 }).withMessage('items debe ser un arreglo con al menos un espacio'),
  body('items.*.espacioId').isInt({ min: 1 }).withMessage('espacioId debe ser un entero positivo').toInt(),
  body('items.*.horas').optional().isInt({ min: 1 }).withMessage('La cantidad mínima de horas es 1').toInt(),
  validar,
  controlador.crear
);

router.patch(
  '/:id/estado',
  param('id').isInt({ min: 1 }).withMessage('El id debe ser un entero positivo'),
  body('estado').isIn(ESTADOS.slice(1)).withMessage('estado debe ser en_curso, completada o cancelada'),
  validar,
  controlador.cambiarEstado
);

export default router;
