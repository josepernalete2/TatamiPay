import jwt from 'jsonwebtoken';
import prisma from '../lib/prisma.js';

export function validarConfiguracionJwt() {
  const esProd = String(process.env.NODE_ENV || '').trim().toLowerCase() === 'production';
  const secretEnv = String(process.env.JWT_SECRET || '').trim();
  if (esProd && !secretEnv) {
    throw new Error(
      'FATAL: JWT_SECRET es obligatorio cuando NODE_ENV=production. Definilo en las variables de entorno antes de iniciar TatamiPay.'
    );
  }
}

export function getJwtSecret() {
  validarConfiguracionJwt();
  return process.env.JWT_SECRET || 'tatamipay_jwt_secret_argentina_2026_change_in_prod';
}

/**
 * Verifica el token JWT Bearer y carga el usuario activo en `req.usuario`.
 */
export async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        ok: false,
        error: 'Autenticación requerida. Iniciá sesión para continuar.',
      });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({
        ok: false,
        error: 'Token de acceso vacío o inválido.',
      });
    }

    let payload;
    try {
      payload = jwt.verify(token, getJwtSecret());
    } catch {
      return res.status(401).json({
        ok: false,
        error: 'Tu sesión expiró o el token es inválido. Volvé a iniciar sesión.',
      });
    }

    const usuario = await prisma.usuario.findUnique({
      where: { id: payload.sub },
      include: {
        dojo: true,
      },
    });

    if (!usuario || !usuario.activo) {
      return res.status(401).json({
        ok: false,
        error: 'La cuenta de usuario no existe o fue desactivada.',
      });
    }

    if (usuario.rol === 'ADMIN_DOJO' && usuario.dojo && !usuario.dojo.activo) {
      return res.status(403).json({
        ok: false,
        error:
          'La suscripción de tu academia se encuentra temporalmente suspendida. Contactá a soporte de TatamiPay.',
      });
    }

    req.usuario = usuario;
    return next();
  } catch (error) {
    return next(error);
  }
}

/**
 * Restringe el acceso exclusivamente a usuarios con rol SUPERADMIN.
 */
export function requireSuperAdmin(req, res, next) {
  if (!req.usuario || req.usuario.rol !== 'SUPERADMIN') {
    return res.status(403).json({
      ok: false,
      error: 'Acceso denegado. Se requieren privilegios de SuperAdmin.',
    });
  }
  return next();
}

/**
 * Garantiza aislamiento multi-tenant estricto:
 * - SUPERADMIN puede auditar y operar sobre cualquier dojo.
 * - ADMIN_DOJO solo puede operar sobre su propio `dojoId` (403 Forbidden si intenta acceder a otro).
 */
export function requireDojoAccess(req, res, next) {
  if (!req.usuario) {
    return res.status(401).json({
      ok: false,
      error: 'Sesión no autenticada.',
    });
  }

  if (req.usuario.rol === 'SUPERADMIN') {
    return next();
  }

  if (!req.dojo || req.usuario.dojoId !== req.dojo.id) {
    return res.status(403).json({
      ok: false,
      error: 'Acceso denegado: no tenés permisos para consultar o modificar datos de otro dojo.',
    });
  }

  return next();
}
