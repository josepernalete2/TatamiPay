import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import prisma from '../lib/prisma.js';
import { getJwtSecret } from '../middlewares/auth.middleware.js';

function formatearUsuarioSesion(usuario) {
  return {
    id: usuario.id,
    nombre: usuario.nombre,
    email: usuario.email,
    rol: usuario.rol,
    dojoId: usuario.dojoId,
    dojo: usuario.dojo
      ? {
          id: usuario.dojo.id,
          nombre: usuario.dojo.nombre,
          slug: usuario.dojo.slug,
          activo: usuario.dojo.activo,
        }
      : null,
  };
}

/**
 * POST /api/auth/login
 * Autentica a un usuario (SUPERADMIN o ADMIN_DOJO) y emite un JWT válido por 7 días.
 */
export async function login(req, res, next) {
  try {
    const { email, password } = req.body || {};

    if (!email || !password) {
      return res.status(400).json({
        ok: false,
        error: 'Ingresá tu correo electrónico y contraseña.',
      });
    }

    const emailNorm = String(email).trim().toLowerCase();
    const usuario = await prisma.usuario.findUnique({
      where: { email: emailNorm },
      include: { dojo: true },
    });

    if (!usuario) {
      return res.status(401).json({
        ok: false,
        error: 'Credenciales inválidas. Verificá tu correo y contraseña.',
      });
    }

    const passwordValida = await bcrypt.compare(String(password), usuario.passwordHash);
    if (!passwordValida) {
      return res.status(401).json({
        ok: false,
        error: 'Credenciales inválidas. Verificá tu correo y contraseña.',
      });
    }

    if (!usuario.activo) {
      return res.status(403).json({
        ok: false,
        error: 'Tu usuario se encuentra deshabilitado. Contactá al administrador.',
      });
    }

    if (usuario.rol === 'ADMIN_DOJO') {
      if (!usuario.dojo) {
        return res.status(403).json({
          ok: false,
          error: 'Tu cuenta no tiene un dojo asignado.',
        });
      }
      if (!usuario.dojo.activo) {
        return res.status(403).json({
          ok: false,
          error:
            'La suscripción de tu dojo se encuentra suspendida. Contactá a administración de TatamiPay.',
        });
      }
    }

    const token = jwt.sign(
      {
        sub: usuario.id,
        rol: usuario.rol,
        dojoId: usuario.dojoId,
      },
      getJwtSecret(),
      { expiresIn: '7d' }
    );

    return res.json({
      ok: true,
      mensaje: `¡Bienvenido/a, ${usuario.nombre}!`,
      token,
      usuario: formatearUsuarioSesion(usuario),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/auth/me
 * Devuelve el perfil de la sesión autenticada actual.
 */
export async function obtenerSesionActual(req, res) {
  return res.json({
    ok: true,
    usuario: formatearUsuarioSesion(req.usuario),
  });
}
