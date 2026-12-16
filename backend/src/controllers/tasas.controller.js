import { obtenerTasasPorPais, sincronizarTasas } from '../services/tasas.service.js';

/**
 * GET /api/tasas?pais=VE|AR
 * Endpoint público con caché HTTP ligera (5 min) que devuelve las tasas actuales y última actualización.
 */
export async function listarTasasPublicas(req, res, next) {
  try {
    const pais = req.query.pais ? String(req.query.pais).trim().toUpperCase() : null;
    if (pais && !['VE', 'AR'].includes(pais)) {
      return res.status(400).json({
        ok: false,
        error: 'El parámetro `pais` debe ser "VE" o "AR".',
      });
    }

    const { tasas, ultimaActualizacion } = await obtenerTasasPorPais(pais);

    res.set('Cache-Control', 'public, max-age=300');
    return res.json({
      ok: true,
      pais: pais || 'TODOS',
      ultimaActualizacion,
      tasas,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/tasas/sincronizar
 * Endpoint protegido para SUPERADMIN que fuerza una sincronización inmediata de tasas VE y AR.
 */
export async function forzarSincronizacionTasas(req, res, next) {
  try {
    const resultado = await sincronizarTasas();
    return res.json({
      ok: true,
      mensaje: `Sincronización completada: ${resultado.totalActualizadas} tasas actualizadas.`,
      ...resultado,
    });
  } catch (error) {
    return next(error);
  }
}
