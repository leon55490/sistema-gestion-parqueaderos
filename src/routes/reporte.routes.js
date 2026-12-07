// src/routes/reporte.routes.js
import { Router } from 'express';
import { query } from 'express-validator';
import * as controlador from '../controllers/reporte.controller.js';
import { autenticar, permitirRoles } from '../middlewares/auth.js';
import { validar } from '../middlewares/validar.js';

const router = Router();

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

// Semana 12 (Extra): Reporte consolidado de recaudo y ocupación del día cacheado en Redis.
// Lo consulta el personal: administrador y operador de portería.
router.get('/recaudo-dia', autenticar, permitirRoles('administrador', 'operador'), controlador.recaudoDia);

// Reporte histórico por rango (por día, por estado y por espacio): solo administrador
router.get(
  '/recaudo',
  autenticar,
  permitirRoles('administrador'),
  query('desde').optional().matches(FECHA).withMessage('desde debe tener formato AAAA-MM-DD'),
  query('hasta').optional().matches(FECHA).withMessage('hasta debe tener formato AAAA-MM-DD'),
  validar,
  controlador.recaudoRango
);

export default router;
