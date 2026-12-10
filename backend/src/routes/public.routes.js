import { Router } from 'express';
import {
  buscarAlumnoPublico,
  obtenerInfoPublicaDojo,
  subirComprobantePublico,
} from '../controllers/public.controller.js';
import { resolveDojoBySlug } from '../middlewares/dojo.middleware.js';
import { uploadComprobanteMiddleware } from '../middlewares/upload.middleware.js';

const router = Router();

// Datos públicos de pago del Dojo (Alias, CBU/CVU, Banco)
router.get('/:slugDojo/info', resolveDojoBySlug, obtenerInfoPublicaDojo);

// Búsqueda pública de alumno por DNI o nombre para seleccionar cuota pendiente
router.get('/:slugDojo/buscar-alumno', resolveDojoBySlug, buscarAlumnoPublico);

// Subida de comprobante (soporta multipart/form-data con campo `archivo` o JSON directo)
router.post(
  '/:slugDojo/subir-comprobante',
  resolveDojoBySlug,
  uploadComprobanteMiddleware.single('archivo'),
  subirComprobantePublico
);

export default router;
