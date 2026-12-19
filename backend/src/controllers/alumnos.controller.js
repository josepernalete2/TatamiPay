import prisma from '../lib/prisma.js';
import { conciliarPagos } from '../services/conciliacion.service.js';
import { parseMontoSeguro } from '../utils/montos.js';

function normalizarDocumentoUniversal(docRaw = '') {
  const limpio = String(docRaw).trim().toUpperCase().replace(/[\s.]/g, '');
  // Normalizar cédulas/RIF venezolanos tipo V18456789 -> V-18456789
  const matchVe = limpio.match(/^([VEJPG])-?(\d{5,9})(?:-?(\d))?$/);
  if (matchVe) {
    return matchVe[3] ? `${matchVe[1]}-${matchVe[2]}-${matchVe[3]}` : `${matchVe[1]}-${matchVe[2]}`;
  }
  return limpio;
}

function normalizarListaTitulares(titulares) {
  if (!titulares) return [];
  if (Array.isArray(titulares)) {
    return titulares.map((t) => String(t).trim()).filter(Boolean);
  }
  if (typeof titulares === 'string') {
    return titulares
      .split(/[,;\n]+/)
      .map((t) => t.trim())
      .filter(Boolean);
  }
  return [];
}

/**
 * GET /api/dojos/:slugDojo/alumnos
 * Lista alumnos del dojo (con filtro opcional por `activo` y búsqueda `q`).
 */
