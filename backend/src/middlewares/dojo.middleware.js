import prisma from '../lib/prisma.js';

/**
 * Middleware multi-tenant que resuelve el Dojo por `:slugDojo` y lo inyecta en `req.dojo`.
 */
export async function resolveDojoBySlug(req, res, next) {
  try {
    const slug = String(req.params.slugDojo || '').trim().toLowerCase();
    if (!slug) {
      return res.status(400).json({
        ok: false,
        error: 'Debe especificar el identificador (slug) del dojo.',
      });
    }

    const dojo = await prisma.dojo.findUnique({
      where: { slug },
    });

    if (!dojo) {
      return res.status(404).json({
        ok: false,
        error: `No se encontró ningún dojo registrado con el slug "${slug}".`,
      });
    }

    req.dojo = dojo;
    return next();
  } catch (error) {
    return next(error);
  }
}

/**
 * Manejador centralizado de errores HTTP y errores de Prisma ORM.
 */
export function errorHandler(err, _req, res, _next) {
  console.error('[TatamiPay Error]:', err);

  if (err?.code === 'P2002') {
    const campos = Array.isArray(err.meta?.target) ? err.meta.target.join(', ') : 'campo único';
    return res.status(409).json({
      ok: false,
      error: `Ya existe un registro con el mismo valor en: ${campos}.`,
      code: err.code,
    });
  }

  if (err?.code === 'P2025') {
    return res.status(404).json({
      ok: false,
      error: 'El registro solicitado no existe.',
      code: err.code,
    });
  }

  const status = err.statusCode || err.status || 500;
  return res.status(status).json({
    ok: false,
    error: err.message || 'Error interno del servidor en TatamiPay.',
  });
}
