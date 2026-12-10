import { Router } from 'express';
import {
  actualizarAlumno,
  crearAlumno,
  eliminarAlumno,
  listarAlumnos,
  obtenerAlumnoPorId,
} from '../controllers/alumnos.controller.js';
import {
  ejecutarConciliacionManual,
  listarMovimientosYAlertas,
  obtenerDashboardDojo,
  registrarPagoManualEfectivo,
} from '../controllers/dojos.controller.js';
import { resolveDojoBySlug } from '../middlewares/dojo.middleware.js';

const router = Router();

// Todas las rutas de administración resuelven y aíslan por :slugDojo
router.use('/:slugDojo', resolveDojoBySlug);

// Resumen financiero mensual en ARS + listado de estado de cuotas
router.get('/:slugDojo/dashboard', obtenerDashboardDojo);

// Ingresos bancarios y alertas de discrepancias
router.get('/:slugDojo/movimientos', listarMovimientosYAlertas);

// Disparo manual de conciliación
router.post('/:slugDojo/conciliar', ejecutarConciliacionManual);

// Registro de pago manual en efectivo en el tatami
router.post('/:slugDojo/alumnos/:alumnoId/pago-manual', registrarPagoManualEfectivo);

// CRUD completo de Alumnos (incluyendo titularesAlternativos)
router.get('/:slugDojo/alumnos', listarAlumnos);
router.get('/:slugDojo/alumnos/:alumnoId', obtenerAlumnoPorId);
router.post('/:slugDojo/alumnos', crearAlumno);
router.put('/:slugDojo/alumnos/:alumnoId', actualizarAlumno);
router.patch('/:slugDojo/alumnos/:alumnoId', actualizarAlumno);
router.delete('/:slugDojo/alumnos/:alumnoId', eliminarAlumno);

export default router;
