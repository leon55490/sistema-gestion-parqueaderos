// src/routes/espacio.routes.js
// Mapa de URLs: qué método+ruta ejecuta qué controller.
// Consultar espacios y tarifas es público; crear, actualizar y eliminar requiere rol 'administrador'.

import { Router } from 'express';
import { body, param, query } from 'express-validator';
import * as controlador from '../controllers/espacio.controller.js';
import { autenticar, permitirRoles } from '../middlewares/auth.js';
import { validar } from '../middlewares/validar.js';

const router = Router();

const reglasEspacio = [
  body('numero')
    .trim()
    .notEmpty()
    .withMessage('El número es obligatorio')
    .isLength({ max: 30 })
    .withMessage('El número no puede superar 30 caracteres')
    .escape(),
  body('tipo').trim().notEmpty().withMessage('El tipo es obligatorio').isIn(['carro', 'moto', 'bicicleta']).withMessage('Tipo inválido'),
  body('ubicacion')
    .trim()
    .notEmpty()
    .withMessage('La ubicación es obligatoria')
    .isLength({ max: 120 })
    .withMessage('La ubicación no puede superar 120 caracteres')
    .escape(),
  body('estado').optional().trim().isIn(['libre', 'ocupado', 'reservado', 'mantenimiento']).withMessage('Estado inválido'),
];

const reglasActualizar = [
  body('numero')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('El número no puede estar vacío')
    .isLength({ max: 30 })
    .withMessage('El número no puede superar 30 caracteres')
    .escape(),
  body('tipo').optional().trim().notEmpty().isIn(['carro', 'moto', 'bicicleta']).withMessage('Tipo inválido'),
  body('ubicacion')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('La ubicación no puede estar vacía')
    .isLength({ max: 120 })
    .withMessage('La ubicación no puede superar 120 caracteres')
    .escape(),
  body('estado').optional().trim().isIn(['libre', 'ocupado', 'reservado', 'mantenimiento']).withMessage('Estado inválido'),
];

// Consultar espacios: Público
router.get(
  '/',
  [
    query('estado').optional().isIn(['libre', 'ocupado', 'reservado', 'mantenimiento']).withMessage('Filtro de estado inválido'),
    query('tipo').optional().isIn(['carro', 'moto', 'bicicleta']).withMessage('Filtro de tipo inválido'),
  ],
  validar,
  controlador.listar
);

// Semana 9 (Plus API de terceros): catálogo público de tarifas en COP y USD para extranjeros (va ANTES de /:id)
router.get('/tarifas-usd', controlador.listarTarifasUsd);

router.get(
  '/:id',
  [param('id').isInt({ min: 1 }).withMessage('El id debe ser un entero positivo')],
  validar,
  controlador.obtener
);

// Semana 9 (Plus API de terceros): tarifa en dólares de un espacio específico (público, igual que en CampusEats)
router.get(
  '/:id/tarifa-usd',
  [param('id').isInt({ min: 1 }).withMessage('El id debe ser un entero positivo')],
  validar,
  controlador.tarifaUsd
);

// Gestionar espacios (crear, actualizar, eliminar): Solo administrador autenticado
router.post(
  '/',
  autenticar,
  permitirRoles('administrador'),
  reglasEspacio,
  validar,
  controlador.crear
);

router.put(
  '/:id',
  autenticar,
  permitirRoles('administrador'),
  [
    param('id').isInt({ min: 1 }).withMessage('El id debe ser un entero positivo'),
    ...reglasActualizar,
  ],
  validar,
  controlador.actualizar
);

router.delete(
  '/:id',
  autenticar,
  permitirRoles('administrador'),
  [param('id').isInt({ min: 1 }).withMessage('El id debe ser un entero positivo')],
  validar,
  controlador.eliminar
);

export default router;
