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

// Crear usuario (incluyendo otros administradores): solo administrador
router.post(
  '/',
  permitirRoles('administrador'),
  body('nombre').trim().notEmpty().withMessage('El nombre es obligatorio'),
  body('correo').trim().notEmpty().isEmail().withMessage('El correo no es válido').normalizeEmail(),
  body('password').isString().isLength({ min: 6 }).withMessage('La contraseña debe tener al menos 6 caracteres'),
  body('rol').optional().trim().isIn(['cliente', 'administrador']).withMessage('El rol debe ser cliente o administrador'),
  validar,
  usuarioController.crear
);

export default router;
