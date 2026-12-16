import { Router } from 'express';
import {
  forzarSincronizacionTasas,
  listarTasasPublicas,
} from '../controllers/tasas.controller.js';
import { requireAuth, requireSuperAdmin } from '../middlewares/auth.middleware.js';

const router = Router();

// Consulta pública de tasas actuales (VE, AR o todas)
router.get('/', listarTasasPublicas);

// Sincronización forzada (solo SUPERADMIN)
router.post('/sincronizar', requireAuth, requireSuperAdmin, forzarSincronizacionTasas);

export default router;
