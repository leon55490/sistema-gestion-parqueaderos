// src/routes/vehiculo.routes.js — validación en la frontera + autenticación y autorización por roles
import { Router } from 'express';
import { body, param, query } from 'express-validator';
import * as controlador from '../controllers/vehiculo.controller.js';
import { autenticar, permitirRoles } from '../middlewares/auth.js';
import { validar } from '../middlewares/validar.js';
import { TIPOS_VALIDOS } from '../services/espacio.service.js';

const router = Router();

const reglasFiltroVehiculos = [
  query('tipo').optional().isIn(TIPOS_VALIDOS).withMessage(`tipo debe ser uno de: ${TIPOS_VALIDOS.join(', ')}`),
  query('placa')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('El filtro de placa no puede estar vacío')
    .isLength({ max: 30 })
    .withMessage('El filtro de placa no puede superar 30 caracteres')
    .escape(),
  query('pagina').optional().isInt({ min: 1 }).withMessage('pagina debe ser ≥ 1'),
  query('porPagina').optional().isInt({ min: 1, max: 50 }).withMessage('porPagina va de 1 a 50'),
];

// Todas las rutas de vehículos requieren JWT válido
router.use(autenticar);

// Listar TODOS los vehículos (con filtros y paginación): solo administrador
router.get(
  '/',
  permitirRoles('administrador'),
  query('usuarioId').optional().isInt({ min: 1 }).withMessage('usuarioId debe ser un entero positivo').toInt(),
  reglasFiltroVehiculos,
  validar,
  controlador.listar
);

// Listar MIS vehículos: cualquier usuario autenticado (va ANTES de /:id)
router.get(
  '/mios',
  reglasFiltroVehiculos,
  validar,
  controlador.listarMios
);

// Ver detalle de un vehículo: dueño del vehículo o administrador
router.get(
  '/:id',
  param('id').isInt({ min: 1 }).withMessage('El id debe ser un entero positivo'),
  validar,
  controlador.obtener
);

// Registrar vehículo: usuario autenticado (usuarioId sale del JWT, o del body si es administrador)
router.post(
  '/',
  body('placa')
    .trim()
    .notEmpty()
    .withMessage('La placa es obligatoria')
    .isLength({ max: 30 })
    .withMessage('La placa no puede superar 30 caracteres')
    .escape(),
  body('tipo').trim().notEmpty().withMessage('El tipo es obligatorio').isIn(TIPOS_VALIDOS).withMessage(`tipo debe ser uno de: ${TIPOS_VALIDOS.join(', ')}`),
  body('marca').optional({ values: 'null' }).trim().isLength({ max: 60 }).withMessage('La marca no puede superar 60 caracteres').escape(),
  body('modelo').optional({ values: 'null' }).trim().isLength({ max: 60 }).withMessage('El modelo no puede superar 60 caracteres').escape(),
  body('color').optional({ values: 'null' }).trim().isLength({ max: 40 }).withMessage('El color no puede superar 40 caracteres').escape(),
  body('usuarioId').optional().isInt({ min: 1 }).withMessage('usuarioId debe ser un entero positivo').toInt(),
  validar,
  controlador.crear
);

// Actualizar vehículo: dueño del vehículo o administrador
router.put(
  '/:id',
  param('id').isInt({ min: 1 }).withMessage('El id debe ser un entero positivo'),
  body('placa')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('La placa no puede estar vacía')
    .isLength({ max: 30 })
    .withMessage('La placa no puede superar 30 caracteres')
    .escape(),
  body('tipo').optional().trim().isIn(TIPOS_VALIDOS).withMessage(`tipo debe ser uno de: ${TIPOS_VALIDOS.join(', ')}`),
  body('marca').optional({ values: 'null' }).trim().isLength({ max: 60 }).withMessage('La marca no puede superar 60 caracteres').escape(),
  body('modelo').optional({ values: 'null' }).trim().isLength({ max: 60 }).withMessage('El modelo no puede superar 60 caracteres').escape(),
  body('color').optional({ values: 'null' }).trim().isLength({ max: 40 }).withMessage('El color no puede superar 40 caracteres').escape(),
  body('usuarioId').optional().isInt({ min: 1 }).withMessage('usuarioId debe ser un entero positivo').toInt(),
  validar,
  controlador.actualizar
);

// Eliminar vehículo: dueño del vehículo o administrador
router.delete(
  '/:id',
  param('id').isInt({ min: 1 }).withMessage('El id debe ser un entero positivo'),
  validar,
  controlador.eliminar
);

export default router;