export async function listarAlumnos(req, res, next) {
  try {
    const { dojo } = req;
    const ahora = new Date();
    const mesActual = ahora.getMonth() + 1;
    const anioActual = ahora.getFullYear();

    const q = String(req.query.q || '').trim();
    const filtroActivo =
      req.query.activo === 'true' ? true : req.query.activo === 'false' ? false : undefined;

    const alumnos = await prisma.alumno.findMany({
      where: {
        dojoId: dojo.id,
        ...(filtroActivo !== undefined ? { activo: filtroActivo } : {}),
        ...(q
          ? {
              OR: [
                { nombreCompleto: { contains: q, mode: 'insensitive' } },
                { dni: { contains: q.replace(/\D/g, '') || q } },
                { email: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        cuotas: {
          where: { mes: mesActual, anio: anioActual },
          take: 1,
        },
      },
      orderBy: { nombreCompleto: 'asc' },
    });

    return res.json({
      ok: true,
      total: alumnos.length,
      alumnos: alumnos.map((al) => ({
        ...al,
        cuotas: undefined,
        cuotaMesActual: al.cuotas[0]
          ? {
              ...al.cuotas[0],
              montoEsperado: Number(al.cuotas[0].montoEsperado),
            }
          : null,
      })),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/dojos/:slugDojo/alumnos/:alumnoId
 * Obtiene el detalle de un alumno con su historial de cuotas y comprobantes.
 */
export async function obtenerAlumnoPorId(req, res, next) {
  try {
    const { dojo } = req;
    const { alumnoId } = req.params;

    const alumno = await prisma.alumno.findFirst({
      where: {
        id: alumnoId,
        dojoId: dojo.id,
      },
      include: {
        cuotas: {
          orderBy: [{ anio: 'desc' }, { mes: 'desc' }],
          include: {
            comprobantes: true,
            movimientosBancarios: true,
          },
        },
      },
    });

    if (!alumno) {
      return res.status(404).json({
        ok: false,
        error: 'Alumno no encontrado en este dojo.',
      });
    }

    return res.json({
      ok: true,
      alumno: {
        ...alumno,
        cuotas: alumno.cuotas.map((c) => ({
          ...c,
          montoEsperado: Number(c.montoEsperado),
          comprobantes: c.comprobantes.map((comp) => ({
            ...comp,
            montoDetectado: Number(comp.montoDetectado),
          })),
          movimientosBancarios: c.movimientosBancarios.map((mov) => ({
            ...mov,
            monto: Number(mov.monto),
          })),
        })),
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/dojos/:slugDojo/alumnos
 * Crea un alumno nuevo en el dojo (incluyendo titularesAlternativos) y genera su cuota del mes actual.
 */
export async function crearAlumno(req, res, next) {
  try {
    const { dojo } = req;
    const {
      nombreCompleto,
      dni,
      telefono,
      email,
      titularesAlternativos,
      diaVencimientoPersonal,
      activo = true,
      crearCuotaMesActual = true,
      montoCuotaInicial,
    } = req.body || {};

    if (!nombreCompleto || !dni || !telefono || !email) {
      return res.status(400).json({
        ok: false,
        error: 'Los campos `nombreCompleto`, `dni`, `telefono` y `email` son obligatorios.',
      });
    }

    const dniLimpio = normalizarDocumentoUniversal(dni);
    if (dniLimpio.length < 5 || dniLimpio.length > 20) {
      return res.status(400).json({
        ok: false,
        error: 'El documento ingresado debe tener entre 5 y 20 caracteres válidos.',
      });
    }

    const diaVenc =
      diaVencimientoPersonal !== undefined &&
      diaVencimientoPersonal !== null &&
      diaVencimientoPersonal !== ''
        ? Number.parseInt(diaVencimientoPersonal, 10)
        : null;

    if (diaVenc !== null && (!Number.isInteger(diaVenc) || diaVenc < 1 || diaVenc > 28)) {
      return res.status(400).json({
        ok: false,
        error: '`diaVencimientoPersonal` debe estar entre 1 y 28.',
      });
    }

    const ahora = new Date();
    const mesActual = ahora.getMonth() + 1;
    const anioActual = ahora.getFullYear();

    const resultado = await prisma.$transaction(async (tx) => {
      const nuevoAlumno = await tx.alumno.create({
        data: {
          dojoId: dojo.id,
          nombreCompleto: String(nombreCompleto).trim(),
          dni: dniLimpio,
          telefono: String(telefono).trim(),
          email: String(email).trim().toLowerCase(),
          titularesAlternativos: normalizarListaTitulares(titularesAlternativos),
          diaVencimientoPersonal: diaVenc,
          activo: Boolean(activo),
        },
      });

      let cuotaInicial = null;
      if (crearCuotaMesActual) {
        const montoInicialSeguro =
          montoCuotaInicial !== undefined && montoCuotaInicial !== null && montoCuotaInicial !== ''
            ? parseMontoSeguro(montoCuotaInicial, { decimales: 2 })
            : null;
        cuotaInicial = await tx.cuota.create({
          data: {
            dojoId: dojo.id,
            alumnoId: nuevoAlumno.id,
            mes: mesActual,
            anio: anioActual,
            montoEsperado: montoInicialSeguro ?? dojo.cuotaMensualBase,
            estado: 'PENDIENTE',
          },
        });
      }

      return { nuevoAlumno, cuotaInicial };
    });

    // Ejecutar conciliación por si ya había ingresado una transferencia huérfana de este alumno o su familiar
    const conciliacion = await conciliarPagos(dojo.id);

    return res.status(201).json({
      ok: true,
      mensaje: 'Alumno registrado exitosamente.',
      alumno: resultado.nuevoAlumno,
      cuotaMesActual: resultado.cuotaInicial
        ? {
            ...resultado.cuotaInicial,
            montoEsperado: Number(resultado.cuotaInicial.montoEsperado),
          }
        : null,
      conciliacion,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PUT / PATCH /api/dojos/:slugDojo/alumnos/:alumnoId
 * Edita los datos del alumno (incluyendo sus titularesAlternativos) y re-evalúa pagos pendientes.
 */
export async function actualizarAlumno(req, res, next) {
  try {
    const { dojo } = req;
    const { alumnoId } = req.params;
    const body = req.body || {};

    const existente = await prisma.alumno.findFirst({
      where: { id: alumnoId, dojoId: dojo.id },
    });

    if (!existente) {
      return res.status(404).json({
        ok: false,
        error: 'Alumno no encontrado en este dojo.',
      });
    }

    const dataActualizar = {};

    if (body.nombreCompleto !== undefined) {
      dataActualizar.nombreCompleto = String(body.nombreCompleto).trim();
    }
    if (body.dni !== undefined) {
      const dniLimpio = normalizarDocumentoUniversal(body.dni);
      if (dniLimpio.length < 5 || dniLimpio.length > 20) {
        return res.status(400).json({
          ok: false,
          error: 'El documento ingresado no tiene un formato válido.',
        });
      }
      dataActualizar.dni = dniLimpio;
    }
    if (body.telefono !== undefined) {
      dataActualizar.telefono = String(body.telefono).trim();
    }
    if (body.email !== undefined) {
      dataActualizar.email = String(body.email).trim().toLowerCase();
    }
    if (body.titularesAlternativos !== undefined) {
      dataActualizar.titularesAlternativos = normalizarListaTitulares(body.titularesAlternativos);
    }
    if (body.diaVencimientoPersonal !== undefined) {
      if (body.diaVencimientoPersonal === null || body.diaVencimientoPersonal === '') {
        dataActualizar.diaVencimientoPersonal = null;
      } else {
        const dia = Number.parseInt(body.diaVencimientoPersonal, 10);
        if (!Number.isInteger(dia) || dia < 1 || dia > 28) {
          return res.status(400).json({
            ok: false,
            error: '`diaVencimientoPersonal` debe estar entre 1 y 28.',
          });
        }
        dataActualizar.diaVencimientoPersonal = dia;
      }
    }
    if (body.activo !== undefined) {
      dataActualizar.activo = Boolean(body.activo);
    }

    const alumnoActualizado = await prisma.alumno.update({
      where: { id: existente.id },
      data: dataActualizar,
    });

    // Si se agregaron/editaron titularesAlternativos o nombre, re-intentar conciliación automática
    let conciliacion = null;
    if (
      body.titularesAlternativos !== undefined ||
      body.nombreCompleto !== undefined ||
      body.dni !== undefined
    ) {
      conciliacion = await conciliarPagos(dojo.id);
    }

    return res.json({
      ok: true,
      mensaje: 'Datos del alumno actualizados correctamente.',
      alumno: alumnoActualizado,
      ...(conciliacion ? { conciliacion } : {}),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * DELETE /api/dojos/:slugDojo/alumnos/:alumnoId
 * Baja lógica (`activo: false`) por defecto para preservar historial contable, o física con `?hard=true`.
 */
export async function eliminarAlumno(req, res, next) {
  try {
    const { dojo } = req;
    const { alumnoId } = req.params;
    const borradoFisico = req.query.hard === 'true';

    const existente = await prisma.alumno.findFirst({
      where: { id: alumnoId, dojoId: dojo.id },
    });

    if (!existente) {
      return res.status(404).json({
        ok: false,
        error: 'Alumno no encontrado en este dojo.',
      });
    }

    if (borradoFisico) {
      await prisma.alumno.delete({
        where: { id: existente.id },
      });
      return res.json({
        ok: true,
        mensaje: `Alumno ${existente.nombreCompleto} eliminado definitivamente.`,
      });
    }

    const alumnoInactivo = await prisma.alumno.update({
      where: { id: existente.id },
      data: { activo: false },
    });

    return res.json({
      ok: true,
      mensaje: `Alumno ${existente.nombreCompleto} dado de baja (inactivo).`,
      alumno: alumnoInactivo,
    });
  } catch (error) {
    return next(error);
  }
}
