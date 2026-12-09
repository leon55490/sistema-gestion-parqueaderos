// src/routes/reserva.routes.js — validación de formato en la frontera + autenticación y autorización por roles
import { Router } from 'express';
import { body, param, query } from 'express-validator';
import * as controlador from '../controllers/reserva.controller.js';
import { autenticar, permitirRoles } from '../middlewares/auth.js';
import { validar } from '../middlewares/validar.js';
import { subirImagen } from '../middlewares/subirImagen.js';

const router = Router();

const ESTADOS = ['activa', 'en_curso', 'completada', 'cancelada'];

const reglasFiltroReservas = [
  query('estado').optional().isIn(ESTADOS).withMessage(`estado debe ser uno de: ${ESTADOS.join(', ')}`),
  query('pagina').optional().isInt({ min: 1 }).withMessage('pagina debe ser ≥ 1'),
  query('porPagina').optional().isInt({ min: 1, max: 50 }).withMessage('porPagina va de 1 a 50'),
  query('desde').optional().isISO8601().withMessage('desde debe ser una fecha AAAA-MM-DD'),
];

// Listar TODAS las reservas del parqueadero: personal (administrador u operador de portería)
router.get(
  '/',
  autenticar,
  permitirRoles('administrador', 'operador'),
  reglasFiltroReservas,
  validar,
  controlador.listar
);

// Listar MIS propias reservas: cualquier usuario autenticado (va ANTES de /:id)
// Regla de oro: filtra siempre por req.usuario.id del token, nunca por un id enviado por el cliente
router.get(
  '/mias',
  autenticar,
  reglasFiltroReservas,
  validar,
  controlador.listarMias
);

// Ver detalle de una reserva: dueño de la reserva o personal (se verifica en el service)
router.get(
  '/:id',
  autenticar,
  param('id').isInt({ min: 1 }).withMessage('El id debe ser un entero positivo'),
  validar,
  controlador.obtener
);

// Semana 9 (Plus API de terceros): consultar valor de la reserva en USD para clientes extranjeros
router.get(
  '/:id/recibo-usd',
  autenticar,
  param('id').isInt({ min: 1 }).withMessage('El id debe ser un entero positivo'),
  validar,
  controlador.reciboUsd
);

// Crear reserva: usuario autenticado (el usuarioId sale de req.usuario.id del JWT)
router.post(
  '/',
  autenticar,
  // El vehículo es obligatorio: define qué tipo de espacio se puede reservar (carro, moto o bicicleta)
  body('vehiculoId')
    .exists({ values: 'falsy' })
    .withMessage('Debes indicar el vehículo (vehiculoId) con el que vas a usar el espacio')
    .bail()
    .isInt({ min: 1 })
    .withMessage('vehiculoId debe ser un entero positivo')
    .toInt(),
  // Hora de ingreso obligatoria: si no ingresa dentro de la tolerancia, la reserva se cancela automáticamente.
  // La hora de salida es opcional (casi nunca se sabe cuánto se va a demorar): al salir se cobra el tiempo real
  body('fechaInicio')
    .exists({ values: 'falsy' })
    .withMessage('Debes indicar la fecha y hora de ingreso (fechaInicio)')
    .bail()
    .isISO8601()
    .withMessage('fechaInicio debe ser una fecha ISO8601 válida'),
  body('fechaFin')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('fechaFin debe ser una fecha ISO8601 válida'),
  body('items').isArray({ min: 1 }).withMessage('items debe ser un arreglo con al menos un espacio'),
  body('items.*.espacioId').isInt({ min: 1 }).withMessage('espacioId debe ser un entero positivo').toInt(),
  validar,
  controlador.crear
);

// Semana 9: Subir foto de la placa al ingresar el vehículo (administrador u operador).
// El orden importa: primero autenticar, rol y validación del id; después Multer.
router.post(
  '/:id/foto-placa',
  autenticar,
  permitirRoles('administrador', 'operador'),
  param('id').isInt({ min: 1 }).withMessage('El id debe ser un entero positivo'),
  validar,
  subirImagen.single('imagen'),
  controlador.subirFotoPlaca
);

// Semana 9: Registrar salida del vehículo, cobrar el tiempo real (ingreso → salida), liberar espacio
// y enviar recibo por correo (administrador u operador)
router.post(
  '/:id/salida',
  autenticar,
  permitirRoles('administrador', 'operador'),
  param('id').isInt({ min: 1 }).withMessage('El id debe ser un entero positivo'),
  validar,
  controlador.registrarSalida
);

// Cambiar estado de una reserva (en_curso, completada, cancelada): administrador u operador
// Si pasa a 'completada', también registra la salida y dispara el recibo por correo con .catch()
router.patch(
  '/:id/estado',
  autenticar,
  permitirRoles('administrador', 'operador'),
  param('id').isInt({ min: 1 }).withMessage('El id debe ser un entero positivo'),
  body('estado').isIn(ESTADOS.slice(1)).withMessage('estado debe ser en_curso, completada o cancelada'),
  validar,
  controlador.cambiarEstado
);

// Cancelar reserva: cliente dueño (solo si está 'activa') o personal (libera espacios y notifica)
router.patch(
  '/:id/cancelar',
  autenticar,
  param('id').isInt({ min: 1 }).withMessage('El id debe ser un entero positivo'),
  validar,
  controlador.cancelar
);

// Actualizar datos de una reserva activa (vehiculoId, fechaInicio, fechaFin y/o espacios con items): dueño o administrador
router.put(
  '/:id',
  autenticar,
  param('id').isInt({ min: 1 }).withMessage('El id debe ser un entero positivo'),
  // Se puede cambiar el vehículo, pero no dejar la reserva sin vehículo (null no se acepta)
  body('vehiculoId')
    .optional()
    .isInt({ min: 1 })
    .withMessage('vehiculoId debe ser un entero positivo')
    .toInt(),
  body('fechaInicio').optional().isISO8601().withMessage('fechaInicio debe ser una fecha ISO8601 válida'),
  // La hora de salida es opcional: null la quita
  body('fechaFin').optional({ values: 'null' }).isISO8601().withMessage('fechaFin debe ser una fecha ISO8601 válida'),
  body('items').optional().isArray({ min: 1 }).withMessage('items debe ser un arreglo con al menos un espacio'),
  body('items.*.espacioId').isInt({ min: 1 }).withMessage('espacioId debe ser un entero positivo').toInt(),
  validar,
  controlador.actualizar
);

// Eliminar una reserva cancelada: solo administrador
router.delete(
  '/:id',
  autenticar,
  permitirRoles('administrador'),
  param('id').isInt({ min: 1 }).withMessage('El id debe ser un entero positivo'),
  validar,
  controlador.eliminar
);

export default router;
