// src/routes/auth.routes.js
// Rutas de autenticación pública y gestión de sesión
import { Router } from 'express';
import { body } from 'express-validator';
import * as authController from '../controllers/auth.controller.js';
import { autenticar } from '../middlewares/auth.js';
import { validar } from '../middlewares/validar.js';

const router = Router();

const reglasRegistro = [
  body('nombre')
    .trim()
    .notEmpty()
    .withMessage('El nombre es obligatorio')
    .isLength({ max: 80 })
    .withMessage('El nombre no puede superar 80 caracteres')
    .escape(),
  body('correo').trim().notEmpty().isEmail().withMessage('El formato del correo electrónico no es válido').normalizeEmail(),
  body('password').isString().isLength({ min: 6, max: 128 }).withMessage('La contraseña debe tener entre 6 y 128 caracteres'),
];

const reglasLogin = [
  body('correo').trim().notEmpty().isEmail().withMessage('Debe ingresar un correo válido').normalizeEmail(),
  body('password').isString().notEmpty().withMessage('Debe ingresar contraseña'),
];

router.post('/registro', reglasRegistro, validar, authController.registro);
router.post('/login', reglasLogin, validar, authController.login);
router.get('/perfil', autenticar, authController.perfil);
router.post('/logout', autenticar, authController.logout);

export default router;
