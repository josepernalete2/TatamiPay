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
        onboardingCompletado: Boolean(usuario.dojo.onboardingCompletado),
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

/**
 * POST /api/auth/change-password
 * Permite al usuario autenticado cambiar su propia contraseña validando la actual.
 */
export async function cambiarPassword(req, res, next) {
  try {
    const { passwordActual, passwordNueva } = req.body || {};

    if (!passwordActual || !passwordNueva) {
      return res.status(400).json({
        ok: false,
        error: 'Ingresa tu contraseña actual y la nueva contraseña.',
      });
    }

    const nuevaStr = String(passwordNueva);
    const actualStr = String(passwordActual);

    if (nuevaStr.length < 8) {
      return res.status(400).json({
        ok: false,
        error: 'La nueva contraseña debe tener al menos 8 caracteres.',
      });
    }

    if (nuevaStr === actualStr) {
      return res.status(400).json({
        ok: false,
        error: 'La nueva contraseña debe ser diferente a la actual.',
      });
    }

    const usuarioDb = await prisma.usuario.findUnique({
      where: { id: req.usuario.id },
      select: { id: true, passwordHash: true, activo: true },
    });

    if (!usuarioDb || !usuarioDb.activo) {
      return res.status(403).json({
        ok: false,
        error: 'Tu cuenta no se encuentra activa.',
      });
    }

    const actualValida = await bcrypt.compare(actualStr, usuarioDb.passwordHash);
    if (!actualValida) {
      return res.status(400).json({
        ok: false,
        error: 'La contraseña actual es incorrecta.',
      });
    }

    const nuevoHash = await bcrypt.hash(nuevaStr, 10);
    await prisma.usuario.update({
      where: { id: usuarioDb.id },
      data: { passwordHash: nuevoHash },
    });

    return res.json({
      ok: true,
      mensaje: 'Contraseña actualizada correctamente.',
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/auth/change-email
 * Permite al usuario autenticado actualizar su correo electrónico validando su contraseña actual
 * y verificando que el nuevo correo no esté en uso.
 */
export async function cambiarEmail(req, res, next) {
  try {
    const { passwordActual, emailNuevo } = req.body || {};

    if (!passwordActual || !emailNuevo) {
      return res.status(400).json({
        ok: false,
        error: 'Ingresa tu contraseña actual y el nuevo correo electrónico.',
      });
    }

    const emailNorm = String(emailNuevo).trim().toLowerCase();
    if (!emailNorm || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)) {
      return res.status(400).json({
        ok: false,
        error: 'Ingresa un correo electrónico válido.',
      });
    }

    const usuarioDb = await prisma.usuario.findUnique({
      where: { id: req.usuario.id },
      include: { dojo: true },
    });

    if (!usuarioDb || !usuarioDb.activo) {
      return res.status(403).json({
        ok: false,
        error: 'Tu cuenta no se encuentra activa.',
      });
    }

    if (usuarioDb.email === emailNorm) {
      return res.status(400).json({
        ok: false,
        error: 'El nuevo correo es igual al que ya tienes registrado.',
      });
    }

    const actualValida = await bcrypt.compare(String(passwordActual), usuarioDb.passwordHash);
    if (!actualValida) {
      return res.status(400).json({
        ok: false,
        error: 'La contraseña actual es incorrecta.',
      });
    }

    const existente = await prisma.usuario.findUnique({
      where: { email: emailNorm },
      select: { id: true },
    });
    if (existente) {
      return res.status(409).json({
        ok: false,
        error: 'Ese correo electrónico ya está en uso por otra cuenta.',
      });
    }

    const actualizado = await prisma.usuario.update({
      where: { id: usuarioDb.id },
      data: { email: emailNorm },
      include: { dojo: true },
    });

    return res.json({
      ok: true,
      mensaje: 'Correo electrónico actualizado correctamente.',
      usuario: formatearUsuarioSesion(actualizado),
    });
  } catch (error) {
    return next(error);
  }
}

function generarSlugBase(texto = '') {
  return String(texto)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

/**
 * POST /api/auth/register-dojo
 * Auto-registro gratuito para que un dueño de dojo cree su propia academia (VE o AR)
 * y acceda inmediatamente a su panel con JWT.
 */
export async function registrarDojoPublico(req, res, next) {
  try {
    if (process.env.ALLOW_PUBLIC_REGISTRATION !== 'true') {
      return res.status(403).json({
        ok: false,
        error:
          'El registro público está deshabilitado durante la fase Beta. Solicita acceso directamente con el administrador.',
      });
    }

    const body = req.body || {};
    const nombreDojo = String(body.nombreDojo || '').trim();
    const nombreAdmin = String(body.nombreAdmin || '').trim();
    const emailNorm = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const pais = String(body.pais || 'VE').trim().toUpperCase() === 'AR' ? 'AR' : 'VE';
    const moneda =
      pais === 'AR'
        ? 'ARS'
        : ['USD', 'VES', 'EUR'].includes(String(body.moneda || 'USD').toUpperCase())
          ? String(body.moneda || 'USD').toUpperCase()
          : 'USD';

    const cuotaBase = Number(body.cuotaMensualBase);
    const cuotaFinal = Number.isFinite(cuotaBase) && cuotaBase > 0 ? cuotaBase : pais === 'AR' ? 35000 : 30;
    const telefonoWhatsapp = body.telefonoWhatsapp ? String(body.telefonoWhatsapp).trim() : null;

    if (!nombreDojo || nombreDojo.length < 2) {
      return res.status(400).json({ ok: false, error: 'Ingresá el nombre de tu dojo o academia.' });
    }
    if (!nombreAdmin || nombreAdmin.length < 2) {
      return res.status(400).json({ ok: false, error: 'Ingresá tu nombre completo.' });
    }
    if (!emailNorm || !emailNorm.includes('@')) {
      return res.status(400).json({ ok: false, error: 'Ingresá un correo electrónico válido.' });
    }
    if (password.length < 6) {
      return res.status(400).json({
        ok: false,
        error: 'La contraseña debe tener al menos 6 caracteres.',
      });
    }

    const existeUsuario = await prisma.usuario.findUnique({ where: { email: emailNorm } });
    if (existeUsuario) {
      return res.status(409).json({
        ok: false,
        error: 'Ya existe una cuenta registrada con ese correo electrónico. Iniciá sesión.',
      });
    }

    // Generar slug único a partir del nombre del dojo
    let slugBase = generarSlugBase(body.slug || nombreDojo) || 'mi-dojo';
    let slugFinal = slugBase;
    let contador = 2;
    while (await prisma.dojo.findUnique({ where: { slug: slugFinal } })) {
      slugFinal = `${slugBase}-${contador}`;
      contador += 1;
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const { dojoCreado, usuarioCreado } = await prisma.$transaction(async (tx) => {
      const dojoCreado = await tx.dojo.create({
        data: {
          nombre: nombreDojo,
          slug: slugFinal,
          pais,
          moneda,
          identificadorFiscalLabel: pais === 'AR' ? 'DNI / CUIT' : 'Cédula / RIF',
          datosTransferenciaLabel: pais === 'AR' ? 'Alias / CBU / CVU' : 'Pago Móvil / Transferencia',
          aliasCbu: '',
          cbuCvu: '',
          bancoPrincipal: pais === 'AR' ? 'Mercado Pago' : 'Banco de Venezuela (BDV)',
          emailReceptor: emailNorm,
          telefonoWhatsapp,
          cuotaMensualBase: cuotaFinal,
          diaVencimientoDefault: 10,
          activo: true,
        },
      });

      const usuarioCreado = await tx.usuario.create({
        data: {
          nombre: nombreAdmin,
          email: emailNorm,
          passwordHash,
          rol: 'ADMIN_DOJO',
          dojoId: dojoCreado.id,
          activo: true,
        },
        include: { dojo: true },
      });

      return { dojoCreado, usuarioCreado };
    });

    const token = jwt.sign(
      {
        sub: usuarioCreado.id,
        rol: usuarioCreado.rol,
        dojoId: dojoCreado.id,
      },
      getJwtSecret(),
      { expiresIn: '7d' }
    );

    return res.status(201).json({
      ok: true,
      mensaje: `¡Bienvenido/a a TatamiPay! Tu dojo "${dojoCreado.nombre}" fue creado correctamente.`,
      token,
      usuario: formatearUsuarioSesion(usuarioCreado),
    });
  } catch (error) {
    return next(error);
  }
}
