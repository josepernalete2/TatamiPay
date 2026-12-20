import { Router } from 'express';
import {
  actualizarAlumno,
  crearAlumno,
  eliminarAlumno,
  listarAlumnos,
  obtenerAlumnoPorId,
} from '../controllers/alumnos.controller.js';
import {
  actualizarConfiguracionDojo,
  actualizarMontoCuotaDojo,
  aprobarPagoDojo,
  callbackGmailOAuth,
  desconectarGmailDojo,
  ejecutarConciliacionManual,
  listarMovimientosYAlertas,
  obtenerDashboardDojo,
  obtenerDashboardResumido,
  obtenerGmailAuthUrl,
  probarConexionConfiguracionDojo,
  probarConexionImapDojo,
  rechazarPagoDojo,
  registrarPagoManualEfectivo,
  sincronizarCuotasDojo,
  sincronizarGmailAhoraDojo,
} from '../controllers/dojos.controller.js';
import { requireAuth, requireDojoAccess } from '../middlewares/auth.middleware.js';
import { resolveDojoBySlug } from '../middlewares/dojo.middleware.js';

const router = Router();

// Rutas Google OAuth 2.0 + Gmail API (registradas antes de /:slugDojo)
router.get('/gmail/callback', callbackGmailOAuth);
router.get('/gmail/auth-url', requireAuth, obtenerGmailAuthUrl);
router.post('/gmail/desconectar', requireAuth, desconectarGmailDojo);
router.post('/gmail/sincronizar-ahora', requireAuth, sincronizarGmailAhoraDojo);

// Todas las rutas de administración exigen JWT válido y aislamiento estricto por :slugDojo
router.use('/:slugDojo', requireAuth, resolveDojoBySlug, requireDojoAccess);

// Resumen financiero mensual + listado de estado de cuotas
router.get('/:slugDojo/dashboard', obtenerDashboardDojo);
router.get('/:slugDojo/dashboard/resumen', obtenerDashboardResumido);

// Aprobar o rechazar pago reportado (flujo híbrido + alertas)
router.post('/:slugDojo/pagos/:pagoId/aprobar', aprobarPagoDojo);
router.post('/:slugDojo/pagos/:id/rechazar', rechazarPagoDojo);

// Configuración comercial y bancaria del Dojo
router.patch('/:slugDojo/config', actualizarConfiguracionDojo);
router.post('/:slugDojo/configuracion/probar-conexion', probarConexionConfiguracionDojo);

// Probar conexión IMAP propia del Dojo (gratis con App Password)
router.post('/:slugDojo/probar-imap', probarConexionImapDojo);

// Generar cuotas faltantes del mes y actualizar vencidas (insolventes)
router.post('/:slugDojo/sincronizar-cuotas', sincronizarCuotasDojo);

// Edición puntual de monto en cuota PENDIENTE o VENCIDA
router.patch('/:slugDojo/cuotas/:cuotaId/monto', actualizarMontoCuotaDojo);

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
