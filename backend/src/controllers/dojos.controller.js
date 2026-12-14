import prisma from '../lib/prisma.js';
import { conciliarPagos } from '../services/conciliacion.service.js';
import { decryptSecret, encryptSecret } from '../utils/crypto.js';
import { probarConexionImap } from '../services/imapListener.service.js';
import { sincronizarCuotasMensuales } from '../jobs/mensual.job.js';

/**
 * GET /api/dojos/:slugDojo/dashboard
 * Resumen financiero mensual en ARS (Total recaudado, Total pendiente, Cantidad de alumnos al día,
 * Cantidad de alumnos vencidos/morosos) y lista completa de alumnos con el estado de su cuota actual.
 */
export async function obtenerDashboardDojo(req, res, next) {
  try {
    const { dojo } = req;
    const ahora = new Date();
    const mes = req.query.mes ? Number.parseInt(req.query.mes, 10) : ahora.getMonth() + 1;
    const anio = req.query.anio ? Number.parseInt(req.query.anio, 10) : ahora.getFullYear();

    if (!Number.isInteger(mes) || mes < 1 || mes > 12 || !Number.isInteger(anio)) {
      return res.status(400).json({
        ok: false,
        error: 'Parámetros de período inválidos (`mes` debe ser 1-12 y `anio` numérico).',
      });
    }

    const [alumnos, ultimoMovimiento] = await Promise.all([
      prisma.alumno.findMany({
        where: {
          dojoId: dojo.id,
          activo: true,
        },
        include: {
          cuotas: {
            where: { mes, anio },
            include: {
              comprobantes: {
                orderBy: { createdAt: 'desc' },
                take: 1,
              },
              movimientosBancarios: {
                orderBy: { fechaAcreditacion: 'desc' },
                take: 1,
              },
            },
          },
        },
        orderBy: { nombreCompleto: 'asc' },
      }),
      prisma.movimientoBancario.findFirst({
        where: { dojoId: dojo.id },
        orderBy: { fechaAcreditacion: 'desc' },
        select: { fechaAcreditacion: true, createdAt: true },
      }),
    ]);

    let totalRecaudado = 0;
    let totalPendiente = 0;
    let totalVencido = 0;
    let totalEnRevision = 0;
    let cantidadAlumnosAlDia = 0;
    let cantidadAlumnosVencidos = 0;
    let cantidadAlumnosPendientes = 0;
    let cantidadAlumnosEnRevision = 0;

    const listaAlumnos = alumnos.map((alumno) => {
      const cuotaMes = alumno.cuotas[0] || null;
      const montoCuota = cuotaMes ? Number(cuotaMes.montoEsperado) : Number(dojo.cuotaMensualBase);
      const estadoCuota = cuotaMes ? cuotaMes.estado : 'SIN_CUOTA_GENERADA';

      if (cuotaMes) {
        if (cuotaMes.estado === 'PAGADA') {
          totalRecaudado += montoCuota;
          cantidadAlumnosAlDia += 1;
        } else if (cuotaMes.estado === 'VENCIDA') {
          totalPendiente += montoCuota;
          totalVencido += montoCuota;
          cantidadAlumnosVencidos += 1;
        } else if (cuotaMes.estado === 'EN_REVISION') {
          totalPendiente += montoCuota;
          totalEnRevision += montoCuota;
          cantidadAlumnosPendientes += 1;
          cantidadAlumnosEnRevision += 1;
        } else if (cuotaMes.estado === 'PENDIENTE') {
          totalPendiente += montoCuota;
          cantidadAlumnosPendientes += 1;
        }
      }

      const ultimoComprobante = cuotaMes?.comprobantes?.[0] || null;
      const movimientoConciliado = cuotaMes?.movimientosBancarios?.[0] || null;

      return {
        id: alumno.id,
        nombreCompleto: alumno.nombreCompleto,
        dni: alumno.dni,
        telefono: alumno.telefono,
        email: alumno.email,
        titularesAlternativos: alumno.titularesAlternativos,
        diaVencimientoEfectivo: alumno.diaVencimientoPersonal ?? dojo.diaVencimientoDefault,
        diaVencimientoPersonal: alumno.diaVencimientoPersonal,
        activo: alumno.activo,
        cuotaActual: cuotaMes
          ? {
              id: cuotaMes.id,
              mes: cuotaMes.mes,
              anio: cuotaMes.anio,
              montoEsperado: montoCuota,
              estado: estadoCuota,
              fechaPago: cuotaMes.fechaPago,
              ultimoComprobante: ultimoComprobante
                ? {
                    id: ultimoComprobante.id,
                    archivoUrl: ultimoComprobante.archivoUrl,
                    montoDetectado: Number(ultimoComprobante.montoDetectado),
                    numeroOperacionDetectado: ultimoComprobante.numeroOperacionDetectado,
                    estadoValidacion: ultimoComprobante.estadoValidacion,
                    createdAt: ultimoComprobante.createdAt,
                  }
                : null,
              movimientoConciliado: movimientoConciliado
                ? {
                    id: movimientoConciliado.id,
                    bancoOrigen: movimientoConciliado.bancoOrigen,
                    numeroOperacion: movimientoConciliado.numeroOperacion,
                    remitenteNombre: movimientoConciliado.remitenteNombre,
                    fechaAcreditacion: movimientoConciliado.fechaAcreditacion,
                  }
                : null,
            }
          : null,
      };
    });

    const totalEsperado = totalRecaudado + totalPendiente;
    const porcentajeCobranza =
      totalEsperado > 0 ? Math.round((totalRecaudado / totalEsperado) * 1000) / 10 : 0;

    const imapUserEnv = (process.env.IMAP_USER || '').trim();
    const imapPassEnv = (process.env.IMAP_PASS || '').trim();
    const imapPropioActivo = Boolean(dojo.imapUser && dojo.imapPassEncrypted);
    const imapMaestroActivo = Boolean(imapUserEnv && imapPassEnv);

    return res.json({
      ok: true,
      dojo: {
        id: dojo.id,
        nombre: dojo.nombre,
        slug: dojo.slug,
        pais: dojo.pais === 'AR' ? 'AR' : 'VE',
        moneda: dojo.moneda,
        tasaBcv: dojo.tasaBcv !== null && dojo.tasaBcv !== undefined ? Number(dojo.tasaBcv) : null,
        tasaEuro:
          dojo.tasaEuro !== null && dojo.tasaEuro !== undefined ? Number(dojo.tasaEuro) : null,
        datosPagoMovil: dojo.datosPagoMovil,
        identificadorFiscalLabel: dojo.identificadorFiscalLabel,
        datosTransferenciaLabel: dojo.datosTransferenciaLabel,
        aliasCbu: dojo.aliasCbu,
        cbuCvu: dojo.cbuCvu,
        bancoPrincipal: dojo.bancoPrincipal,
        emailReceptor: dojo.emailReceptor,
        telefonoWhatsapp: dojo.telefonoWhatsapp,
        cuotaMensualBase: Number(dojo.cuotaMensualBase),
        diaVencimientoDefault: dojo.diaVencimientoDefault,
        imapConfigurado: imapPropioActivo,
        imapHost: dojo.imapHost || null,
        imapPort: dojo.imapPort || 993,
        imapUser: dojo.imapUser || null,
      },
      estadoAutomatizacion: {
        buzonActivo: imapPropioActivo || imapMaestroActivo,
        tipoConexion: imapPropioActivo
          ? 'CORREO_PROPIO_DOJO'
          : imapMaestroActivo
            ? 'BUZON_MAESTRO'
            : 'MANUAL',
        correoConectado: imapPropioActivo ? dojo.imapUser : imapUserEnv || null,
        correoMaestro: imapUserEnv || null,
        ultimoMovimientoRecibido:
          ultimoMovimiento?.fechaAcreditacion || ultimoMovimiento?.createdAt || null,
      },
      periodo: {
        mes,
        anio,
      },
      resumen: {
        moneda: dojo.moneda || 'USD',
        pais: dojo.pais || 'VE',
        totalRecaudado: Math.round(totalRecaudado * 100) / 100,
        totalPendiente: Math.round(totalPendiente * 100) / 100,
        totalVencido: Math.round(totalVencido * 100) / 100,
        totalEnRevision: Math.round(totalEnRevision * 100) / 100,
        totalEsperado: Math.round(totalEsperado * 100) / 100,
        porcentajeCobranza,
        totalAlumnosActivos: alumnos.length,
        cantidadAlumnosAlDia,
        cantidadAlumnosPendientes,
        cantidadAlumnosEnRevision,
        cantidadAlumnosVencidos,
      },
      alumnos: listaAlumnos,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/dojos/:slugDojo/movimientos
 * Lista de ingresos bancarios recibidos y alertas de discrepancias o comprobantes sin respaldo bancario.
 */
export async function listarMovimientosYAlertas(req, res, next) {
  try {
    const { dojo } = req;
    const filtroConciliado =
      req.query.conciliado === 'true'
        ? true
        : req.query.conciliado === 'false'
          ? false
          : undefined;

    const [movimientos, comprobantesConAlerta] = await Promise.all([
      prisma.movimientoBancario.findMany({
        where: {
          dojoId: dojo.id,
          ...(filtroConciliado !== undefined ? { conciliado: filtroConciliado } : {}),
        },
        include: {
          cuota: {
            include: {
              alumno: {
                select: {
                  id: true,
                  nombreCompleto: true,
                  dni: true,
                },
              },
            },
          },
        },
        orderBy: { fechaAcreditacion: 'desc' },
      }),
      prisma.comprobanteAlumno.findMany({
        where: {
          dojoId: dojo.id,
          estadoValidacion: { in: ['DISCREPANCIA', 'PENDIENTE_BANCO'] },
        },
        include: {
          alumno: {
            select: {
              id: true,
              nombreCompleto: true,
              dni: true,
              telefono: true,
            },
          },
          cuota: {
            select: {
              id: true,
              mes: true,
              anio: true,
              montoEsperado: true,
              estado: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const movimientosFormateados = movimientos.map((m) => ({
      id: m.id,
      bancoOrigen: m.bancoOrigen,
      moneda: m.moneda || dojo.moneda || 'USD',
      monto: Number(m.monto),
      remitenteNombre: m.remitenteNombre,
      remitenteCuitCuil: m.remitenteCuitCuil,
      numeroOperacion: m.numeroOperacion,
      fechaAcreditacion: m.fechaAcreditacion,
      conciliado: m.conciliado,
      cuotaId: m.cuotaId,
      alumnoConciliado: m.cuota?.alumno || null,
      periodoCuota: m.cuota ? `${String(m.cuota.mes).padStart(2, '0')}/${m.cuota.anio}` : null,
      rawTextoCorreo: m.rawTextoCorreo,
      createdAt: m.createdAt,
    }));

    const alertasDiscrepancias = comprobantesConAlerta.map((c) => ({
      comprobanteId: c.id,
      tipoAlerta:
        c.estadoValidacion === 'DISCREPANCIA'
          ? 'MONTO_DIFERENTE_AL_ACREDITADO'
          : 'AGUARDANDO_IMPACTO_BANCARIO',
      severidad: c.estadoValidacion === 'DISCREPANCIA' ? 'ALTA' : 'MEDIA',
      estadoValidacion: c.estadoValidacion,
      archivoUrl: c.archivoUrl,
      montoDetectado: Number(c.montoDetectado),
      numeroOperacionDetectado: c.numeroOperacionDetectado,
      remitenteDetectado: c.remitenteDetectado,
      fechaDetectada: c.fechaDetectada,
      createdAt: c.createdAt,
      alumno: c.alumno,
      cuota: c.cuota
        ? {
            ...c.cuota,
            montoEsperado: Number(c.cuota.montoEsperado),
          }
        : null,
    }));

    const totalIngresosSinConciliar = movimientosFormateados
      .filter((m) => !m.conciliado)
      .reduce((acc, m) => acc + m.monto, 0);

    return res.json({
      ok: true,
      resumenMovimientos: {
        moneda: dojo.moneda || 'USD',
        totalMovimientos: movimientosFormateados.length,
        conciliados: movimientosFormateados.filter((m) => m.conciliado).length,
        sinConciliar: movimientosFormateados.filter((m) => !m.conciliado).length,
        montoSinConciliarARS: Math.round(totalIngresosSinConciliar * 100) / 100,
        cantidadAlertasDiscrepancia: alertasDiscrepancias.filter(
          (a) => a.estadoValidacion === 'DISCREPANCIA'
        ).length,
        cantidadComprobantesPendientesBanco: alertasDiscrepancias.filter(
          (a) => a.estadoValidacion === 'PENDIENTE_BANCO'
        ).length,
      },
      movimientos: movimientosFormateados,
      alertasDiscrepancias,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/dojos/:slugDojo/conciliar
 * Permite disparar manualmente una corrida del motor de conciliación para el dojo.
 */
export async function ejecutarConciliacionManual(req, res, next) {
  try {
    const { dojo } = req;
    const resultado = await conciliarPagos(dojo.id);
    return res.json({
      ok: true,
      resultado,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/dojos/:slugDojo/config
 * Permite al dueño/a del dojo actualizar los parámetros comerciales y bancarios de su academia.
 */
export async function actualizarConfiguracionDojo(req, res, next) {
  try {
    const { dojo } = req;
    const body = req.body || {};
    const data = {};

    if (body.nombre !== undefined) {
      const nombreLimpio = String(body.nombre).trim();
      if (!nombreLimpio) {
        return res.status(400).json({ ok: false, error: 'El nombre del dojo no puede estar vacío.' });
      }
      data.nombre = nombreLimpio;
    }

    const paisFinal =
      body.pais !== undefined ? String(body.pais).trim().toUpperCase() : dojo.pais;

    if (body.pais !== undefined) {
      if (!['VE', 'AR'].includes(paisFinal)) {
        return res.status(400).json({
          ok: false,
          error: 'La modalidad regional del dojo debe ser exclusivamente "VE" (Venezuela) o "AR" (Argentina).',
        });
      }
      data.pais = paisFinal;
    }

    if (body.moneda !== undefined) {
      const monedaLimpia = String(body.moneda).trim().toUpperCase();
      const permitidas = paisFinal === 'AR' ? ['ARS'] : ['USD', 'VES', 'EUR'];
      if (!permitidas.includes(monedaLimpia)) {
        return res.status(400).json({
          ok: false,
          error: `Moneda no válida para modalidad ${paisFinal}. Permitidas: ${permitidas.join(', ')}.`,
        });
      }
      data.moneda = monedaLimpia;
    }

    if (body.tasaBcv !== undefined) {
      if (body.tasaBcv === null || body.tasaBcv === '') {
        data.tasaBcv = null;
      } else {
        const tasa = Number(body.tasaBcv);
        if (!Number.isFinite(tasa) || tasa <= 0) {
          return res.status(400).json({ ok: false, error: 'La tasa BCV USD debe ser mayor a 0.' });
        }
        data.tasaBcv = tasa;
      }
    }

    if (body.tasaEuro !== undefined) {
      if (body.tasaEuro === null || body.tasaEuro === '') {
        data.tasaEuro = null;
      } else {
        const tasa = Number(body.tasaEuro);
        if (!Number.isFinite(tasa) || tasa <= 0) {
          return res.status(400).json({ ok: false, error: 'La tasa Euro BCV debe ser mayor a 0.' });
        }
        data.tasaEuro = tasa;
      }
    }

    if (body.datosPagoMovil !== undefined) {
      const pmLimpio =
        body.datosPagoMovil === null
          ? ''
          : typeof body.datosPagoMovil === 'object'
            ? JSON.stringify(body.datosPagoMovil)
            : String(body.datosPagoMovil).trim();
      data.datosPagoMovil = pmLimpio || null;
    }

    if (body.identificadorFiscalLabel !== undefined) {
      const labelDoc = String(body.identificadorFiscalLabel).trim();
      if (labelDoc) data.identificadorFiscalLabel = labelDoc;
    }

    if (body.datosTransferenciaLabel !== undefined) {
      const labelTransf = String(body.datosTransferenciaLabel).trim();
      if (labelTransf) data.datosTransferenciaLabel = labelTransf;
    }

    if (body.aliasCbu !== undefined) {
      const aliasVal = String(body.aliasCbu).trim();
      data.aliasCbu = paisFinal === 'AR' ? aliasVal.toUpperCase() : aliasVal;
    }

    if (body.cbuCvu !== undefined) {
      data.cbuCvu = String(body.cbuCvu).trim();
    }

    if (body.bancoPrincipal !== undefined) {
      data.bancoPrincipal = String(body.bancoPrincipal).trim();
    }

    if (body.emailReceptor !== undefined) {
      const correoLimpio = String(body.emailReceptor).trim().toLowerCase();
      if (!correoLimpio || !correoLimpio.includes('@')) {
        return res.status(400).json({
          ok: false,
          error: 'Ingresá un correo receptor válido para las notificaciones bancarias.',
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
          error: 'El valor de la cuota mensual base debe ser un importe mayor a 0 ARS.',
        });
      }
      data.cuotaMensualBase = monto;
    }

    if (body.diaVencimientoDefault !== undefined) {
      const dia = Number.parseInt(body.diaVencimientoDefault, 10);
      if (!Number.isInteger(dia) || dia < 1 || dia > 28) {
        return res.status(400).json({
          ok: false,
          error: 'El día de vencimiento por defecto debe estar entre 1 y 28.',
        });
      }
      data.diaVencimientoDefault = dia;
    }

    // Configuración IMAP propia del dojo (100% gratis usando Gmail/Outlook App Password)
    if (body.desconectarImap === true) {
      data.imapHost = null;
      data.imapPort = null;
      data.imapUser = null;
      data.imapPassEncrypted = null;
    } else {
      if (body.imapHost !== undefined) {
        const hostLimpio = String(body.imapHost || '').trim();
        data.imapHost = hostLimpio || null;
      }
      if (body.imapPort !== undefined) {
        const puerto = Number.parseInt(body.imapPort, 10);
        data.imapPort = Number.isInteger(puerto) && puerto > 0 ? puerto : 993;
      }
      if (body.imapUser !== undefined) {
        const userLimpio = String(body.imapUser || '').trim().toLowerCase();
        data.imapUser = userLimpio || null;
        if (userLimpio && !body.emailReceptor) {
          data.emailReceptor = userLimpio;
        }
      }
      if (body.imapPassword !== undefined && String(body.imapPassword).trim() !== '') {
        data.imapPassEncrypted = encryptSecret(String(body.imapPassword).trim());
      }
    }

    const ahora = new Date();
    const mesActual = ahora.getMonth() + 1;
    const anioActual = ahora.getFullYear();

    const dojoActualizado = await prisma.$transaction(async (tx) => {
      const actualizado = await tx.dojo.update({
        where: { id: dojo.id },
        data,
      });

      if (body.actualizarCuotasPendientesMesActual && data.cuotaMensualBase !== undefined) {
        await tx.cuota.updateMany({
          where: {
            dojoId: dojo.id,
            mes: mesActual,
            anio: anioActual,
            estado: { in: ['PENDIENTE', 'VENCIDA'] },
          },
          data: {
            montoEsperado: data.cuotaMensualBase,
          },
        });
      }

      return actualizado;
    });

    const { imapPassEncrypted: _omitido, ...dojoSeguro } = dojoActualizado;

    return res.json({
      ok: true,
      mensaje: 'Configuración del dojo guardada correctamente.',
      dojo: {
        ...dojoSeguro,
        imapConfigurado: Boolean(dojoActualizado.imapUser && dojoActualizado.imapPassEncrypted),
        cuotaMensualBase: Number(dojoActualizado.cuotaMensualBase),
        tasaBcv:
          dojoActualizado.tasaBcv !== null && dojoActualizado.tasaBcv !== undefined
            ? Number(dojoActualizado.tasaBcv)
            : null,
        tasaEuro:
          dojoActualizado.tasaEuro !== null && dojoActualizado.tasaEuro !== undefined
            ? Number(dojoActualizado.tasaEuro)
            : null,
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/dojos/:slugDojo/probar-imap
 * Prueba la conexión IMAP con las credenciales ingresadas (o las guardadas) sin guardar cambios todavía.
 */
export async function probarConexionImapDojo(req, res, next) {
  try {
    const { dojo } = req;
    const body = req.body || {};

    const host = String(body.imapHost || dojo.imapHost || 'imap.gmail.com').trim();
    const port = Number.parseInt(body.imapPort || dojo.imapPort || 993, 10) || 993;
    const user = String(body.imapUser || dojo.imapUser || '').trim();
    const passIngresada = String(body.imapPassword || '').trim();
    const pass = passIngresada || (dojo.imapPassEncrypted ? decryptSecret(dojo.imapPassEncrypted) : '');

    if (!user || !pass) {
      return res.status(400).json({
        ok: false,
        error: 'Ingresá tu correo y tu Contraseña de Aplicación (App Password) para probar la conexión.',
      });
    }

    const resultado = await probarConexionImap({ host, port, user, pass });
    return res.status(resultado.ok ? 200 : 400).json(resultado);
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/dojos/:slugDojo/sincronizar-cuotas
 * Ejecuta manualmente la generación de cuotas del mes actual y marca vencidas las cuotas impagas vencidas.
 */
export async function sincronizarCuotasDojo(req, res, next) {
  try {
    const { dojo } = req;
    const resultado = await sincronizarCuotasMensuales(dojo.id);
    return res.json({
      ok: true,
      mensaje: `Sincronización completada: ${resultado.cuotasCreadas} cuotas creadas y ${resultado.cuotasVencidas} marcadas como vencidas.`,
      resultado,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/dojos/:slugDojo/alumnos/:alumnoId/pago-manual
 * Registra el cobro manual en efectivo (o presencial en el tatami) de la cuota del alumno.
 */
export async function registrarPagoManualEfectivo(req, res, next) {
  try {
    const { dojo } = req;
    const { alumnoId } = req.params;
    const { cuotaId, medioPago = 'Efectivo en Tatami', observacion = '' } = req.body || {};

    const alumno = await prisma.alumno.findFirst({
      where: { id: alumnoId, dojoId: dojo.id },
    });

    if (!alumno) {
      return res.status(404).json({
        ok: false,
        error: 'Alumno no encontrado en este dojo.',
      });
    }

    const ahora = new Date();
    const mesActual = ahora.getMonth() + 1;
    const anioActual = ahora.getFullYear();

    let cuota = null;
    if (cuotaId) {
      cuota = await prisma.cuota.findFirst({
        where: { id: String(cuotaId), dojoId: dojo.id, alumnoId: alumno.id },
      });
    } else {
      cuota = await prisma.cuota.findFirst({
        where: {
          dojoId: dojo.id,
          alumnoId: alumno.id,
          mes: mesActual,
          anio: anioActual,
        },
      });
    }

    if (!cuota) {
      cuota = await prisma.cuota.create({
        data: {
          dojoId: dojo.id,
          alumnoId: alumno.id,
          mes: mesActual,
          anio: anioActual,
          montoEsperado: dojo.cuotaMensualBase,
          estado: 'PENDIENTE',
        },
      });
    }

    if (cuota.estado === 'PAGADA') {
      return res.status(409).json({
        ok: false,
        error: 'La cuota seleccionada ya se encuentra registrada como PAGADA.',
      });
    }

    const numeroOpManual = `EFECTIVO-${ahora.getTime().toString().slice(-8)}`;

    const resultado = await prisma.$transaction(async (tx) => {
      const cuotaPagada = await tx.cuota.update({
        where: { id: cuota.id },
        data: {
          estado: 'PAGADA',
          fechaPago: ahora,
        },
      });

      const movManual = await tx.movimientoBancario.create({
        data: {
          dojoId: dojo.id,
          bancoOrigen: medioPago,
          moneda: dojo.moneda || 'USD',
          monto: cuota.montoEsperado,
          remitenteNombre: `${alumno.nombreCompleto} (Pago presencial)`,
          remitenteCuitCuil: null,
          numeroOperacion: numeroOpManual,
          fechaAcreditacion: ahora,
          rawTextoCorreo: `Cobro manual registrado en administración por el Sensei. Medio: ${medioPago}. ${observacion}`.trim(),
          conciliado: true,
          cuotaId: cuota.id,
        },
      });

      await tx.comprobanteAlumno.updateMany({
        where: {
          cuotaId: cuota.id,
          estadoValidacion: { in: ['PENDIENTE_BANCO', 'DISCREPANCIA'] },
        },
        data: {
          estadoValidacion: 'CONCILIADO_AUTO',
        },
      });

      return { cuotaPagada, movManual };
    });

    return res.status(200).json({
      ok: true,
      mensaje: `Pago manual registrado para ${alumno.nombreCompleto}. Cuota al día.`,
      cuota: {
        ...resultado.cuotaPagada,
        montoEsperado: Number(resultado.cuotaPagada.montoEsperado),
      },
      movimiento: {
        ...resultado.movManual,
        monto: Number(resultado.movManual.monto),
      },
    });
  } catch (error) {
    return next(error);
  }
}
