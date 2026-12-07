// src/routes/reporte.routes.js
import { Router } from 'express';
import * as controlador from '../controllers/reporte.controller.js';
import { autenticar, permitirRoles } from '../middlewares/auth.js';

const router = Router();

// Semana 12 (Extra): Reporte consolidado de recaudo y ocupación del día cacheado en Redis (solo administrador)
router.get('/recaudo-dia', autenticar, permitirRoles('administrador'), controlador.recaudoDia);

export default router;
