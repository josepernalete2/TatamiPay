import { Router } from 'express';
import {
  login,
  obtenerSesionActual,
  registrarDojoPublico,
} from '../controllers/auth.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';

const router = Router();

router.post('/login', login);
router.post('/register-dojo', registrarDojoPublico);
router.get('/me', requireAuth, obtenerSesionActual);

export default router;
