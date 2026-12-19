import { Router } from 'express';
import {
  cambiarEstadoSuscripcionDojo,
  crearDojoYAdmin,
  editarDojoSuperAdmin,
  listarDojosSuperAdmin,
  resetPasswordDojoAdmin,
} from '../controllers/superadmin.controller.js';
import { requireAuth, requireSuperAdmin } from '../middlewares/auth.middleware.js';

const router = Router();

router.use(requireAuth, requireSuperAdmin);

router.get('/dojos', listarDojosSuperAdmin);
router.post('/dojos', crearDojoYAdmin);
router.patch('/dojos/:dojoId', editarDojoSuperAdmin);
router.patch('/dojos/:dojoId/estado', cambiarEstadoSuscripcionDojo);
router.post('/dojos/:id/reset-password', resetPasswordDojoAdmin);

export default router;
