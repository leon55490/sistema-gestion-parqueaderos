// src/routes/usuario.routes.js
// Rutas de administración y consulta de usuarios (protegidas con JWT y roles)
import { Router } from 'express';
import { body, param } from 'express-validator';
import * as usuarioController from '../controllers/usuario.controller.js';
import { autenticar, permitirRoles } from '../middlewares/auth.js';
import { validar } from '../middlewares/validar.js';

const router = Router();

// Todas las rutas de usuarios requieren estar autenticado con JWT válido
router.use(autenticar);

// Solo administradores pueden listar todos los usuarios
router.get('/', permitirRoles('administrador'), usuarioController.listar);

// Ver usuario por ID (cliente solo puede verse a sí mismo, administrador a cualquiera)
router.get(
  '/:id',
  param('id').isInt({ min: 1 }).withMessage('El id debe ser un entero positivo'),
  validar,
  usuarioController.obtener
);

// Crear usuario (clientes, operadores u otros administradores): solo administrador
router.post(
  '/',
  permitirRoles('administrador'),
  body('nombre')
    .trim()
    .notEmpty()
    .withMessage('El nombre es obligatorio')
    .isLength({ max: 80 })
    .withMessage('El nombre no puede superar 80 caracteres')
    .escape(),
  body('correo').trim().notEmpty().isEmail().withMessage('El correo no es válido').normalizeEmail(),
  body('password').isString().isLength({ min: 6, max: 128 }).withMessage('La contraseña debe tener entre 6 y 128 caracteres'),
  body('rol').optional().trim().isIn(['cliente', 'operador', 'administrador']).withMessage('El rol debe ser cliente, operador o administrador'),
  validar,
  usuarioController.crear
);

const reglasActualizarUsuario = [
  param('id').isInt({ min: 1 }).withMessage('El id debe ser un entero positivo'),
  body('nombre')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('El nombre no puede estar vacío')
    .isLength({ max: 80 })
    .withMessage('El nombre no puede superar 80 caracteres')
    .escape(),
  body('correo').optional().trim().isEmail().withMessage('El correo no es válido').normalizeEmail(),
  body('password').optional().isString().isLength({ min: 6, max: 128 }).withMessage('La contraseña debe tener entre 6 y 128 caracteres'),
  body('rol').optional().trim().isIn(['cliente', 'operador', 'administrador']).withMessage('El rol debe ser cliente, operador o administrador'),
];

// Actualizar usuario: solo el propio usuario (nombre, correo, contraseña); el rol no se puede cambiar
router.put('/:id', reglasActualizarUsuario, validar, usuarioController.actualizar);
router.patch('/:id', reglasActualizarUsuario, validar, usuarioController.actualizar);

// Eliminar usuario (solo administrador, sin vehículos ni reservas asociadas)
router.delete(
  '/:id',
  permitirRoles('administrador'),
  param('id').isInt({ min: 1 }).withMessage('El id debe ser un entero positivo'),
  validar,
  usuarioController.eliminar
);

export default router;
