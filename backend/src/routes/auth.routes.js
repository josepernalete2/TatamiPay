import { Router } from 'express';
import {
  cambiarEmail,
  cambiarPassword,
  login,
  obtenerSesionActual,
  registrarDojoPublico,
} from '../controllers/auth.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';

const router = Router();

router.post('/login', login);
router.post('/register-dojo', registrarDojoPublico);
router.get('/me', requireAuth, obtenerSesionActual);
router.post('/change-password', requireAuth, cambiarPassword);
router.post('/change-email', requireAuth, cambiarEmail);

export default router;
