import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import prisma from '../lib/prisma.js';

function normalizarSlug(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function obtenerDefaultsRegionales(pais = 'VE') {
  if (pais === 'AR') {
    return {
      moneda: 'ARS',
      identificadorFiscalLabel: 'DNI / CUIT / CUIL',
      datosTransferenciaLabel: 'Alias / CBU / CVU',
    };
  }
  return {
    moneda: 'USD',
    identificadorFiscalLabel: 'Cédula / RIF',
    datosTransferenciaLabel: 'Pago Móvil / Cuenta Bancaria',
  };
}

/**
 * GET /api/superadmin/dojos
 * Devuelve KPIs globales de la red TatamiPay y el listado completo de dojos con métricas.
 */
export async function listarDojosSuperAdmin(_req, res, next) {
  try {
    const [dojos, sumasPorMoneda, totalAlumnosActivosRed] = await Promise.all([
      prisma.dojo.findMany({
        include: {
          usuarios: {
            where: { rol: 'ADMIN_DOJO' },
            select: { id: true, nombre: true, email: true, activo: true },
            orderBy: { createdAt: 'asc' },
          },
          _count: {
            select: {
              alumnos: { where: { activo: true } },
            },
          },
          movimientosBancarios: {
            where: { conciliado: true },
            select: { monto: true, moneda: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.movimientoBancario.groupBy({
        by: ['moneda'],
        where: { conciliado: true },
        _sum: { monto: true },
      }),
      prisma.alumno.count({
        where: { activo: true },
      }),
    ]);

    const volumenPorMoneda = { USD: 0, VES: 0, ARS: 0 };
    for (const fila of sumasPorMoneda) {
      const cod = String(fila.moneda || '').toUpperCase();
      const val = Math.round(Number(fila._sum?.monto ?? 0) * 100) / 100;
      if (cod) {
        volumenPorMoneda[cod] = val;
      }
    }

    const dojosFormateados = dojos.map((d) => {
      const volumenPorMonedaDojo = {};
      for (const m of d.movimientosBancarios) {
        const mon = String(m.moneda || d.moneda || 'USD').toUpperCase();
        volumenPorMonedaDojo[mon] =
          Math.round(((volumenPorMonedaDojo[mon] || 0) + Number(m.monto)) * 100) / 100;
      }
      const volumenPrincipal = volumenPorMonedaDojo[String(d.moneda || 'USD').toUpperCase()] || 0;

      return {
        id: d.id,
        nombre: d.nombre,
        slug: d.slug,
        pais: d.pais === 'AR' ? 'AR' : 'VE',
        moneda: d.moneda,
        tasaBcv: d.tasaBcv !== null && d.tasaBcv !== undefined ? Number(d.tasaBcv) : null,
        tasaEuro: d.tasaEuro !== null && d.tasaEuro !== undefined ? Number(d.tasaEuro) : null,
        datosPagoMovil: d.datosPagoMovil,
        identificadorFiscalLabel: d.identificadorFiscalLabel,
        datosTransferenciaLabel: d.datosTransferenciaLabel,
        aliasCbu: d.aliasCbu,
        cbuCvu: d.cbuCvu,
        bancoPrincipal: d.bancoPrincipal,
        emailReceptor: d.emailReceptor,
        telefonoWhatsapp: d.telefonoWhatsapp,
        cuotaMensualBase: Number(d.cuotaMensualBase),
        diaVencimientoDefault: d.diaVencimientoDefault,
        activo: d.activo,
        createdAt: d.createdAt,
        cantidadAlumnos: d._count.alumnos,
        volumenPorMoneda: volumenPorMonedaDojo,
        volumenConciliadoARS: volumenPrincipal,
        adminPrincipal: d.usuarios[0] || null,
      };
    });

    return res.json({
      ok: true,
      kpisGlobales: {
        totalDojosRegistrados: dojosFormateados.length,
        totalDojosActivos: dojosFormateados.filter((d) => d.activo).length,
        totalDojosSuspendidos: dojosFormateados.filter((d) => !d.activo).length,
        totalAlumnosRed: totalAlumnosActivosRed,
        volumenPorMoneda,
        volumenTotalConciliadoARS: volumenPorMoneda.ARS || 0,
      },
      dojos: dojosFormateados,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/superadmin/dojos
 * Da de alta comercial un nuevo Dojo cliente junto con su usuario ADMIN_DOJO en una sola transacción.
 */
export async function crearDojoYAdmin(req, res, next) {
  try {
    const {
      nombre,
      slug,
      pais = 'VE',
      moneda,
      tasaBcv,
      tasaEuro,
      datosPagoMovil,
      identificadorFiscalLabel,
      datosTransferenciaLabel,
      aliasCbu = '',
      cbuCvu = '',
      bancoPrincipal,
      cuotaMensualBase,
      diaVencimientoDefault = 10,
      emailReceptor,
      telefonoWhatsapp,
      adminNombre,
      adminEmail,
      adminPassword,
    } = req.body || {};

    if (!adminEmail || !adminPassword) {
      return res.status(400).json({
        ok: false,
        error: 'Ingresa el correo electrónico del dueño y una contraseña temporal.',
      });
    }

    const emailAdminNorm = String(adminEmail).trim().toLowerCase();
    if (!emailAdminNorm.includes('@')) {
      return res.status(400).json({
        ok: false,
        error: 'Ingresa un correo electrónico válido para el dueño del dojo.',
      });
    }

    if (String(adminPassword).length < 6) {
      return res.status(400).json({
        ok: false,
        error: 'La contraseña temporal debe tener al menos 6 caracteres.',
      });
    }

    const usuarioDuplicado = await prisma.usuario.findUnique({
      where: { email: emailAdminNorm },
    });
    if (usuarioDuplicado) {
      return res.status(409).json({
        ok: false,
        error: `Ya existe un usuario registrado con el correo "${emailAdminNorm}".`,
      });
    }

    // Generar slug único (si no se envía, usar slug temporal automático "dojo-xxxxxx")
    let slugFinal = slug ? normalizarSlug(slug) : '';
    if (slugFinal) {
      if (slugFinal.length < 2) {
        return res.status(400).json({
          ok: false,
          error: 'El slug del dojo debe tener al menos 2 caracteres alfanuméricos.',
        });
      }
      const dojoDuplicado = await prisma.dojo.findUnique({ where: { slug: slugFinal } });
      if (dojoDuplicado) {
        return res.status(409).json({
          ok: false,
          error: `Ya existe un dojo con el identificador "${slugFinal}". Elige otro slug.`,
        });
      }
    } else {
      do {
        slugFinal = `dojo-${crypto.randomBytes(3).toString('hex')}`;
      } while (await prisma.dojo.findUnique({ where: { slug: slugFinal } }));
    }

    const paisNorm = String(pais).toUpperCase() === 'AR' ? 'AR' : 'VE';
    const defaultsPais = obtenerDefaultsRegionales(paisNorm);
    const permitidas = paisNorm === 'AR' ? ['ARS'] : ['USD', 'VES', 'EUR'];
    const monedaSolicitada = moneda && String(moneda).trim().toUpperCase();
    const monedaNorm = permitidas.includes(monedaSolicitada)
      ? monedaSolicitada
      : defaultsPais.moneda;
    const labelDocFinal =
      (identificadorFiscalLabel && String(identificadorFiscalLabel).trim()) ||
      defaultsPais.identificadorFiscalLabel;
    const labelTransfFinal =
      (datosTransferenciaLabel && String(datosTransferenciaLabel).trim()) ||
      defaultsPais.datosTransferenciaLabel;

    const tasaBcvNum =
      paisNorm === 'VE' && tasaBcv !== undefined && tasaBcv !== null && tasaBcv !== ''
        ? Number(tasaBcv)
        : null;
    const tasaEuroNum =
      paisNorm === 'VE' && tasaEuro !== undefined && tasaEuro !== null && tasaEuro !== ''
        ? Number(tasaEuro)
        : null;
    const pagoMovilFinal =
      paisNorm === 'VE' && datosPagoMovil
        ? typeof datosPagoMovil === 'object'
          ? JSON.stringify(datosPagoMovil)
          : String(datosPagoMovil).trim()
        : null;

    const nombreFinal = String(nombre || '').trim() || 'Mi Dojo';
    const nombreAdminFinal =
      String(adminNombre || '').trim() || emailAdminNorm.split('@')[0] || 'Administrador';
    const bancoFinal =
      String(bancoPrincipal || '').trim() ||
      (paisNorm === 'AR' ? 'Mercado Pago' : '0102 - Banco de Venezuela (BDV)');
    const cuotaFinal =
      Number(cuotaMensualBase) > 0 ? Number(cuotaMensualBase) : paisNorm === 'AR' ? 35000 : 30;

    const passwordHash = await bcrypt.hash(String(adminPassword), 10);
    const correoReceptorFinal =
      (emailReceptor && String(emailReceptor).trim().toLowerCase()) || emailAdminNorm;

    const { nuevoDojo, nuevoAdmin } = await prisma.$transaction(async (tx) => {
      const aliasTrim = String(aliasCbu || '').trim();
      const dojoCreado = await tx.dojo.create({
        data: {
          nombre: nombreFinal,
          slug: slugFinal,
          pais: paisNorm,
          moneda: monedaNorm,
          tasaBcv: Number.isFinite(tasaBcvNum) && tasaBcvNum > 0 ? tasaBcvNum : null,
          tasaEuro: Number.isFinite(tasaEuroNum) && tasaEuroNum > 0 ? tasaEuroNum : null,
          datosPagoMovil: pagoMovilFinal || null,
          identificadorFiscalLabel: labelDocFinal,
          datosTransferenciaLabel: labelTransfFinal,
          aliasCbu: paisNorm === 'AR' ? aliasTrim.toUpperCase() : aliasTrim,
          cbuCvu: String(cbuCvu || '').trim(),
          bancoPrincipal: bancoFinal,
          emailReceptor: correoReceptorFinal,
          telefonoWhatsapp:
            telefonoWhatsapp && String(telefonoWhatsapp).trim()
              ? String(telefonoWhatsapp).trim()
              : null,
          cuotaMensualBase: cuotaFinal,
          diaVencimientoDefault: Number.parseInt(diaVencimientoDefault, 10) || 10,
          onboardingCompletado: false,
          activo: true,
        },
      });

      const adminCreado = await tx.usuario.create({
        data: {
          nombre: nombreAdminFinal,
          email: emailAdminNorm,
          passwordHash,
          rol: 'ADMIN_DOJO',
          dojoId: dojoCreado.id,
          activo: true,
        },
      });

      return { nuevoDojo: dojoCreado, nuevoAdmin: adminCreado };
    });

    return res.status(201).json({
      ok: true,
      mensaje: `Cuenta creada en modo borrador para ${nuevoAdmin.email}. El dueño completará su dojo al iniciar sesión.`,
      dojo: {
        ...nuevoDojo,
        cuotaMensualBase: Number(nuevoDojo.cuotaMensualBase),
      },
      administrador: {
        id: nuevoAdmin.id,
        nombre: nuevoAdmin.nombre,
        email: nuevoAdmin.email,
        rol: nuevoAdmin.rol,
      },
      passwordTemporal: String(adminPassword),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/superadmin/dojos/:dojoId
 * Permite al SuperAdmin editar parámetros de cualquier dojo (nombre, emailReceptor, telefonoWhatsapp, cuotaMensualBase, aliasCbu, bancoPrincipal).
 */
export async function editarDojoSuperAdmin(req, res, next) {
  try {
    const { dojoId } = req.params;
    const body = req.body || {};
    const data = {};

    if (body.nombre !== undefined) {
      const nombreLimpio = String(body.nombre).trim();
      if (!nombreLimpio) {
        return res.status(400).json({ ok: false, error: 'El nombre del dojo no puede estar vacío.' });
      }
      data.nombre = nombreLimpio;
    }

    if (body.emailReceptor !== undefined) {
      const correoLimpio = String(body.emailReceptor).trim().toLowerCase();
      if (!correoLimpio || !correoLimpio.includes('@')) {
        return res.status(400).json({
          ok: false,
          error: 'Ingresá un correo receptor válido.',
        });
      }
      data.emailReceptor = correoLimpio;
    }

    if (body.telefonoWhatsapp !== undefined) {
      const telLimpio = body.telefonoWhatsapp === null ? '' : String(body.telefonoWhatsapp).trim();
      data.telefonoWhatsapp = telLimpio || null;
    }

    if (body.cuotaMensualBase !== undefined) {
      const monto = Number(body.cuotaMensualBase);
      if (!Number.isFinite(monto) || monto <= 0) {
        return res.status(400).json({
          ok: false,
          error: 'La cuota mensual base debe ser un monto mayor a 0 ARS.',
        });
      }
      data.cuotaMensualBase = monto;
    }

    if (body.pais !== undefined) {
      const p = String(body.pais).trim().toUpperCase();
      if (!['VE', 'AR'].includes(p)) {
        return res.status(400).json({
          ok: false,
          error: 'La modalidad regional debe ser "VE" o "AR".',
        });
      }
      data.pais = p;
    }

    if (body.moneda !== undefined) {
      const m = String(body.moneda).trim().toUpperCase();
      if (['USD', 'VES', 'EUR', 'ARS'].includes(m)) {
        data.moneda = m;
      }
    }

    if (body.tasaBcv !== undefined) {
      data.tasaBcv =
        body.tasaBcv === null || body.tasaBcv === '' ? null : Number(body.tasaBcv) || null;
    }

    if (body.tasaEuro !== undefined) {
      data.tasaEuro =
        body.tasaEuro === null || body.tasaEuro === '' ? null : Number(body.tasaEuro) || null;
    }

    if (body.datosPagoMovil !== undefined) {
      data.datosPagoMovil =
        body.datosPagoMovil === null || body.datosPagoMovil === ''
          ? null
          : typeof body.datosPagoMovil === 'object'
            ? JSON.stringify(body.datosPagoMovil)
            : String(body.datosPagoMovil).trim();
    }

    if (body.identificadorFiscalLabel !== undefined && String(body.identificadorFiscalLabel).trim()) {
      data.identificadorFiscalLabel = String(body.identificadorFiscalLabel).trim();
    }

    if (body.datosTransferenciaLabel !== undefined && String(body.datosTransferenciaLabel).trim()) {
      data.datosTransferenciaLabel = String(body.datosTransferenciaLabel).trim();
    }

    if (body.aliasCbu !== undefined) {
      const aliasTrim = String(body.aliasCbu).trim();
      data.aliasCbu = data.pais === 'AR' ? aliasTrim.toUpperCase() : aliasTrim;
    }

    if (body.cbuCvu !== undefined) {
      data.cbuCvu = String(body.cbuCvu).trim();
    }

    if (body.bancoPrincipal !== undefined) {
      data.bancoPrincipal = String(body.bancoPrincipal).trim();
    }

    if (body.diaVencimientoDefault !== undefined) {
      const dia = Number.parseInt(body.diaVencimientoDefault, 10);
      if (!Number.isInteger(dia) || dia < 1 || dia > 28) {
        return res.status(400).json({
          ok: false,
          error: 'El día de vencimiento debe estar entre 1 y 28.',
        });
      }
      data.diaVencimientoDefault = dia;
    }

    const dojoActualizado = await prisma.dojo.update({
      where: { id: dojoId },
      data,
    });

    return res.json({
      ok: true,
      mensaje: `Datos de "${dojoActualizado.nombre}" actualizados correctamente.`,
      dojo: {
        ...dojoActualizado,
        cuotaMensualBase: Number(dojoActualizado.cuotaMensualBase),
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/superadmin/dojos/:dojoId/estado
 * Activa o suspende la suscripción comercial de un dojo.
 */
export async function cambiarEstadoSuscripcionDojo(req, res, next) {
  try {
    const { dojoId } = req.params;
    const { activo } = req.body || {};

    if (typeof activo !== 'boolean') {
      return res.status(400).json({
        ok: false,
        error: 'Debés enviar el campo booleano `activo` (true o false).',
      });
    }

    const dojoActualizado = await prisma.dojo.update({
      where: { id: dojoId },
      data: { activo },
    });

    return res.json({
      ok: true,
      mensaje: activo
        ? `Suscripción reactivada para ${dojoActualizado.nombre}.`
        : `Suscripción suspendida para ${dojoActualizado.nombre}.`,
      dojo: {
        ...dojoActualizado,
        cuotaMensualBase: Number(dojoActualizado.cuotaMensualBase),
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/superadmin/dojos/:id/reset-password
 * Permite al SuperAdmin asignar una contraseña temporal al administrador principal de un dojo.
 */
export async function resetPasswordDojoAdmin(req, res, next) {
  try {
    const dojoId = req.params.id || req.params.dojoId;
    const body = req.body || {};
    const passwordRecibida = body.nuevaPassword ?? body.passwordTemporal ?? '';
    const passwordTrim = String(passwordRecibida).trim();

    let passwordFinal = passwordTrim;
    if (!passwordFinal) {
      const sufijo = Math.random().toString(36).slice(2, 6).toUpperCase();
      passwordFinal = `Tatami${sufijo}!`;
    } else if (passwordFinal.length < 8) {
      return res.status(400).json({
        ok: false,
        error: 'La contraseña temporal debe tener al menos 8 caracteres.',
      });
    }

    const dojo = await prisma.dojo.findUnique({
      where: { id: dojoId },
      include: {
        usuarios: {
          where: { rol: 'ADMIN_DOJO' },
          orderBy: { createdAt: 'asc' },
          take: 1,
        },
      },
    });

    if (!dojo) {
      return res.status(404).json({
        ok: false,
        error: 'No se encontró el dojo solicitado.',
      });
    }

    const adminPrincipal = dojo.usuarios[0];
    if (!adminPrincipal) {
      return res.status(404).json({
        ok: false,
        error: `El dojo "${dojo.nombre}" no tiene un usuario administrador asignado.`,
      });
    }

    const passwordHash = await bcrypt.hash(passwordFinal, 10);
    await prisma.usuario.update({
      where: { id: adminPrincipal.id },
      data: { passwordHash },
    });

    return res.json({
      ok: true,
      mensaje: `Contraseña restablecida para ${adminPrincipal.email} (${dojo.nombre}).`,
      adminEmail: adminPrincipal.email,
      adminNombre: adminPrincipal.nombre,
      passwordTemporal: passwordFinal,
    });
  } catch (error) {
    return next(error);
  }
}
